import { DEFAULT_REGION } from './regions';

/** All values in this module are non-sensitive and stored in localStorage. Tokens never end up here. */

export interface AgentOrgConfig {
  enabled: boolean;
  region: string;
  clientId: string;
  organizationId: string;
}

export interface CallerIdOption {
  id: string;
  number: string;
  label: string;
}

export type ChannelId = 'whatsapp' | 'instagram' | 'messenger' | 'app';

export const CHANNEL_IDS: ChannelId[] = ['whatsapp', 'instagram', 'messenger', 'app'];

export interface MessagingChannelConfig {
  /** Shown on the home screen. */
  enabled: boolean;
  /** Own Messenger deployment for this channel; empty = shared deployment of the profile. */
  deploymentId: string;
}

/** Simulated social/app channels, all carried over the Web Messaging Guest API of the demo organization. */
export interface MessagingConfig {
  region: string;
  deploymentId: string;
  /** Sends a Presence/Join event when a chat is opened, so a bot can greet first. */
  autoStart: boolean;
  channels: Record<ChannelId, MessagingChannelConfig>;
}

/** Where the customer writes to: an address of an inbound email route in Genesys Cloud. */
export interface EmailConfig {
  enabled: boolean;
  toAddress: string;
  toName: string;
}

export type MailSecurity = 'ssl' | 'starttls';

/** The simulated customer's real mailbox, used via SMTP/IMAP through the app's own server function. */
export interface MailAccount {
  address: string;
  /** Login name; empty = address. */
  username: string;
  password: string;
  imapHost: string;
  imapPort: number;
  imapSecurity: MailSecurity;
  smtpHost: string;
  smtpPort: number;
  smtpSecurity: MailSecurity;
}

/** Branding of the simulated customer app and of the business accounts in WhatsApp, Instagram and Messenger. */
export interface BrandConfig {
  name: string;
  appName: string;
  tagline: string;
  color: string;
  /** Data URL of an uploaded logo; empty = glyph. */
  logo: string;
  /** Emoji or up to three characters shown when no logo is set. */
  glyph: string;
  handle: string;
  servicePhone: string;
}

export interface ConnectionProfile {
  id: string;
  name: string;
  region: string;
  clientId: string;
  organizationId: string;
  agent: AgentOrgConfig;
  brand: BrandConfig;
  messaging: MessagingConfig;
  email: EmailConfig;
}

/** The simulated customer who uses the phone. */
export interface Persona {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  customerId: string;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export const WALLPAPERS = ['aurora', 'sunset', 'ocean', 'graphite'] as const;
export type Wallpaper = (typeof WALLPAPERS)[number];

export interface AppSettings {
  activeProfileId: string;
  theme: ThemePreference;
  autoRoleSwitch: boolean;
  /** Keep access tokens in sessionStorage so a page reload in the same tab keeps the login. */
  keepTokensInSession: boolean;
  inputDeviceId: string;
  outputDeviceId: string;
  showDiagnostics: boolean;
  injectionVolume: number;
  injectionMixMic: boolean;
  injectionMonitor: boolean;
  dtmfTones: boolean;
  /** Caller ID overrides passed to POST /api/v2/conversations/calls; none selected = org default. */
  callerIds: CallerIdOption[];
  selectedCallerId: string;
  persona: Persona;
  wallpaper: Wallpaper;
  notifications: boolean;
  funApps: boolean;
  mailAccount: MailAccount;
}

export interface Favorite {
  id: string;
  name: string;
  number: string;
  description: string;
  /** Emoji or up to two characters; initials are used when empty. */
  icon: string;
  color: string;
}

export type CallOutcome = 'completed' | 'failed' | 'cancelled';

export interface CallHistoryEntry {
  id: string;
  number: string;
  name?: string;
  startedAt: number;
  durationSec: number;
  outcome: CallOutcome;
  profileName?: string;
  reason?: string;
}

const KEYS = {
  settings: 'gdc.settings.v1',
  profiles: 'gdc.profiles.v1',
  favorites: 'gdc.favorites.v1',
  history: 'gdc.history.v1'
} as const;

export const MAX_HISTORY = 100;

export const AVATAR_COLORS = ['#0A84FF', '#30B0C7', '#34C759', '#FF9F0A', '#FF375F', '#BF5AF2', '#5E5CE6', '#8E8E93'];

export function uid(): string {
  return crypto.randomUUID();
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or disabled – the app keeps working with in-memory state */
  }
}

