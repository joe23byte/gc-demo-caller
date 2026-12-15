import { Store } from './store';
import {
  loadSettings,
  saveSettings,
  loadProfiles,
  saveProfiles,
  loadFavorites,
  saveFavorites,
  loadHistory,
  saveHistory,
  createProfile,
  readSessionToken,
  writeSessionToken,
  clearAllSessionTokens,
  uid,
  removeKeysWithPrefix,
  type AppSettings,
  type ChannelId,
  type MessagingChannelConfig,
  type Persona,
  type ConnectionProfile,
  type CallerIdOption,
  type Favorite,
  type CallHistoryEntry,
  MAX_HISTORY
} from './storage';
import { createApiClient, createApis, apiCall, type PlatformApis } from './platform';
import { loginWithPopup, loginWithRedirect, type OrgRole, type TokenResult, type LoginTarget, PopupBlockedError } from './auth';
import { phone, type CallEndInfo } from './phone';
import { agentLink } from './agent';
import { audioEngine } from './audioEngine';
import { log, errorText, describeError } from './logger';

/* ---------------- Persisted stores ---------------- */

export const settingsStore = new Store<AppSettings>(loadSettings());
// Persist migrated settings before the profiles (which drop their legacy caller ID fields) are saved.
saveSettings(settingsStore.get());
export const profilesStore = new Store<ConnectionProfile[]>(loadProfiles());
export const favoritesStore = new Store<Favorite[]>(loadFavorites());
export const historyStore = new Store<CallHistoryEntry[]>(loadHistory());

settingsStore.subscribe(() => saveSettings(settingsStore.get()));
profilesStore.subscribe(() => saveProfiles(profilesStore.get()));
favoritesStore.subscribe(() => saveFavorites(favoritesStore.get()));
historyStore.subscribe(() => saveHistory(historyStore.get()));

if (!profilesStore.get().some((p) => p.id === settingsStore.get().activeProfileId)) {
  settingsStore.set({ activeProfileId: profilesStore.get()[0].id });
}

export const updateSettings = (patch: Partial<AppSettings>) => settingsStore.set(patch);

export function activeProfile(): ConnectionProfile {
  const { activeProfileId } = settingsStore.get();
  return profilesStore.get().find((p) => p.id === activeProfileId) ?? profilesStore.get()[0];
}

/* ---------------- UI state ---------------- */

export interface Toast {
  id: number;
  message: string;
  kind: 'info' | 'error' | 'success';
}

export const uiStore = new Store<{ toast: Toast | null; otherInstanceActive: string | null }>({ toast: null, otherInstanceActive: null });
let toastTimer: number | null = null;

export function showToast(message: string, kind: Toast['kind'] = 'info') {
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  uiStore.set({ toast: { id: Date.now(), message, kind } });
  toastTimer = window.setTimeout(() => uiStore.set({ toast: null }), kind === 'error' ? 6000 : 3200);
}

/* ---------------- Sessions ---------------- */

export interface OrgSession {
  role: OrgRole;
  profileId: string;
  region: string;
  clientId: string;
  accessToken: string;
  expiresAt?: number;
  manual: boolean;
  user: GC.User;
  organization: GC.Organization | null;
  apis: PlatformApis;
  orgMismatch: boolean;
}

export interface AuthState {
  caller: OrgSession | null;
  agent: OrgSession | null;
  callerBusy: boolean;
  agentBusy: boolean;
  callerError: string | null;
  agentError: string | null;
}

export const authStore = new Store<AuthState>({
  caller: null,
  agent: null,
  callerBusy: false,
  agentBusy: false,
  callerError: null,
  agentError: null
});

const busyKey = (role: OrgRole) => (role === 'caller' ? 'callerBusy' : 'agentBusy');
const errorKey = (role: OrgRole) => (role === 'caller' ? 'callerError' : 'agentError');

