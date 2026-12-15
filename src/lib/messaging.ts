import { Store } from './store';
import { log } from './logger';
import { webMessagingHost } from './regions';
import { CHANNEL_IDS, chatKey, readJson, writeJson, uid, type ChannelId, type ConnectionProfile, type Persona } from './storage';

/**
 * Simulated WhatsApp, Instagram, Messenger and customer-app chats. Every channel is a guest session of the
 * Genesys Cloud Web Messaging Guest API (WebSocket), see
 * https://developer.genesys.cloud/commdigital/digital/webmessaging/websocketapi. No login is needed, only the
 * deployment ID. The channel is passed to Architect as custom attribute `demoChannel`.
 */

export const CHANNEL_LABELS: Record<ChannelId, string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  messenger: 'Messenger',
  app: 'Kunden-App'
};

export interface ChatAction {
  type: 'Link' | 'Postback';
  text: string;
  url?: string;
  payload?: string;
}

export interface ChatCard {
  title: string;
  description?: string;
  image?: string;
  actions: ChatAction[];
}

export interface ChatMessage {
  id: string;
  serverId?: string;
  from: 'customer' | 'business' | 'system';
  text: string;
  time: number;
  status?: 'sending' | 'sent' | 'failed';
  error?: string;
  sender?: { name?: string; image?: string; bot?: boolean };
  quickReplies?: { text: string; payload: string }[];
  cards?: ChatCard[];
  attachments?: { url: string; mediaType: string; filename?: string }[];
}

export type ConnectionStatus = 'unconfigured' | 'connecting' | 'connected' | 'offline' | 'error';

export interface ChannelState {
  status: ConnectionStatus;
  error: string | null;
  messages: ChatMessage[];
  agentTyping: boolean;
  unread: number;
}

interface PersistedChat {
  token: string;
  deploymentId: string;
  region: string;
  messages: ChatMessage[];
  unread: number;
  joined: boolean;
}

/* Loosely typed frames of the Guest API. */
interface GuestContent {
  contentType?: string;
  quickReply?: { text?: string; payload?: string };
  buttonResponse?: { text?: string; payload?: string };
  attachment?: { url?: string; mediaType?: string; filename?: string };
  card?: GuestCard;
  carousel?: { cards?: GuestCard[] };
  generic?: { title?: string; description?: string; image?: string; actions?: GuestAction[] };
}
interface GuestAction {
  type?: string;
  text?: string;
  url?: string;
  payload?: string;
}
interface GuestCard {
  title?: string;
  description?: string;
  image?: string;
  actions?: GuestAction[];
}
interface GuestBody {
  id?: string;
  text?: string;
  type?: string;
  direction?: 'Inbound' | 'Outbound';
  originatingEntity?: 'Human' | 'Bot';
  channel?: { time?: string; from?: { nickname?: string; image?: string } };
  content?: GuestContent[];
  events?: { eventType?: string; typing?: { type?: string; duration?: number }; presence?: { type?: string } }[];
  connected?: boolean;
  readOnly?: boolean;
}
interface GuestFrame {
  type?: 'response' | 'message';
  class?: string;
  code?: number;
  tracingId?: string;
  body?: GuestBody | string;
}

const MAX_MESSAGES = 200;
const ECHO_INTERVAL_MS = 4 * 60_000;
const RETRY_DELAYS_MS = [1000, 2000, 5000, 10_000, 20_000, 30_000];
const TYPING_THROTTLE_MS = 5000;

const emptyState = (): ChannelState => ({ status: 'unconfigured', error: null, messages: [], agentTyping: false, unread: 0 });

function toActions(actions: GuestAction[] | undefined): ChatAction[] {
  return (actions ?? [])
    .filter((a) => a.text)
    .map((a) => ({ type: a.type === 'Link' ? 'Link' : 'Postback', text: a.text ?? '', url: a.url, payload: a.payload }));
}

function toCard(card: GuestCard): ChatCard {
  return { title: card.title ?? '', description: card.description, image: card.image, actions: toActions(card.actions) };
}

