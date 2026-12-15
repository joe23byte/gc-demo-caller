import { Store } from './store';
import { log, errorText, describeError } from './logger';
import { apiCall } from './platform';
import { mailKey, readJson, writeJson, uid } from './storage';
import { authStore, activeProfile, settingsStore, personaName } from './controller';

/**
 * Simulated customer mailbox. Sending creates an inbound third-party email interaction in the agent
 * organization (POST /api/v2/conversations/emails, direction INBOUND), which is routed to a queue or an
 * inbound email flow. Agent replies are not delivered by SMTP for third-party providers; the mailbox
 * picks them up from GET /api/v2/conversations/emails/{id}/messages.
 */

export interface MailItem {
  id: string;
  box: 'inbox' | 'sent';
  conversationId?: string;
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

interface Watch {
  conversationId: string;
  until: number;
  known: string[];
}

interface PersistedMail {
  items: MailItem[];
  watches: Watch[];
}

export interface MailState {
  items: MailItem[];
  waiting: number;
}

const POLL_MS = 6000;
const WATCH_MS = 4 * 3600_000;
const MAX_ITEMS = 100;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function htmlToText(html: string): string {
  const prepared = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n');
  const text = new DOMParser().parseFromString(prepared, 'text/html').body.textContent ?? '';
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

export const mailFromAddress = () => settingsStore.get().persona.email.trim() || 'kunde@example.com';

export function mailRecipient() {
  const profile = activeProfile();
  return { address: profile.email.toAddress.trim() || 'service@example.com', name: profile.email.toName.trim() || profile.brand.name };
}

/** Why mails cannot be sent right now; null when ready. */
export function mailBlocker(): string | null {
  const profile = activeProfile();
  if (!profile.email.enabled) return 'Mail ist in den Einstellungen deaktiviert.';
  if (!profile.agent.enabled || !authStore.get().agent) return 'Zum Senden in den Einstellungen bei der Agent-Organisation anmelden.';
  const target = profile.email.routeBy === 'flow' ? profile.email.flowId : profile.email.queueId;
  if (!target.trim()) return `In den Einstellungen unter Mail eine ${profile.email.routeBy === 'flow' ? 'Inbound-Email-Flow-ID' : 'Queue-ID'} eintragen.`;
  return null;
}

class MailBox {
  readonly store = new Store<MailState>({ items: [], waiting: 0 });
  private profileId = '';
  private watches: Watch[] = [];
  private timer: number | null = null;
  private inflight = false;
  onIncoming: ((item: MailItem) => void) | null = null;

  load(profileId: string) {
    if (profileId === this.profileId) return;
    this.profileId = profileId;
    const stored = readJson<PersistedMail | null>(mailKey(profileId), null);
    this.watches = Array.isArray(stored?.watches) ? stored.watches.filter((w) => w.until > Date.now()) : [];
    const items = Array.isArray(stored?.items) ? stored.items.map((m) => (m.status === 'sending' ? { ...m, status: 'failed' as const, error: 'Nicht gesendet' } : m)) : [];
    this.store.set({ items, waiting: this.watches.length });
    this.ensurePolling();
  }

  private persist() {
    writeJson(mailKey(this.profileId), { items: this.store.get().items.slice(0, MAX_ITEMS), watches: this.watches } satisfies PersistedMail);
  }

  private setItems(update: (items: MailItem[]) => MailItem[]) {
    this.store.set((s) => ({ ...s, items: update(s.items).slice(0, MAX_ITEMS) }));
    this.persist();
  }

  async send(subject: string, text: string): Promise<boolean> {
    const blocker = mailBlocker();
    const session = authStore.get().agent;
    if (blocker || !session) throw new Error(blocker ?? 'Nicht angemeldet');
    const profile = activeProfile();
    const persona = settingsStore.get().persona;
    const to = mailRecipient();
    const item: MailItem = {
      id: uid(),
      box: 'sent',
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
    const route = profile.email.routeBy === 'flow' ? { flowId: profile.email.flowId.trim() } : { queueId: profile.email.queueId.trim() };
    const attributes = Object.fromEntries(
      Object.entries({
        demoChannel: 'email',
        demoChannelName: 'E-Mail',
        demoBrand: profile.brand.name,
        customerName: item.fromName,
        customerEmail: item.fromAddress,
        customerPhone: persona.phone,
        customerId: persona.customerId
      }).filter(([, v]) => v.trim())
    );
    try {
      const conversation = await apiCall('POST /api/v2/conversations/emails (INBOUND)', 'agent', () =>
        session.apis.conversations.postConversationsEmails({
          ...route,
          provider: profile.email.provider.trim() || 'Demo Phone',
          direction: 'INBOUND',
          toAddress: item.toAddress,
          toName: item.toName,
          fromAddress: item.fromAddress,
          fromName: item.fromName,
          subject: item.subject,
          textBody: text,
          htmlBody: `<div>${escapeHtml(text).replace(/\n/g, '<br>')}</div>`,
          attributes
        })
      );
      log.info('email', 'E-Mail-Interaktion angelegt', { conversationId: conversation.id });
      this.setItems((items) => items.map((m) => (m.id === item.id ? { ...m, status: 'sent', conversationId: conversation.id } : m)));
      this.watches.push({ conversationId: conversation.id, until: Date.now() + WATCH_MS, known: [] });
      this.store.set((s) => ({ ...s, waiting: this.watches.length }));
      this.persist();
      this.ensurePolling();
      return true;
    } catch (error) {
      const d = describeError(error);
      const message =
        d.status === 403
          ? 'Keine Berechtigung: Der Agent braucht „Conversation › Email › Create“ und der OAuth-Client den Scope „conversations“.'
          : d.status === 400
            ? `Genesys hat die E-Mail abgelehnt – Queue- bzw. Flow-ID prüfen (${d.message}).`
            : errorText(error);
      this.setItems((items) => items.map((m) => (m.id === item.id ? { ...m, status: 'failed', error: message } : m)));
      throw new Error(message);
    }
  }

  private ensurePolling() {
    if (this.timer !== null || this.watches.length === 0) return;
    this.timer = window.setInterval(() => void this.poll(), POLL_MS);
    void this.poll();
  }

  private stopPolling() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  private async poll() {
    const session = authStore.get().agent;
    if (this.inflight || !session) return;
    this.inflight = true;
    const profileId = this.profileId;
    try {
      this.watches = this.watches.filter((w) => w.until > Date.now());
      for (const watch of [...this.watches]) {
        let listing: GC.EmailMessagePreviewListing;
        try {
          listing = await session.apis.conversations.getConversationsEmailMessages(watch.conversationId);
        } catch (error) {
          // Until the agent is a participant the conversation may not be visible to this user yet.
          log.debug('email', `Antworten noch nicht abrufbar: ${errorText(error)}`);
          continue;
        }
        const customer = mailFromAddress().toLowerCase();
        for (const preview of listing.entities ?? []) {
          if (!preview.id || watch.known.includes(preview.id)) continue;
          watch.known.push(preview.id);
          if ((preview.from?.email ?? '').toLowerCase() === customer) continue;
          const full = await session.apis.conversations.getConversationsEmailMessage(watch.conversationId, preview.id).catch(() => null);
          if (profileId !== this.profileId) return;
          const text = full?.textBody?.trim() || (full?.htmlBody ? htmlToText(full.htmlBody) : preview.textBodyPreview ?? '');
          const to = mailRecipient();
          const item: MailItem = {
            id: uid(),
            box: 'inbox',
            conversationId: watch.conversationId,
            fromName: full?.from?.name || preview.from?.name || to.name,
            fromAddress: full?.from?.email || preview.from?.email || to.address,
            toName: personaName(),
            toAddress: mailFromAddress(),
            subject: full?.subject || preview.subject || '(Kein Betreff)',
            text,
            time: Date.parse(full?.time ?? preview.time ?? '') || Date.now(),
            read: false
          };
          log.info('email', 'Antwort des Agenten empfangen', { conversationId: watch.conversationId });
          this.setItems((items) => [item, ...items]);
          watch.until = Math.max(watch.until, Date.now() + WATCH_MS);
          this.onIncoming?.(item);
        }
      }
      this.store.set((s) => ({ ...s, waiting: this.watches.length }));
      this.persist();
      if (this.watches.length === 0) this.stopPolling();
    } finally {
      this.inflight = false;
    }
  }

  markRead(id: string) {
    this.setItems((items) => items.map((m) => (m.id === id ? { ...m, read: true } : m)));
  }

  remove(id: string) {
    this.setItems((items) => items.filter((m) => m.id !== id));
  }

  clear() {
    this.watches = [];
    this.stopPolling();
    this.store.set({ items: [], waiting: 0 });
    this.persist();
  }
}

export const mailbox = new MailBox();
