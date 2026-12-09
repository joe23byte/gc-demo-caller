import { Store } from './store';
import { log } from './logger';

/**
 * WebAudio mixer that produces the outgoing call audio:
 *
 *   microphone ──► micGain ──┐
 *                            ├──► MediaStreamDestination ──► WebRTC session (via sdk.setDefaultAudioStream)
 *   audio clip ──► clipGain ─┘
 *                     └──► monitorGain ──► local speakers (optional "Mithören")
 *
 * The MediaStream of the destination node stays the same for the lifetime of the app, so
 * microphone changes and clip playback never require a WebRTC renegotiation.
 */

export interface InjectionState {
  clipId: string | null;
  clipName: string;
  playing: boolean;
  durationSec: number;
  positionSec: number;
}

export interface AudioEngineState {
  micActive: boolean;
  micDeviceLabel: string;
  /** Microphone enabled by the current role (Customer Mode). */
  roleMicEnabled: boolean;
  injection: InjectionState;
  volume: number;
  mixMic: boolean;
  monitor: boolean;
  micError: string | null;
}

const EMPTY_INJECTION: InjectionState = { clipId: null, clipName: '', playing: false, durationSec: 0, positionSec: 0 };

const DTMF_FREQUENCIES: Record<string, [number, number]> = {
  '1': [697, 1209], '2': [697, 1336], '3': [697, 1477],
  '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
  '7': [852, 1209], '8': [852, 1336], '9': [852, 1477],
  '*': [941, 1209], '0': [941, 1336], '#': [941, 1477]
};

class AudioEngine {
  readonly store = new Store<AudioEngineState>({
    micActive: false,
    micDeviceLabel: '',
    roleMicEnabled: true,
    injection: EMPTY_INJECTION,
    volume: 0.8,
    mixMic: true,
    monitor: true,
    micError: null
  });

  private ctx: AudioContext | null = null;
  private destination: MediaStreamAudioDestinationNode | null = null;
  private micGain: GainNode | null = null;
  private clipGain: GainNode | null = null;
  private monitorGain: GainNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private sendAnalyser: AnalyserNode | null = null;
  private levelBuffer = new Float32Array(1024);
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micStream: MediaStream | null = null;
  private clipSource: AudioBufferSourceNode | null = null;
  private clipStartedAt = 0;
  private progressTimer: number | null = null;
  private decoded = new Map<string, AudioBuffer>();
  private sinkId = '';

