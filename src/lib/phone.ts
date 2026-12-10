import GenesysCloudWebrtcSdk, {
  SessionTypes,
  type IExtendedMediaSession,
  type ISdkConversationUpdateEvent,
  type IStation,
  type IPendingSession,
  type SdkError,
  type IStoredConversationState,
  type ISdkConfig
} from 'genesys-cloud-webrtc-sdk';
import { Store } from './store';
import { log, sdkLogger, errorText, describeError } from './logger';
import { audioEngine } from './audioEngine';
import { apiCall, type PlatformApis } from './platform';

export type PhoneStatus = 'offline' | 'connecting' | 'ready' | 'reconnecting' | 'error';
export type CallPhase = 'starting' | 'contacting' | 'dialing' | 'connected' | 'ended';

export interface ActiveCall {
  localId: string;
  number: string;
  name?: string;
  /** Display label of the caller ID override; undefined = org default. */
  fromLabel?: string;
  conversationId?: string;
  userParticipantId?: string;
  phase: CallPhase;
  startedAt: number;
  connectedAt?: number;
  endedAt?: number;
  muted: boolean;
  held: boolean;
  error?: string;
}

export interface MediaHealth {
  /** RMS of the raw microphone (0…1). */
  micLevel: number;
  /** RMS of the mix handed to WebRTC (0…1). */
  sendLevel: number;
  /** audioLevel of the WebRTC media source as reported by getStats (0…1). */
  rtpLevel: number | null;
  packetsSent: number;
  packetsReceived: number;
  /** Whether the session's audio sender carries the app's mixer track. */
  sendingAppStream: boolean | null;
  contextState: string;
  warning: string | null;
}

export interface PhoneState {
  status: PhoneStatus;
  statusDetail?: string;
  station: IStation | null;
  stations: GC.Station[];
  stationsLoaded: boolean;
  call: ActiveCall | null;
  peerConnectionState?: RTCPeerConnectionState;
  iceConnectionState?: RTCIceConnectionState;
  persistentConnection: boolean;
  sdkVersion: string;
  media: MediaHealth | null;
}

export interface CallEndInfo {
  call: ActiveCall;
  durationSec: number;
  outcome: 'completed' | 'failed' | 'cancelled';
}

export const WEBRTC_STATION_TYPE = 'inin_webrtc_softphone';

const ENDED_DISPLAY_MS = 1600;
/** Below this RMS the microphone delivers digital silence (blocked by the OS or a dead/virtual device), not a quiet room. */
const DIGITAL_SILENCE = 0.00001;
const SILENCE_WARN_AFTER_SEC = 5;
const NO_PACKETS_WARN_AFTER_SEC = 4;

class CallerPhone {
  readonly store = new Store<PhoneState>({
    status: 'offline',
    station: null,
    stations: [],
    stationsLoaded: false,
    call: null,
    persistentConnection: false,
    sdkVersion: GenesysCloudWebrtcSdk.VERSION,
    media: null
  });

  private sdk: GenesysCloudWebrtcSdk | null = null;
  private apis: PlatformApis | null = null;
  private userId = '';
  private audioElement: HTMLAudioElement;
  private lastConversationEvent: ISdkConversationUpdateEvent | null = null;
  private endedTimer: number | null = null;
  private outputMuted = false;
  private outputDeviceId = '';
  private releaseMicTimer: number | null = null;
  private mediaTimer: number | null = null;
  private inputDeviceId = '';
  private mediaCheck = { lastPacketsSent: -1, noPacketsSec: 0, silentSec: 0, repairAttempted: false, warned: new Set<string>() };
  onCallEnded: ((info: CallEndInfo) => void) | null = null;
  onCallConnected: (() => void) | null = null;

  constructor() {
    this.audioElement = document.createElement('audio');
    this.audioElement.autoplay = true;
    this.audioElement.setAttribute('playsinline', '');
    this.audioElement.hidden = true;
    document.body.appendChild(this.audioElement);
  }

