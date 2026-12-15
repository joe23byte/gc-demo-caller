import { useRef, useState, type ReactNode } from 'react';
import { useStore } from '../../lib/store';
import { REGIONS } from '../../lib/regions';
import { phone, WEBRTC_STATION_TYPE } from '../../lib/phone';
import { messaging, CHANNEL_LABELS, type ConnectionStatus } from '../../lib/messaging';
import { mailbox, mailBlocker, accountBlocker, discoverMailServers, testMailAccount } from '../../lib/email';
import { authStore, profilesStore, settingsStore, activeProfile, updateActiveProfile, updatePersona, updateSettings, personaName, showToast } from '../../lib/controller';
import { openSheet } from '../../lib/os';
import { CHANNEL_IDS, DEFAULT_BRAND, WALLPAPERS, type BrandConfig, type ChannelId, type MailAccount, type MailSecurity, type Wallpaper } from '../../lib/storage';
import { Switch, Collapsible, initials } from '../ui';
import { InfoIcon, BugIcon, PersonIcon } from '../Icons';
import { AppIconArt, BrandArt } from '../os/AppIcons';
import { appLabel } from '../os/HomeScreen';
import { GenesysSections } from '../ProfilesTab';
import { RoleSection, CallerIdSection, AudioSection, AppearanceSection, PrivacySection, DiagnosticsSection, VersionFooter } from '../SettingsTab';
import { createNav, navPop, navPush, navReset, StackView, useRoute } from './nav';
import { BackIcon, ChevronGlyph, SearchGlyph } from './common';

type Page = 'root' | 'persona' | 'genesys' | 'phone' | 'messaging' | 'mail' | 'brand' | 'display' | 'privacy' | 'diagnostics';
const PAGES: Page[] = ['persona', 'genesys', 'phone', 'messaging', 'mail', 'brand', 'display', 'privacy', 'diagnostics'];
const nav = createNav<Page>('root');

/* ---------------- Building blocks ---------------- */

function Glyph({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="set-glyph" style={{ background: color }}>
      {children}
    </span>
  );
}

function NavRow({ icon, label, value, badge, onClick }: { icon: ReactNode; label: string; value?: ReactNode; badge?: boolean; onClick: () => void }) {
  return (
    <button className="set-row" onClick={onClick}>
      {icon}
      <span className="set-row-label">{label}</span>
      {value !== undefined && <span className="set-row-value">{value}</span>}
      {badge && <span className="set-badge">1</span>}
      <ChevronGlyph size={14} className="chev" />
    </button>
  );
}

function SubPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="settings-page">
      <div className="settings-nav">
        <button className="settings-back" onClick={() => navPop(nav)} aria-label="Zurück zu Einstellungen">
          <BackIcon size={22} />
        </button>
        <b>{title}</b>
        <span />
      </div>
      <div className="screen settings-scroll">{children}</div>
    </div>
  );
}

const statusText: Record<ConnectionStatus, string> = {
  unconfigured: 'Nicht eingerichtet',
  connecting: 'Verbinde …',
  connected: 'Verbunden',
  offline: 'Getrennt',
  error: 'Fehler'
};
const statusColor: Record<ConnectionStatus, string> = {
  unconfigured: 'var(--label-2)',
  connecting: 'var(--orange)',
  connected: 'var(--green)',
  offline: 'var(--orange)',
  error: 'var(--red)'
};

/* ---------------- Root ---------------- */

