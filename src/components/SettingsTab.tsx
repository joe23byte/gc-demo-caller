import { useState, type ReactNode } from 'react';
import { Switch, copyText, initials, useNow } from './ui';
import { ChevronRightIcon, CopyIcon, WindowIcon, InfoIcon, TrashIcon } from './Icons';
import { DeviceFields } from './AudioSheets';
import { Diagnostics } from './Diagnostics';
import { useStore } from '../lib/store';
import { REGIONS, regionLabel, appsHost } from '../lib/regions';
import { redirectUri, cancelPopupLogin } from '../lib/auth';
import type { OrgRole } from '../lib/auth';
import { phone, WEBRTC_STATION_TYPE } from '../lib/phone';
import { agentLink } from '../lib/agent';
import {
  settingsStore,
  profilesStore,
  authStore,
  updateSettings,
  updateProfile,
  activeProfile,
  selectProfile,
  addProfile,
  deleteProfile,
  login,
  logout,
  loginWithManualToken,
  connectPhone,
  clearHistory,
  resetAllLocalData,
  openCompactWindow,
  isCompactWindow,
  addCallerId,
  removeCallerId,
  showToast,
  type OrgSession
} from '../lib/controller';
import type { ConnectionProfile, ThemePreference } from '../lib/storage';

function Collapsible({ title, children, defaultOpen = false, trailing }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean; trailing?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', background: 'var(--surface)' }}>
        <button className={`disclosure${open ? ' open' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open}>
          <span style={{ flex: 1 }}>{title}</span>
          <ChevronRightIcon size={16} className="chev" />
        </button>
        {trailing && <div style={{ paddingRight: 16 }}>{trailing}</div>}
      </div>
      <div className={`collapse${open ? ' open' : ''}`}>
        <div>{children}</div>
      </div>
    </>
  );
}

function formatExpiry(expiresAt: number | undefined, now: number) {
  if (!expiresAt) return 'unbekannt';
  const minutes = Math.round((expiresAt - now) / 60000);
  if (minutes <= 0) return 'abgelaufen';
  if (minutes < 90) return `noch ${minutes} min`;
  return `noch ${Math.round(minutes / 60)} h`;
}

function SessionCard({ session, onLogout }: { session: OrgSession; onLogout: () => void }) {
  const now = useNow(30_000);
  return (
    <>
      <div className="row">
        <div className="user-card" style={{ flex: 1, minWidth: 0 }}>
          <div className="avatar" style={{ ['--c' as string]: session.role === 'caller' ? '#34c759' : '#5e5ce6' }}>
            {initials(session.user.name)}
          </div>
          <div className="row-main">
            <div className="title">{session.user.name}</div>
            <div className="subtitle">
              {session.organization?.name ?? 'Organisation'} · {regionLabel(session.region)}
            </div>
            <div className="subtitle">
              {session.user.email ? `${session.user.email} · ` : ''}
              {session.manual ? 'manueller Token' : `Token ${formatExpiry(session.expiresAt, now)}`}
            </div>
          </div>
        </div>
      </div>
      <button className="button-row destructive" onClick={onLogout}>
        Abmelden
      </button>
    </>
  );
}

function LoginBlock({ role, cfg }: { role: OrgRole; cfg: { region: string; clientId: string } }) {
  const auth = useStore(authStore);
  const [token, setToken] = useState('');
  const session = auth[role];
  const busy = role === 'caller' ? auth.callerBusy : auth.agentBusy;
  const error = role === 'caller' ? auth.callerError : auth.agentError;

  return (
    <>
      {session ? (
        <SessionCard session={session} onLogout={() => void logout(role)} />
      ) : (
        <>
          <button className="button-row primary" disabled={busy || !cfg.clientId.trim()} onClick={() => login(role)}>
            {busy ? (
              <>
                <span className="spinner" /> Warte auf Anmeldung …
              </>
            ) : (
              'Bei Genesys Cloud anmelden'
            )}
          </button>
          {busy && (
            <button
              className="button-row"
              onClick={() => {
                cancelPopupLogin();
                authStore.set(role === 'caller' ? { callerBusy: false } : { agentBusy: false });
              }}
            >
              Abbrechen
            </button>
          )}
          {!busy && cfg.clientId.trim() && (
            <button className="button-row" onClick={() => login(role, { forceLogin: true })}>
              Mit anderem Benutzer anmelden
            </button>
          )}
        </>
      )}
      {error && (
        <div className="row" style={{ display: 'block', fontSize: 14, color: 'var(--red)', lineHeight: 1.4 }}>
          {error}
          {/blockiert/.test(error) && !session && (
            <div style={{ marginTop: 6 }}>
              <button className="text-button" style={{ fontSize: 14, padding: 0 }} onClick={() => login(role, { mode: 'redirect' })}>
                Stattdessen im selben Fenster anmelden
              </button>
            </div>
          )}
        </div>
      )}
      {!session && (
        <Collapsible title={<span style={{ fontSize: 15, color: 'var(--label-2)' }}>Technischer Test: Access Token manuell</span>}>
          <div className="field stacked">
            <label htmlFor={`${role}-token`}>User Access Token (wird nur im Arbeitsspeicher gehalten)</label>
            <textarea
              id={`${role}-token`}
              value={token}
              autoComplete="off"
              spellCheck={false}
              placeholder="eyJ… oder Bearer …"
              onChange={(e) => setToken(e.target.value)}
            />
            <button
              className="pill-button secondary"
              style={{ marginTop: 8, minHeight: 40 }}
              disabled={!token.trim() || busy}
              onClick={() => {
                void loginWithManualToken(role, token);
                setToken('');
              }}
            >
              Token verwenden
            </button>
          </div>
        </Collapsible>
      )}
    </>
  );
}

function StationSection() {
  const state = useStore(phone.store);
  const auth = useStore(authStore);
  const [busyId, setBusyId] = useState<string | null>(null);
  if (!auth.caller) return null;
  const station = state.station;
  const isWebRtc = station?.type === WEBRTC_STATION_TYPE;
  const statusLabel: Record<string, string> = {
    offline: 'Getrennt',
    connecting: 'Verbinde …',
    ready: 'Verbunden',
    reconnecting: 'Verbindung wird wiederhergestellt …',
    error: 'Fehler'
  };

  const associate = async (id: string) => {
    setBusyId(id);
    try {
      await phone.associateStation(id);
      showToast('WebRTC-Telefon zugeordnet', 'success');
    } catch (error) {
      const status = (error as { status?: number })?.status;
      showToast(
        status === 403
          ? 'Keine Berechtigung zur Zuordnung. Bitte das Telefon einmalig in Genesys Cloud (Anrufe → Telefondetails) auswählen.'
          : 'Zuordnung fehlgeschlagen – Details in der Diagnose.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="group-header">WebRTC-Telefon</div>
      <div className="group">
        <div className="field">
          <span className="field-label">Verbindung</span>
          <span className="value" style={{ color: state.status === 'ready' ? 'var(--green)' : state.status === 'error' ? 'var(--red)' : undefined }}>
            {statusLabel[state.status]}
          </span>
        </div>
        {state.statusDetail && (
          <div className="row" style={{ fontSize: 14, color: 'var(--red)', display: 'block' }}>
            {state.statusDetail}
          </div>
        )}
        <div className="field">
          <span className="field-label">Telefon</span>
          <span className="value" style={{ color: station && !isWebRtc ? 'var(--orange)' : undefined }}>
            {station ? `${station.name}${isWebRtc ? '' : ' (kein WebRTC)'}` : state.status === 'ready' ? 'Nicht zugeordnet' : '–'}
          </span>
        </div>
        {isWebRtc && (
          <div className="field">
            <span className="field-label">Persistent</span>
            <span className="value">{state.persistentConnection ? 'Persistente Verbindung aktiv' : 'Aus'}</span>
          </div>
        )}
        {state.status === 'ready' &&
          state.stations
            .filter((s) => s.id !== station?.id)
            .map((s) => (
              <div className="row" key={s.id}>
                <div className="row-main">
                  <div className="title">{s.name}</div>
                  <div className="subtitle">Dein WebRTC-Telefon{s.status === 'ASSOCIATED' ? ' · anderweitig zugeordnet' : ''}</div>
                </div>
                <button className="text-button bold" disabled={!!busyId} onClick={() => void associate(s.id)}>
                  {busyId === s.id ? <span className="spinner" /> : 'Verwenden'}
                </button>
              </div>
            ))}
        {(state.status === 'offline' || state.status === 'error') && (
          <button className="button-row" onClick={() => void connectPhone()}>
            Neu verbinden
          </button>
        )}
        {state.status === 'ready' && (
          <button className="button-row" onClick={() => void phone.refreshStation()}>
            Erneut prüfen
          </button>
        )}
      </div>
      {state.status === 'ready' && !isWebRtc && state.stationsLoaded && state.stations.length === 0 && (
        <div className="notice warn">
          Für diesen Benutzer wurde kein WebRTC-Telefon gefunden. Ein Telefonie-Administrator muss unter <b>Telefonie → Telefonverwaltung</b> ein Telefon vom Typ
          „Genesys Cloud WebRTC Phone“ für diesen Benutzer anlegen (siehe Hilfe ⓘ).
        </div>
      )}
      {state.status === 'ready' && station && !isWebRtc && (
        <div className="notice warn">Das zugeordnete Telefon ist kein WebRTC-Telefon. Anrufe würden dort klingeln. Bitte oben ein WebRTC-Telefon wählen.</div>
      )}
    </>
  );
}

function ProfileFields({ profile }: { profile: ConnectionProfile }) {
  const auth = useStore(authStore);
  const locked = !!auth.caller;
  const set = (patch: Partial<ConnectionProfile>) => updateProfile(profile.id, patch);
  return (
    <>
      <div className="group-header">Caller-Organisation</div>
      <div className="group">
        <div className="field">
          <label htmlFor="p-name">Profilname</label>
          <input id="p-name" value={profile.name} onChange={(e) => set({ name: e.target.value })} placeholder="z. B. Demo DACH" />
        </div>
        <div className="field">
          <label htmlFor="p-region">Region</label>
          <select id="p-region" value={profile.region} disabled={locked} onChange={(e) => set({ region: e.target.value })}>
            {REGIONS.map((r) => (
              <option key={r.host} value={r.host}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="p-client">Client ID</label>
          <input
            id="p-client"
            className="mono"
            value={profile.clientId}
            disabled={locked}
            autoComplete="off"
            spellCheck={false}
            placeholder="OAuth Client ID"
            onChange={(e) => set({ clientId: e.target.value.trim() })}
          />
        </div>
        <div className="field">
          <label htmlFor="p-org">Org-ID</label>
          <input id="p-org" className="mono" value={profile.organizationId} autoComplete="off" spellCheck={false} placeholder="optional" onChange={(e) => set({ organizationId: e.target.value.trim() })} />
        </div>
        <div className="field">
          <span className="field-label">Redirect URI</span>
          <span className="value mono">{redirectUri()}</span>
          <button className="round-action" onClick={() => void copyText(redirectUri(), 'Redirect URI kopiert')} aria-label="Redirect URI kopieren">
            <CopyIcon size={17} />
          </button>
        </div>
        <LoginBlock role="caller" cfg={profile} />
      </div>
      <div className="group-footer">
        OAuth-Client vom Typ <b>Code Authorization</b> (PKCE, ohne Client Secret) in der Caller-Organisation anlegen und die Redirect URI exakt so eintragen.
      </div>
      {auth.caller?.orgMismatch && <div className="notice warn">Die angemeldete Organisation ({auth.caller.organization?.name}) entspricht nicht der eingetragenen Organization ID.</div>}

      <StationSection />
    </>
  );
}

function CallerIdSection({ profile }: { profile: ConnectionProfile }) {
  const [number, setNumber] = useState('');
  const [label, setLabel] = useState('');
  const set = (patch: Partial<ConnectionProfile>) => updateProfile(profile.id, patch);
  const add = () => {
    if (addCallerId(number, label)) {
      setNumber('');
      setLabel('');
    }
  };
  return (
    <>
      <div className="group-header">Ausgehende Nummern (optional)</div>
      <div className="group">
        <Collapsible
          title={profile.callerIds.length === 0 ? 'Standard der Organisation' : `${profile.callerIds.length} ${profile.callerIds.length === 1 ? 'Nummer' : 'Nummern'} hinterlegt`}
          defaultOpen={profile.callerIds.length > 0}
        >
          {profile.callerIds.map((c) => (
            <div className="field" key={c.id}>
              <span className="field-label mono">{c.number}</span>
              <input
                value={c.label}
                placeholder="Bezeichnung"
                aria-label={`Bezeichnung für ${c.number}`}
                onChange={(e) => set({ callerIds: profile.callerIds.map((o) => (o.id === c.id ? { ...o, label: e.target.value } : o)) })}
              />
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
            <label htmlFor="cid-label">Bezeichnung</label>
            <input id="cid-label" value={label} placeholder="optional, z. B. Hotline" onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          </div>
          <button className="button-row" onClick={add} disabled={!number.trim()}>
            Nummer hinzufügen
          </button>
          <div className="field">
            <label htmlFor="p-cidname">Anrufername</label>
            <input id="p-cidname" value={profile.callerIdName} placeholder="Standard der Organisation" onChange={(e) => set({ callerIdName: e.target.value })} />
          </div>
        </Collapsible>
      </div>
      <div className="group-footer">
        Auswahl auf dem Tastenfeld unten links; ohne Auswahl gilt der Standard der Organisation (zugewiesene DID bzw. Nummer des Trunks). Die Nummer wird als <code>callerId</code>{' '}
        übergeben. Ob sie beim Empfänger erscheint, entscheidet der Trunk bzw. Carrier – zuverlässig sind meist nur Nummern der eigenen Organisation.
      </div>
    </>
  );
}

function AgentSection({ profile }: { profile: ConnectionProfile }) {
  const auth = useStore(authStore);
  const settings = useStore(settingsStore);
  const agent = useStore(agentLink.store);
  const locked = !!auth.agent;
  const set = (patch: Partial<ConnectionProfile['agent']>) => updateProfile(profile.id, { agent: { ...profile.agent, ...patch } });

  const status = !profile.agent.enabled
    ? null
    : !auth.agent
      ? { text: 'Nicht angemeldet', color: 'var(--orange)' }
      : agent.call
        ? { text: `Gekoppelt · Mikrofon ${agent.call.muted ? 'stumm' : 'aktiv'}`, color: 'var(--green)' }
        : { text: 'Bereit · wartet auf Interaktion', color: 'var(--green)' };

  return (
    <>
      <div className="group-header">Agent-Mikrofon & Rollenwechsel</div>
      <div className="group">
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Agent-Mikrofon steuern
            {status && (
              <span className="field-sub" style={{ color: status.color }}>
                {status.text}
              </span>
            )}
          </span>
          <Switch
            on={profile.agent.enabled}
            label="Agent-Mikrofon steuern"
            onChange={(v) => {
              if (!v && auth.agent) void logout('agent');
              set({ enabled: v });
            }}
          />
        </div>
        {profile.agent.enabled && (
          <>
            <div className="field">
              <label htmlFor="a-region">Region</label>
              <select id="a-region" value={profile.agent.region} disabled={locked} onChange={(e) => set({ region: e.target.value })}>
                {REGIONS.map((r) => (
                  <option key={r.host} value={r.host}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="a-client">Client ID</label>
              <input id="a-client" className="mono" value={profile.agent.clientId} disabled={locked} autoComplete="off" spellCheck={false} placeholder="OAuth Client ID" onChange={(e) => set({ clientId: e.target.value.trim() })} />
            </div>
            <div className="field">
              <label htmlFor="a-org">Org-ID</label>
              <input id="a-org" className="mono" value={profile.agent.organizationId} autoComplete="off" spellCheck={false} placeholder="optional" onChange={(e) => set({ organizationId: e.target.value.trim() })} />
            </div>
            <LoginBlock role="agent" cfg={profile.agent} />
            {auth.agent && (
              <>
                <div className="field">
                  <span className="field-label">Interaktion</span>
                  <span className="value">
                    {agent.call ? `Aktiv${agent.call.remote ? ` · ${agent.call.remote}` : ''}` : agent.polling ? 'Keine aktive Sprachinteraktion' : 'Überwachung gestoppt'}
                  </span>
                </div>
                {agent.lastError && (
                  <div className="row" style={{ fontSize: 14, color: 'var(--red)', display: 'block' }}>
                    {agent.lastError}
                  </div>
                )}
                {agent.call && (
                  <button className="button-row" onClick={() => void agentLink.setMicMuted(!agent.call!.muted)}>
                    Agent-Mikrofon {agent.call.muted ? 'aktivieren' : 'stummschalten'} (Test)
                  </button>
                )}
                {!agent.polling && (
                  <button className="button-row" onClick={() => auth.agent && agentLink.start(auth.agent.apis, auth.agent.user.id)}>
                    Überwachung neu starten
                  </button>
                )}
              </>
            )}
          </>
        )}
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Automatisch per Fensterfokus
          </span>
          <Switch on={settings.autoRoleSwitch} label="Automatischer Rollenwechsel" onChange={(v) => updateSettings({ autoRoleSwitch: v })} />
        </div>
      </div>
      {auth.agent?.orgMismatch && <div className="notice warn">Die angemeldete Agent-Organisation entspricht nicht der eingetragenen Organization ID.</div>}
      <div className="group-footer">
        <b>Customer Mode</b> (Fokus auf dieser App): Caller an, Agent-Mikrofon stumm. <b>Agent Mode</b> (Fokus woanders): Caller stumm, Agent-Mikrofon an – gesteuert über die
        Conversations API, dafür hier als Agent anmelden.
        {!profile.agent.enabled && <> Ohne Agent-Anmeldung bleibt das Agent-Mikrofon offen; mit gemeinsamem Headset hörst du dich dann doppelt.</>}
        <br />
        <b>Tipp gegen Echo:</b> Tab des Agent Desktops stummschalten (Rechtsklick auf den Tab → „Website stummschalten“), sonst spielt er deine eigene Kundenstimme ab.
      </div>
    </>
  );
}

export function SettingsTab({ onOpenHelp }: { onOpenHelp: () => void }) {
  const settings = useStore(settingsStore);
  const profiles = useStore(profilesStore);
  const auth = useStore(authStore);
  const profile = profiles.find((p) => p.id === settings.activeProfileId) ?? activeProfile();

  return (
    <div className="screen">
      <div className="nav-row" />
      <h1 className="large-title">Einstellungen</h1>

      {!auth.caller && !profile.clientId && (
        <div className="notice">
          <b>Erste Schritte:</b> OAuth-Client in der Caller-Organisation anlegen, Client ID hier eintragen und anmelden.
          <div className="notice-actions">
            <button onClick={onOpenHelp}>
              <InfoIcon size={14} style={{ verticalAlign: '-2px' }} /> Einrichtungsanleitung öffnen
            </button>
          </div>
        </div>
      )}

      <div className="group-header">Verbindungsprofil</div>
      <div className="group">
        <div className="field">
          <label htmlFor="profile-select">Profil</label>
          <select id="profile-select" value={profile.id} onChange={(e) => void selectProfile(e.target.value)}>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name || 'Unbenannt'}
              </option>
            ))}
          </select>
        </div>
        <button className="button-row" onClick={() => void addProfile()}>
          Neues Profil
        </button>
        <button className="button-row" onClick={() => void addProfile(profile)}>
          Profil duplizieren
        </button>
        {profiles.length > 1 && (
          <button
            className="button-row destructive"
            onClick={() => {
              if (window.confirm(`Profil „${profile.name}“ löschen?`)) void deleteProfile(profile.id);
            }}
          >
            Profil löschen
          </button>
        )}
      </div>

      <ProfileFields profile={profile} key={profile.id} />
      <AgentSection profile={profile} key={`agent-${profile.id}`} />
      <CallerIdSection profile={profile} key={`cid-${profile.id}`} />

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

      <div className="group-header">Darstellung</div>
      <div className="group">
        <div className="field">
          <label htmlFor="persona-name">Persona</label>
          <input id="persona-name" value={settings.personaName} maxLength={40} placeholder="z. B. Max Mustermann" onChange={(e) => updateSettings({ personaName: e.target.value })} />
        </div>
        <div className="field">
          <span className="field-label">Erscheinung</span>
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
      <div className="group-footer">
        Die Persona erscheint oben als „Telefon von …“.{!isCompactWindow && ' Das schmale Fenster übernimmt die Telefonverbindung; dieser Tab geht dann offline.'}
      </div>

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
            if (window.confirm('Alle lokalen Daten (Profile, Favoriten, Verlauf, Audio-Bibliothek) löschen und abmelden?')) void resetAllLocalData();
          }}
        >
          Alle lokalen Daten löschen
        </button>
      </div>
      <div className="group-footer">
        Access Tokens liegen nur im Arbeitsspeicher; optional im sessionStorage dieses Tabs (wird beim Schließen gelöscht). Einstellungen liegen im localStorage, Audiodateien in IndexedDB. Es gibt
        keine zentrale Datenbank und kein Tracking.
      </div>

      <div className="group-header">Diagnose</div>
      <div className="group">
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Diagnosebereich anzeigen
          </span>
          <Switch on={settings.showDiagnostics} label="Diagnosebereich anzeigen" onChange={(v) => updateSettings({ showDiagnostics: v })} />
        </div>
      </div>
      {settings.showDiagnostics && <Diagnostics />}

      <div className="group-footer" style={{ marginTop: 0, textAlign: 'center', paddingBottom: 30 }}>
        Genesys Demo Caller {__APP_VERSION__} ·{' '}
        <a href={`${appsHost(profile.region)}`} target="_blank" rel="noreferrer noopener" style={{ color: 'var(--blue)' }}>
          Genesys Cloud öffnen
        </a>
      </div>
    </div>
  );
}

