import { useState } from 'react';
import { Collapsible, Switch } from './ui';
import { WindowIcon, TrashIcon } from './Icons';
import { DeviceFields } from './AudioSheets';
import { Diagnostics } from './Diagnostics';
import { useStore } from '../lib/store';
import { appsHost } from '../lib/regions';
import {
  settingsStore,
  updateSettings,
  activeProfile,
  clearHistory,
  resetAllLocalData,
  openCompactWindow,
  isCompactWindow,
  addCallerId,
  removeCallerId,
  updateCallerIdLabel
} from '../lib/controller';
import type { ThemePreference } from '../lib/storage';

export function CallerIdSection() {
  const { callerIds } = useStore(settingsStore);
  const [number, setNumber] = useState('');
  const [label, setLabel] = useState('');
  const add = () => {
    if (addCallerId(number, label)) {
      setNumber('');
      setLabel('');
    }
  };
  return (
    <>
      <div className="group-header">Ausgehende Nummern</div>
      <div className="group">
        <Collapsible
          title={callerIds.length === 0 ? 'Standard der Organisation' : `${callerIds.length} ${callerIds.length === 1 ? 'Nummer' : 'Nummern'} hinterlegt`}
          defaultOpen={callerIds.length > 0}
        >
          {callerIds.map((c) => (
            <div className="field" key={c.id}>
              <span className="field-label mono">{c.number}</span>
              <input value={c.label} placeholder="Angezeigter Name" aria-label={`Angezeigter Name für ${c.number}`} onChange={(e) => updateCallerIdLabel(c.id, e.target.value)} />
              <button className="round-action danger" onClick={() => removeCallerId(c.id)} aria-label={`${c.number} entfernen`}>
                <TrashIcon size={13} />
              </button>
            </div>
          ))}
          <div className="field">
            <label htmlFor="cid-new">Neue Nummer</label>
            <input id="cid-new" inputMode="tel" value={number} placeholder="+49 …" onChange={(e) => setNumber(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          </div>
          <div className="field">
            <label htmlFor="cid-label">Name</label>
            <input id="cid-label" value={label} placeholder="z. B. Toni Bauer" onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          </div>
          <button className="button-row" onClick={add} disabled={!number.trim()}>
            Nummer hinzufügen
          </button>
        </Collapsible>
      </div>
      <div className="group-footer">
        Gilt für alle Profile. Auswahl oben über „Telefon von …“; ohne Auswahl gilt der Standard der Organisation (zugewiesene DID bzw. Nummer des Trunks). Nummer und Name werden als{' '}
        <code>callerId</code>/<code>callerIdName</code> übergeben. Ob sie beim Empfänger erscheinen, entscheidet der Trunk bzw. Carrier – zuverlässig sind meist nur Nummern der eigenen
        Organisation.
      </div>
    </>
  );
}

export function RoleSection() {
  const settings = useStore(settingsStore);
  return (
    <>
      <div className="group-header">Rollenwechsel</div>
      <div className="group">
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Automatisch per Fensterfokus
          </span>
          <Switch on={settings.autoRoleSwitch} label="Automatischer Rollenwechsel" onChange={(v) => updateSettings({ autoRoleSwitch: v })} />
        </div>
      </div>
      <div className="group-footer">
        <b>Customer Mode</b> (Fokus auf dieser App): Caller an, Agent-Mikrofon stumm. <b>Agent Mode</b> (Fokus woanders): Caller stumm, Agent-Mikrofon an. Das Agent-Mikrofon wird
        gesteuert, sobald unter Genesys Cloud die Agent-Organisation angemeldet ist.
        <br />
        <b>Tipp gegen Echo:</b> Tab des Agent Desktops stummschalten (Rechtsklick auf den Tab → „Website stummschalten“), sonst spielt er deine eigene Kundenstimme ab.
      </div>
    </>
  );
}

export function AudioSection() {
  const settings = useStore(settingsStore);
  return (
    <>
      <div className="group-header">Audio</div>
      <DeviceFields />
      <div className="group">
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Tastentöne (nur lokal)
          </span>
          <Switch on={settings.dtmfTones} label="Tastentöne" onChange={(v) => updateSettings({ dtmfTones: v })} />
        </div>
      </div>
    </>
  );
}

export function AppearanceSection() {
  const settings = useStore(settingsStore);
  return (
    <>
      <div className="group-header">Erscheinungsbild</div>
      <div className="group">
        <div className="field">
          <span className="field-label">Modus</span>
          <div className="segmented" style={{ margin: 0, width: 210 }}>
            {(
              [
                ['system', 'Auto'],
                ['light', 'Hell'],
                ['dark', 'Dunkel']
              ] as [ThemePreference, string][]
            ).map(([value, label]) => (
              <button key={value} className={settings.theme === value ? 'active' : ''} onClick={() => updateSettings({ theme: value })}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {!isCompactWindow && (
          <button className="button-row" onClick={openCompactWindow}>
            <WindowIcon size={18} /> Als schmales Fenster öffnen
          </button>
        )}
      </div>
      {!isCompactWindow && <div className="group-footer">Das schmale Fenster übernimmt Telefon- und Chat-Verbindungen; dieser Tab geht dann offline.</div>}
    </>
  );
}

export function PrivacySection() {
  const settings = useStore(settingsStore);
  return (
    <>
      <div className="group-header">Datenschutz & Speicher</div>
      <div className="group">
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Anmeldung im Tab merken
          </span>
          <Switch on={settings.keepTokensInSession} label="Anmeldung im Tab merken" onChange={(v) => updateSettings({ keepTokensInSession: v })} />
        </div>
        <button
          className="button-row destructive"
          onClick={() => {
            if (window.confirm('Anrufverlauf löschen?')) clearHistory();
          }}
        >
          Anrufverlauf löschen
        </button>
        <button
          className="button-row destructive"
          onClick={() => {
            if (window.confirm('Alle lokalen Daten (Profile, Favoriten, Verlauf, Chats, E-Mails, Audio-Bibliothek) löschen und abmelden?')) void resetAllLocalData();
          }}
        >
          Alle lokalen Daten löschen
        </button>
      </div>
      <div className="group-footer">
        Access Tokens liegen nur im Arbeitsspeicher; optional im sessionStorage dieses Tabs (wird beim Schließen gelöscht). Einstellungen, Chats und E-Mails liegen im localStorage, Audiodateien in
        IndexedDB. Es gibt keine zentrale Datenbank und kein Tracking.
      </div>
    </>
  );
}

export function DiagnosticsSection() {
  const settings = useStore(settingsStore);
  return (
    <>
      <div className="group">
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Protokoll anzeigen
          </span>
          <Switch on={settings.showDiagnostics} label="Protokoll anzeigen" onChange={(v) => updateSettings({ showDiagnostics: v })} />
        </div>
      </div>
      {settings.showDiagnostics && <Diagnostics />}
    </>
  );
}

export function VersionFooter() {
  return (
    <div className="group-footer" style={{ marginTop: 0, textAlign: 'center', paddingBottom: 30 }}>
      Genesys Demo Caller {__APP_VERSION__} ·{' '}
      <a href={`${appsHost(activeProfile().region)}`} target="_blank" rel="noreferrer noopener" style={{ color: 'var(--blue)' }}>
        Genesys Cloud öffnen
      </a>
    </div>
  );
}
