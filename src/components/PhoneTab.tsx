import { useEffect, useMemo, useState } from 'react';
import { Dialpad } from './Dialpad';
import { PhoneIcon, BackspaceIcon, ClipboardIcon, OutgoingIcon, ClockIcon, TrashIcon, HeadphonesIcon } from './Icons';
import { Avatar, formatDuration, formatHistoryTime } from './ui';
import { Store, useStore } from '../lib/store';
import {
  favoritesStore,
  historyStore,
  authStore,
  settingsStore,
  profilesStore,
  activeProfile,
  selectedCallerId,
  callerIdLabel,
  chooseCallerId,
  startCall,
  normalizeNumber,
  findFavoriteByNumber,
  deleteHistoryEntry,
  clearHistory,
  showToast
} from '../lib/controller';
import { phone, WEBRTC_STATION_TYPE } from '../lib/phone';
import { audioEngine } from '../lib/audioEngine';

export const dialStore = new Store<{ number: string; view: 'keypad' | 'recents' }>({ number: '', view: 'keypad' });

const setNumber = (number: string) => dialStore.set({ number: number.slice(0, 40) });

function numberFontSize(len: number) {
  if (len <= 11) return 38;
  if (len <= 14) return 32;
  if (len <= 17) return 27;
  return 22;
}

export function PhoneTab({ onOpenSettings, onOpenAudio }: { onOpenSettings: () => void; onOpenAudio: () => void }) {
  const { view } = useStore(dialStore);
  return (
    <div className="phone-tab">
      <div className="segmented" role="tablist">
        <button className={view === 'keypad' ? 'active' : ''} onClick={() => dialStore.set({ view: 'keypad' })} role="tab" aria-selected={view === 'keypad'}>
          Tastenfeld
        </button>
        <button className={view === 'recents' ? 'active' : ''} onClick={() => dialStore.set({ view: 'recents' })} role="tab" aria-selected={view === 'recents'}>
          Verlauf
        </button>
      </div>
      {view === 'keypad' ? <KeypadView onOpenSettings={onOpenSettings} onOpenAudio={onOpenAudio} /> : <RecentsView />}
    </div>
  );
}

function useCallReadiness() {
  const auth = useStore(authStore);
  const phoneState = useStore(phone.store);
  if (!auth.caller) return { ready: false, hint: 'login' as const };
  if (phoneState.status === 'connecting') return { ready: false, hint: 'connecting' as const };
  if (phoneState.status !== 'ready' && phoneState.status !== 'reconnecting') return { ready: false, hint: 'offline' as const };
  if (phoneState.station?.type !== WEBRTC_STATION_TYPE) return { ready: false, hint: 'station' as const };
  return { ready: true, hint: null };
}

function KeypadView({ onOpenSettings, onOpenAudio }: { onOpenSettings: () => void; onOpenAudio: () => void }) {
  const { number } = useStore(dialStore);
  const favorites = useStore(favoritesStore);
  const settings = useStore(settingsStore);
  const { ready, hint } = useCallReadiness();
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const match = useMemo(() => findFavoriteByNumber(number), [number, favorites]);

  const press = (key: string) => {
    if (settings.dtmfTones) audioEngine.playKeyTone(key);
    setNumber(dialStore.get().number + key);
  };

  const call = () => {
    const current = dialStore.get().number;
    if (!current) {
      const last = historyStore.get()[0];
      if (last) setNumber(last.number);
      return;
    }
    if (!ready) {
      if (hint === 'login' || hint === 'station') onOpenSettings();
      return;
    }
    void startCall(current);
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const normalized = normalizeNumber(text);
      if (normalized) setNumber(normalized);
      else showToast('In der Zwischenablage wurde keine Rufnummer gefunden.', 'error');
    } catch {
      showToast('Zugriff auf die Zwischenablage nicht erlaubt. Alternativ Strg/⌘+V verwenden.', 'error');
    }
  };

  useEffect(() => {
    const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.closest('input, textarea, select, [contenteditable="true"]') || t.closest('.sheet-layer'));
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || document.querySelector('.sheet-layer, .incall')) return;
      if (/^[0-9*#+]$/.test(e.key)) {
        e.preventDefault();
        setPressedKey(e.key === '+' ? '0' : e.key);
        window.setTimeout(() => setPressedKey(null), 120);
        if (settings.dtmfTones && e.key !== '+') audioEngine.playKeyTone(e.key);
        setNumber(dialStore.get().number + e.key);
      } else if (e.key === 'Backspace') {
        setNumber(dialStore.get().number.slice(0, -1));
      } else if (e.key === 'Enter') {
        call();
      } else if (e.key === 'Escape') {
        setNumber('');
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e.target) || document.querySelector('.sheet-layer, .incall')) return;
      const normalized = normalizeNumber(e.clipboardData?.getData('text') ?? '');
      if (normalized) {
        e.preventDefault();
        setNumber(normalized);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('paste', onPaste);
    };
  });

  return (
    <>
      <div className="number-display">
        {match && (
          <div className="contact-name" key={match.id} title={match.description || match.name}>
            {match.name}
          </div>
        )}
        <div className={`number${number ? '' : ' placeholder'}`} style={{ fontSize: numberFontSize(number.length) }} aria-live="polite">
          {number || ' '}
        </div>
        <div className="meta">
          <button className="chip" onClick={() => void paste()} aria-label="Rufnummer aus Zwischenablage einfügen">
            <ClipboardIcon size={14} /> Einfügen
          </button>
          <button className="chip" onClick={onOpenAudio} aria-label="Audiogeräte auswählen">
            <HeadphonesIcon size={14} /> Audio
          </button>
        </div>
      </div>
      <Dialpad onKey={press} pressedKey={pressedKey} />
      <div className="call-hint">
        {hint === 'login' && <button onClick={onOpenSettings}>Zum Telefonieren in den Einstellungen anmelden</button>}
        {hint === 'connecting' && 'Verbinde mit Genesys Cloud …'}
        {hint === 'offline' && <button onClick={onOpenSettings}>Telefon nicht verbunden – Details in den Einstellungen</button>}
        {hint === 'station' && <button onClick={onOpenSettings}>Kein WebRTC-Telefon zugeordnet – jetzt auswählen</button>}
      </div>
      <div className="call-row">
        <CallerIdPicker />
        <button className="call-button" onClick={call} disabled={!!number && !ready && hint === 'connecting'} aria-label="Anrufen">
          <PhoneIcon size={34} />
        </button>
        <button
          className={`backspace${number ? '' : ' hidden'}`}
          onClick={() => setNumber(number.slice(0, -1))}
          onContextMenu={(e) => {
            e.preventDefault();
            setNumber('');
          }}
          onDoubleClick={() => setNumber('')}
          aria-label="Löschen"
        >
          <BackspaceIcon size={28} />
        </button>
      </div>
    </>
  );
}

