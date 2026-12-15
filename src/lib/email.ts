import { Store } from './store';
import { log, errorText } from './logger';
import { mailKey, readJson, writeJson, uid, type MailAccount } from './storage';
import { activeProfile, settingsStore, personaName } from './controller';

/**
 * The simulated customer's real mailbox. The browser cannot speak SMTP/IMAP, so sending and fetching go
 * through the app's own server function (`/api/mail`), which receives the account settings with every
 * request and keeps nothing. Mails are sent to an address of an inbound email route in Genesys Cloud;
 * agent replies arrive as ordinary mails in the inbox (or the junk folder).
 */

export interface MailItem {
  id: string;
  box: 'inbox' | 'sent';
  /** `folder|uidValidity|uid` of the message on the IMAP server. */
  remoteKey?: string;
  junk?: boolean;
  messageId?: string;
  inReplyTo?: string;
  references?: string[];
  fromName: string;
  fromAddress: string;
  toName: string;
  toAddress: string;
  subject: string;
  text: string;
  time: number;
  read: boolean;
  status?: 'sending' | 'sent' | 'failed';
  error?: string;
}

interface RemoteMail {
  key: string;
  folder: 'inbox' | 'junk';
  messageId: string;
  inReplyTo: string;
  references: string[];
  fromName: string;
  fromAddress: string;
  toName: string;
  toAddress: string;
  subject: string;
  text: string;
  time: number;
  seen: boolean;
}

interface PersistedMail {
  items: MailItem[];
  /** Remote keys deleted on this device, so the next fetch does not bring them back. */
  deleted: string[];
}

export interface MailState {
  items: MailItem[];
  syncing: boolean;
  lastSync: number | null;
  syncError: string | null;
}

export interface MailTestResult {
  smtp: string | null;
  imap: string | null;
  inboxCount: number;
}

export interface DiscoveredServers {
  source: 'ispdb' | 'domain' | 'mx' | 'guess';
  username: string;
  imapHost: string;
  imapPort: number;
  imapSecurity: MailAccount['imapSecurity'];
  smtpHost: string;
  smtpPort: number;
  smtpSecurity: MailAccount['smtpSecurity'];
}

const FAST_MS = 15_000;
const SLOW_MS = 60_000;
const FAST_AFTER_SEND_MS = 30 * 60_000;
const MAX_ITEMS = 150;

export const mailAccount = () => settingsStore.get().mailAccount;

export const mailFromAddress = () => mailAccount().address.trim() || settingsStore.get().persona.email.trim() || 'kunde@example.com';

export function mailRecipient() {
  const profile = activeProfile();
  return { address: profile.email.toAddress.trim(), name: profile.email.toName.trim() || profile.brand.name };
}

/** What is missing in the mailbox settings; null when the account is complete. */
export function accountBlocker(account: MailAccount = mailAccount()): string | null {
  if (!account.address.trim() || !account.password) return 'In den Einstellungen unter Mail das Postfach des Kunden (Adresse und Passwort) eintragen.';
  if (!account.imapHost.trim() || !account.smtpHost.trim()) return 'In den Einstellungen unter Mail die Server eintragen – „Server ermitteln“ füllt sie automatisch aus.';
  return null;
}

/** Why mails cannot be sent right now; null when ready. */
export function mailBlocker(): string | null {
  if (!activeProfile().email.enabled) return 'Mail ist in den Einstellungen deaktiviert.';
  const missing = accountBlocker();
  if (missing) return missing;
  if (!mailRecipient().address) return 'In den Einstellungen unter Mail die Empfängeradresse (Adresse der Genesys-E-Mail-Route) eintragen.';
  return null;
}

const accountPayload = (a: MailAccount): MailAccount => ({
  ...a,
  address: a.address.trim(),
  username: a.username.trim() || a.address.trim(),
  imapHost: a.imapHost.trim(),
  smtpHost: a.smtpHost.trim()
});

export async function mailApi<T>(body: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await fetch('/api/mail', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('Mail-Dienst der App nicht erreichbar.');
  }
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    /* non-JSON error page */
  }
  if (!response.ok) throw new Error((data as { error?: string } | null)?.error || `Mail-Dienst antwortet mit HTTP ${response.status}.`);
  return data as T;
}

export const testMailAccount = (account: MailAccount) => mailApi<MailTestResult>({ action: 'test', account: accountPayload(account) });

export const discoverMailServers = (address: string) => mailApi<DiscoveredServers>({ action: 'discover', address: address.trim() });

const byTime = (a: MailItem, b: MailItem) => b.time - a.time;

class MailBox {
  readonly store = new Store<MailState>({ items: [], syncing: false, lastSync: null, syncError: null });
  private address = '';
  private deleted: string[] = [];
  private timer: number | null = null;
  private inflight = false;
  /** False until the first fetch for this account, so existing mails do not trigger banners. */
  private primed = false;
  private fastUntil = 0;
  private active = false;
  onIncoming: ((item: MailItem) => void) | null = null;

  /** Called whenever settings change; switches the local cache when the account address changes. */
  load(address: string) {
    const key = address.trim().toLowerCase();
    if (key !== this.address) {
      this.address = key;
      const stored = key ? readJson<PersistedMail | null>(mailKey(key), null) : null;
      const items = Array.isArray(stored?.items) ? stored.items.map((m) => (m.status === 'sending' ? { ...m, status: 'failed' as const, error: 'Nicht gesendet' } : m)) : [];
      this.deleted = Array.isArray(stored?.deleted) ? stored.deleted : [];
      this.primed = items.some((m) => m.remoteKey);
      this.store.set({ items, syncing: false, lastSync: null, syncError: null });
      this.schedule(1500);
    } else if (this.timer === null && !this.inflight) {
      this.schedule(1500);
    }
  }

