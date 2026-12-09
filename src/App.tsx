import { useEffect, useState } from 'react';
import { PhoneTab } from './components/PhoneTab';
import { FavoritesTab } from './components/FavoritesTab';
import { SettingsTab } from './components/SettingsTab';
import { InCallView } from './components/InCallView';
import { HelpSheet } from './components/HelpSheet';
import { AudioDevicesSheet, AudioInjectionSheet } from './components/AudioSheets';
import { KeypadIcon, StarIcon, GearIcon, InfoIcon } from './components/Icons';
import { useStore } from './lib/store';
import { phone, WEBRTC_STATION_TYPE } from './lib/phone';
import { authStore, uiStore, connectPhone, activeProfile, isCompactWindow, settingsStore } from './lib/controller';

type Tab = 'phone' | 'favorites' | 'settings';
type SheetName = 'help' | 'audio' | 'injection' | null;

function StatusPill({ onClick }: { onClick: () => void }) {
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
    <button className={`status-pill ${cls}`} onClick={onClick} aria-label={`Status: ${text}`}>
      <span className="dot" />
      {text}
    </button>
  );
}

export function App() {
  const [tab, setTab] = useState<Tab>(() => (activeProfile().clientId ? 'phone' : 'settings'));
  const [sheet, setSheet] = useState<SheetName>(null);
  const phoneState = useStore(phone.store);
  const ui = useStore(uiStore);
  const auth = useStore(authStore);
  const persona = useStore(settingsStore).personaName.trim();
  const call = phoneState.call;

  useEffect(() => {
    document.title = persona ? `Telefon von ${persona}` : 'Genesys Demo Caller';
  }, [persona]);

  return (
    <div className={`app-shell${isCompactWindow ? ' compact' : ''}`}>
      <div className={`device${tab === 'settings' ? ' grouped' : ''}`}>
        <header className="topbar">
          <StatusPill onClick={() => setTab('settings')} />
          <button className="icon-button subtle" onClick={() => setSheet('help')} aria-label="Hilfe und Einrichtung">
            <InfoIcon size={22} />
          </button>
        </header>
        {persona && (
          <div className="device-title" title={`Telefon von ${persona}`}>
            Telefon von {persona}
          </div>
        )}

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
              <button onClick={() => setTab('settings')}>Zu den Einstellungen</button>
            </div>
          </div>
        )}

        <main className="screen" key={tab} style={tab === 'phone' ? { display: 'flex', flexDirection: 'column' } : undefined}>
          {tab === 'phone' && <PhoneTab onOpenSettings={() => setTab('settings')} onOpenAudio={() => setSheet('audio')} />}
          {tab === 'favorites' && <FavoritesTab onGoToKeypad={() => setTab('phone')} />}
          {tab === 'settings' && <SettingsTab onOpenHelp={() => setSheet('help')} />}
        </main>

        <nav className="tabbar" aria-label="Hauptnavigation">
          <button className={`tab${tab === 'phone' ? ' active' : ''}`} onClick={() => setTab('phone')} aria-current={tab === 'phone'}>
            <KeypadIcon size={26} />
            Telefon
          </button>
          <button className={`tab${tab === 'favorites' ? ' active' : ''}`} onClick={() => setTab('favorites')} aria-current={tab === 'favorites'}>
            <StarIcon size={26} filled={tab === 'favorites'} />
            Favoriten
          </button>
          <button className={`tab${tab === 'settings' ? ' active' : ''}`} onClick={() => setTab('settings')} aria-current={tab === 'settings'}>
            <GearIcon size={26} />
            Einstellungen
            {!auth.caller && <span className="badge" />}
          </button>
        </nav>

        {call && <InCallView call={call} onOpenAudio={() => setSheet('audio')} onOpenInjection={() => setSheet('injection')} />}

        {sheet === 'help' && <HelpSheet onClose={() => setSheet(null)} />}
        {sheet === 'audio' && <AudioDevicesSheet onClose={() => setSheet(null)} />}
        {sheet === 'injection' && <AudioInjectionSheet onClose={() => setSheet(null)} />}

        {ui.toast && (
          <div key={ui.toast.id} className={`toast ${ui.toast.kind}`} role="status">
            {ui.toast.message}
          </div>
        )}
      </div>
    </div>
  );
}