function Root() {
  const auth = useStore(authStore);
  const phoneState = useStore(phone.store);
  const chats = useStore(messaging.store);
  const { persona } = useStore(settingsStore);
  useStore(profilesStore);
  const profile = activeProfile();
  const go = (page: Page) => navPush(nav, page);

  const phoneReady = phoneState.status === 'ready' && phoneState.station?.type === WEBRTC_STATION_TYPE;
  const enabledChannels = CHANNEL_IDS.filter((c) => profile.messaging.channels[c].enabled);
  const connected = enabledChannels.filter((c) => chats[c].status === 'connected').length;
  const name = personaName(persona);

  return (
    <div className="settings-page">
      <div className="screen settings-scroll">
        <div className="settings-root-top" />
        <h1 className="large-title">Einstellungen</h1>
        <div className="set-search" aria-hidden="true">
          <SearchGlyph size={15} /> Suchen
        </div>

        <div className="group">
          <button className="set-row persona" onClick={() => go('persona')}>
            <span className="set-persona-avatar">{name ? initials(name) : <PersonIcon size={30} />}</span>
            <span className="set-row-label">
              <b>{name || 'Kunde'}</b>
              <small>Kundenprofil, Telefon, E-Mail</small>
            </span>
            <ChevronGlyph size={14} className="chev" />
          </button>
        </div>

        <div className="group">
          <NavRow
            icon={
              <Glyph color="#ff4f00">
                <svg width={18} height={18} viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
                  <path d="M7 19a5 5 0 0 1-.6-9.96A6.5 6.5 0 0 1 19 8.5a4.5 4.5 0 0 1-.5 10.5z" />
                </svg>
              </Glyph>
            }
            label="Genesys Cloud"
            value={auth.caller ? profile.name || 'Angemeldet' : 'Abgemeldet'}
            badge={!auth.caller}
            onClick={() => go('genesys')}
          />
        </div>

        <div className="group">
          <NavRow icon={<AppIconArt app="phone" brand={profile.brand} size={29} />} label="Telefon" value={phoneReady ? 'Bereit' : auth.caller ? 'Offline' : ''} onClick={() => go('phone')} />
          <NavRow
            icon={<AppIconArt app="whatsapp" brand={profile.brand} size={29} />}
            label="Social Media & Chat"
            value={enabledChannels.length ? `${connected}/${enabledChannels.length}` : 'Aus'}
            onClick={() => go('messaging')}
          />
          <NavRow icon={<AppIconArt app="mail" brand={profile.brand} size={29} />} label="Mail" value={profile.email.enabled ? (mailBlocker() ? 'Unvollständig' : 'Bereit') : 'Aus'} onClick={() => go('mail')} />
          <NavRow icon={<BrandArt brand={profile.brand} size={29} />} label="Kunden-App" value={profile.messaging.channels.app.enabled ? appLabel('app') : 'Aus'} onClick={() => go('brand')} />
        </div>

        <div className="group">
          <NavRow
            icon={
              <Glyph color="#0a84ff">
                <span style={{ fontSize: 13, fontWeight: 700 }}>AA</span>
              </Glyph>
            }
            label="Anzeige & Hintergrund"
            onClick={() => go('display')}
          />
          <NavRow
            icon={
              <Glyph color="#3478f6">
                <svg width={17} height={17} viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
                  <path d="M12 2.5l7.5 3v6c0 4.8-3.2 8.7-7.5 10-4.3-1.3-7.5-5.2-7.5-10v-6z" />
                </svg>
              </Glyph>
            }
            label="Datenschutz & Speicher"
            onClick={() => go('privacy')}
          />
          <NavRow
            icon={
              <Glyph color="#8e8e93">
                <BugIcon size={17} />
              </Glyph>
            }
            label="Diagnose"
            onClick={() => go('diagnostics')}
          />
        </div>

        <div className="group">
          <NavRow
            icon={
              <Glyph color="#34c759">
                <InfoIcon size={18} />
              </Glyph>
            }
            label="Hilfe & Einrichtung"
            onClick={() => openSheet('help')}
          />
        </div>
        <VersionFooter />
      </div>
    </div>
  );
}

/* ---------------- Pages ---------------- */