  get isConnected() {
    return this.store.get().status === 'ready';
  }

  get hasWebRtcStation() {
    return this.store.get().station?.type === WEBRTC_STATION_TYPE;
  }

  async connect(params: { accessToken: string; region: string; apis: PlatformApis; userId: string; outputDeviceId: string; inputDeviceId: string }) {
    await this.disconnect();
    this.apis = params.apis;
    this.userId = params.userId;
    this.outputDeviceId = params.outputDeviceId;
    this.inputDeviceId = params.inputDeviceId;
    this.store.set({ status: 'connecting', statusDetail: undefined, station: null, stations: [], stationsLoaded: false });
    log.info('sdk', `WebRTC SDK ${GenesysCloudWebrtcSdk.VERSION} wird initialisiert`, { region: params.region });

    const sdk = new GenesysCloudWebrtcSdk({
      accessToken: params.accessToken,
      environment: params.region,
      allowedSessionTypes: [SessionTypes.softphone],
      autoConnectSessions: true,
      optOutOfTelemetry: true,
      useHeadsets: false,
      // Typed as the Logger class, but the SDK only needs an ILogger (log/debug/info/warn/error) as secondary logger.
      logger: sdkLogger as unknown as ISdkConfig['logger'],
      logLevel: 'info',
      originAppName: 'Genesys Demo Caller',
      originAppVersion: __APP_VERSION__,
      defaults: {
        audioElement: this.audioElement,
        // Used if the SDK starts media itself, e.g. when it auto-answers an eager persistent connection.
        audioDeviceId: params.inputDeviceId || null,
        outputDeviceId: params.outputDeviceId || null,
        micAutoGainControl: true,
        micEchoCancellation: true,
        micNoiseSuppression: true
      }
    });
    this.sdk = sdk;
    this.registerEvents(sdk);

    try {
      await sdk.initialize();
      if (this.sdk !== sdk) return;
      this.store.set({
        status: 'ready',
        station: sdk.station,
        persistentConnection: sdk.station ? sdk.isPersistentConnectionEnabled() : false
      });
      log.info('sdk', 'WebRTC SDK verbunden', { station: sdk.station?.name, type: sdk.station?.type });
      await this.loadStations();
    } catch (error) {
      if (this.sdk !== sdk) return;
      const message = errorText(error);
      log.error('sdk', `Initialisierung fehlgeschlagen: ${message}`);
      this.store.set({ status: 'error', statusDetail: this.friendlyInitError(error) });
      throw error;
    }
  }

  private friendlyInitError(error: unknown): string {
    const d = describeError(error);
    if (d.status === 401) return 'Access Token ungültig oder abgelaufen.';
    if (d.status === 403) return 'Fehlende Berechtigung oder Scope (siehe Hilfe).';
    if (/invalid_token/i.test(d.message)) return 'Access Token ungültig oder abgelaufen.';
    return `Verbindung fehlgeschlagen: ${d.message}`;
  }