function targetFor(role: OrgRole, profile: ConnectionProfile, forceLogin = false): LoginTarget {
  const cfg = role === 'caller' ? profile : profile.agent;
  return { role, profileId: profile.id, region: cfg.region, clientId: cfg.clientId.trim(), forceLogin };
}

function callActive() {
  const call = phone.store.get().call;
  return !!call && call.phase !== 'ended';
}

/** Starts the popup login. Has to be called directly from a click handler. */
export function login(role: OrgRole, options: { mode?: 'popup' | 'redirect'; forceLogin?: boolean } = {}) {
  const profile = activeProfile();
  const target = targetFor(role, profile, options.forceLogin);
  if (!target.clientId) {
    authStore.set({ [errorKey(role)]: 'Bitte zuerst die OAuth Client ID eintragen.' } as Partial<AuthState>);
    return;
  }
  authStore.set({ [errorKey(role)]: null, [busyKey(role)]: true } as Partial<AuthState>);
  if (options.mode === 'redirect') {
    if (callActive()) {
      authStore.set({ [busyKey(role)]: false, [errorKey(role)]: 'Während eines Gesprächs ist nur die Anmeldung per Pop-up möglich.' } as Partial<AuthState>);
      return;
    }
    void loginWithRedirect(target).catch((error: unknown) => {
      authStore.set({ [busyKey(role)]: false, [errorKey(role)]: errorText(error) } as Partial<AuthState>);
    });
    return;
  }
  loginWithPopup(target)
    .then((token) => completeLogin(target, token, false))
    .catch((error: unknown) => {
      const message = error instanceof PopupBlockedError ? error.message : errorText(error);
      authStore.set({ [busyKey(role)]: false, [errorKey(role)]: message } as Partial<AuthState>);
    });
}

export async function loginWithManualToken(role: OrgRole, rawToken: string) {
  const token = rawToken.trim().replace(/^Bearer\s+/i, '');
  if (!token) return;
  const profile = activeProfile();
  const target = targetFor(role, profile);
  authStore.set({ [errorKey(role)]: null, [busyKey(role)]: true } as Partial<AuthState>);
  log.info('oauth', `Manueller Access Token wird geprüft (${role})`);
  await completeLogin(target, { accessToken: token }, true);
}

export async function completeLogin(target: LoginTarget, token: TokenResult, manual: boolean) {
  const { role } = target;
  const profile = profilesStore.get().find((p) => p.id === target.profileId);
  if (!profile) {
    authStore.set({ [busyKey(role)]: false } as Partial<AuthState>);
    return;
  }
  try {
    const apis = createApis(createApiClient(target.region, token.accessToken));
    const user = await apiCall('GET /api/v2/users/me', role === 'agent' ? 'agent' : 'http', () =>
      apis.users.getUsersMe({ expand: ['station', 'organization'] })
    );
    const organization = await apiCall('GET /api/v2/organizations/me', role === 'agent' ? 'agent' : 'http', () =>
      apis.organization.getOrganizationsMe()
    ).catch(() => null);
    const expectedOrg = (role === 'caller' ? profile.organizationId : profile.agent.organizationId).trim();
    const orgId = organization?.id ?? user.organization?.id;
    const orgMismatch = !!expectedOrg && !!orgId && expectedOrg !== orgId;
    if (orgMismatch) log.warn('oauth', 'Angemeldete Organisation entspricht nicht der konfigurierten Organization ID');

    const previous = authStore.get()[role];
    const session: OrgSession = {
      role,
      profileId: profile.id,
      region: target.region,
      clientId: target.clientId,
      accessToken: token.accessToken,
      expiresAt: token.expiresAt,
      manual,
      user,
      organization: organization ?? (user.organization ? { id: user.organization.id, name: user.organization.name ?? '' } : null),
      apis,
      orgMismatch
    };
    authStore.set({ [role]: session, [busyKey(role)]: false, [errorKey(role)]: null } as Partial<AuthState>);
    if (settingsStore.get().keepTokensInSession) {
      writeSessionToken(role, profile.id, { accessToken: token.accessToken, expiresAt: token.expiresAt, region: target.region, clientId: target.clientId, manual });
    }
    log.info('oauth', `Angemeldet (${role}): ${user.name}`, { org: session.organization?.name });

    if (role === 'caller') {
      const sameUser = previous?.user.id === user.id && previous.region === target.region;
      if (sameUser && phone.isConnected) {
        phone.setAccessToken(token.accessToken);
        log.info('sdk', 'Access Token des WebRTC SDK aktualisiert');
      } else {
        await connectPhone();
      }
    } else {
      agentLink.start(apis, user.id);
    }
  } catch (error) {
    const d = describeError(error);
    const message =
      d.status === 401
        ? 'Token ungültig oder abgelaufen.'
        : d.status === 403
          ? 'Zugriff verweigert – Scopes des OAuth-Clients oder Berechtigungen prüfen.'
          : errorText(error);
    log.error('oauth', `Anmeldung (${role}) fehlgeschlagen: ${message}`);
    writeSessionToken(role, target.profileId, null);
    authStore.set({ [busyKey(role)]: false, [errorKey(role)]: message } as Partial<AuthState>);
  }
}

