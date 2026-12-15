import { useState, useSyncExternalStore } from 'react';
import { copyText } from './ui';
import { log, type LogEntry, type LogSource } from '../lib/logger';
import { useStore } from '../lib/store';
import { phone } from '../lib/phone';
import { audioEngine } from '../lib/audioEngine';
import { agentLink } from '../lib/agent';
import { authStore, roleStore } from '../lib/controller';
import { regionLabel } from '../lib/regions';

type Filter = 'all' | 'errors' | LogSource;

const FILTERS: [Filter, string][] = [
  ['all', 'Alle'],
  ['errors', 'Fehler'],
  ['oauth', 'OAuth'],
  ['http', 'HTTP'],
  ['sdk', 'SDK'],
  ['webrtc', 'WebRTC'],
  ['agent', 'Agent'],
  ['messaging', 'Messaging'],
  ['email', 'E-Mail'],
  ['audio', 'Audio'],
  ['app', 'App']
];

function matches(entry: LogEntry, filter: Filter) {
  if (filter === 'all') return entry.level !== 'debug' || entry.source !== 'sdk';
  if (filter === 'errors') return entry.level === 'error' || entry.level === 'warn';
  return entry.source === filter;
}

export function Diagnostics() {
  const entries = useSyncExternalStore(log.subscribe, log.getEntries, log.getEntries);
  const phoneState = useStore(phone.store);
  const engine = useStore(audioEngine.store);
  const agent = useStore(agentLink.store);
  const auth = useStore(authStore);
  const role = useStore(roleStore);
  const [filter, setFilter] = useState<Filter>('all');

  const visible = entries.filter((e) => matches(e, filter)).slice(-200).reverse();
  const media = phoneState.media;
  const pct = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${Math.round(v * 1000) / 10} %`);

  const rows: [string, string][] = [
    ['WebRTC SDK', phoneState.sdkVersion],
    ['Platform SDK', __PLATFORM_SDK_VERSION__],
    ['Caller-Region', auth.caller ? regionLabel(auth.caller.region) : '–'],
    ['SDK-Status', phoneState.status + (phoneState.statusDetail ? ` (${phoneState.statusDetail})` : '')],
    ['Station', phoneState.station ? `${phoneState.station.name} · ${phoneState.station.type}` : '–'],
    ['Persistent Connection', phoneState.persistentConnection ? 'ja' : 'nein'],
    ['Anruf', phoneState.call ? `${phoneState.call.phase}${phoneState.call.conversationId ? ` · ${phoneState.call.conversationId.slice(0, 8)}…` : ''}` : '–'],
    ['PeerConnection', phoneState.peerConnectionState ?? '–'],
    ['ICE', phoneState.iceConnectionState ?? '–'],
    ['Mikrofon', engine.micActive ? `aktiv${engine.roleMicEnabled ? '' : ' (Rolle: stumm)'}${engine.micDeviceLabel ? ` · ${engine.micDeviceLabel}` : ''}` : 'aus'],
    ['Pegel Mikro / Mix', media ? `${pct(media.micLevel)} / ${pct(media.sendLevel)} · AudioContext ${media.contextState}` : '–'],
    ['WebRTC-Sendepegel', media ? pct(media.rtpLevel) : '–'],
    ['RTP gesendet / empfangen', media ? `${media.packetsSent} / ${media.packetsReceived} Pakete` : '–'],
    ['Sitzung sendet App-Audio', media ? (media.sendingAppStream === null ? '–' : media.sendingAppStream ? 'ja' : 'nein') : '–'],
    ['Rolle', `${role.role === 'customer' ? 'Customer' : 'Agent'} Mode · Fenster ${role.windowFocused ? 'im Fokus' : 'ohne Fokus'}`],
    ['Agent-Link', agent.active ? `${agent.polling ? 'überwacht' : 'gestoppt'}${agent.call ? ` · Call ${agent.call.muted ? 'stumm' : 'aktiv'}` : ''}` : 'aus'],
    ['Secure Context', window.isSecureContext ? 'ja' : 'nein (Mikrofon nicht verfügbar)']
  ];

  return (
    <>
      <div className="group">
        {rows.map(([k, v]) => (
          <div className="field" key={k}>
            <span className="field-label" style={{ fontSize: 14, width: 140 }}>
              {k}
            </span>
            <span className="value mono" style={{ fontSize: 12 }}>
              {v}
            </span>
          </div>
        ))}
      </div>

      <div className="group-header">
        Ereignisse
        <span style={{ display: 'flex', gap: 14, textTransform: 'none' }}>
          <button className="text-button" style={{ fontSize: 13 }} onClick={() => void copyText(log.exportText(), 'Protokoll kopiert (ohne sensible Daten)')}>
            Kopieren
          </button>
          <button className="text-button" style={{ fontSize: 13 }} onClick={() => log.clear()}>
            Leeren
          </button>
        </span>
      </div>
      <div className="filter-chips">
        {FILTERS.map(([value, label]) => (
          <button key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>
            {label}
          </button>
        ))}
      </div>
      <div className="diag-log" aria-live="off">
        {visible.length === 0 ? (
          <div className="diag-entry" style={{ color: 'var(--label-2)' }}>
            Keine Einträge
          </div>
        ) : (
          visible.map((e) => (
            <div key={e.id} className={`diag-entry ${e.level}`}>
              <span className="ts">{new Date(e.ts).toLocaleTimeString('de-DE', { hour12: false })}</span> <span className="src">{e.source}</span>{' '}
              <span className="msg">{e.message}</span>
              {e.details && <span className="details">{e.details}</span>}
            </div>
          ))
        )}
      </div>
      <div className="group-footer">Tokens, Autorisierungscodes, SDP und Rufnummern werden vor der Anzeige entfernt bzw. maskiert. Das Protokoll verlässt den Browser nicht.</div>
    </>
  );
}