function CallerIdPicker() {
  useStore(profilesStore);
  useStore(settingsStore);
  const profile = activeProfile();
  if (profile.callerIds.length === 0) return <span />;
  const current = selectedCallerId(profile);
  return (
    <label className={`caller-id-picker${current ? ' override' : ''}`} title={current ? `Ausgehende Nummer: ${current.number}` : 'Ausgehende Nummer: Standard der Organisation'}>
      <span className="caption">von</span>
      <span className="value">{current ? callerIdLabel(current) : 'Standard'}</span>
      <select aria-label="Ausgehende Nummer" value={profile.selectedCallerId} onChange={(e) => chooseCallerId(e.target.value)}>
        <option value="">Standard der Organisation</option>
        {profile.callerIds.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label.trim() ? `${c.label.trim()} · ${c.number}` : c.number}
          </option>
        ))}
      </select>
    </label>
  );
}

function RecentsView() {
  const history = useStore(historyStore);
  const favorites = useStore(favoritesStore);
  const { ready } = useCallReadiness();
  const [editing, setEditing] = useState(false);

  return (
    <div className="screen" style={{ paddingTop: 6 }}>
      <div className="nav-row">
        <span />
        {history.length > 0 && (
          <button className="text-button" onClick={() => setEditing(!editing)}>
            {editing ? 'Fertig' : 'Bearbeiten'}
          </button>
        )}
      </div>
      <h1 className="large-title">Verlauf</h1>
      {history.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">
            <ClockIcon size={44} />
          </div>
          <div className="empty-title">Keine Anrufe</div>
          Ausgehende Demo-Anrufe werden hier lokal in diesem Browser gespeichert.
        </div>
      ) : (
        <>
          <ul className="list plain" style={{ ['--inset' as string]: '56px' }}>
            {history.map((entry) => {
              const fav = favorites.find((f) => normalizeNumber(f.number) === normalizeNumber(entry.number));
              const name = entry.name || fav?.name;
              const failed = entry.outcome !== 'completed';
              return (
                <li key={entry.id} className="row tappable" style={{ cursor: 'pointer' }}>
                  {editing ? (
                    <button className="round-action danger" onClick={() => deleteHistoryEntry(entry.id)} aria-label="Eintrag löschen">
                      <TrashIcon size={14} />
                    </button>
                  ) : fav ? (
                    <Avatar name={fav.name} icon={fav.icon} color={fav.color} />
                  ) : (
                    <div className="avatar" style={{ ['--c' as string]: '#8e8e93' }}>
                      <OutgoingIcon size={18} />
                    </div>
                  )}
                  <button
                    className="row-main"
                    style={{ textAlign: 'left' }}
                    onClick={() => {
                      if (editing) return;
                      if (ready) void startCall(entry.number, name);
                      else dialStore.set({ number: entry.number, view: 'keypad' });
                    }}
                    title={entry.reason ?? ''}
                  >
                    <div className={`title${failed ? ' failed' : ''}`}>{name || entry.number}</div>
                    <div className="subtitle">
                      {name ? `${entry.number} · ` : ''}
                      {entry.outcome === 'completed' ? formatDuration(entry.durationSec) : entry.outcome === 'failed' ? 'Fehlgeschlagen' : 'Abgebrochen'}
                      {entry.profileName ? ` · ${entry.profileName}` : ''}
                    </div>
                  </button>
                  <div className="trailing">{formatHistoryTime(entry.startedAt)}</div>
                </li>
              );
            })}
          </ul>
          {editing && (
            <div style={{ padding: '18px 16px' }}>
              <button className="pill-button secondary" style={{ color: 'var(--red)' }} onClick={() => { clearHistory(); setEditing(false); }}>
                Verlauf löschen
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
