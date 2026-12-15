import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useStore } from '../../lib/store';
import { phone } from '../../lib/phone';
import { settingsStore, activeProfile, uiStore, profilesStore } from '../../lib/controller';
import { osStore, osDom, runOpenAnimation, goHome, expandCall, homeDragUpdate, homeDragEnd, dismissBanner, openApp, openSheet, type AppId } from '../../lib/os';
import { useNow, formatDuration } from '../ui';
import { InCallView } from '../InCallView';
import { HelpSheet } from '../HelpSheet';
import { AudioDevicesSheet, AudioInjectionSheet } from '../AudioSheets';
import { PhoneIcon } from '../Icons';
import { HomeScreen } from './HomeScreen';
import { AppIconArt, SignalIcon, WifiIcon, BatteryIcon } from './AppIcons';
import { PhoneApp } from '../apps/PhoneApp';
import { ChatApp } from '../apps/ChatApp';
import { CustomApp } from '../apps/CustomApp';
import { MailApp } from '../apps/MailApp';
import { SettingsApp } from '../apps/SettingsApp';
import { SafariApp } from '../apps/SafariApp';
import { MusicApp, MusicArt } from '../apps/MusicApp';
import { CalculatorApp } from '../apps/CalculatorApp';
import { SnakeApp } from '../apps/SnakeApp';
import { WeatherApp } from '../apps/WeatherApp';
import { CameraApp } from '../apps/CameraApp';
import { Game2048App } from '../apps/Game2048App';
import { NotesApp } from '../apps/NotesApp';
import { CalendarApp } from '../apps/CalendarApp';
import { ClockApp } from '../apps/ClockApp';
import { MapsApp } from '../apps/MapsApp';
import { music } from '../../lib/music';

/** Apps with a dark or coloured top area get a light status bar; 'auto' follows the colour scheme. */
const APP_TONE: Record<AppId, 'light' | 'dark' | 'auto'> = {
  phone: 'auto',
  whatsapp: 'auto',
  instagram: 'auto',
  messenger: 'auto',
  mail: 'auto',
  app: 'light',
  settings: 'auto',
  safari: 'auto',
  maps: 'dark',
  weather: 'light',
  calendar: 'auto',
  clock: 'light',
  camera: 'light',
  notes: 'auto',
  music: 'light',
  calculator: 'light',
  snake: 'light',
  game2048: 'dark'
};

function useTone(): 'light' | 'dark' | 'auto' {
  const os = useStore(osStore);
  const { call } = useStore(phone.store);
  if (call && os.callExpanded) return 'light';
  if (os.sheet) return 'auto';
  return os.foreground ? APP_TONE[os.foreground] : 'light';
}

function StatusBar() {
  const now = useNow(10_000);
  const tone = useTone();
  const time = new Date(now).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className={`status-bar tone-${tone}`} aria-hidden="true">
      <span className="status-time">{time}</span>
      <span className="status-icons">
        <SignalIcon />
        <WifiIcon />
        <BatteryIcon />
      </span>
    </div>
  );
}

function DynamicIsland() {
  const { call } = useStore(phone.store);
  const { callExpanded, foreground } = useStore(osStore);
  const tune = useStore(music.store);
  const active = !!call && !callExpanded;
  const now = useNow(1000, active);
  const ended = call?.phase === 'ended';
  const seconds = call?.connectedAt ? Math.floor(((call.endedAt ?? now) - call.connectedAt) / 1000) : 0;
  const label = !call ? '' : ended ? 'Beendet' : call.connectedAt ? formatDuration(seconds) : 'Wählt …';
  if (!call && tune.playing && foreground !== 'music') {
    return (
      <button className="island expanded music" onClick={() => openApp('music')} aria-label="Musik läuft. Öffnen">
        <span className="island-left">
          <MusicArt size={22} />
        </span>
        <span className="island-wave">
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} style={{ animationDelay: `${i * 0.13}s` }} />
          ))}
        </span>
      </button>
    );
  }
  return (
    <button
      className={`island${active ? ' expanded' : ''}${ended ? ' ended' : ''}`}
      onClick={active ? expandCall : undefined}
      tabIndex={active ? 0 : -1}
      aria-label={active ? `Laufender Anruf ${call?.name || call?.number}, ${label}. Öffnen` : undefined}
      aria-hidden={!active}
    >
      {active && (
        <>
          <span className="island-left">
            <PhoneIcon size={15} />
            <span>{label}</span>
          </span>
          <span className={`island-wave${call?.muted ? ' muted' : ''}`}>
            {[0, 1, 2, 3, 4].map((i) => (
              <i key={i} style={{ animationDelay: `${i * 0.13}s` }} />
            ))}
          </span>
        </>
      )}
    </button>
  );
}

function BannerView() {
  const { banner } = useStore(osStore);
  useStore(profilesStore);
  if (!banner) return null;
  return (
    <button
      className="banner"
      key={banner.id}
      onClick={() => {
        dismissBanner();
        openApp(banner.app, banner.route);
      }}
    >
      <AppIconArt app={banner.app} brand={activeProfile().brand} size={38} />
      <span className="banner-main">
        <span className="banner-top">
          <b>{banner.title}</b>
          <span>jetzt</span>
        </span>
        <span className="banner-body">{banner.body}</span>
      </span>
    </button>
  );
}

