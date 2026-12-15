import { useState } from 'react';
import { Collapsible, Switch, copyText, initials, useNow } from './ui';
import { CopyIcon, InfoIcon } from './Icons';
import { useStore } from '../lib/store';
import { REGIONS, regionLabel } from '../lib/regions';
import { redirectUri, cancelPopupLogin } from '../lib/auth';
import type { OrgRole } from '../lib/auth';
import { phone, WEBRTC_STATION_TYPE } from '../lib/phone';
import { agentLink } from '../lib/agent';
import {
  settingsStore,
  profilesStore,
  authStore,
  updateProfile,
  activeProfile,
  selectProfile,
  addProfile,
  deleteProfile,
  login,
  logout,
  loginWithManualToken,
  connectPhone,
  showToast,
  type OrgSession
} from '../lib/controller';
import type { ConnectionProfile } from '../lib/storage';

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

export function StationSection() {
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

export function ProfileFields({ profile }: { profile: ConnectionProfile }) {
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

export function AgentSection({ profile }: { profile: ConnectionProfile }) {
  const auth = useStore(authStore);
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
      <div className="group-header">Agent-Organisation</div>
      <div className="group">
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Agent-Anmeldung verwenden
            {status && (
              <span className="field-sub" style={{ color: status.color }}>
                {status.text}
              </span>
            )}
          </span>
          <Switch
            on={profile.agent.enabled}
            label="Agent-Anmeldung verwenden"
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
      </div>
      {auth.agent?.orgMismatch && <div className="notice warn">Die angemeldete Agent-Organisation entspricht nicht der eingetragenen Organization ID.</div>}
      <div className="group-footer">
        Wird für zwei Dinge gebraucht: Beim Rollenwechsel schaltet die App das Mikrofon des Agenten stumm (Customer Mode) bzw. wieder an (Agent Mode), und die Mail-App legt hierüber
        eingehende E-Mails an und holt die Antworten ab. Dafür als derselbe Agent anmelden, der die Demo-Interaktionen annimmt.
        {!profile.agent.enabled && <> Ohne Agent-Anmeldung bleibt das Agent-Mikrofon offen und Mail ist nicht verfügbar.</>}
      </div>
    </>
  );
}

/** Profile picker plus caller and agent organization, shown on the "Genesys Cloud" page of the Settings app. */
export function GenesysSections({ onOpenHelp }: { onOpenHelp: () => void }) {
  const settings = useStore(settingsStore);
  const profiles = useStore(profilesStore);
  const auth = useStore(authStore);
  const profile = profiles.find((p) => p.id === settings.activeProfileId) ?? activeProfile();

  return (
    <>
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
      <div className="group-footer">Ein Profil bündelt Organisationen, Kunden-App-Branding, Messaging- und Mail-Konfiguration – z. B. ein Profil pro Kunde oder Demo.</div>

      <ProfileFields profile={profile} key={profile.id} />
      <AgentSection profile={profile} key={`agent-${profile.id}`} />
    </>
  );
}