  private registerEvents(sdk: GenesysCloudWebrtcSdk) {
    sdk.on('ready', () => log.info('sdk', 'SDK bereit'));
    sdk.on('connected', (info) => {
      log.info('sdk', info?.reconnect ? 'Streaming-Verbindung wiederhergestellt' : 'Streaming-Verbindung aufgebaut');
      if (this.sdk === sdk && this.store.get().status !== 'connecting') this.store.set({ status: 'ready', statusDetail: undefined });
    });
    sdk.on('disconnected', (info, eventData) => {
      log.warn('sdk', `Streaming-Verbindung getrennt: ${String(info ?? '')}`, eventData);
      if (this.sdk !== sdk) return;
      this.store.set({ status: eventData?.reconnecting ? 'reconnecting' : 'offline' });
    });
    sdk.on('sdkError', (error: SdkError) => {
      log.error('sdk', `SDK-Fehler (${error.type}): ${error.message}`, error.details);
      if (this.sdk !== sdk) return;
      if (error.type === 'invalid_token') this.store.set({ status: 'error', statusDetail: 'Access Token ungültig oder abgelaufen. Bitte erneut anmelden.' });
    });
    sdk.on('pendingSession', (pending: IPendingSession) => {
      log.info('sdk', pending.autoAnswer ? 'Ausgehende Sitzung wird automatisch angenommen' : 'Eingehender Anruf ignoriert (nur Outbound)', {
        conversationId: pending.conversationId,
        autoAnswer: pending.autoAnswer
      });
    });
    sdk.on('sessionStarted', (session: IExtendedMediaSession) => {
      log.info('webrtc', 'WebRTC-Sitzung gestartet', {
        sessionId: session.id,
        conversationId: session.conversationId,
        persistentPreconnect: session.privAnswerMode === 'Auto'
      });
      this.watchPeerConnection(session);
      this.applyOutputState();
      const call = this.store.get().call;
      if (call && call.phase !== 'ended') this.startMediaMonitor();
    });
    sdk.on('sessionEnded', (session: IExtendedMediaSession, reason) => {
      log.info('webrtc', `WebRTC-Sitzung beendet (${reason?.condition ?? 'unbekannt'})`, { sessionId: session.id });
      this.store.set({ peerConnectionState: undefined, iceConnectionState: undefined });
      const call = this.store.get().call;
      if (call && call.phase !== 'ended' && (!call.conversationId || call.conversationId === session.conversationId)) {
        if (!this.store.get().persistentConnection) this.finishCall(reason?.condition === 'success' ? undefined : `Sitzung beendet: ${reason?.condition}`);
      }
    });
    sdk.on('conversationUpdate', (event: ISdkConversationUpdateEvent) => {
      this.lastConversationEvent = event;
      this.processConversationUpdate(event);
    });
    sdk.on('station', ({ action, station }) => {
      log.info('sdk', `Telefon ${action === 'Associated' ? 'zugeordnet' : 'getrennt'}`, { station: station?.name });
      if (this.sdk !== sdk) return;
      this.store.set({ station, persistentConnection: station ? sdk.isPersistentConnectionEnabled() : false });
    });
  }

  private watchPeerConnection(session: IExtendedMediaSession) {
    const pc = session.peerConnection;
    if (!pc) return;
    const update = () => {
      this.store.set({ peerConnectionState: pc.connectionState, iceConnectionState: pc.iceConnectionState });
    };
    pc.addEventListener('connectionstatechange', () => {
      log.info('webrtc', `PeerConnection: ${pc.connectionState}`);
      update();
    });
    pc.addEventListener('iceconnectionstatechange', () => {
      log.debug('webrtc', `ICE: ${pc.iceConnectionState}`);
      update();
    });
    update();
  }

  /* ---------------- Stations ---------------- */

  async loadStations() {
    if (!this.apis || !this.userId) return;
    try {
      const listing = await apiCall('GET /api/v2/stations', 'http', () =>
        this.apis!.stations.getStations({ webRtcUserId: this.userId, pageSize: 50 })
      );
      this.store.set({ stations: listing.entities ?? [], stationsLoaded: true });
    } catch {
      this.store.set({ stations: [], stationsLoaded: true });
    }
  }

  async associateStation(stationId: string) {
    if (!this.apis) return;
    await apiCall('PUT /api/v2/users/{userId}/station/associatedstation/{stationId}', 'http', () =>
      this.apis!.users.putUserStationAssociatedstationStationId(this.userId, stationId)
    );
    log.info('app', 'WebRTC-Telefon zugeordnet');
    // The SDK picks the change up via its station notification; refresh in case the event is delayed.
    window.setTimeout(() => void this.refreshStation(), 1500);
  }

  async refreshStation() {
    if (!this.sdk) return;
    try {
      const station = await this.sdk.fetchUsersStation();
      this.store.set({ station, persistentConnection: this.sdk.isPersistentConnectionEnabled() });
    } catch {
      this.store.set({ station: null });
    }
    await this.loadStations();
  }

  /* ---------------- Calls ---------------- */

