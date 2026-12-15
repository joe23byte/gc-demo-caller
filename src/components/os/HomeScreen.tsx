import { useStore } from '../../lib/store';
import { osStore, openApp, FUN_APPS, type AppId } from '../../lib/os';
import { profilesStore, settingsStore, authStore, activeProfile } from '../../lib/controller';
import { phone, WEBRTC_STATION_TYPE } from '../../lib/phone';
import { messaging } from '../../lib/messaging';
import { mailbox } from '../../lib/email';
import { osDom } from '../../lib/os';
import { CHANNEL_IDS } from '../../lib/storage';
import { AppIconArt, BrandArt } from './AppIcons';

const GRID: AppId[] = ['app', 'instagram', 'messenger', 'safari', 'music', 'calculator', 'snake'];
const DOCK: AppId[] = ['phone', 'whatsapp', 'mail', 'settings'];

export const APP_LABELS: Record<Exclude<AppId, 'app'>, string> = {
  phone: 'Telefon',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  messenger: 'Messenger',
  mail: 'Mail',
  settings: 'Einstellungen',
  safari: 'Safari',
  music: 'Musik',
  calculator: 'Rechner',
  snake: 'Snake'
};

export function appLabel(app: AppId): string {
  return app === 'app' ? activeProfile().brand.appName.trim() || activeProfile().brand.name || 'App' : APP_LABELS[app];
}

function useBadges(): Partial<Record<AppId, number>> {
  const chats = useStore(messaging.store);
  const mail = useStore(mailbox.store);
  const auth = useStore(authStore);
  return {
    whatsapp: chats.whatsapp.unread,
    instagram: chats.instagram.unread,
    messenger: chats.messenger.unread,
    app: chats.app.unread,
    mail: mail.items.filter((m) => m.box === 'inbox' && !m.read).length,
    settings: auth.caller ? 0 : 1
  };
}

function useVisibleApps() {
  useStore(profilesStore);
  const settings = useStore(settingsStore);
  const profile = activeProfile();
  const visible = (app: AppId) => {
    if (FUN_APPS.includes(app)) return settings.funApps;
    if ((CHANNEL_IDS as string[]).includes(app)) return profile.messaging.channels[app as (typeof CHANNEL_IDS)[number]].enabled;
    if (app === 'mail') return profile.email.enabled;
    return true;
  };
  return { grid: GRID.filter(visible), dock: DOCK.filter(visible), profile };
}

function Icon({ app, badge, label }: { app: AppId; badge?: number; label?: string }) {
  const profile = activeProfile();
  return (
    <button className="home-icon" onClick={() => openApp(app)} aria-label={`${appLabel(app)}${badge ? `, ${badge} neu` : ''}`}>
      <span className="home-icon-art" data-app-icon={app}>
        <AppIconArt app={app} brand={profile.brand} />
        {!!badge && <span className="home-badge">{badge > 99 ? '99+' : badge}</span>}
      </span>
      {label !== undefined && <span className="home-label">{label}</span>}
    </button>
  );
}

function StatusWidget() {
  const auth = useStore(authStore);
  const phoneState = useStore(phone.store);
  const chats = useStore(messaging.store);
  useStore(profilesStore);
  const profile = activeProfile();
  const phoneReady = !!auth.caller && phoneState.status === 'ready' && phoneState.station?.type === WEBRTC_STATION_TYPE;
  const channels = CHANNEL_IDS.filter((c) => profile.messaging.channels[c].enabled);
  const connected = channels.filter((c) => chats[c].status === 'connected').length;
  const chatState = channels.length === 0 ? 'off' : connected === channels.length ? 'ok' : connected > 0 || channels.some((c) => chats[c].status === 'connecting') ? 'warn' : 'bad';
  const mailReady = profile.email.enabled && !!auth.agent && !!(profile.email.routeBy === 'flow' ? profile.email.flowId : profile.email.queueId).trim();

  const rows: { label: string; state: string; text: string }[] = [
    { label: 'Telefon', state: phoneReady ? 'ok' : auth.caller ? 'warn' : 'bad', text: phoneReady ? 'Bereit' : auth.caller ? 'Kein WebRTC-Telefon' : 'Nicht angemeldet' },
    {
      label: 'Messaging',
      state: chatState,
      text: chatState === 'off' ? 'Aus' : channels.length && !profile.messaging.deploymentId && channels.every((c) => chats[c].status === 'unconfigured') ? 'Deployment fehlt' : `${connected}/${channels.length} verbunden`
    },
    { label: 'E-Mail', state: !profile.email.enabled ? 'off' : mailReady ? 'ok' : 'bad', text: !profile.email.enabled ? 'Aus' : mailReady ? 'Bereit' : auth.agent ? 'Routing fehlt' : 'Agent-Login fehlt' }
  ];

  return (
    <button className="home-widget" onClick={() => openApp('settings')} aria-label="Demo-Status, öffnet Einstellungen">
      <div className="widget-head">
        <BrandArt brand={profile.brand} size={34} />
        <div style={{ minWidth: 0 }}>
          <div className="widget-title">{profile.brand.name || 'Demo'}</div>
          <div className="widget-sub">{profile.name || 'Profil'}</div>
        </div>
      </div>
      <div className="widget-rows">
        {rows.map((r) => (
          <div className="widget-row" key={r.label}>
            <span className={`widget-dot ${r.state}`} />
            <span className="widget-label">{r.label}</span>
            <span className="widget-value">{r.text}</span>
          </div>
        ))}
      </div>
    </button>
  );
}

export function HomeScreen() {
  const { grid, dock } = useVisibleApps();
  const badges = useBadges();
  const { foreground } = useStore(osStore);
  const settings = useStore(settingsStore);

  return (
    <div className={`springboard wp-${settings.wallpaper}`} ref={(el) => void (osDom.springboard = el)} aria-hidden={!!foreground} inert={!!foreground}>
      <div className="home-page">
        <StatusWidget />
        <div className="home-grid">
          {grid.map((app) => (
            <Icon key={app} app={app} badge={badges[app]} label={appLabel(app)} />
          ))}
        </div>
      </div>
      <div className="home-search" aria-hidden="true">
        <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
          <circle cx={10.5} cy={10.5} r={6.5} />
          <path d="M15.5 15.5L20 20" strokeLinecap="round" />
        </svg>
        Suchen
      </div>
      <div className="home-dock">
        {dock.map((app) => (
          <Icon key={app} app={app} badge={badges[app]} />
        ))}
      </div>
    </div>
  );
}