/** Swipe up (or click) on the home indicator, like on an iPhone without home button. */
function HomeIndicator() {
  const os = useStore(osStore);
  const { call } = useStore(phone.store);
  const tone = call && os.callExpanded ? 'light' : os.foreground ? APP_TONE[os.foreground] : 'auto';
  const drag = useRef<{ id: number; y: number; t: number; lastY: number; lastT: number; moved: boolean } | null>(null);
  const active = !!os.foreground || (!!call && os.callExpanded);

  if (!active) return null;

  return (
    <div
      className={`home-zone tone-${tone}`}
      role="button"
      tabIndex={0}
      aria-label="Zum Home-Bildschirm"
      title="Zum Home-Bildschirm: Balken nach oben ziehen oder klicken (⌘⇧H)"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          goHome();
        }
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const t = performance.now();
        drag.current = { id: e.pointerId, y: e.clientY, t, lastY: e.clientY, lastT: t, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const dy = d.y - e.clientY;
        if (!d.moved && Math.abs(dy) < 6) return;
        d.moved = true;
        homeDragUpdate(dy);
        const t = performance.now();
        if (t - d.lastT > 40) {
          d.lastY = e.clientY;
          d.lastT = t;
        }
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d || d.id !== e.pointerId) return;
        if (!d.moved) {
          goHome();
          return;
        }
        const t = performance.now();
        const velocity = (d.lastY - e.clientY) / Math.max(1, t - d.lastT);
        homeDragEnd(d.y - e.clientY, velocity);
      }}
      onPointerCancel={() => {
        if (drag.current?.moved) homeDragEnd(0, 0);
        drag.current = null;
      }}
    >
      <span className="home-bar" />
    </div>
  );
}

function AppContent({ app }: { app: AppId }) {
  switch (app) {
    case 'phone':
      return <PhoneApp />;
    case 'whatsapp':
    case 'instagram':
    case 'messenger':
      return <ChatApp channel={app} />;
    case 'app':
      return <CustomApp />;
    case 'mail':
      return <MailApp />;
    case 'settings':
      return <SettingsApp />;
    case 'safari':
      return <SafariApp />;
    case 'music':
      return <MusicApp />;
    case 'calculator':
      return <CalculatorApp />;
    case 'snake':
      return <SnakeApp />;
    case 'weather':
      return <WeatherApp />;
    case 'camera':
      return <CameraApp />;
    case 'game2048':
      return <Game2048App />;
    case 'notes':
      return <NotesApp />;
    case 'calendar':
      return <CalendarApp />;
    case 'clock':
      return <ClockApp />;
    case 'maps':
      return <MapsApp />;
  }
}

function AppHost() {
  const { foreground } = useStore(osStore);
  useStore(profilesStore);

  useLayoutEffect(() => {
    if (foreground) runOpenAnimation(foreground);
  }, [foreground]);

  if (!foreground) return null;
  return (
    <div className={`app-window app-${foreground}`} key={foreground} ref={(el) => void (osDom.appWindow = el)}>
      <AppContent app={foreground} />
      <div className="launch-cover" ref={(el) => void (osDom.launchCover = el)} aria-hidden="true">
        <AppIconArt app={foreground} brand={activeProfile().brand} size={390} />
      </div>
    </div>
  );
}

function CallLayer() {
  const { call } = useStore(phone.store);
  const os = useStore(osStore);
  const lastCall = useRef<string | null>(null);

  useEffect(() => {
    const id = call?.localId ?? null;
    if (id && id !== lastCall.current) {
      music.pause();
      osStore.set({ callExpanded: true, callAnim: 'new', sheet: null });
    }
    if (!id && osStore.get().callExpanded) osStore.set({ callExpanded: false });
    lastCall.current = id;
  }, [call?.localId]);

  if (!call || !os.callExpanded) return null;
  return (
    <div className={`incall-host anim-${os.callAnim}`} ref={(el) => void (osDom.incall = el)}>
      <InCallView call={call} onOpenAudio={() => openSheet('audio')} onOpenInjection={() => openSheet('injection')} />
    </div>
  );
}

function Sheets() {
  const { sheet } = useStore(osStore);
  const close = () => openSheet(null);
  return (
    <>
      {sheet === 'help' && <HelpSheet onClose={close} />}
      {sheet === 'audio' && <AudioDevicesSheet onClose={close} />}
      {sheet === 'injection' && <AudioInjectionSheet onClose={close} />}
    </>
  );
}

function Toast() {
  const ui = useStore(uiStore);
  if (!ui.toast) return null;
  return (
    <div key={ui.toast.id} className={`toast ${ui.toast.kind}`} role="status">
      {ui.toast.message}
    </div>
  );
}

function SideButtons() {
  return (
    <>
      <span className="side-btn action" />
      <span className="side-btn vol-up" />
      <span className="side-btn vol-down" />
      <button className="side-btn power" onClick={() => goHome()} aria-label="Zum Home-Bildschirm" title="Zum Home-Bildschirm (⌘⇧H)" />
    </>
  );
}

export function Device({ children }: { children?: ReactNode }) {
  const settings = useStore(settingsStore);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        goHome();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="iphone">
      <SideButtons />
      <div className={`device wp-${settings.wallpaper}`} ref={(el) => void (osDom.device = el)}>
        <HomeScreen />
        <AppHost />
        <CallLayer />
        <StatusBar />
        <DynamicIsland />
        <BannerView />
        <Sheets />
        <Toast />
        <HomeIndicator />
        {children}
      </div>
    </div>
  );
}