/** Converts an outbound message of the agent or bot into the local chat model. */
function parseOutbound(body: GuestBody): ChatMessage | null {
  const content = Array.isArray(body.content) ? body.content : [];
  const quickReplies: ChatMessage['quickReplies'] = [];
  const cards: ChatCard[] = [];
  const attachments: NonNullable<ChatMessage['attachments']> = [];
  for (const c of content) {
    if (c.contentType === 'QuickReply' && c.quickReply?.text) quickReplies.push({ text: c.quickReply.text, payload: c.quickReply.payload ?? c.quickReply.text });
    else if (c.contentType === 'ButtonResponse' && c.buttonResponse?.text) quickReplies.push({ text: c.buttonResponse.text, payload: c.buttonResponse.payload ?? c.buttonResponse.text });
    else if (c.contentType === 'Card' && c.card) cards.push(toCard(c.card));
    else if (c.contentType === 'Carousel') cards.push(...(c.carousel?.cards ?? []).map(toCard));
    else if (c.contentType === 'GenericTemplate' && c.generic) cards.push(toCard(c.generic));
    else if (c.contentType === 'Attachment' && c.attachment?.url) attachments.push({ url: c.attachment.url, mediaType: c.attachment.mediaType ?? 'File', filename: c.attachment.filename });
  }
  const text = body.text ?? '';
  if (!text.trim() && !quickReplies.length && !cards.length && !attachments.length) return null;
  return {
    id: body.id ?? uid(),
    serverId: body.id,
    from: 'business',
    text,
    time: Date.parse(body.channel?.time ?? '') || Date.now(),
    sender: { name: body.channel?.from?.nickname, image: body.channel?.from?.image, bot: body.originatingEntity === 'Bot' },
    quickReplies: quickReplies.length ? quickReplies : undefined,
    cards: cards.length ? cards : undefined,
    attachments: attachments.length ? attachments : undefined
  };
}

export interface ChannelContext {
  profile: ConnectionProfile;
  persona: Persona;
}

/** Custom attributes sent with every inbound message; available in Architect via "Get Participant Data". */
function customAttributes(channel: ChannelId, ctx: ChannelContext): Record<string, string> {
  const { persona, profile } = ctx;
  const name = `${persona.firstName} ${persona.lastName}`.trim();
  const attributes: Record<string, string> = {
    demoChannel: channel,
    demoChannelName: CHANNEL_LABELS[channel],
    demoBrand: profile.brand.name,
    customerName: name,
    customerFirstName: persona.firstName,
    customerLastName: persona.lastName,
    customerPhone: persona.phone,
    customerEmail: persona.email,
    customerId: persona.customerId,
    'context.firstName': persona.firstName,
    'context.lastName': persona.lastName,
    'context.email': persona.email,
    'context.phone': persona.phone
  };
  return Object.fromEntries(Object.entries(attributes).filter(([, v]) => v.trim()));
}

class ChannelConnection {
  private ws: WebSocket | null = null;
  private configured = false;
  private closed = false;
  private retry = 0;
  private retryTimer: number | null = null;
  private echoTimer: number | null = null;
  private typingTimer: number | null = null;
  private lastTypingSent = 0;
  private queue: object[] = [];
  private pending = new Map<string, { resend: object; retried: boolean }>();
  private chat: PersistedChat;

  constructor(
    readonly channel: ChannelId,
    readonly profileId: string,
    readonly deploymentId: string,
    readonly region: string,
    private readonly manager: Messaging
  ) {
    const stored = readJson<PersistedChat | null>(chatKey(profileId, channel), null);
    this.chat =
      stored && stored.deploymentId === deploymentId && stored.region === region && Array.isArray(stored.messages)
        ? stored
        : { token: crypto.randomUUID(), deploymentId, region, messages: [], unread: 0, joined: false };
    // Messages that were still in flight when the page was closed never reached Genesys.
    this.chat.messages = this.chat.messages.map((m) => (m.status === 'sending' ? { ...m, status: 'failed', error: 'Nicht gesendet' } : m));
    this.publish({ status: 'connecting', messages: this.chat.messages, unread: this.chat.unread, error: null, agentTyping: false });
    this.open(false);
  }