export async function connectPhone() {
  const session = authStore.get().caller;
  if (!session) return;
  claimInstance();
  uiStore.set({ otherInstanceActive: null });
  try {
    await phone.connect({
      accessToken: session.accessToken,
      region: session.region,
      apis: session.apis,
      userId: session.user.id,
      outputDeviceId: settingsStore.get().outputDeviceId,
      inputDeviceId: settingsStore.get().inputDeviceId
    });
  } catch {
    /* status and error are exposed through phone.store */
  }
}

export async function logout(role: OrgRole) {
  const session = authStore.get()[role];
  if (role === 'caller') {
    if (callActive()) await phone.hangUp();
    await phone.disconnect();
  } else {
    await agentLink.releaseMute().catch(() => undefined);
    agentLink.stop();
  }
  if (session) {
    writeSessionToken(role, session.profileId, null);
    if (!session.manual) {
      await apiCall('DELETE /api/v2/tokens/me', role === 'agent' ? 'agent' : 'http', () => session.apis.tokens.deleteTokensMe()).catch(() => undefined);
    }
    log.info('oauth', `Abgemeldet (${role})`);
  }
  authStore.set({ [role]: null, [errorKey(role)]: null } as Partial<AuthState>);
}

export async function logoutAll() {
  await logout('caller');
  await logout('agent');
}

export async function restoreSessions() {
  const profile = activeProfile();
  if (!settingsStore.get().keepTokensInSession) return;
  for (const role of ['caller', 'agent'] as const) {
    const stored = readSessionToken(role, profile.id);
    if (!stored) continue;
    if (role === 'agent' && !profile.agent.enabled) continue;
    const cfg = role === 'caller' ? profile : profile.agent;
    if (stored.region !== cfg.region) continue;
    authStore.set({ [busyKey(role)]: true } as Partial<AuthState>);
    log.info('oauth', `Gespeicherte Sitzung wird wiederhergestellt (${role})`);
    await completeLogin({ role, profileId: profile.id, region: stored.region, clientId: stored.clientId }, { accessToken: stored.accessToken, expiresAt: stored.expiresAt }, !!stored.manual);
  }
}

settingsStore.subscribe(() => {
  if (!settingsStore.get().keepTokensInSession) clearAllSessionTokens();
});

/* ---------------- Profiles ---------------- */

export type ProfilePatch = Partial<Omit<ConnectionProfile, 'agent' | 'brand' | 'messaging' | 'email'>> & {
  agent?: Partial<ConnectionProfile['agent']>;
  brand?: Partial<ConnectionProfile['brand']>;
  messaging?: Partial<Omit<ConnectionProfile['messaging'], 'channels'>> & { channels?: Partial<Record<ChannelId, Partial<MessagingChannelConfig>>> };
  email?: Partial<ConnectionProfile['email']>;
};