export const DEFAULT_BRAND: BrandConfig = {
  name: 'Meine Krankenkasse',
  appName: 'Service',
  tagline: 'Wir sind für Sie da',
  color: '#0A84FF',
  logo: '',
  glyph: '',
  handle: '',
  servicePhone: ''
};

const defaultChannels = (): Record<ChannelId, MessagingChannelConfig> => ({
  whatsapp: { enabled: true, deploymentId: '' },
  instagram: { enabled: true, deploymentId: '' },
  messenger: { enabled: true, deploymentId: '' },
  app: { enabled: true, deploymentId: '' }
});

export function createProfile(name = 'Demo-Profil'): ConnectionProfile {
  return {
    id: uid(),
    name,
    region: DEFAULT_REGION,
    clientId: '',
    organizationId: '',
    agent: { enabled: false, region: DEFAULT_REGION, clientId: '', organizationId: '' },
    brand: { ...DEFAULT_BRAND },
    messaging: { region: DEFAULT_REGION, deploymentId: '', autoStart: false, channels: defaultChannels() },
    email: { enabled: true, toAddress: '', toName: '' }
  };
}

/** Fills fields that profiles of older versions do not have yet. */
function completeProfile(p: Partial<ConnectionProfile>): ConnectionProfile {
  const base = createProfile();
  const channels = defaultChannels();
  for (const id of CHANNEL_IDS) channels[id] = { ...channels[id], ...p.messaging?.channels?.[id] };
  return {
    ...base,
    ...p,
    agent: { ...base.agent, ...p.agent },
    brand: { ...base.brand, ...p.brand },
    messaging: { ...base.messaging, ...p.messaging, channels },
    email: { enabled: p.email?.enabled ?? base.email.enabled, toAddress: p.email?.toAddress ?? '', toName: p.email?.toName ?? '' }
  } as ConnectionProfile;
}

export const DEFAULT_SETTINGS: AppSettings = {
  activeProfileId: '',
  theme: 'system',
  autoRoleSwitch: false,
  keepTokensInSession: true,
  inputDeviceId: '',
  outputDeviceId: '',
  showDiagnostics: false,
  injectionVolume: 0.8,
  injectionMixMic: true,
  injectionMonitor: true,
  dtmfTones: true,
  callerIds: [],
  selectedCallerId: '',
  persona: { firstName: 'Toni', lastName: 'Bauer', phone: '', email: 'toni.bauer@example.com', customerId: '' },
  wallpaper: 'aurora',
  notifications: true,
  funApps: true,
  mailAccount: { address: '', username: '', password: '', imapHost: '', imapPort: 993, imapSecurity: 'ssl', smtpHost: '', smtpPort: 465, smtpSecurity: 'ssl' }
};

/** Fields that older versions stored per profile. */
type LegacyProfileFields = { callerIdNumber?: string; callerIdName?: string; callerIds?: CallerIdOption[]; selectedCallerId?: string };

export function loadProfiles(): ConnectionProfile[] {
  const profiles = read<(ConnectionProfile & LegacyProfileFields)[]>(KEYS.profiles, []);
  if (!Array.isArray(profiles) || profiles.length === 0) return [createProfile()];
  return profiles.map(({ callerIdNumber: _n, callerIdName: _m, callerIds: _c, selectedCallerId: _s, ...p }) => completeProfile(p));
}

export const saveProfiles = (profiles: ConnectionProfile[]) => write(KEYS.profiles, profiles);

