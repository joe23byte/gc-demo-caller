import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';
import { useStore } from '../../lib/store';
import { osStore, openApp, FUN_APPS, type AppId } from '../../lib/os';
import { profilesStore, settingsStore, authStore, activeProfile } from '../../lib/controller';
import { phone, WEBRTC_STATION_TYPE } from '../../lib/phone';
import { messaging } from '../../lib/messaging';
import { mailbox, mailBlocker, accountBlocker } from '../../lib/email';
import { osDom } from '../../lib/os';
import { CHANNEL_IDS } from '../../lib/storage';
import { AppIconArt, BrandArt } from './AppIcons';

const PAGES: AppId[][] = [
  ['app', 'instagram', 'messenger', 'safari', 'maps', 'weather', 'calendar', 'clock'],
  ['camera', 'notes', 'music', 'calculator', 'snake', 'game2048']
];
const DOCK: AppId[] = ['phone', 'whatsapp', 'mail', 'settings'];

export const APP_LABELS: Record<Exclude<AppId, 'app'>, string> = {
  phone: 'Telefon',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  messenger: 'Messenger',
  mail: 'Mail',
  settings: 'Einstellungen',
  safari: 'Safari',
  maps: 'Karten',
  weather: 'Wetter',
  calendar: 'Kalender',
  clock: 'Uhr',
  camera: 'Kamera',
  notes: 'Notizen',
  music: 'Musik',
  calculator: 'Rechner',
  snake: 'Snake',
  game2048: '2048'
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
  const pages = PAGES.map((page) => page.filter(visible)).filter((page, i) => i === 0 || page.length > 0);
  return { pages, dock: DOCK.filter(visible), profile };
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
  const mail = useStore(mailbox.store);
  useStore(settingsStore);
  const mailMissing = mailBlocker();
  const mailState = !profile.email.enabled ? 'off' : mailMissing ? 'bad' : mail.syncError ? 'warn' : 'ok';

  const rows: { label: string; state: string; text: string }[] = [
    { label: 'Telefon', state: phoneReady ? 'ok' : auth.caller ? 'warn' : 'bad', text: phoneReady ? 'Bereit' : auth.caller ? 'Kein WebRTC-Telefon' : 'Nicht angemeldet' },
    {
      label: 'Messaging',
      state: chatState,
      text: chatState === 'off' ? 'Aus' : channels.length && !profile.messaging.deploymentId && channels.every((c) => chats[c].status === 'unconfigured') ? 'Deployment fehlt' : `${connected}/${channels.length} verbunden`
    },
    {
      label: 'E-Mail',
      state: mailState,
      text: mailState === 'off' ? 'Aus' : mailMissing ? (accountBlocker() ? 'Postfach fehlt' : 'Empfänger fehlt') : mail.syncError ? 'Abruf fehlgeschlagen' : 'Bereit'
    }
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

/** Horizontal paging like the iOS home screen: drag with mouse or finger, two-finger swipe on a trackpad, or the page dots. */
function usePager(count: number) {
  const [page, setPage] = useState(0);
  const [offset, setOffset] = useState(0);
  const drag = useRef<{ id: number; x: number; y: number; t: number; active: boolean } | null>(null);
  const wheel = useRef({ sum: 0, lock: 0 });
  const box = useRef<HTMLDivElement>(null);
  const clamp = (p: number) => Math.max(0, Math.min(count - 1, p));

  useEffect(() => setPage((p) => Math.min(p, Math.max(0, count - 1))), [count]);

  const handlers = {
    onPointerDown: (e: ReactPointerEvent) => {
      if (count < 2 || e.button !== 0) return;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), active: false };
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      if (!d.active) {
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
        d.active = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      const edge = (page === 0 && dx > 0) || (page === count - 1 && dx < 0);
      setOffset(edge ? dx * 0.3 : dx);
    },
    onPointerUp: (e: ReactPointerEvent) => {
      const d = drag.current;
      drag.current = null;
      if (!d?.active) return;
      const dx = e.clientX - d.x;
      const width = box.current?.clientWidth ?? 390;
      const fast = Math.abs(dx) / Math.max(1, performance.now() - d.t) > 0.4;
      if (Math.abs(dx) > width * 0.25 || (fast && Math.abs(dx) > 20)) setPage((p) => clamp(p + (dx < 0 ? 1 : -1)));
      setOffset(0);
    },
    onPointerCancel: () => {
      drag.current = null;
      setOffset(0);
    },
    onWheel: (e: ReactWheelEvent) => {
      if (count < 2 || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      const w = wheel.current;
      if (performance.now() < w.lock) return;
      w.sum += e.deltaX;
      if (Math.abs(w.sum) > 60) {
        setPage((p) => clamp(p + (w.sum > 0 ? 1 : -1)));
        w.sum = 0;
        w.lock = performance.now() + 450;
      }
    }
  };
  return { page, setPage: (p: number) => setPage(clamp(p)), offset, dragging: offset !== 0, handlers, box };
}

export function HomeScreen() {
  const { pages, dock } = useVisibleApps();
  const badges = useBadges();
  const { foreground } = useStore(osStore);
  const settings = useStore(settingsStore);
  const pager = usePager(pages.length);

  return (
    <div className={`springboard wp-${settings.wallpaper}`} ref={(el) => void (osDom.springboard = el)} aria-hidden={!!foreground} inert={!!foreground}>
      <div className="home-pages" ref={pager.box} {...pager.handlers}>
        <div className={`home-track${pager.dragging ? ' dragging' : ''}`} style={{ transform: `translateX(calc(${-pager.page * 100}% + ${pager.offset}px))` }}>
          {pages.map((apps, i) => (
            <div className="home-page" key={i} aria-hidden={i !== pager.page} inert={i !== pager.page}>
              {i === 0 && <StatusWidget />}
              <div className="home-grid">
                {apps.map((app) => (
                  <Icon key={app} app={app} badge={badges[app]} label={appLabel(app)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      {pages.length > 1 ? (
        <div className="home-dots" role="tablist" aria-label="Home-Bildschirm-Seiten">
          {pages.map((_, i) => (
            <button key={i} role="tab" aria-selected={i === pager.page} aria-label={`Seite ${i + 1}`} className={i === pager.page ? 'active' : ''} onClick={() => pager.setPage(i)} />
          ))}
        </div>
      ) : (
        <div className="home-search" aria-hidden="true">
          <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
            <circle cx={10.5} cy={10.5} r={6.5} />
            <path d="M15.5 15.5L20 20" strokeLinecap="round" />
          </svg>
          Suchen
        </div>
      )}
      <div className="home-dock">
        {dock.map((app) => (
          <Icon key={app} app={app} badge={badges[app]} />
        ))}
      </div>
    </div>
  );
}