  /** The mail app is in the foreground: fetch now and then more often. */
  setActive(active: boolean) {
    this.active = active;
    if (active) void this.poll();
  }

  refresh() {
    void this.poll();
  }

  private persist() {
    if (!this.address) return;
    writeJson(mailKey(this.address), { items: this.store.get().items.slice(0, MAX_ITEMS), deleted: this.deleted } satisfies PersistedMail);
  }

  private setItems(update: (items: MailItem[]) => MailItem[]) {
    this.store.set((s) => ({ ...s, items: update(s.items).sort(byTime).slice(0, MAX_ITEMS) }));
    this.persist();
  }

  private schedule(delay?: number) {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    if (!activeProfile().email.enabled || accountBlocker()) return;
    const interval = delay ?? (this.active || Date.now() < this.fastUntil ? FAST_MS : SLOW_MS);
    this.timer = window.setTimeout(() => {
      this.timer = null;
      void this.poll();
    }, interval);
  }

  private async poll() {
    if (this.inflight) return;
    if (!activeProfile().email.enabled || accountBlocker()) {
      this.schedule();
      return;
    }
    this.inflight = true;
    const address = this.address;
    this.store.set((s) => ({ ...s, syncing: true }));
    const known = new Set([...this.store.get().items.flatMap((m) => (m.remoteKey ? [m.remoteKey] : [])), ...this.deleted]);
    try {
      const { messages, present } = await mailApi<{ messages: RemoteMail[]; present: string[] }>({ action: 'inbox', account: accountPayload(mailAccount()), known: [...known] });
      if (address !== this.address) return;
      const fresh: MailItem[] = messages
        .filter((m) => !known.has(m.key))
        .map((m) => ({
          id: uid(),
          box: 'inbox',
          remoteKey: m.key,
          junk: m.folder === 'junk',
          messageId: m.messageId,
          inReplyTo: m.inReplyTo,
          references: m.references,
          fromName: m.fromName,
          fromAddress: m.fromAddress,
          toName: m.toName,
          toAddress: m.toAddress,
          subject: m.subject || '(Kein Betreff)',
          text: m.text,
          time: m.time,
          read: m.seen
        }));
      this.deleted = this.deleted.filter((k) => present.includes(k));
      if (fresh.length) {
        this.setItems((items) => [...fresh, ...items]);
        log.info('email', `${fresh.length} neue E-Mail(s) abgerufen`);
      } else {
        this.persist();
      }
      if (this.primed) fresh.filter((m) => !m.read).forEach((m) => this.onIncoming?.(m));
      this.primed = true;
      this.store.set((s) => ({ ...s, lastSync: Date.now(), syncError: null }));
    } catch (error) {
      if (address !== this.address) return;
      const message = errorText(error);
      log.warn('email', `Abruf fehlgeschlagen: ${message}`);
      this.store.set((s) => ({ ...s, syncError: message }));
    } finally {
      this.inflight = false;
      this.store.set((s) => ({ ...s, syncing: false }));
      this.schedule();
    }
  }

  async send(subject: string, text: string, replyTo?: MailItem): Promise<void> {
    const blocker = mailBlocker();
    if (blocker) throw new Error(blocker);
    const persona = settingsStore.get().persona;
    const to = mailRecipient();
    const references = replyTo ? [...(replyTo.references ?? []), ...(replyTo.messageId ? [replyTo.messageId] : [])] : [];
    const item: MailItem = {
      id: uid(),
      box: 'sent',
      inReplyTo: replyTo?.messageId,
      references,
      fromName: personaName(persona),
      fromAddress: mailFromAddress(),
      toName: to.name,
      toAddress: to.address,
      subject: subject.trim() || '(Kein Betreff)',
      text,
      time: Date.now(),
      read: true,
      status: 'sending'
    };
    this.setItems((items) => [item, ...items]);
    try {
      const { messageId } = await mailApi<{ messageId: string }>({
        action: 'send',
        account: accountPayload(mailAccount()),
        fromName: item.fromName,
        to: item.toAddress,
        toName: item.toName,
        subject: item.subject,
        text,
        inReplyTo: item.inReplyTo,
        references
      });
      log.info('email', 'E-Mail per SMTP gesendet', { to: item.toAddress });
      this.setItems((items) => items.map((m) => (m.id === item.id ? { ...m, status: 'sent', messageId } : m)));
      this.fastUntil = Date.now() + FAST_AFTER_SEND_MS;
      this.schedule(8000);
    } catch (error) {
      const message = errorText(error);
      this.setItems((items) => items.map((m) => (m.id === item.id ? { ...m, status: 'failed', error: message } : m)));
      throw new Error(message);
    }
  }

  markRead(id: string) {
    this.setItems((items) => items.map((m) => (m.id === id ? { ...m, read: true } : m)));
  }

  remove(id: string) {
    const item = this.store.get().items.find((m) => m.id === id);
    if (item?.remoteKey) this.deleted.push(item.remoteKey);
    this.setItems((items) => items.filter((m) => m.id !== id));
  }

  /** Drops the local copy; the next fetch loads the server mailbox again. */
  reset() {
    this.deleted = [];
    this.primed = false;
    this.store.set((s) => ({ ...s, items: [], syncError: null }));
    this.persist();
    void this.poll();
  }
}

export const mailbox = new MailBox();