/** Collects caller IDs that older versions kept per profile into the global list. */
function migrateCallerIds(activeProfileId: string): Pick<AppSettings, 'callerIds' | 'selectedCallerId'> {
  const profiles = read<(Partial<ConnectionProfile> & LegacyProfileFields)[]>(KEYS.profiles, []);
  const callerIds: CallerIdOption[] = [];
  let selectedNumber = '';
  for (const p of Array.isArray(profiles) ? profiles : []) {
    const legacy = p.callerIdNumber?.trim() ? [{ id: '', number: p.callerIdNumber.trim(), label: p.callerIdName?.trim() ?? '' }] : [];
    for (const o of [...(Array.isArray(p.callerIds) ? p.callerIds : []), ...legacy]) {
      const existing = callerIds.find((c) => c.number === o.number);
      if (!existing) callerIds.push({ id: uid(), number: o.number, label: o.label ?? '' });
      else if (!existing.label.trim() && o.label?.trim()) existing.label = o.label;
    }
    if (p.id === activeProfileId) {
      selectedNumber = p.callerIds?.find((c) => c.id === p.selectedCallerId)?.number ?? p.callerIdNumber?.trim() ?? '';
    }
  }
  return { callerIds, selectedCallerId: callerIds.find((c) => c.number === selectedNumber)?.id ?? '' };
}

export function loadSettings(): AppSettings {
  const { personaName: _p, ...stored } = read<Partial<AppSettings> & { personaName?: string }>(KEYS.settings, {});
  const settings: AppSettings = { ...DEFAULT_SETTINGS, ...stored, persona: { ...DEFAULT_SETTINGS.persona, ...stored.persona }, mailAccount: { ...DEFAULT_SETTINGS.mailAccount, ...stored.mailAccount } };
  if (!WALLPAPERS.includes(settings.wallpaper)) settings.wallpaper = DEFAULT_SETTINGS.wallpaper;
  if (!Array.isArray(stored.callerIds)) Object.assign(settings, migrateCallerIds(settings.activeProfileId));
  if (!settings.callerIds.some((c) => c.id === settings.selectedCallerId)) settings.selectedCallerId = '';
  return settings;
}

export const saveSettings = (settings: AppSettings) => write(KEYS.settings, settings);

export function loadFavorites(): Favorite[] {
  const list = read<Favorite[]>(KEYS.favorites, []);
  return Array.isArray(list) ? list : [];
}

export const saveFavorites = (favorites: Favorite[]) => write(KEYS.favorites, favorites);

export function loadHistory(): CallHistoryEntry[] {
  const list = read<CallHistoryEntry[]>(KEYS.history, []);
  return Array.isArray(list) ? list : [];
}

export const saveHistory = (history: CallHistoryEntry[]) => write(KEYS.history, history.slice(0, MAX_HISTORY));

/* ---------- Chats and mails of the simulated apps (local demo transcripts, no secrets) ---------- */

export const chatKey = (profileId: string, channel: ChannelId) => `gdc.chat.v1.${profileId}.${channel}`;
export const mailKey = (address: string) => `gdc.mail.v2.${address.toLowerCase()}`;
export { read as readJson, write as writeJson };

export function removeKeysWithPrefix(prefix: string) {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

/* ---------- Access tokens: memory first, optionally sessionStorage (per tab, cleared on tab close) ---------- */

export interface StoredToken {
  accessToken: string;
  expiresAt?: number;
  region: string;
  clientId: string;
  manual?: boolean;
}

const tokenKey = (role: 'caller' | 'agent', profileId: string) => `gdc.token.${role}.${profileId}`;

export function readSessionToken(role: 'caller' | 'agent', profileId: string): StoredToken | null {
  try {
    const raw = sessionStorage.getItem(tokenKey(role, profileId));
    if (!raw) return null;
    const token = JSON.parse(raw) as StoredToken;
    if (token.expiresAt && token.expiresAt < Date.now() + 60_000) {
      sessionStorage.removeItem(tokenKey(role, profileId));
      return null;
    }
    return token;
  } catch {
    return null;
  }
}

export function writeSessionToken(role: 'caller' | 'agent', profileId: string, token: StoredToken | null) {
  try {
    if (token) sessionStorage.setItem(tokenKey(role, profileId), JSON.stringify(token));
    else sessionStorage.removeItem(tokenKey(role, profileId));
  } catch {
    /* ignore */
  }
}

export function clearAllSessionTokens() {
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith('gdc.token.'))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