function PersonaPage() {
  const { persona } = useStore(settingsStore);
  const field = (key: keyof typeof persona, label: string, props: { placeholder?: string; inputMode?: 'tel' | 'email'; type?: string } = {}) => (
    <div className="field">
      <label htmlFor={`persona-${key}`}>{label}</label>
      <input id={`persona-${key}`} value={persona[key]} onChange={(e) => updatePersona({ [key]: e.target.value })} autoComplete="off" {...props} />
    </div>
  );
  return (
    <SubPage title="Kundenprofil">
      <div className="set-hero">
        <span className="set-persona-avatar big">{initials(personaName(persona) || 'K')}</span>
        <b>{personaName(persona) || 'Kunde'}</b>
        <small>{persona.email}</small>
      </div>
      <div className="group">
        {field('firstName', 'Vorname')}
        {field('lastName', 'Nachname')}
        {field('phone', 'Telefon', { inputMode: 'tel', placeholder: '+49 …' })}
        {field('email', 'E-Mail', { inputMode: 'email', type: 'email' })}
        {field('customerId', 'Kundennr.', { placeholder: 'optional' })}
      </div>
      <div className="group-footer">
        Der simulierte Kunde, der dieses iPhone benutzt. Name, Telefon, E-Mail und Kundennummer gehen bei Chats als Custom Attributes (<code>customerName</code>, <code>customerEmail</code>,{' '}
        <code>customerId</code> …) mit und sind Absender der E-Mails. Gilt für alle Profile.
      </div>
    </SubPage>
  );
}

function PhonePage() {
  return (
    <SubPage title="Telefon">
      <div className="group">
        <NavRow
          icon={
            <Glyph color="#ff4f00">
              <PersonIcon size={17} />
            </Glyph>
          }
          label="Anmeldung & WebRTC-Telefon"
          onClick={() => navPush(nav, 'genesys')}
        />
      </div>
      <CallerIdSection />
      <RoleSection />
      <AudioSection />
      <div style={{ height: 30 }} />
    </SubPage>
  );
}

