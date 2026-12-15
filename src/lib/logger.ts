export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogSource = 'app' | 'oauth' | 'http' | 'sdk' | 'webrtc' | 'agent' | 'audio' | 'messaging' | 'email';

export interface LogEntry {
  id: number;
  ts: number;
  level: LogLevel;
  source: LogSource;
  message: string;
  details?: string;
}

const MAX_ENTRIES = 600;
const MAX_DETAIL_LENGTH = 1500;

const SENSITIVE_KEYS =
  /^(access_?token|accessToken|refresh_?token|id_?token|token|jwt|authorization|code|code_?verifier|codeVerifier|code_?challenge|client_?secret|clientSecret|password|secret|cookie|set-cookie|sdp|state)$/i;

/**
 * Removes secrets from free text: bearer tokens, JWTs, OAuth query parameters and
 * long opaque strings. Phone numbers are masked except for their last three digits.
 */
export function redactText(input: string): string {
  return input
    .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, '$1[REDACTED]')
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, '[REDACTED_JWT]')
    .replace(/([?&#](?:access_token|code|code_verifier|code_challenge|state|id_token|refresh_token)=)[^&#\s"']+/gi, '$1[REDACTED]')
    .replace(/("(?:access_?token|accessToken|refresh_?token|token|jwt|code_?verifier|client_?secret)"\s*:\s*")[^"]+"/gi, '$1[REDACTED]"')
    .replace(/\b[A-Za-z0-9_-]{60,}\b/g, '[REDACTED]')
    .replace(/(\+?\d[\d\s\-()/]{5,}\d)(\d{3})\b/g, (_m, _head: string, tail: string) => `***${tail}`);
}

function redactValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'function') return '[function]';
  if (value instanceof Error) {
    return { name: value.name, message: redactText(value.message) };
  }
  if (typeof MediaStream !== 'undefined' && value instanceof MediaStream) return '[MediaStream]';
  if (typeof MediaStreamTrack !== 'undefined' && value instanceof MediaStreamTrack) return `[MediaStreamTrack ${value.kind}]`;
  if (typeof HTMLElement !== 'undefined' && value instanceof HTMLElement) return `[${value.tagName}]`;
  if (typeof value !== 'object') return String(value);
  if (seen.has(value as object)) return '[circular]';
  seen.add(value as object);
  if (depth > 4) return '[…]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redactValue(v, depth + 1, seen));
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value as Record<string, unknown>).slice(0, 40)) {
    if (key.startsWith('_')) continue;
    out[key] = SENSITIVE_KEYS.test(key) ? '[REDACTED]' : redactValue(v, depth + 1, seen);
  }
  return out;
}

export function redact(value: unknown): unknown {
  return redactValue(value, 0, new WeakSet());
}

function stringifyDetails(details: unknown): string | undefined {
  if (details === undefined) return undefined;
  try {
    const text = typeof details === 'string' ? redactText(details) : JSON.stringify(redact(details));
    if (!text || text === '{}' || text === 'null') return undefined;
    return text.length > MAX_DETAIL_LENGTH ? `${text.slice(0, MAX_DETAIL_LENGTH)}…` : text;
  } catch {
    return '[nicht serialisierbar]';
  }
}

type Listener = () => void;

class DiagnosticsLog {
  private entries: LogEntry[] = [];
  private listeners = new Set<Listener>();
  private nextId = 1;

  add(level: LogLevel, source: LogSource, message: string, details?: unknown) {
    const entry: LogEntry = {
      id: this.nextId++,
      ts: Date.now(),
      level,
      source,
      message: redactText(String(message)),
      details: stringifyDetails(details)
    };
    this.entries = [...this.entries.slice(-(MAX_ENTRIES - 1)), entry];
    if (import.meta.env.DEV) {
      const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.debug;
      fn(`[${source}] ${entry.message}`, entry.details ?? '');
    }
    this.listeners.forEach((l) => l());
  }

  debug = (source: LogSource, message: string, details?: unknown) => this.add('debug', source, message, details);
  info = (source: LogSource, message: string, details?: unknown) => this.add('info', source, message, details);
  warn = (source: LogSource, message: string, details?: unknown) => this.add('warn', source, message, details);
  error = (source: LogSource, message: string, details?: unknown) => this.add('error', source, message, details);

  getEntries = () => this.entries;

  clear() {
    this.entries = [];
    this.listeners.forEach((l) => l());
  }

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  exportText(): string {
    return this.entries
      .map((e) => `${new Date(e.ts).toISOString()} ${e.level.toUpperCase().padEnd(5)} [${e.source}] ${e.message}${e.details ? ` ${e.details}` : ''}`)
      .join('\n');
  }
}

export const log = new DiagnosticsLog();

/**
 * Logger handed to the WebRTC SDK (ILogger interface of genesys-cloud-client-logger).
 * Combined with `optOutOfTelemetry: true` SDK logs stay local and are only kept in memory.
 */
export const sdkLogger = {
  log: (message: string | Error, details?: unknown) => log.debug('sdk', String(message instanceof Error ? message.message : message), details),
  debug: (message: string | Error, details?: unknown) => log.debug('sdk', String(message instanceof Error ? message.message : message), details),
  info: (message: string | Error, details?: unknown) => log.info('sdk', String(message instanceof Error ? message.message : message), details),
  warn: (message: string | Error, details?: unknown) => log.warn('sdk', String(message instanceof Error ? message.message : message), details),
  error: (message: string | Error, details?: unknown) => log.error('sdk', String(message instanceof Error ? message.message : message), details)
};

export interface DescribedError {
  message: string;
  status?: number;
  code?: string;
}

/** Normalises errors of the Platform SDK (axios based), the WebRTC SDK and the browser. */
export function describeError(error: unknown): DescribedError {
  if (!error) return { message: 'Unbekannter Fehler' };
  if (typeof error === 'string') return { message: redactText(error) };
  const e = error as Record<string, unknown> & {
    status?: number;
    body?: { message?: string; code?: string };
    response?: { status?: number; data?: { message?: string; code?: string; error_description?: string } };
    details?: { error?: unknown };
    type?: string;
    message?: string;
    name?: string;
  };
  const status = e.status ?? e.response?.status;
  const body = e.body ?? e.response?.data;
  const bodyMessage = body && typeof body === 'object' ? (body.message ?? (body as { error_description?: string }).error_description) : undefined;
  const code = body && typeof body === 'object' ? body.code : undefined;
  let message = bodyMessage || e.message || e.name || 'Unbekannter Fehler';
  if (e.type && typeof e.type === 'string' && !bodyMessage) message = `${e.type}: ${message}`;
  return { message: redactText(String(message)), status: typeof status === 'number' ? status : undefined, code };
}

export function errorText(error: unknown): string {
  const d = describeError(error);
  return d.status ? `HTTP ${d.status}${d.code ? ` (${d.code})` : ''}: ${d.message}` : d.message;
}
