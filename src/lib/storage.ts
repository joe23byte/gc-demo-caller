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

export interface ConnectionProfile {
  id: string;
  name: string;
  region: string;
  clientId: string;
  organizationId: string;
  /** Caller ID overrides passed to POST /api/v2/conversations/calls; none selected = org default. */
  callerIds: CallerIdOption[];
  selectedCallerId: string;
  callerIdName: string;
  agent: AgentOrgConfig;
}

export type ThemePreference = 'system' | 'light' | 'dark';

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
  /** Shown as "Telefon von …" at the top; purely cosmetic for the demo. */
  personaName: string;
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

export function createProfile(name = 'Demo-Profil'): ConnectionProfile {
  return {
    id: uid(),
    name,
    region: DEFAULT_REGION,
    clientId: '',
    organizationId: '',
    callerIds: [],
    selectedCallerId: '',
    callerIdName: '',
    agent: { enabled: false, region: DEFAULT_REGION, clientId: '', organizationId: '' }
  };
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
  personaName: ''
};

type StoredProfile = ConnectionProfile & { callerIdNumber?: string };

function migrateProfile(stored: StoredProfile): ConnectionProfile {
  const { callerIdNumber, ...p } = stored;
  const profile: ConnectionProfile = { ...createProfile(), ...p, agent: { ...createProfile().agent, ...p.agent } };
  if (!Array.isArray(profile.callerIds)) profile.callerIds = [];
  if (callerIdNumber?.trim() && profile.callerIds.length === 0) {
    const option = { id: uid(), number: callerIdNumber.trim(), label: '' };
    profile.callerIds = [option];
    profile.selectedCallerId = option.id;
  }
  if (!profile.callerIds.some((c) => c.id === profile.selectedCallerId)) profile.selectedCallerId = '';
  return profile;
}

export function loadProfiles(): ConnectionProfile[] {
  const profiles = read<StoredProfile[]>(KEYS.profiles, []);
  if (!Array.isArray(profiles) || profiles.length === 0) return [createProfile()];
  return profiles.map(migrateProfile);
}

export const saveProfiles = (profiles: ConnectionProfile[]) => write(KEYS.profiles, profiles);

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...read<Partial<AppSettings>>(KEYS.settings, {}) };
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