  get joined() {
    return this.chat.joined;
  }

  private publish(patch: Partial<ChannelState>) {
    this.manager.patchState(this.channel, patch);
  }

  private persist() {
    this.chat.messages = this.chat.messages.slice(-MAX_MESSAGES);
    writeJson(chatKey(this.profileId, this.channel), this.chat);
  }

  private setMessages(update: (messages: ChatMessage[]) => ChatMessage[]) {
    this.chat.messages = update(this.chat.messages).slice(-MAX_MESSAGES);
    this.persist();
    this.publish({ messages: this.chat.messages });
  }

  setUnread(unread: number) {
    this.chat.unread = unread;
    this.persist();
    this.publish({ unread });
  }

  private open(startNew: boolean) {
    if (this.closed) return;
    this.configured = false;
    const url = `${webMessagingHost(this.region)}?deploymentId=${encodeURIComponent(this.deploymentId)}`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch (error) {
      this.publish({ status: 'error', error: `WebSocket konnte nicht geöffnet werden: ${(error as Error).message}` });
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify({ action: 'configureSession', deploymentId: this.deploymentId, token: this.chat.token, startNew: startNew || undefined, tracingId: 'configure' }));
    };
    ws.onmessage = (event) => {
      try {
        this.handle(JSON.parse(String(event.data)) as GuestFrame);
      } catch (error) {
        log.warn('messaging', `${CHANNEL_LABELS[this.channel]}: Nachricht nicht lesbar`, { error: (error as Error).message });
      }
    };
    ws.onclose = (event) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.configured = false;
      this.stopEcho();
      if (this.closed) return;
      log.warn('messaging', `${CHANNEL_LABELS[this.channel]}: Verbindung getrennt (${event.code})`);
      this.publish({ status: 'connecting', agentTyping: false });
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect() {
    if (this.retryTimer !== null || this.closed) return;
    const delay = RETRY_DELAYS_MS[Math.min(this.retry, RETRY_DELAYS_MS.length - 1)];
    this.retry++;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      this.open(false);
    }, delay);
  }

  reconnect() {
    if (this.retryTimer !== null) window.clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.retry = 0;
    this.ws?.close();
    this.ws = null;
    this.closed = false;
    this.publish({ status: 'connecting', error: null });
    this.open(false);
  }

  close() {
    this.closed = true;
    if (this.retryTimer !== null) window.clearTimeout(this.retryTimer);
    if (this.typingTimer !== null) window.clearTimeout(this.typingTimer);
    this.stopEcho();
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }

  private startEcho() {
    this.stopEcho();
    this.echoTimer = window.setInterval(() => {
      this.ws?.send(JSON.stringify({ action: 'echo', token: this.chat.token, tracingId: `echo-${Date.now()}`, message: { type: 'Text', text: 'ping' } }));
    }, ECHO_INTERVAL_MS);
  }

  private stopEcho() {
    if (this.echoTimer !== null) window.clearInterval(this.echoTimer);
    this.echoTimer = null;
  }

  private handle(frame: GuestFrame) {
    const body = typeof frame.body === 'object' && frame.body ? frame.body : undefined;
    const label = CHANNEL_LABELS[this.channel];

    if (frame.class === 'SessionResponse' && frame.tracingId === 'configure') {
      if (frame.code !== 200) {
        const reason = typeof frame.body === 'string' ? frame.body : `Code ${frame.code}`;
        log.error('messaging', `${label}: Sitzung abgelehnt – ${reason}`);
        this.closed = true;
        this.ws?.close();
        this.publish({ status: 'error', error: /deployment/i.test(reason) ? 'Deployment nicht gefunden – Deployment-ID und Region prüfen.' : reason });
        return;
      }
      if (body?.readOnly) {
        log.info('messaging', `${label}: Sitzung ist schreibgeschützt, neue Sitzung wird gestartet`);
        this.ws?.send(JSON.stringify({ action: 'configureSession', deploymentId: this.deploymentId, token: this.chat.token, startNew: true, tracingId: 'configure' }));
        return;
      }
      this.configured = true;
      this.retry = 0;
      log.info('messaging', `${label}: verbunden`);
      this.publish({ status: 'connected', error: null });
      this.startEcho();
      const queued = this.queue;
      this.queue = [];
      queued.forEach((payload) => this.ws?.send(JSON.stringify(payload)));
      return;
    }

    if (frame.tracingId?.startsWith('echo-')) return;

    if (frame.tracingId && this.pending.has(frame.tracingId)) {
      const entry = this.pending.get(frame.tracingId)!;
      if (frame.code === 200) {
        this.pending.delete(frame.tracingId);
        const serverId = body?.id;
        this.setMessages((list) => list.map((m) => (m.id === frame.tracingId ? { ...m, status: 'sent', serverId, error: undefined } : m)));
      } else if (frame.code === 409 && !entry.retried) {
        entry.retried = true;
        log.info('messaging', `${label}: Sitzung schreibgeschützt – neue Sitzung, Nachricht wird erneut gesendet`);
        this.queue.push(entry.resend);
        this.ws?.send(JSON.stringify({ action: 'configureSession', deploymentId: this.deploymentId, token: this.chat.token, startNew: true, tracingId: 'configure' }));
      } else {
        this.pending.delete(frame.tracingId);
        const reason = typeof frame.body === 'string' ? frame.body : `Code ${frame.code}`;
        log.error('messaging', `${label}: Senden fehlgeschlagen – ${reason}`);
        this.setMessages((list) => list.map((m) => (m.id === frame.tracingId ? { ...m, status: 'failed', error: reason } : m)));
      }
      return;
    }

    if (frame.type === 'response' && frame.code && frame.code >= 400) {
      log.warn('messaging', `${label}: ${typeof frame.body === 'string' ? frame.body : `Fehler ${frame.code}`}`);
      return;
    }

    switch (frame.class) {
      case 'StructuredMessage':
        if (body) this.handleMessage(body);
        return;
      case 'SessionExpiredEvent':
        log.info('messaging', `${label}: Sitzung abgelaufen, neue Sitzung`);
        this.chat.token = crypto.randomUUID();
        this.chat.joined = false;
        this.addSystem('Sitzung abgelaufen');
        this.reconnect();
        return;
      case 'SessionClearedEvent':
        this.setMessages(() => []);
        return;
      case 'ConnectionClosedEvent':
        log.warn('messaging', `${label}: Verbindung wurde von einer anderen Instanz übernommen`);
        this.closed = true;
        this.ws?.close();
        this.publish({ status: 'offline', error: 'Diese Unterhaltung ist in einem anderen Fenster geöffnet.' });
        return;
    }
  }

  private handleMessage(body: GuestBody) {
    if (body.type === 'Event') {
      if (body.direction !== 'Outbound') return;
      for (const event of body.events ?? []) {
        if (event.eventType === 'Typing' && event.typing?.type !== 'Off') this.showTyping(event.typing?.duration ?? 5000);
        if (event.eventType === 'Presence' && event.presence?.type === 'Disconnect') {
          this.publish({ agentTyping: false });
          this.addSystem('Die Unterhaltung wurde beendet');
        }
      }
      return;
    }
    if (body.direction === 'Inbound') {
      // Own message delivered through another tab with the same session.
      if (!body.text || this.chat.messages.some((m) => m.serverId === body.id)) return;
      this.setMessages((list) => [...list, { id: body.id ?? uid(), serverId: body.id, from: 'customer', text: body.text ?? '', time: Date.parse(body.channel?.time ?? '') || Date.now(), status: 'sent' }]);
      return;
    }
    const message = parseOutbound(body);
    if (!message || this.chat.messages.some((m) => m.serverId && m.serverId === message.serverId)) return;
    if (this.typingTimer !== null) window.clearTimeout(this.typingTimer);
    this.publish({ agentTyping: false });
    this.setMessages((list) => [...list, message]);
    this.manager.received(this.channel, message);
  }

  private showTyping(duration: number) {
    if (this.typingTimer !== null) window.clearTimeout(this.typingTimer);
    this.publish({ agentTyping: true });
    this.typingTimer = window.setTimeout(() => this.publish({ agentTyping: false }), Math.min(duration, 8000));
  }

  addSystem(text: string) {
    this.setMessages((list) => [...list, { id: uid(), from: 'system', text, time: Date.now() }]);
  }

  private dispatch(payload: object) {
    if (this.ws && this.configured && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(payload));
    else {
      this.queue.push(payload);
      if (!this.ws && !this.closed) this.reconnect();
    }
  }

  sendMessage(local: ChatMessage, message: object) {
    const payload = { action: 'onMessage', token: this.chat.token, tracingId: local.id, message };
    this.pending.set(local.id, { resend: payload, retried: false });
    this.setMessages((list) => [...list, local]);
    this.dispatch(payload);
  }

  retryMessage(id: string) {
    const message = this.chat.messages.find((m) => m.id === id);
    if (!message) return;
    this.setMessages((list) => list.filter((m) => m.id !== id));
    return message;
  }

  sendEvent(message: object) {
    this.dispatch({ action: 'onMessage', token: this.chat.token, tracingId: `event-${uid()}`, message });
  }

  typing() {
    if (Date.now() - this.lastTypingSent < TYPING_THROTTLE_MS || !this.configured) return;
    this.lastTypingSent = Date.now();
    this.sendEvent({ type: 'Event', events: [{ eventType: 'Typing', typing: { type: 'On' } }] });
  }

  join(attributes: Record<string, string>) {
    if (this.chat.joined) return;
    this.chat.joined = true;
    this.persist();
    this.sendEvent({ type: 'Event', events: [{ eventType: 'Presence', presence: { type: 'Join' } }], channel: { metadata: { customAttributes: attributes } } });
  }
}

