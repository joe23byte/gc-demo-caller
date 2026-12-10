import { useEffect, useState } from 'react';
import { PhoneTab } from './components/PhoneTab';
import { FavoritesTab } from './components/FavoritesTab';
import { SettingsTab } from './components/SettingsTab';
import { ProfilesTab } from './components/ProfilesTab';
import { InCallView } from './components/InCallView';
import { HelpSheet } from './components/HelpSheet';
import { AudioDevicesSheet, AudioInjectionSheet } from './components/AudioSheets';
import { KeypadIcon, StarIcon, GearIcon, InfoIcon, PersonIcon, ChevronDownIcon } from './components/Icons';
import { useStore } from './lib/store';
import { phone, WEBRTC_STATION_TYPE } from './lib/phone';
import { authStore, uiStore, connectPhone, activeProfile, isCompactWindow, settingsStore, selectedCallerId, callerIdLabel, chooseCallerId } from './lib/controller';

type Tab = 'phone' | 'favorites' | 'profiles' | 'settings';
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

/** "Telefon von …" line that doubles as the picker for the outbound caller ID. */
function CallerIdTitle() {
  const settings = useStore(settingsStore);
  const current = selectedCallerId(settings);

  useEffect(() => {
    document.title = current ? `Telefon von ${callerIdLabel(current)}` : 'Genesys Demo Caller';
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

export function App() {
  const [tab, setTab] = useState<Tab>(() => (activeProfile().clientId ? 'phone' : 'profiles'));
  const [sheet, setSheet] = useState<SheetName>(null);
  const phoneState = useStore(phone.store);
  const ui = useStore(uiStore);
  const auth = useStore(authStore);
  const call = phoneState.call;

  return (
    <div className={`app-shell${isCompactWindow ? ' compact' : ''}`}>
      <div className={`device${tab === 'settings' || tab === 'profiles' ? ' grouped' : ''}`}>
        <header className="topbar">
          <StatusPill onClick={() => setTab('profiles')} />
          <button className="icon-button subtle" onClick={() => setSheet('help')} aria-label="Hilfe und Einrichtung">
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
              <button onClick={() => setTab('profiles')}>Zum Profil</button>
            </div>
          </div>
        )}

        <main className="screen" key={tab} style={tab === 'phone' ? { display: 'flex', flexDirection: 'column' } : undefined}>
          {tab === 'phone' && <PhoneTab onOpenProfiles={() => setTab('profiles')} onOpenAudio={() => setSheet('audio')} />}
          {tab === 'favorites' && <FavoritesTab onGoToKeypad={() => setTab('phone')} />}
          {tab === 'profiles' && <ProfilesTab onOpenHelp={() => setSheet('help')} />}
          {tab === 'settings' && <SettingsTab />}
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
          <button className={`tab${tab === 'profiles' ? ' active' : ''}`} onClick={() => setTab('profiles')} aria-current={tab === 'profiles'}>
            <PersonIcon size={26} filled={tab === 'profiles'} />
            Profile
            {!auth.caller && <span className="badge" />}
          </button>
          <button className={`tab${tab === 'settings' ? ' active' : ''}`} onClick={() => setTab('settings')} aria-current={tab === 'settings'}>
            <GearIcon size={26} />
            Einstellungen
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
