import { Store } from './store';
import { log, errorText, describeError } from './logger';
import { apiCall, type PlatformApis } from './platform';

/**
 * Optional link to the agent organization. Detects the agent's own active voice interaction via
 * GET /api/v2/conversations/calls and mutes/unmutes the agent participant via
 * PATCH /api/v2/conversations/calls/{conversationId}/participants/{participantId} ({ muted }).
 * The mute is applied by Genesys Cloud itself, independent of which phone the agent uses.
 * The agent's speaker output in the Genesys Cloud app cannot be controlled from here.
 */

export interface AgentCall {
  conversationId: string;
  participantId: string;
  muted: boolean;
  remote?: string;
  connectedSince?: string;
}

export interface AgentLinkState {
  active: boolean;
  polling: boolean;
  call: AgentCall | null;
  lastError: string | null;
  lastCheckedAt: number | null;
  /** True while the agent microphone is muted because of the Customer Mode. */
  mutedByApp: boolean;
}

const POLL_MS = 3000;

class AgentLink {
  readonly store = new Store<AgentLinkState>({
    active: false,
    polling: false,
    call: null,
    lastError: null,
    lastCheckedAt: null,
    mutedByApp: false
  });

  private apis: PlatformApis | null = null;
  private userId = '';
  private timer: number | null = null;
  private desiredMute: boolean | null = null;
  private inflight: Promise<void> | null = null;
  onCallDetected: (() => void) | null = null;

  start(apis: PlatformApis, userId: string) {
    this.stop();
    this.apis = apis;
    this.userId = userId;
    this.store.set({ active: true, polling: true, lastError: null });
    void this.poll();
    this.timer = window.setInterval(() => void this.poll(), POLL_MS);
    log.info('agent', 'Agent-Verbindung aktiv: aktive Sprachinteraktion wird überwacht');
  }

  stop() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.apis = null;
    this.desiredMute = null;
    this.store.set({ active: false, polling: false, call: null, mutedByApp: false, lastCheckedAt: null });
  }

  async refresh() {
    await this.poll();
  }

  private poll(): Promise<void> {
    if (this.inflight) return this.inflight;
    this.inflight = this.doPoll().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  private async doPoll() {
    const apis = this.apis;
    if (!apis) return;
    try {
      const listing = await apis.conversations.getConversationsCalls();
      if (this.apis !== apis) return;
      const call = this.pickActiveCall(listing.entities ?? []);
      const previous = this.store.get().call;
      this.store.set({ call, lastError: null, lastCheckedAt: Date.now() });
      if (call && previous?.conversationId !== call.conversationId) {
        log.info('agent', 'Aktive Agent-Sprachinteraktion erkannt', { conversationId: call.conversationId, muted: call.muted });
        this.onCallDetected?.();
      } else if (!call && previous) {
        log.info('agent', 'Agent-Sprachinteraktion beendet');
        this.store.set({ mutedByApp: false });
      }
      if (call && this.desiredMute !== null && call.muted !== this.desiredMute) void this.applyMute(this.desiredMute);
    } catch (error) {
      const d = describeError(error);
      const message = d.status === 401 ? 'Agent-Token abgelaufen – bitte erneut anmelden.' : `Abfrage fehlgeschlagen: ${errorText(error)}`;
      if (this.store.get().lastError !== message) log.error('agent', message);
      this.store.set({ lastError: message, lastCheckedAt: Date.now() });
      if (d.status === 401 && this.timer !== null) {
        window.clearInterval(this.timer);
        this.timer = null;
        this.store.set({ polling: false });
      }
    }
  }

  private pickActiveCall(conversations: GC.CallConversation[]): AgentCall | null {
    for (const conv of conversations) {
      const mine = (conv.participants ?? []).filter(
        (p) => p.user?.id === this.userId && (p.state === 'connected' || p.state === 'dialing' || p.state === 'contacting')
      );
      const participant = mine.find((p) => p.state === 'connected') ?? mine[mine.length - 1];
      if (!participant) continue;
      const remote = (conv.participants ?? []).find(
        (p) => p.id !== participant.id && (p.purpose === 'customer' || p.purpose === 'external') && p.state === 'connected'
      );
      return {
        conversationId: conv.id,
        participantId: participant.id,
        muted: !!participant.muted,
        remote: remote?.name || remote?.address,
        connectedSince: participant.connectedTime
      };
    }
    return null;
  }

  /** Desired state is remembered so that a call detected later gets the current role applied. */
  async setMicMuted(muted: boolean) {
    this.desiredMute = muted;
    const call = this.store.get().call;
    if (!call) return;
    if (call.muted === muted) {
      this.store.set({ mutedByApp: muted });
      return;
    }
    await this.applyMute(muted);
  }

  private async applyMute(muted: boolean) {
    const apis = this.apis;
    const call = this.store.get().call;
    if (!apis || !call) return;
    try {
      await apiCall(`Agent ${muted ? 'stumm' : 'aktiv'} (PATCH participant)`, 'agent', () =>
        apis.conversations.patchConversationsCallParticipant(call.conversationId, call.participantId, { muted })
      );
      const current = this.store.get().call;
      if (current?.conversationId === call.conversationId) this.store.set({ call: { ...current, muted }, mutedByApp: muted });
      log.info('agent', muted ? 'Agent-Mikrofon stummgeschaltet' : 'Agent-Mikrofon aktiviert');
    } catch (error) {
      const d = describeError(error);
      const message =
        d.status === 403
          ? 'Agent-Mikrofon konnte nicht gesteuert werden: fehlende Berechtigung oder Scope „conversations“.'
          : `Agent-Mikrofon konnte nicht gesteuert werden: ${errorText(error)}`;
      this.store.set({ lastError: message });
    }
  }

  /** Releases a mute that this app applied, e.g. when the demo call ends or the link is turned off. */
  async releaseMute() {
    this.desiredMute = null;
    if (this.store.get().mutedByApp && this.store.get().call?.muted) await this.applyMute(false);
    this.store.set({ mutedByApp: false });
  }
}

export const agentLink = new AgentLink();