  async placeCall(params: { number: string; name?: string; callerId?: string; callerIdName?: string; fromLabel?: string; inputDeviceId: string }) {
    const sdk = this.sdk;
    if (!sdk || !this.isConnected) throw new Error('Das Telefon ist nicht verbunden.');
    if (this.store.get().call && this.store.get().call!.phase !== 'ended') throw new Error('Es läuft bereits ein Anruf.');
    this.clearEndedTimer();
    if (this.releaseMicTimer !== null) window.clearTimeout(this.releaseMicTimer);

    const call: ActiveCall = {
      localId: crypto.randomUUID(),
      number: params.number,
      name: params.name,
      fromLabel: params.fromLabel,
      phase: 'starting',
      startedAt: Date.now(),
      muted: false,
      held: false
    };
    this.store.set({ call });

    this.inputDeviceId = params.inputDeviceId;
    try {
      await audioEngine.startMic(params.inputDeviceId || undefined);
      sdk.setDefaultAudioStream(audioEngine.outputStream);
      log.info('app', 'Ausgehender Anruf wird gestartet', { number: params.number, callerId: params.callerId ?? 'Standard der Organisation' });
      const result = await sdk.startSoftphoneSession({
        phoneNumber: params.number,
        ...(params.callerId ? { callerId: params.callerId } : {}),
        ...(params.callerIdName ? { callerIdName: params.callerIdName } : {})
      });
      this.updateCall({ conversationId: result.id, phase: this.store.get().call?.phase === 'starting' ? 'contacting' : this.store.get().call?.phase });
      log.info('app', 'Konversation erstellt', { conversationId: result.id });
      if (this.lastConversationEvent) this.processConversationUpdate(this.lastConversationEvent);
      if (this.store.get().call?.phase !== 'ended') this.startMediaMonitor();
    } catch (error) {
      const d = describeError(error);
      const message =
        d.status === 403
          ? 'Keine Berechtigung für ausgehende Anrufe (Conversation > Call > Add) oder fehlender Scope „conversations“.'
          : d.status === 400
            ? `Anruf abgelehnt: ${d.message}`
            : `Anruf fehlgeschlagen: ${d.message}`;
      log.error('app', message);
      this.finishCall(message);
      throw new Error(message);
    }
  }

  private updateCall(patch: Partial<ActiveCall>) {
    const call = this.store.get().call;
    if (!call) return;
    this.store.set({ call: { ...call, ...patch } });
  }

  private findConversation(event: ISdkConversationUpdateEvent, conversationId: string): IStoredConversationState | undefined {
    return event.current.find((c) => c.conversationId === conversationId);
  }

  private processConversationUpdate(event: ISdkConversationUpdateEvent) {
    const call = this.store.get().call;
    if (!call || call.phase === 'ended' || !call.conversationId) return;
    const removed = event.removed.find((c) => c.conversationId === call.conversationId);
    const conv = this.findConversation(event, call.conversationId) ?? removed;
    if (!conv) return;

    const callState = conv.mostRecentCallState;
    const participant = conv.mostRecentUserParticipant;
    const patch: Partial<ActiveCall> = {};
    if (participant?.id) patch.userParticipantId = participant.id;
    if (callState) {
      patch.muted = !!callState.muted;
      patch.held = !!callState.held;
      if (callState.errorInfo?.message) {
        patch.error = callState.errorInfo.message;
        log.warn('app', `Anruffehler: ${callState.errorInfo.message}`, { code: callState.errorInfo.code });
      }
    }

    const state = callState?.state;
    if (removed || state === 'disconnected' || state === 'terminated') {
      this.updateCall(patch);
      this.finishCall(patch.error);
      return;
    }
    if (state === 'contacting' || state === 'alerting') patch.phase = 'contacting';
    if (state === 'dialing') patch.phase = 'dialing';
    if (state === 'connected') {
      patch.phase = 'connected';
      if (!call.connectedAt) {
        patch.connectedAt = Date.now();
        log.info('app', 'Gespräch verbunden');
        window.setTimeout(() => this.onCallConnected?.(), 0);
        this.startMediaMonitor();
      }
    }
    if (patch.phase && patch.phase !== call.phase) log.debug('app', `Anrufstatus: ${patch.phase}`);
    this.updateCall(patch);
  }