class Messaging {
  readonly store = new Store<Record<ChannelId, ChannelState>>(Object.fromEntries(CHANNEL_IDS.map((id) => [id, emptyState()])) as Record<ChannelId, ChannelState>);
  private connections = new Map<ChannelId, ChannelConnection>();
  private context: ChannelContext | null = null;
  private visible: ChannelId | null = null;
  /** Only one tab may hold the guest sessions; a second tab with the same token would kick the first. */
  private paused = false;
  private claimed = false;
  private readonly instanceId = uid();
  private readonly instances = 'BroadcastChannel' in window ? new BroadcastChannel('gdc-messaging') : null;
  /** Called for every new message of the agent or bot that is not on screen. */
  onIncoming: ((channel: ChannelId, message: ChatMessage) => void) | null = null;

  constructor() {
    this.instances?.addEventListener('message', (event: MessageEvent<{ type?: string; from?: string }>) => {
      if (event.data?.type === 'claim' && event.data.from !== this.instanceId) this.pause();
    });
  }

  private claim() {
    this.claimed = true;
    this.instances?.postMessage({ type: 'claim', from: this.instanceId });
  }

  private pause() {
    if (this.paused) return;
    this.paused = true;
    log.info('messaging', 'Chats werden in einem anderen Fenster verwendet – hier pausiert');
    for (const [channel, connection] of this.connections) {
      connection.close();
      this.patchState(channel, { status: 'offline', error: 'In einem anderen Fenster aktiv', agentTyping: false });
    }
    this.connections.clear();
  }