function mergeProfile(p: ConnectionProfile, patch: ProfilePatch): ConnectionProfile {
  const channels = { ...p.messaging.channels };
  for (const [id, c] of Object.entries(patch.messaging?.channels ?? {}) as [ChannelId, Partial<MessagingChannelConfig>][]) channels[id] = { ...channels[id], ...c };
  return {
    ...p,
    ...patch,
    agent: { ...p.agent, ...patch.agent },
    brand: { ...p.brand, ...patch.brand },
    messaging: { ...p.messaging, ...patch.messaging, channels },
    email: { ...p.email, ...patch.email }
  };
}

export function updateProfile(id: string, patch: ProfilePatch) {
  profilesStore.set((list) => list.map((p) => (p.id === id ? mergeProfile(p, patch) : p)));
}

export const updateActiveProfile = (patch: ProfilePatch) => updateProfile(activeProfile().id, patch);

export const updatePersona = (patch: Partial<Persona>) => settingsStore.set((s) => ({ ...s, persona: { ...s.persona, ...patch } }));

export function personaName(persona: Persona = settingsStore.get().persona): string {
  return `${persona.firstName} ${persona.lastName}`.trim() || 'Kunde';
}

export async function selectProfile(id: string) {
  if (id === settingsStore.get().activeProfileId) return;
  if (callActive()) {
    showToast('Während eines Gesprächs kann das Profil nicht gewechselt werden.', 'error');
    return;
  }
  await logoutAll();
  settingsStore.set({ activeProfileId: id });
  await restoreSessions();
}

export async function addProfile(copyFrom?: ConnectionProfile) {
  const base = createProfile(copyFrom ? `${copyFrom.name} (Kopie)` : `Profil ${profilesStore.get().length + 1}`);
  const profile = copyFrom ? { ...(structuredClone(copyFrom) as ConnectionProfile), id: base.id, name: base.name } : base;
  profilesStore.set((list) => [...list, profile]);
  await selectProfile(profile.id);
  return profile;
}

export async function deleteProfile(id: string) {
  const list = profilesStore.get();
  if (list.length <= 1) return;
  if (id === settingsStore.get().activeProfileId) {
    const next = list.find((p) => p.id !== id)!;
    await selectProfile(next.id);
  }
  profilesStore.set((l) => l.filter((p) => p.id !== id));
}

/* ---------------- Favorites & history ---------------- */

export function saveFavorite(favorite: Favorite) {
  favoritesStore.set((list) => (list.some((f) => f.id === favorite.id) ? list.map((f) => (f.id === favorite.id ? favorite : f)) : [...list, favorite]));
}

export const deleteFavorite = (id: string) => favoritesStore.set((list) => list.filter((f) => f.id !== id));

export function moveFavorite(id: string, delta: number) {
  favoritesStore.set((list) => {
    const index = list.findIndex((f) => f.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= list.length) return list;
    const next = [...list];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    return next;
  });
}

export function reorderFavorites(fromIndex: number, toIndex: number) {
  favoritesStore.set((list) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= list.length || toIndex >= list.length) return list;
    const next = [...list];
    const [item] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, item);
    return next;
  });
}

export const sortFavoritesByName = () => favoritesStore.set((list) => [...list].sort((a, b) => a.name.localeCompare(b.name, 'de')));

export function findFavoriteByNumber(number: string): Favorite | undefined {
  const n = normalizeNumber(number);
  if (!n) return undefined;
  return favoritesStore.get().find((f) => normalizeNumber(f.number) === n);
}

export const deleteHistoryEntry = (id: string) => historyStore.set((list) => list.filter((e) => e.id !== id));
export const clearHistory = () => historyStore.set([]);