  private finishCall(error?: string) {
    const call = this.store.get().call;
    if (!call || call.phase === 'ended') return;
    const endedAt = Date.now();
    const ended: ActiveCall = { ...call, phase: 'ended', endedAt, error: error ?? call.error };
    this.store.set({ call: ended });
    this.stopMediaMonitor();
    audioEngine.stopClip();
    const durationSec = call.connectedAt ? Math.round((endedAt - call.connectedAt) / 1000) : 0;
    const outcome = call.connectedAt ? 'completed' : error || call.error ? 'failed' : 'cancelled';
    log.info('app', 'Anruf beendet', { durationSec, outcome });
    this.onCallEnded?.({ call: ended, durationSec, outcome });
    this.endedTimer = window.setTimeout(() => {
      if (this.store.get().call?.localId === call.localId) this.store.set({ call: null });
    }, ENDED_DISPLAY_MS);
    // Release the microphone unless a persistent connection keeps the WebRTC session open.
    this.releaseMicTimer = window.setTimeout(() => {
      if (!this.store.get().call || this.store.get().call?.phase === 'ended') {
        if (!this.store.get().persistentConnection) audioEngine.stopMic();
      }
    }, 2500);
  }

  /* ---------------- Outgoing audio health ---------------- */

  private activeSoftphoneSession(): IExtendedMediaSession | undefined {
    return this.sdk?.sessionManager?.getAllActiveSessions?.().find((s) => s.sessionType === SessionTypes.softphone);
  }

  private startMediaMonitor() {
    if (this.mediaTimer !== null) return;
    this.mediaCheck = { lastPacketsSent: -1, noPacketsSec: 0, silentSec: 0, repairAttempted: false, warned: new Set() };
    this.mediaTimer = window.setInterval(() => void this.sampleMedia(), 1000);
    void this.sampleMedia();
  }

  private stopMediaMonitor() {
    if (this.mediaTimer !== null) window.clearInterval(this.mediaTimer);
    this.mediaTimer = null;
    this.store.set({ media: null });
  }

  private warnOnce(key: string, message: string, details?: unknown) {
    if (this.mediaCheck.warned.has(key)) return;
    this.mediaCheck.warned.add(key);
    log.warn('audio', message, details);
  }