  /** Takes the sessions back from another tab. */
  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.claim();
    if (this.context) this.sync(this.context);
  }

  patchState(channel: ChannelId, patch: Partial<ChannelState>) {
    this.store.set((s) => ({ ...s, [channel]: { ...s[channel], ...patch } }));
  }

  /** Opens, keeps or closes the channel sessions so that they match the active profile. */
  sync(ctx: ChannelContext) {
    this.context = ctx;
    if (this.paused) return;
    if (!this.claimed) this.claim();
    const { messaging, id: profileId } = ctx.profile;
    for (const channel of CHANNEL_IDS) {
      const cfg = messaging.channels[channel];
      const deploymentId = (cfg.deploymentId || messaging.deploymentId).trim();
      const current = this.connections.get(channel);
      const wanted = cfg.enabled && !!deploymentId;
      if (current && wanted && current.profileId === profileId && current.deploymentId === deploymentId && current.region === messaging.region) continue;
      current?.close();
      this.connections.delete(channel);
      if (!wanted) {
        this.store.set((s) => ({ ...s, [channel]: emptyState() }));
        continue;
      }
      this.connections.set(channel, new ChannelConnection(channel, profileId, deploymentId, messaging.region, this));
    }
  }

  received(channel: ChannelId, message: ChatMessage) {
    if (this.visible === channel && document.visibilityState === 'visible') return;
    const connection = this.connections.get(channel);
    connection?.setUnread(this.store.get()[channel].unread + 1);
    this.onIncoming?.(channel, message);
  }

  setVisible(channel: ChannelId | null) {
    this.visible = channel;
    if (channel && this.store.get()[channel].unread) this.connections.get(channel)?.setUnread(0);
  }

  private attributes(channel: ChannelId) {
    return this.context ? customAttributes(channel, this.context) : {};
  }

  sendText(channel: ChannelId, text: string) {
    const trimmed = text.trim();
    const connection = this.connections.get(channel);
    if (!trimmed || !connection) return;
    const local: ChatMessage = { id: uid(), from: 'customer', text: trimmed, time: Date.now(), status: 'sending' };
    connection.sendMessage(local, { type: 'Text', text: trimmed, channel: { metadata: { customAttributes: this.attributes(channel) } } });
  }

  sendQuickReply(channel: ChannelId, reply: { text: string; payload: string }) {
    const connection = this.connections.get(channel);
    if (!connection) return;
    const local: ChatMessage = { id: uid(), from: 'customer', text: reply.text, time: Date.now(), status: 'sending' };
    connection.sendMessage(local, {
      type: 'Structured',
      text: reply.text,
      content: [{ contentType: 'ButtonResponse', buttonResponse: { type: 'QuickReply', text: reply.text, payload: reply.payload } }],
      channel: { metadata: { customAttributes: this.attributes(channel) } }
    });
  }

  sendPostback(channel: ChannelId, action: ChatAction) {
    const connection = this.connections.get(channel);
    if (!connection) return;
    const local: ChatMessage = { id: uid(), from: 'customer', text: action.text, time: Date.now(), status: 'sending' };
    connection.sendMessage(local, {
      type: 'Structured',
      text: action.text,
      content: [{ contentType: 'ButtonResponse', buttonResponse: { type: 'Button', text: action.text, payload: action.payload ?? action.text } }],
      channel: { metadata: { customAttributes: this.attributes(channel) } }
    });
  }

  retry(channel: ChannelId, id: string) {
    const message = this.connections.get(channel)?.retryMessage(id);
    if (message) this.sendText(channel, message.text);
  }

  typing(channel: ChannelId) {
    this.connections.get(channel)?.typing();
  }

  /** Lets a bot greet first when the chat is opened (Messenger "auto-start"). */
  openedChat(channel: ChannelId) {
    const connection = this.connections.get(channel);
    if (!connection || !this.context?.profile.messaging.autoStart || this.store.get()[channel].messages.length) return;
    connection.join(this.attributes(channel));
  }

  reconnect(channel: ChannelId) {
    if (this.paused) {
      this.resume();
      return;
    }
    this.connections.get(channel)?.reconnect();
  }

  /** Starts a fresh guest session; the old conversation stays in Genesys Cloud. */
  reset(channel: ChannelId) {
    const connection = this.connections.get(channel);
    if (!connection || !this.context) return;
    connection.close();
    this.connections.delete(channel);
    writeJson(chatKey(connection.profileId, channel), null);
    this.connections.set(channel, new ChannelConnection(channel, connection.profileId, connection.deploymentId, connection.region, this));
    log.info('messaging', `${CHANNEL_LABELS[channel]}: neue Unterhaltung gestartet`);
  }

  resetAll() {
    for (const channel of CHANNEL_IDS) this.reset(channel);
  }

  isConnected(channel: ChannelId) {
    return this.connections.has(channel);
  }
}

export const messaging = new Messaging();