export function normalizeNumber(input: string): string {
  const trimmed = input.trim();
  if (/^(tel:|sip:)/i.test(trimmed)) return normalizeNumber(trimmed.replace(/^(tel:|sip:)/i, '').split(/[;@?]/)[0]);
  const plus = trimmed.startsWith('+') || trimmed.startsWith('00');
  const digits = trimmed.replace(/^00/, '').replace(/[^\d*#]/g, '');
  return plus && digits ? `+${digits}` : digits;
}

/* ---------------- Calling ---------------- */

export function selectedCallerId(settings = settingsStore.get()): CallerIdOption | undefined {
  return settings.callerIds.find((c) => c.id === settings.selectedCallerId);
}

export const callerIdLabel = (option: CallerIdOption) => option.label.trim() || option.number;

export function addCallerId(number: string, label: string) {
  const normalized = normalizeNumber(number);
  if (!/^\+\d{6,}$/.test(normalized)) {
    showToast('Bitte die Nummer im internationalen Format eingeben, z. B. +49 69 123456.', 'error');
    return false;
  }
  const { callerIds } = settingsStore.get();
  if (callerIds.some((c) => c.number === normalized)) {
    showToast('Diese Nummer ist bereits eingetragen.', 'error');
    return false;
  }
  settingsStore.set({ callerIds: [...callerIds, { id: uid(), number: normalized, label: label.trim() }] });
  return true;
}

export const updateCallerIdLabel = (id: string, label: string) =>
  settingsStore.set((s) => ({ ...s, callerIds: s.callerIds.map((c) => (c.id === id ? { ...c, label } : c)) }));

export function removeCallerId(id: string) {
  settingsStore.set((s) => ({ ...s, callerIds: s.callerIds.filter((c) => c.id !== id), selectedCallerId: s.selectedCallerId === id ? '' : s.selectedCallerId }));
}

export const chooseCallerId = (id: string) => settingsStore.set({ selectedCallerId: id });

export async function startCall(number: string, name?: string) {
  const normalized = normalizeNumber(number);
  if (!normalized) return;
  const settings = settingsStore.get();
  const displayName = name ?? findFavoriteByNumber(normalized)?.name;
  const from = selectedCallerId(settings);
  setRole('customer');
  try {
    await phone.placeCall({
      number: normalized,
      name: displayName,
      callerId: from?.number,
      fromLabel: from && callerIdLabel(from),
      callerIdName: from?.label.trim() || undefined,
      inputDeviceId: settings.inputDeviceId
    });
  } catch (error) {
    showToast((error as Error).message, 'error');
  }
}

phone.onCallEnded = (info: CallEndInfo) => {
  const entry: CallHistoryEntry = {
    id: uid(),
    number: info.call.number,
    name: info.call.name,
    startedAt: info.call.startedAt,
    durationSec: info.durationSec,
    outcome: info.outcome,
    profileName: activeProfile().name,
    reason: info.call.error
  };
  historyStore.set((list) => [entry, ...list].slice(0, MAX_HISTORY));
  if (info.call.error) showToast(info.call.error, 'error');
  void agentLink.releaseMute().catch(() => undefined);
  setRole('customer');
};

phone.onCallConnected = () => applyRole();

/* ---------------- Customer / Agent mode ---------------- */

export type DemoRole = 'customer' | 'agent';

export const roleStore = new Store<{ role: DemoRole; windowFocused: boolean }>({
  role: 'customer',
  windowFocused: typeof document !== 'undefined' ? document.hasFocus() : true
});

export function setRole(role: DemoRole) {
  if (roleStore.get().role !== role) log.info('app', role === 'customer' ? 'Customer Mode aktiv' : 'Agent Mode aktiv');
  roleStore.set({ role });
  applyRole();
}

export function applyRole() {
  const { role } = roleStore.get();
  const customer = role === 'customer';
  audioEngine.setRoleMicEnabled(customer);
  phone.setOutputMuted(!customer);
  // Only touch the agent microphone while this app runs a demo call.
  if (agentLink.store.get().active && callActive()) void agentLink.setMicMuted(customer);
}

agentLink.onCallDetected = () => applyRole();

let blurTimer: number | null = null;

export function initFocusTracking() {
  window.addEventListener('focus', () => {
    if (blurTimer !== null) window.clearTimeout(blurTimer);
    blurTimer = null;
    roleStore.set({ windowFocused: true });
    if (settingsStore.get().autoRoleSwitch) setRole('customer');
  });
  window.addEventListener('blur', () => {
    roleStore.set({ windowFocused: false });
    if (!settingsStore.get().autoRoleSwitch) return;
    if (blurTimer !== null) window.clearTimeout(blurTimer);
    blurTimer = window.setTimeout(() => {
      blurTimer = null;
      if (!document.hasFocus()) setRole('agent');
    }, 200);
  });
}

/* ---------------- Token expiry ---------------- */

export function initExpiryWatch() {
  window.setInterval(() => {
    const auth = authStore.get();
    for (const role of ['caller', 'agent'] as const) {
      const session = auth[role];
      if (session?.expiresAt && session.expiresAt < Date.now()) {
        log.warn('oauth', `Access Token abgelaufen (${role})`);
        authStore.set({ [errorKey(role)]: 'Sitzung abgelaufen – bitte erneut anmelden.' } as Partial<AuthState>);
        session.expiresAt = undefined;
      }
    }
  }, 30_000);
}

/* ---------------- Single instance per browser ---------------- */

const instanceId = uid();
const instanceChannel = 'BroadcastChannel' in window ? new BroadcastChannel('gdc-instance') : null;

function claimInstance() {
  instanceChannel?.postMessage({ type: 'claim', from: instanceId });
}

if (instanceChannel) {
  instanceChannel.onmessage = (event: MessageEvent<{ type: string; from: string; to?: string }>) => {
    const msg = event.data;
    if (!msg || msg.from === instanceId) return;
    if (msg.type === 'claim') {
      if (callActive()) {
        instanceChannel.postMessage({ type: 'busy', from: instanceId, to: msg.from });
        return;
      }
      if (phone.store.get().status !== 'offline') {
        log.info('app', 'Telefon wurde in einem anderen Fenster übernommen');
        void phone.disconnect();
        uiStore.set({ otherInstanceActive: 'Das Telefon wird in einem anderen Fenster oder Tab verwendet.' });
      }
    } else if (msg.type === 'busy' && msg.to === instanceId) {
      log.warn('app', 'In einem anderen Fenster läuft ein Gespräch – dieses Fenster bleibt offline');
      void phone.disconnect();
      uiStore.set({ otherInstanceActive: 'In einem anderen Fenster läuft gerade ein Gespräch.' });
    }
  };
}

export function openCompactWindow() {
  const width = 390;
  const height = 844;
  const left = Math.max(0, window.screenX + window.outerWidth - width - 40);
  const top = Math.max(0, window.screenY + 40);
  const win = window.open(`${window.location.origin}/?window=compact`, 'gdc-phone-window', `popup=yes,width=${width},height=${height},left=${left},top=${top}`);
  if (!win) showToast('Pop-up wurde blockiert. Bitte Pop-ups für diese Seite erlauben.', 'error');
}

export const isCompactWindow = new URLSearchParams(window.location.search).get('window') === 'compact';

export async function resetAllLocalData() {
  await logoutAll();
  clearAllSessionTokens();
  ['gdc.settings.v1', 'gdc.profiles.v1', 'gdc.favorites.v1', 'gdc.history.v1'].forEach((k) => localStorage.removeItem(k));
  removeKeysWithPrefix('gdc.chat.');
  removeKeysWithPrefix('gdc.mail.');
  const { clearLibrary } = await import('./audioLibrary');
  await clearLibrary().catch(() => undefined);
  window.location.replace('/');
}