  private async sampleMedia() {
    const call = this.store.get().call;
    if (!call || call.phase === 'ended' || call.phase === 'starting' || this.mediaTimer === null) return;
    const connected = call.phase === 'connected';
    const session = this.activeSoftphoneSession();
    const pc = session?.peerConnection;
    const levels = audioEngine.levels();
    const check = this.mediaCheck;

    let packetsSent = 0;
    let packetsReceived = 0;
    let rtpLevel: number | null = null;
    if (pc) {
      try {
        (await pc.getStats()).forEach((r) => {
          if (r.kind !== 'audio') return;
          if (r.type === 'outbound-rtp') packetsSent += r.packetsSent ?? 0;
          if (r.type === 'inbound-rtp') packetsReceived += r.packetsReceived ?? 0;
          if (r.type === 'media-source' && typeof r.audioLevel === 'number') rtpLevel = r.audioLevel;
        });
      } catch {
        /* stats are best effort */
      }
    }

    const sender = pc?.getSenders().find((s) => s.track?.kind === 'audio') ?? pc?.getSenders().find((s) => !s.track);
    const appTrackId = audioEngine.outputTrackId;
    const sendingAppStream = pc && appTrackId ? sender?.track?.id === appTrackId : null;

    if (sendingAppStream === false && session && this.sdk && !check.repairAttempted) {
      check.repairAttempted = true;
      log.warn('webrtc', 'Die WebRTC-Sitzung sendet nicht den Audiostrom der App – wird umgestellt', {
        senderTrack: sender?.track ? sender.track.label || 'ohne Bezeichnung' : 'kein Track'
      });
      try {
        if (!audioEngine.store.get().micActive) await audioEngine.startMic(this.inputDeviceId || undefined);
        await this.sdk.updateOutgoingMedia({ session, stream: audioEngine.outputStream });
        log.info('webrtc', 'Ausgehendes Audio auf den Audiostrom der App umgestellt');
      } catch (error) {
        log.error('webrtc', `Ausgehendes Audio konnte nicht umgestellt werden: ${errorText(error)}`);
      }
    }

    if (levels.contextState === 'suspended' || levels.contextState === 'interrupted') {
      this.warnOnce('ctx', `Audio-Engine ist pausiert (${levels.contextState}) – wird fortgesetzt`);
      void audioEngine.resume();
    }

    const micExpected = connected && audioEngine.store.get().roleMicEnabled && !call.muted && !call.held && audioEngine.store.get().micActive;
    check.silentSec = micExpected && levels.mic < DIGITAL_SILENCE ? check.silentSec + 1 : 0;
    if (check.lastPacketsSent >= 0 && pc && connected) check.noPacketsSec = packetsSent > check.lastPacketsSent ? 0 : check.noPacketsSec + 1;
    check.lastPacketsSent = packetsSent;

    let warning: string | null = null;
    if (check.silentSec >= SILENCE_WARN_AFTER_SEC) {
      const label = audioEngine.store.get().micDeviceLabel;
      warning = `Kein Signal vom Mikrofon${label ? ` „${label}“` : ''}. Unter „Audio“ ein anderes Mikrofon wählen oder die Mikrofonfreigabe des Betriebssystems für den Browser prüfen.`;
      this.warnOnce('silent', 'Mikrofon liefert digitale Stille', { label });
    } else if (check.noPacketsSec >= NO_PACKETS_WARN_AFTER_SEC) {
      warning = 'Es werden keine Audiodaten gesendet. Verbindung (PeerConnection/ICE) in der Diagnose prüfen.';
      this.warnOnce('packets', 'Keine ausgehenden RTP-Pakete', { packetsSent });
    }

    this.store.set({
      media: { micLevel: levels.mic, sendLevel: levels.send, rtpLevel, packetsSent, packetsReceived, sendingAppStream, contextState: levels.contextState, warning }
    });
  }

  private clearEndedTimer() {
    if (this.endedTimer !== null) window.clearTimeout(this.endedTimer);
    this.endedTimer = null;
  }

  dismissEndedCall() {
    if (this.store.get().call?.phase === 'ended') {
      this.clearEndedTimer();
      this.store.set({ call: null });
    }
  }

  async hangUp() {
    const call = this.store.get().call;
    if (!call || call.phase === 'ended') return;
    if (!call.conversationId || !this.sdk) {
      this.finishCall();
      return;
    }
    try {
      await this.sdk.endSession({ conversationId: call.conversationId });
      log.info('app', 'Auflegen angefordert');
    } catch (error) {
      log.error('app', `Auflegen fehlgeschlagen: ${errorText(error)}`);
      if (this.apis && call.userParticipantId) {
        await apiCall('PATCH participant state=disconnected', 'http', () =>
          this.apis!.conversations.patchConversationsCallParticipant(call.conversationId!, call.userParticipantId!, { state: 'disconnected' })
        ).catch(() => undefined);
      }
    } finally {
      window.setTimeout(() => {
        const current = this.store.get().call;
        if (current?.localId === call.localId && current.phase !== 'ended') this.finishCall();
      }, 4000);
    }
  }

  async setMuted(mute: boolean) {
    const call = this.store.get().call;
    if (!this.sdk || !call?.conversationId) return;
    this.updateCall({ muted: mute });
    try {
      await this.sdk.setAudioMute({ conversationId: call.conversationId, mute });
    } catch (error) {
      this.updateCall({ muted: !mute });
      throw new Error(`Stummschalten fehlgeschlagen: ${errorText(error)}`);
    }
  }