function MessagingPage() {
  useStore(profilesStore);
  const chats = useStore(messaging.store);
  const profile = activeProfile();
  const m = profile.messaging;
  const setChannel = (channel: ChannelId, patch: Partial<{ enabled: boolean; deploymentId: string }>) => updateActiveProfile({ messaging: { channels: { [channel]: patch } } });

  return (
    <SubPage title="Social Media & Chat">
      <div className="group-header">Genesys Cloud Messenger</div>
      <div className="group">
        <div className="field">
          <label htmlFor="m-region">Region</label>
          <select id="m-region" value={m.region} onChange={(e) => updateActiveProfile({ messaging: { region: e.target.value } })}>
            {REGIONS.map((r) => (
              <option key={r.host} value={r.host}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="m-deployment">Deployment</label>
          <input
            id="m-deployment"
            className="mono"
            value={m.deploymentId}
            placeholder="Deployment-ID"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => updateActiveProfile({ messaging: { deploymentId: e.target.value.trim() } })}
          />
        </div>
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Bot begrüßt beim Öffnen
            <span className="field-sub">Sendet ein Join-Event, wenn ein leerer Chat geöffnet wird</span>
          </span>
          <Switch on={m.autoStart} label="Bot begrüßt beim Öffnen" onChange={(v) => updateActiveProfile({ messaging: { autoStart: v } })} />
        </div>
      </div>
      <div className="group-footer">
        Alle Kanäle laufen über die Web Messaging Guest API eines Messenger-Deployments der Demo-Organisation – ohne Login, nur mit Deployment-ID (Admin → Message → Messenger Deployments). Für
        „Bot begrüßt“ im Deployment unter Messenger-Konfiguration „Auto-Start“ aktivieren.
      </div>

      <div className="group-header">Kanäle</div>
      <div className="group">
        {CHANNEL_IDS.map((c) => {
          const state = chats[c];
          return (
            <div className="field" key={c}>
              <AppIconArt app={c} brand={profile.brand} size={29} />
              <span className="field-label" style={{ flex: 1, width: 'auto' }}>
                {c === 'app' ? `Kunden-App (${appLabel('app')})` : CHANNEL_LABELS[c]}
                <span className="field-sub" style={{ color: m.channels[c].enabled ? statusColor[state.status] : undefined }}>
                  {m.channels[c].enabled ? (state.error && state.status !== 'connected' ? state.error : statusText[state.status]) : 'Ausgeblendet'}
                </span>
              </span>
              <Switch on={m.channels[c].enabled} label={`${CHANNEL_LABELS[c]} anzeigen`} onChange={(v) => setChannel(c, { enabled: v })} />
            </div>
          );
        })}
        <Collapsible title="Eigene Deployments pro Kanal" defaultOpen={CHANNEL_IDS.some((c) => m.channels[c].deploymentId)}>
          {CHANNEL_IDS.map((c) => (
            <div className="field" key={c}>
              <label htmlFor={`m-dep-${c}`}>{CHANNEL_LABELS[c]}</label>
              <input
                id={`m-dep-${c}`}
                className="mono"
                value={m.channels[c].deploymentId}
                placeholder="wie oben"
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => setChannel(c, { deploymentId: e.target.value.trim() })}
              />
            </div>
          ))}
        </Collapsible>
      </div>
      <div className="group-footer">
        Jeder Kanal ist eine eigene Unterhaltung. In Architect über „Get Participant Data“ erkennbar an <code>demoChannel</code> (<code>whatsapp</code>, <code>instagram</code>,{' '}
        <code>messenger</code>, <code>app</code>) – z. B. für Routing, Bot-Begrüßung oder Script-Anzeige. Mit eigenen Deployments pro Kanal lassen sich auch getrennte Flows und Bots zeigen.
      </div>

      <div className="group">
        <button className="button-row" onClick={() => CHANNEL_IDS.forEach((c) => messaging.reconnect(c))}>
          Alle Kanäle neu verbinden
        </button>
        <button
          className="button-row destructive"
          onClick={() => {
            if (!window.confirm('Alle Chats auf diesem Gerät löschen und neue Unterhaltungen beginnen?')) return;
            messaging.resetAll();
            showToast('Neue Unterhaltungen gestartet', 'success');
          }}
        >
          Alle Chats zurücksetzen
        </button>
      </div>
      <div className="group-footer" style={{ paddingBottom: 30 }}>
        Zurücksetzen beginnt eine neue Gast-Sitzung; laufende Interaktionen im Agent Desktop bleiben bestehen und müssen dort beendet werden.
      </div>
    </SubPage>
  );
}

function MailPage() {
  useStore(profilesStore);
  const settings = useStore(settingsStore);
  const mail = useStore(mailbox.store);
  const profile = activeProfile();
  const e = profile.email;
  const a = settings.mailAccount;
  const set = (patch: Partial<typeof e>) => updateActiveProfile({ email: patch });
  const setAccount = (patch: Partial<MailAccount>) => settingsStore.set((s) => ({ ...s, mailAccount: { ...s.mailAccount, ...patch } }));
  const [busy, setBusy] = useState<'discover' | 'test' | null>(null);
  const [result, setResult] = useState<{ at: 'discover' | 'test'; kind: 'ok' | 'warn' | 'error'; text: string } | null>(null);
  const blocker = mailBlocker();

  const setAddress = (address: string) =>
    settingsStore.set((s) => {
      const previous = s.mailAccount.address;
      const email = s.persona.email.trim();
      // Keep the customer's chat identity in line with the mailbox unless it was set deliberately.
      const syncPersona = !email || email === previous || email.endsWith('@example.com');
      return { ...s, mailAccount: { ...s.mailAccount, address }, persona: syncPersona && address.includes('@') ? { ...s.persona, email: address } : s.persona };
    });

  const discover = async () => {
    setBusy('discover');
    setResult(null);
    try {
      const d = await discoverMailServers(a.address);
      setAccount({ username: d.username === a.address ? '' : d.username, imapHost: d.imapHost, imapPort: d.imapPort, imapSecurity: d.imapSecurity, smtpHost: d.smtpHost, smtpPort: d.smtpPort, smtpSecurity: d.smtpSecurity });
      setResult(
        d.source === 'guess'
          ? { at: 'discover', kind: 'warn', text: `Keine Konfiguration gefunden – geschätzt: ${d.imapHost} und ${d.smtpHost}. Bitte mit den Angaben des Anbieters vergleichen und testen.` }
          : { at: 'discover', kind: 'ok', text: `Server gefunden (${d.source === 'ispdb' ? 'Thunderbird-Datenbank' : d.source === 'mx' ? 'über den Mail-Hoster der Domain' : 'Autoconfig der Domain'}). Jetzt „Verbindung testen“.` }
      );
    } catch (error) {
      setResult({ at: 'discover', kind: 'error', text: (error as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy('test');
    setResult(null);
    try {
      const r = await testMailAccount(a);
      if (!r.smtp && !r.imap) {
        setResult({ at: 'test', kind: 'ok', text: `Verbindung steht: Senden (SMTP) und Abrufen (IMAP) funktionieren, ${r.inboxCount} E-Mails im Eingang.` });
        mailbox.refresh();
      } else setResult({ at: 'test', kind: 'error', text: [r.smtp, r.imap].filter(Boolean).join('\n') });
    } catch (error) {
      setResult({ at: 'test', kind: 'error', text: (error as Error).message });
    } finally {
      setBusy(null);
    }
  };
  const resultNotice = (at: 'discover' | 'test') =>
    result?.at === at && (
      <div className={`notice ${result.kind === 'ok' ? 'success' : result.kind}`} style={{ whiteSpace: 'pre-line' }}>
        {result.text}
      </div>
    );

  const security = (value: MailSecurity, onChange: (v: MailSecurity) => void) => (
    <div className="segmented" style={{ margin: 0, width: 190 }}>
      <button className={value === 'ssl' ? 'active' : ''} onClick={() => onChange('ssl')}>
        SSL/TLS
      </button>
      <button className={value === 'starttls' ? 'active' : ''} onClick={() => onChange('starttls')}>
        STARTTLS
      </button>
    </div>
  );
  const port = (id: string, value: number, onChange: (v: number) => void) => (
    <input id={id} inputMode="numeric" value={value || ''} onChange={(ev) => onChange(Number(ev.target.value.replace(/\D/g, '')) || 0)} />
  );

  return (
    <SubPage title="Mail">
      <div className="group">
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Mail-App anzeigen
          </span>
          <Switch on={e.enabled} label="Mail-App anzeigen" onChange={(v) => set({ enabled: v })} />
        </div>
      </div>
      {e.enabled && (
        <>
          {blocker && <div className="notice warn">{blocker}</div>}

          <div className="group-header">Postfach des Kunden</div>
          <div className="group">
            <div className="field">
              <label htmlFor="m-address">E-Mail</label>
              <input id="m-address" type="email" value={a.address} placeholder="kunde@beispiel.de" autoComplete="off" onChange={(ev) => setAddress(ev.target.value.trim())} />
            </div>
            <div className="field">
              <label htmlFor="m-user">Benutzer</label>
              <input id="m-user" value={a.username} placeholder={a.address || 'wie E-Mail'} autoComplete="off" spellCheck={false} onChange={(ev) => setAccount({ username: ev.target.value.trim() })} />
            </div>
            <div className="field">
              <label htmlFor="m-pass">Passwort</label>
              <input id="m-pass" type="password" value={a.password} placeholder="Passwort bzw. App-Passwort" autoComplete="new-password" onChange={(ev) => setAccount({ password: ev.target.value })} />
            </div>
            <button className="button-row" onClick={() => void discover()} disabled={busy !== null || !a.address.includes('@')}>
              {busy === 'discover' ? 'Suche Server …' : 'Server ermitteln'}
            </button>
          </div>
          {resultNotice('discover')}

          <div className="group-header">Posteingang (IMAP)</div>
          <div className="group">
            <div className="field">
              <label htmlFor="m-imap">Server</label>
              <input id="m-imap" value={a.imapHost} placeholder="imap.beispiel.de" autoComplete="off" spellCheck={false} onChange={(ev) => setAccount({ imapHost: ev.target.value.trim() })} />
            </div>
            <div className="field">
              <label htmlFor="m-imap-port">Port</label>
              {port('m-imap-port', a.imapPort, (v) => setAccount({ imapPort: v }))}
            </div>
            <div className="field">
              <span className="field-label">Sicherheit</span>
              {security(a.imapSecurity, (v) => setAccount({ imapSecurity: v, imapPort: v === 'ssl' ? 993 : 143 }))}
            </div>
          </div>

          <div className="group-header">Postausgang (SMTP)</div>
          <div className="group">
            <div className="field">
              <label htmlFor="m-smtp">Server</label>
              <input id="m-smtp" value={a.smtpHost} placeholder="smtp.beispiel.de" autoComplete="off" spellCheck={false} onChange={(ev) => setAccount({ smtpHost: ev.target.value.trim() })} />
            </div>
            <div className="field">
              <label htmlFor="m-smtp-port">Port</label>
              {port('m-smtp-port', a.smtpPort, (v) => setAccount({ smtpPort: v }))}
            </div>
            <div className="field">
              <span className="field-label">Sicherheit</span>
              {security(a.smtpSecurity, (v) => setAccount({ smtpSecurity: v, smtpPort: v === 'ssl' ? 465 : 587 }))}
            </div>
          </div>
          <div className="group">
            <button className="button-row" onClick={() => void test()} disabled={busy !== null || !!accountBlocker(a)}>
              {busy === 'test' ? 'Teste Verbindung …' : 'Verbindung testen'}
            </button>
          </div>
          {resultNotice('test')}
          <div className="group-footer">
            Funktioniert mit jedem Anbieter, der IMAP und SMTP mit Passwort erlaubt. Gmail: App-Passwort verwenden (Bestätigung in zwei Schritten nötig). GMX/Web.de: IMAP/SMTP im Postfach freischalten.
            Outlook.com/Microsoft 365 erlauben keine Passwort-Anmeldung mehr. Das Passwort liegt nur in diesem Browser; zum Senden und Abrufen geht es per HTTPS an die Serverfunktion dieser App, die
            nichts speichert. Am besten ein eigenes Demo-Postfach verwenden.
          </div>

          <div className="group-header">Empfänger (Unternehmen)</div>
          <div className="group">
            <div className="field">
              <label htmlFor="e-to">Adresse</label>
              <input id="e-to" type="email" value={e.toAddress} placeholder="service@firma.mypurecloud.de" onChange={(ev) => set({ toAddress: ev.target.value.trim() })} />
            </div>
            <div className="field">
              <label htmlFor="e-name">Name</label>
              <input id="e-name" value={e.toName} placeholder={profile.brand.name} onChange={(ev) => set({ toName: ev.target.value })} />
            </div>
          </div>
          <div className="group-footer">
            Eine Adresse, die in Genesys Cloud als E-Mail-Route angelegt ist (Admin › Routing › E-Mail › Domains › Routen) und auf eine Queue oder einen Inbound-Email-Flow zeigt. Der Agent antwortet im
            Agent Desktop, die Antwort landet als normale E-Mail im Postfach oben. Gilt für das aktive Profil.
          </div>

          <div className="group">
            <div className="field">
              <span className="field-label">Abruf</span>
              <span className="value">{mail.syncing ? 'Läuft …' : mail.syncError ? 'Fehlgeschlagen' : mail.lastSync ? new Date(mail.lastSync).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '–'}</span>
            </div>
            <button className="button-row" onClick={() => mailbox.refresh()} disabled={!!accountBlocker(a)}>
              Jetzt abrufen
            </button>
            <button
              className="button-row destructive"
              onClick={() => {
                if (window.confirm('Lokale Kopie des Postfachs auf diesem Gerät löschen und neu abrufen? Auf dem Mailserver wird nichts gelöscht.')) mailbox.reset();
              }}
            >
              Lokale Kopie zurücksetzen
            </button>
          </div>
          {mail.syncError && <div className="notice error">{mail.syncError}</div>}
        </>
      )}
      <div style={{ height: 30 }} />
    </SubPage>
  );
}

const PRESETS: { label: string; brand: Partial<BrandConfig> }[] = [
  { label: 'Neutral', brand: { ...DEFAULT_BRAND } },
  { label: 'AOK', brand: { name: 'AOK', appName: 'AOK Navi', tagline: 'Die Gesundheitskasse', color: '#00843D', glyph: 'AOK', handle: 'aok', logo: '' } },
  { label: 'Barmer', brand: { name: 'BARMER', appName: 'BARMER', tagline: 'Für dich da', color: '#00A0E1', glyph: 'B', handle: 'barmer', logo: '' } },
  { label: 'TK', brand: { name: 'Techniker Krankenkasse', appName: 'TK-App', tagline: 'Gesundheit ist alles', color: '#009FE3', glyph: 'TK', handle: 'dietechniker', logo: '' } },
  { label: 'DAK', brand: { name: 'DAK-Gesundheit', appName: 'DAK App', tagline: 'Ein Leben lang', color: '#F26F21', glyph: 'DAK', handle: 'dak_gesundheit', logo: '' } }
];

/** Scales an uploaded image into a 256 px square PNG data URL (fits into localStorage). */
function readLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas nicht verfügbar'));
      const scale = Math.max(size / img.width, size / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Bild konnte nicht gelesen werden'));
    };
    img.src = url;
  });
}

function BrandPage() {
  useStore(profilesStore);
  const settings = useStore(settingsStore);
  const fileRef = useRef<HTMLInputElement>(null);
  const profile = activeProfile();
  const brand = profile.brand;
  const set = (patch: Partial<BrandConfig>) => updateActiveProfile({ brand: patch });
  const shown = profile.messaging.channels.app.enabled;

  return (
    <SubPage title="Kunden-App">
      <div className="group">
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Kunden-App anzeigen
          </span>
          <Switch on={shown} label="Kunden-App anzeigen" onChange={(v) => updateActiveProfile({ messaging: { channels: { app: { enabled: v } } } })} />
        </div>
      </div>
      <div className="group-footer">Ausgeblendet verschwindet das App-Icon; Marke, Farbe und Logo gelten weiterhin für die Marken-Website in Safari und die Karten-Schnellsuche.</div>
      <div className={`brand-preview wp-${settings.wallpaper}`}>
        <span className="home-icon">
          <span className="home-icon-art">
            <AppIconArt app="app" brand={brand} />
          </span>
          <span className="home-label">{appLabel('app')}</span>
        </span>
        <span className="brand-preview-chat" style={{ ['--brand' as string]: brand.color }}>
          <BrandArt brand={brand} size={30} round />
          <span>
            <b>{brand.name || 'Service'}</b>
            <small>{brand.tagline}</small>
          </span>
        </span>
      </div>

      <div className="brand-presets">
        {PRESETS.map((p) => (
          <button key={p.label} onClick={() => set(p.brand)} style={{ ['--c' as string]: p.brand.color }}>
            <i />
            {p.label}
          </button>
        ))}
      </div>

      <div className="group-header">App-Icon</div>
      <div className="group">
        <div className="field">
          <label htmlFor="b-app">Icon-Name</label>
          <input id="b-app" value={brand.appName} placeholder="z. B. AOK Navi" onChange={(e) => set({ appName: e.target.value })} />
        </div>
        <div className="field">
          <span className="field-label">Logo</span>
          <span className="value">{brand.logo ? 'Eigenes Bild' : 'Kein Bild'}</span>
          <button className="text-button bold" onClick={() => fileRef.current?.click()}>
            {brand.logo ? 'Ändern' : 'Hochladen'}
          </button>
          {brand.logo && (
            <button className="text-button" style={{ color: 'var(--red)' }} onClick={() => set({ logo: '' })}>
              Entfernen
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                set({ logo: await readLogo(file) });
              } catch (error) {
                showToast((error as Error).message, 'error');
              }
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="b-glyph">Kürzel</label>
          <input id="b-glyph" value={brand.glyph} maxLength={4} placeholder="Emoji oder bis zu 3 Zeichen" onChange={(e) => set({ glyph: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="b-color">Farbe</label>
          <input id="b-color" className="mono" value={brand.color} onChange={(e) => set({ color: e.target.value })} />
          <input type="color" className="color-well" value={/^#[0-9a-f]{6}$/i.test(brand.color) ? brand.color : '#0a84ff'} onChange={(e) => set({ color: e.target.value })} aria-label="Farbe wählen" />
        </div>
      </div>
      <div className="group-footer">Logo am besten quadratisch (PNG/SVG); es wird auf 256 px verkleinert und nur lokal gespeichert.</div>

      <div className="group-header">Unternehmen</div>
      <div className="group">
        <div className="field">
          <label htmlFor="b-name">Name</label>
          <input id="b-name" value={brand.name} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="b-tag">Slogan</label>
          <input id="b-tag" value={brand.tagline} onChange={(e) => set({ tagline: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="b-handle">Handle</label>
          <input id="b-handle" value={brand.handle} placeholder="Instagram-Name" onChange={(e) => set({ handle: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="b-phone">Service-Nr.</label>
          <input id="b-phone" inputMode="tel" value={brand.servicePhone} placeholder="+49 … (Anrufen-Knöpfe)" onChange={(e) => set({ servicePhone: e.target.value })} />
        </div>
      </div>
      <div className="group-footer" style={{ paddingBottom: 30 }}>
        Name, Logo und Farbe gelten für die Kunden-App und für die Business-Accounts in WhatsApp, Instagram und Messenger. Die Service-Nummer wird von den Anruf-Knöpfen in Apps und Chats gewählt. Wird
        pro Profil gespeichert.
      </div>
    </SubPage>
  );
}

const WALLPAPER_LABELS: Record<Wallpaper, string> = { aurora: 'Aurora', sunset: 'Sonne', ocean: 'Ozean', graphite: 'Graphit' };

function DisplayPage() {
  const settings = useStore(settingsStore);
  return (
    <SubPage title="Anzeige & Hintergrund">
      <AppearanceSection />
      <div className="group-header">Hintergrundbild</div>
      <div className="group wallpaper-picker">
        {WALLPAPERS.map((w) => (
          <button key={w} className={settings.wallpaper === w ? 'active' : ''} onClick={() => updateSettings({ wallpaper: w })}>
            <span className={`wp-swatch wp-${w}`} />
            {WALLPAPER_LABELS[w]}
          </button>
        ))}
      </div>
      <div className="group-header">Mitteilungen</div>
      <div className="group">
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Banner bei neuen Nachrichten
          </span>
          <Switch on={settings.notifications} label="Banner bei neuen Nachrichten" onChange={(v) => updateSettings({ notifications: v })} />
        </div>
      </div>
      <div className="group-header">Home-Bildschirm</div>
      <div className="group">
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>
            Zusatz-Apps anzeigen
          </span>
          <Switch on={settings.funApps} label="Zusatz-Apps anzeigen" onChange={(v) => updateSettings({ funApps: v })} />
        </div>
      </div>
      <div className="group-footer">Safari, Karten, Wetter, Kalender, Uhr, Kamera, Notizen, Musik, Rechner, Snake und 2048 – für mehr iPhone-Gefühl. Für ernste Demos ausblenden.</div>
      <div className="group">
        <div className="row" style={{ display: 'block', fontSize: 15, lineHeight: 1.45 }}>
          Zurück zum Home-Bildschirm:
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            <li>Home-Balken unten nach oben wischen oder antippen</li>
            <li>Seitentaste rechts am iPhone klicken</li>
            <li>
              Tastatur: <b>⌘⇧H</b> (Mac) bzw. <b>Strg+Umschalt+H</b>
            </li>
          </ul>
        </div>
      </div>
      <div className="group-footer" style={{ paddingBottom: 30 }}>
        Laufende Anrufe bleiben in der Dynamic Island sichtbar; antippen öffnet den Anruf wieder.
      </div>
    </SubPage>
  );
}

function pageContent(page: Page) {
  switch (page) {
    case 'root':
      return <Root />;
    case 'persona':
      return <PersonaPage />;
    case 'genesys':
      return (
        <SubPage title="Genesys Cloud">
          <GenesysSections onOpenHelp={() => openSheet('help')} />
          <div style={{ height: 30 }} />
        </SubPage>
      );
    case 'phone':
      return <PhonePage />;
    case 'messaging':
      return <MessagingPage />;
    case 'mail':
      return <MailPage />;
    case 'brand':
      return <BrandPage />;
    case 'display':
      return <DisplayPage />;
    case 'privacy':
      return (
        <SubPage title="Datenschutz & Speicher">
          <PrivacySection />
        </SubPage>
      );
    case 'diagnostics':
      return (
        <SubPage title="Diagnose">
          <DiagnosticsSection />
          <div style={{ height: 30 }} />
        </SubPage>
      );
  }
}

export function SettingsApp() {
  useRoute((route) => {
    if ((PAGES as string[]).includes(route)) navReset(nav, ['root', route as Page]);
  });
  return (
    <div className="settings-app">
      <StackView nav={nav} pageKey={(p) => p} render={pageContent} />
    </div>
  );
}
