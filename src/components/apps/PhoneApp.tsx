import { useEffect } from 'react';
import { KeypadView, RecentsView, dialStore, type PhoneView } from '../PhoneTab';
import { FavoritesTab } from '../FavoritesTab';
import { KeypadIcon, StarIcon, InfoIcon, ChevronDownIcon, ClockIcon } from '../Icons';
import { useStore } from '../../lib/store';
import { phone, WEBRTC_STATION_TYPE } from '../../lib/phone';
import { authStore, uiStore, connectPhone, activeProfile, settingsStore, selectedCallerId, callerIdLabel, chooseCallerId } from '../../lib/controller';
import { openApp, openSheet } from '../../lib/os';

const openGenesysSettings = () => openApp('settings', 'genesys');

function StatusPill() {
  const auth = useStore(authStore);
  const state = useStore(phone.store);
  const ui = useStore(uiStore);
  useStore(settingsStore);
  const profile = activeProfile();

  let cls = '';
  let text = 'Nicht angemeldet';
  if (ui.otherInstanceActive && state.status === 'offline') {
    cls = 'error';
    text = 'In anderem Fenster aktiv';
  } else if (auth.callerBusy || state.status === 'connecting') {
    cls = 'busy';
    text = 'Verbinde …';
  } else if (state.status === 'reconnecting') {
    cls = 'busy';
    text = 'Verbindung unterbrochen …';
  } else if (state.status === 'ready' && state.station?.type === WEBRTC_STATION_TYPE) {
    cls = 'ready';
    text = profile.name || 'Bereit';
  } else if (state.status === 'ready') {
    cls = 'error';
    text = 'Kein WebRTC-Telefon';
  } else if (auth.caller) {
    cls = 'error';
    text = 'Offline';
  }
  if (auth.callerError && auth.caller) {
    cls = 'error';
    text = 'Anmeldung erneuern';
  }

  return (
    <button className={`status-pill ${cls}`} onClick={openGenesysSettings} aria-label={`Status: ${text}`}>
      <span className="dot" />
      {text}
    </button>
  );
}

/** "Telefon von …" line that doubles as the picker for the outbound caller ID. */
function CallerIdTitle() {
  const settings = useStore(settingsStore);
  const current = selectedCallerId(settings);

  useEffect(() => {
    document.title = current ? `Telefon von ${callerIdLabel(current)}` : 'Genesys Demo Caller';
    return () => {
      document.title = 'Genesys Demo Caller';
    };
  }, [current]);

  if (settings.callerIds.length === 0) return null;
  return (
    <label className={`device-title${current ? '' : ' default'}`} title={current ? `Ausgehende Nummer: ${current.number}` : 'Ausgehende Nummer: Standard der Organisation'}>
      <span className="text">{current ? `Telefon von ${callerIdLabel(current)}` : 'Standardnummer der Organisation'}</span>
      <ChevronDownIcon size={12} />
      <select aria-label="Ausgehende Nummer" value={settings.selectedCallerId} onChange={(e) => chooseCallerId(e.target.value)}>
        <option value="">Standardnummer der Organisation</option>
        {settings.callerIds.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label.trim() ? `${c.label.trim()} · ${c.number}` : c.number}
          </option>
        ))}
      </select>
    </label>
  );
}

const TABS: { id: PhoneView; label: string }[] = [
  { id: 'favorites', label: 'Favoriten' },
  { id: 'recents', label: 'Verlauf' },
  { id: 'keypad', label: 'Tastenfeld' }
];

export function PhoneApp() {
  const { view } = useStore(dialStore);
  const phoneState = useStore(phone.store);
  const ui = useStore(uiStore);
  const auth = useStore(authStore);

  return (
    <div className="phone-app">
      <header className="topbar">
        <StatusPill />
        <button className="icon-button subtle" onClick={() => openSheet('help')} aria-label="Hilfe und Einrichtung">
          <InfoIcon size={22} />
        </button>
      </header>
      <CallerIdTitle />

      {ui.otherInstanceActive && phoneState.status === 'offline' && auth.caller && (
        <div className="notice warn" style={{ marginTop: 4 }}>
          {ui.otherInstanceActive}
          <div className="notice-actions">
            <button onClick={() => void connectPhone()}>Hier verwenden</button>
          </div>
        </div>
      )}
      {auth.callerError && auth.caller && (
        <div className="notice error" style={{ marginTop: 4 }}>
          {auth.callerError}
          <div className="notice-actions">
            <button onClick={openGenesysSettings}>Zu den Einstellungen</button>
          </div>
        </div>
      )}

      <main className="screen" key={view} style={view === 'keypad' ? { display: 'flex', flexDirection: 'column' } : undefined}>
        {view === 'favorites' && <FavoritesTab onGoToKeypad={() => dialStore.set({ view: 'keypad' })} />}
        {view === 'recents' && <RecentsView />}
        {view === 'keypad' && <KeypadView onOpenProfiles={openGenesysSettings} onOpenAudio={() => openSheet('audio')} />}
      </main>

      <nav className="tabbar" aria-label="Telefon">
        {TABS.map((t) => (
          <button key={t.id} className={`tab${view === t.id ? ' active' : ''}`} onClick={() => dialStore.set({ view: t.id })} aria-current={view === t.id}>
            {t.id === 'favorites' && <StarIcon size={26} filled={view === 'favorites'} />}
            {t.id === 'recents' && <ClockIcon size={26} />}
            {t.id === 'keypad' && <KeypadIcon size={26} />}
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