  private ensureGraph(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.destination = this.ctx.createMediaStreamDestination();
      this.micGain = this.ctx.createGain();
      this.clipGain = this.ctx.createGain();
      this.monitorGain = this.ctx.createGain();
      this.micAnalyser = this.ctx.createAnalyser();
      this.sendAnalyser = this.ctx.createAnalyser();
      this.micAnalyser.fftSize = this.sendAnalyser.fftSize = this.levelBuffer.length;
      this.micGain.connect(this.destination);
      this.clipGain.connect(this.destination);
      this.micGain.connect(this.sendAnalyser);
      this.clipGain.connect(this.sendAnalyser);
      this.clipGain.connect(this.monitorGain);
      this.monitorGain.connect(this.ctx.destination);
      const ctx = this.ctx;
      ctx.addEventListener('statechange', () => {
        log.info('audio', `AudioContext: ${ctx.state}`);
        if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') void ctx.resume().catch(() => undefined);
      });
      this.applyGains();
      void this.applySink();
    }
    return this.ctx;
  }

  /** RMS levels (0…1) of the raw microphone and of the mix that is sent into the call. */
  levels() {
    return { mic: this.rms(this.micAnalyser), send: this.rms(this.sendAnalyser), contextState: this.ctx?.state ?? 'none' };
  }

  private rms(node: AnalyserNode | null) {
    if (!node) return 0;
    node.getFloatTimeDomainData(this.levelBuffer);
    let sum = 0;
    for (const v of this.levelBuffer) sum += v * v;
    return Math.sqrt(sum / this.levelBuffer.length);
  }

  get outputTrackId(): string | undefined {
    return this.destination?.stream.getAudioTracks()[0]?.id;
  }

  /** Must be called from a user gesture at least once (autoplay policy). */
  async resume() {
    const ctx = this.ensureGraph();
    if (ctx.state !== 'running') await ctx.resume().catch(() => undefined);
  }

  get outputStream(): MediaStream {
    this.ensureGraph();
    return this.destination!.stream;
  }

  async startMic(deviceId?: string) {
    await this.resume();
    const ctx = this.ctx!;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      this.releaseMic();
      this.micStream = stream;
      this.micSource = ctx.createMediaStreamSource(stream);
      this.micSource.connect(this.micGain!);
      this.micSource.connect(this.micAnalyser!);
      const track = stream.getAudioTracks()[0];
      track?.addEventListener('ended', () => {
        log.warn('audio', 'Mikrofon-Track wurde beendet (Gerät getrennt?)');
        this.store.set({ micActive: false });
      });
      this.store.set({ micActive: true, micDeviceLabel: track?.label ?? '', micError: null });
      log.info('audio', 'Mikrofon aktiv', { label: track?.label });
    } catch (error) {
      const name = (error as DOMException)?.name;
      const message =
        name === 'NotAllowedError'
          ? 'Mikrofonzugriff wurde verweigert. Bitte in den Browser-Einstellungen erlauben.'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'Das ausgewählte Mikrofon wurde nicht gefunden.'
            : 'Mikrofon konnte nicht gestartet werden.';
      this.store.set({ micError: message });
      log.error('audio', message, error);
      if (deviceId && (name === 'NotFoundError' || name === 'OverconstrainedError')) {
        log.info('audio', 'Versuche Standardmikrofon');
        await this.startMic();
        return;
      }
      throw new Error(message);
    }
  }

  private releaseMic() {
    this.micSource?.disconnect();
    this.micSource = null;
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
  }

  stopMic() {
    if (!this.micStream) return;
    this.releaseMic();
    this.store.set({ micActive: false, micDeviceLabel: '' });
    log.info('audio', 'Mikrofon freigegeben');
  }

  async switchMic(deviceId: string) {
    if (!this.micStream) return;
    await this.startMic(deviceId || undefined);
  }

  setRoleMicEnabled(enabled: boolean) {
    this.store.set({ roleMicEnabled: enabled });
    this.applyGains();
  }

  setVolume(volume: number) {
    this.store.set({ volume: Math.min(1, Math.max(0, volume)) });
    this.applyGains();
  }

  setMixMic(mixMic: boolean) {
    this.store.set({ mixMic });
    this.applyGains();
  }

  setMonitor(monitor: boolean) {
    this.store.set({ monitor });
    this.applyGains();
  }

  async setOutputDevice(deviceId: string) {
    this.sinkId = deviceId;
    await this.applySink();
  }

  private async applySink() {
    const ctx = this.ctx as (AudioContext & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (!ctx?.setSinkId) return;
    try {
      await ctx.setSinkId(this.sinkId);
    } catch (error) {
      log.warn('audio', 'Ausgabegerät für Mithören konnte nicht gesetzt werden', error);
    }
  }

  private applyGains() {
    if (!this.ctx) return;
    const s = this.store.get();
    const micOn = s.roleMicEnabled && !(s.injection.playing && !s.mixMic);
    const now = this.ctx.currentTime;
    this.micGain!.gain.setTargetAtTime(micOn ? 1 : 0, now, 0.015);
    this.clipGain!.gain.setTargetAtTime(s.volume, now, 0.015);
    this.monitorGain!.gain.setTargetAtTime(s.monitor ? 0.6 : 0, now, 0.015);
  }

  async playClip(clipId: string, clipName: string, loadBlob: () => Promise<Blob | null>, onEnded?: () => void) {
    await this.resume();
    const ctx = this.ctx!;
    this.stopClip();
    let buffer = this.decoded.get(clipId);
    if (!buffer) {
      const blob = await loadBlob();
      if (!blob) throw new Error('Audio-Clip nicht gefunden.');
      buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
      if (this.decoded.size > 8) this.decoded.delete(this.decoded.keys().next().value as string);
      this.decoded.set(clipId, buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.clipGain!);
    source.onended = () => {
      if (this.clipSource !== source) return;
      this.clipSource = null;
      this.clearProgress();
      this.store.set({ injection: EMPTY_INJECTION });
      this.applyGains();
      log.info('audio', `Einspielung beendet: ${clipName}`);
      onEnded?.();
    };
    this.clipSource = source;
    this.clipStartedAt = ctx.currentTime;
    source.start();
    this.store.set({ injection: { clipId, clipName, playing: true, durationSec: buffer.duration, positionSec: 0 } });
    this.applyGains();
    this.progressTimer = window.setInterval(() => {
      const pos = Math.min(buffer!.duration, ctx.currentTime - this.clipStartedAt);
      this.store.set((prev) => ({ ...prev, injection: { ...prev.injection, positionSec: pos } }));
    }, 200);
    log.info('audio', `Einspielung gestartet: ${clipName}`, { durationSec: Math.round(buffer.duration) });
  }

  stopClip() {
    const source = this.clipSource;
    if (!source) return;
    this.clipSource = null;
    try {
      source.stop();
    } catch {
      /* already stopped */
    }
    source.disconnect();
    this.clearProgress();
    this.store.set({ injection: EMPTY_INJECTION });
    this.applyGains();
  }

  private clearProgress() {
    if (this.progressTimer !== null) window.clearInterval(this.progressTimer);
    this.progressTimer = null;
  }

  /** Short local key-press feedback. Only played on the local speakers, never sent into the call. */
  playKeyTone(key: string) {
    const freqs = DTMF_FREQUENCIES[key];
    if (!freqs) return;
    const ctx = this.ensureGraph();
    if (ctx.state !== 'running') void ctx.resume();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    gain.gain.setTargetAtTime(0.08, now, 0.005);
    gain.gain.setTargetAtTime(0, now + 0.12, 0.02);
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.frequency.value = f;
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.25);
    }
    window.setTimeout(() => gain.disconnect(), 400);
  }
}

export const audioEngine = new AudioEngine();