  async setHeld(held: boolean) {
    const call = this.store.get().call;
    if (!this.sdk || !call?.conversationId) return;
    this.updateCall({ held });
    try {
      await this.sdk.setConversationHeld({ conversationId: call.conversationId, held });
    } catch (error) {
      this.updateCall({ held: !held });
      throw new Error(`Halten fehlgeschlagen: ${errorText(error)}`);
    }
  }

  /**
   * DTMF via POST /api/v2/conversations/{conversationId}/participants/{participantId}/digits.
   * Falls back to RFC 4733 telephone-events (RTCDTMFSender) if the API call fails.
   */
  async sendDigits(digits: string) {
    const call = this.store.get().call;
    if (!call?.conversationId) return;
    if (this.apis && call.userParticipantId) {
      try {
        await apiCall('POST /api/v2/conversations/{id}/participants/{id}/digits', 'http', () =>
          this.apis!.conversations.postConversationParticipantDigits(call.conversationId!, call.userParticipantId!, { body: { digits } })
        );
        return;
      } catch {
        log.warn('app', 'DTMF über die API fehlgeschlagen, versuche RTCDTMFSender');
      }
    }
    const session = this.sdk?.sessionManager?.getAllActiveSessions?.().find((s) => s.sessionType === SessionTypes.softphone);
    const sender = session?.peerConnection?.getSenders().find((s) => s.track?.kind === 'audio');
    if (sender?.dtmf?.canInsertDTMF) {
      sender.dtmf.insertDTMF(digits, 120, 70);
      log.info('webrtc', 'DTMF über RTCDTMFSender gesendet');
    } else {
      throw new Error('DTMF konnte nicht gesendet werden.');
    }
  }

  /* ---------------- Audio output ---------------- */

  setOutputMuted(muted: boolean) {
    this.outputMuted = muted;
    this.applyOutputState();
  }

  private applyOutputState() {
    this.audioElement.muted = this.outputMuted;
  }

  async setOutputDevice(deviceId: string) {
    this.outputDeviceId = deviceId;
    await audioEngine.setOutputDevice(deviceId);
    if (!this.sdk) {
      const el = this.audioElement as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
      await el.setSinkId?.(deviceId).catch(() => undefined);
      return;
    }
    try {
      await this.sdk.updateDefaultDevices({ outputDeviceId: deviceId || null, updateActiveSessions: false });
      await this.sdk.updateOutputDevice(deviceId || null);
    } catch (error) {
      log.warn('audio', `Ausgabegerät konnte nicht gesetzt werden: ${errorText(error)}`);
    }
  }

  async setInputDevice(deviceId: string) {
    this.inputDeviceId = deviceId;
    await audioEngine.switchMic(deviceId);
    try {
      await this.sdk?.updateDefaultDevices({ audioDeviceId: deviceId || null, updateActiveSessions: false });
    } catch (error) {
      log.warn('audio', `Standardmikrofon des SDK konnte nicht gesetzt werden: ${errorText(error)}`);
    }
  }

  setAccessToken(token: string) {
    this.sdk?.setAccessToken(token);
  }

  async disconnect() {
    const sdk = this.sdk;
    this.sdk = null;
    this.apis = null;
    this.clearEndedTimer();
    this.stopMediaMonitor();
    audioEngine.stopClip();
    audioEngine.stopMic();
    this.store.set({ status: 'offline', statusDetail: undefined, station: null, stations: [], stationsLoaded: false, call: null, peerConnectionState: undefined, iceConnectionState: undefined });
    if (sdk) {
      try {
        await sdk.destroy();
        log.info('sdk', 'WebRTC SDK beendet');
      } catch (error) {
        log.warn('sdk', `SDK konnte nicht sauber beendet werden: ${errorText(error)}`);
      }
    }
  }

  get outputDevice() {
    return this.outputDeviceId;
  }
}

export const phone = new CallerPhone();
