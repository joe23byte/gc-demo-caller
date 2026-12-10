import { useState } from 'react';
import { Dialpad } from './Dialpad';
import { HangUpIcon, MicIcon, KeypadIcon, SpeakerIcon, PauseIcon, WaveformIcon, PersonSwapIcon, StopIcon } from './Icons';
import { formatDuration, useNow } from './ui';
import { useStore } from '../lib/store';
import { phone, type ActiveCall } from '../lib/phone';
import { audioEngine } from '../lib/audioEngine';
import { agentLink } from '../lib/agent';
import { roleStore, setRole, settingsStore, updateSettings, authStore, showToast } from '../lib/controller';

function statusText(call: ActiveCall, now: number) {
  switch (call.phase) {
    case 'starting':
    case 'contacting':
      return 'Verbinde …';
    case 'dialing':
      return 'Wählt …';
    case 'connected':
      return `${call.held ? 'Gehalten · ' : ''}${formatDuration((now - (call.connectedAt ?? now)) / 1000)}`;
    case 'ended':
      return call.error ? call.error : `Anruf beendet${call.connectedAt && call.endedAt ? ` · ${formatDuration((call.endedAt - call.connectedAt) / 1000)}` : ''}`;
  }
}

export function InCallView({ call, onOpenAudio, onOpenInjection }: { call: ActiveCall; onOpenAudio: () => void; onOpenInjection: () => void }) {
  const now = useNow(500, call.phase !== 'ended');
  const { role } = useStore(roleStore);
  const settings = useStore(settingsStore);
  const engine = useStore(audioEngine.store);
  const agent = useStore(agentLink.store);
  const auth = useStore(authStore);
  const mediaWarning = useStore(phone.store).media?.warning;
  const [keypad, setKeypad] = useState(false);
  const [dtmf, setDtmf] = useState('');
  const ended = call.phase === 'ended';
  const live = !ended && !!call.conversationId;

  const run = (fn: () => Promise<void>) => fn().catch((e: Error) => showToast(e.message, 'error'));

  const sendDtmf = (key: string) => {
    if (key === '+') return;
    if (settings.dtmfTones) audioEngine.playKeyTone(key);
    setDtmf((d) => (d + key).slice(-14));
    void run(() => phone.sendDigits(key));
  };

  const agentInfo = (() => {
    if (!auth.agent || !agent.active) return 'Agent-Mikrofon nicht gekoppelt';
    if (!agent.call) return 'Agent: keine aktive Sprachinteraktion';
    return `Agent-Mikrofon ${agent.call.muted ? 'stumm' : 'aktiv'}`;
  })();

  const roleMeta = [settings.autoRoleSwitch ? 'Automatisch per Fensterfokus' : 'Manueller Rollenwechsel', agentInfo].filter(Boolean).join(' · ');

  return (
    <div className={`incall${ended ? ' ended' : ''}`}>
      {!keypad && (
        <div className="callee">
          <div className="callee-name">{call.name || call.number}</div>
          <div className={`callee-status${ended && call.error ? ' error' : ''}`} aria-live="polite">
            {call.name && call.phase !== 'connected' && !ended ? `${call.number} · ` : ''}
            {statusText(call, now)}
          </div>
          {call.fromLabel && <div className="callee-from">von {call.fromLabel}</div>}
        </div>
      )}

      {!keypad && !ended && (
        <>
          <div className="role-switch">
            <div className="seg" role="radiogroup" aria-label="Gesprächsrolle">
              <button className={role === 'customer' ? 'active' : ''} role="radio" aria-checked={role === 'customer'} onClick={() => setRole('customer')}>
                Kunde
              </button>
              <button className={role === 'agent' ? 'active' : ''} role="radio" aria-checked={role === 'agent'} onClick={() => setRole('agent')}>
                Agent
              </button>
            </div>
          </div>
          <div className="role-meta">{roleMeta}</div>
          {agent.lastError && auth.agent && <div className="role-meta" style={{ color: '#ff8a80' }}>{agent.lastError}</div>}
          {mediaWarning && (
            <div className="role-meta" role="alert" style={{ color: '#ff8a80' }}>
              {mediaWarning}
            </div>
          )}
        </>
      )}

      {engine.injection.playing && !keypad && (
        <div className="injection-bar">
          <WaveformIcon size={18} />
          <div className="grow">
            <div className="name">{engine.injection.clipName}</div>
            <div className="progress">
              <div style={{ width: `${(engine.injection.positionSec / Math.max(0.1, engine.injection.durationSec)) * 100}%` }} />
            </div>
          </div>
          <span className="mono" style={{ fontSize: 11, opacity: 0.8 }}>
            {formatDuration(engine.injection.positionSec)}
          </span>
          <button className="round-action" style={{ color: '#fff' }} onClick={() => audioEngine.stopClip()} aria-label="Einspielung stoppen">
            <StopIcon size={16} />
          </button>
        </div>
      )}

      <div className="incall-spacer" />

      {keypad ? (
        <div className="incall-keypad">
          <div className={`dtmf-digits${dtmf ? '' : ' placeholder'}`} aria-live="polite">
            {dtmf || call.name || call.number}
          </div>
          <Dialpad onKey={sendDtmf} />
          <div className="incall-bottom">
            <span style={{ width: 76 }} />
            <button className="call-button hangup" onClick={() => void phone.hangUp()} aria-label="Auflegen">
              <HangUpIcon size={34} />
            </button>
            <button className="hide-keypad" onClick={() => setKeypad(false)}>
              Ausblenden
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="incall-grid">
            <button className={`incall-btn${call.muted ? ' on' : ''}`} disabled={!live} onClick={() => void run(() => phone.setMuted(!call.muted))} aria-pressed={call.muted}>
              <span className="circle">
                <MicIcon size={30} off={call.muted} />
              </span>
              Stumm
            </button>
            <button className="incall-btn" disabled={!live} onClick={() => setKeypad(true)}>
              <span className="circle">
                <KeypadIcon size={30} />
              </span>
              Tastenfeld
            </button>
            <button className="incall-btn" disabled={ended} onClick={onOpenAudio}>
              <span className="circle">
                <SpeakerIcon size={30} />
              </span>
              Audio
            </button>
            <button className={`incall-btn${call.held ? ' on' : ''}`} disabled={!live || call.phase !== 'connected'} onClick={() => void run(() => phone.setHeld(!call.held))} aria-pressed={call.held}>
              <span className="circle">
                <PauseIcon size={26} />
              </span>
              Halten
            </button>
            <button className={`incall-btn${engine.injection.playing ? ' attention' : ''}`} disabled={ended} onClick={onOpenInjection}>
              <span className="circle">
                <WaveformIcon size={30} />
              </span>
              Einspielen
            </button>
            <button
              className={`incall-btn${settings.autoRoleSwitch ? ' on' : ''}`}
              disabled={ended}
              onClick={() => {
                updateSettings({ autoRoleSwitch: !settings.autoRoleSwitch });
                showToast(!settings.autoRoleSwitch ? 'Automatischer Rollenwechsel aktiv: Fokus = Kunde, anderes Fenster = Agent' : 'Automatischer Rollenwechsel aus');
              }}
              aria-pressed={settings.autoRoleSwitch}
            >
              <span className="circle">
                <PersonSwapIcon size={30} />
              </span>
              Auto-Rolle
            </button>
          </div>
          <div className="incall-bottom">
            <button className="call-button hangup" onClick={() => (ended ? phone.dismissEndedCall() : void phone.hangUp())} aria-label="Auflegen">
              <HangUpIcon size={34} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
