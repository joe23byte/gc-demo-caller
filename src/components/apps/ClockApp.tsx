import { useEffect, useRef, type CSSProperties, type ReactElement } from 'react';
import { Store, useStore } from '../../lib/store';
import { clockStore, stopwatch, stopwatchTime, timer, timerRemaining } from '../../lib/clock';
import { useNow } from '../ui';
import { useRoute } from './nav';
import { G, type GlyphProps } from './common';

type Tab = 'world' | 'stopwatch' | 'timer';
const tabStore = new Store<{ tab: Tab }>({ tab: 'world' });

const CITIES = [
  { name: 'Berlin', tz: 'Europe/Berlin' },
  { name: 'London', tz: 'Europe/London' },
  { name: 'New York', tz: 'America/New_York' },
  { name: 'Indianapolis', tz: 'America/Indiana/Indianapolis' },
  { name: 'Tokio', tz: 'Asia/Tokyo' },
  { name: 'Sydney', tz: 'Australia/Sydney' }
];

function zoned(now: number, tz: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(new Date(now))
      .map((p) => [p.type, p.value])
  );
  return { y: +parts.year, mo: +parts.month, d: +parts.day, h: +parts.hour, m: +parts.minute, s: +parts.second };
}

function AnalogClock({ now, tz, size }: { now: number; tz: string; size: number }) {
  const t = zoned(now, tz);
  const night = t.h < 6 || t.h >= 18;
  const hand = (deg: number, len: number, width: number, color: string) => <line x1={50} y1={50} x2={50} y2={50 - len} stroke={color} strokeWidth={width} strokeLinecap="round" transform={`rotate(${deg} 50 50)`} />;
  const fg = night ? '#fff' : '#000';
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className="analog" aria-hidden="true">
      <circle cx={50} cy={50} r={49} fill={night ? '#1c1c1e' : '#fff'} />
      {Array.from({ length: 12 }, (_, i) => (
        <text key={i} x={50 + 36 * Math.sin((i + 1) * (Math.PI / 6))} y={50 - 36 * Math.cos((i + 1) * (Math.PI / 6)) + 4.5} textAnchor="middle" fontSize={12} fontWeight={600} fill={fg}>
          {i + 1}
        </text>
      ))}
      {hand((t.h % 12) * 30 + t.m * 0.5, 22, 4, fg)}
      {hand(t.m * 6 + t.s * 0.1, 34, 3, fg)}
      {hand(t.s * 6, 38, 1.2, '#ff9f0a')}
      <circle cx={50} cy={50} r={2.6} fill="#ff9f0a" />
    </svg>
  );
}

function WorldClock() {
  const now = useNow(1000);
  const here = zoned(now, Intl.DateTimeFormat().resolvedOptions().timeZone);
  const hereMinutes = Date.UTC(here.y, here.mo - 1, here.d, here.h, here.m) / 60000;
  return (
    <div className="clk-page">
      <h1 className="clk-title">Weltuhr</h1>
      <div className="clk-list">
        {CITIES.map((c) => {
          const t = zoned(now, c.tz);
          const diff = Math.round((Date.UTC(t.y, t.mo - 1, t.d, t.h, t.m) / 60000 - hereMinutes) / 60);
          const dayDiff = Math.round((Date.UTC(t.y, t.mo - 1, t.d) - Date.UTC(here.y, here.mo - 1, here.d)) / 86_400_000);
          const day = dayDiff === 0 ? 'Heute' : dayDiff > 0 ? 'Morgen' : 'Gestern';
          return (
            <div className="clk-row" key={c.tz}>
              <AnalogClock now={now} tz={c.tz} size={58} />
              <span className="clk-city">
                <small>
                  {day}, {diff === 0 ? '+0' : diff > 0 ? `+${diff}` : diff} Std.
                </small>
                <b>{c.name}</b>
              </span>
              <span className="clk-time">
                {String(t.h).padStart(2, '0')}:{String(t.m).padStart(2, '0')}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const formatSw = (ms: number) => {
  const cs = Math.floor(ms / 10);
  return `${String(Math.floor(cs / 6000)).padStart(2, '0')}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')},${String(cs % 100).padStart(2, '0')}`;
};

function Stopwatch() {
  const s = useStore(clockStore);
  const now = useNow(33, !!s.swStartedAt);
  const total = stopwatchTime(s, s.swStartedAt ? now : Date.now());
  const splits = s.laps.map((t, i) => t - (s.laps[i + 1] ?? 0));
  const current = total - (s.laps[0] ?? 0);
  const best = splits.length >= 2 ? Math.min(...splits) : -1;
  const worst = splits.length >= 2 ? Math.max(...splits) : -1;
  const running = !!s.swStartedAt;
  return (
    <div className="clk-page clk-stopwatch">
      <div className="sw-display">{formatSw(total)}</div>
      <div className="clk-buttons">
        <button className="clk-round grey" onClick={() => stopwatch.lapOrReset()} disabled={!running && total === 0}>
          {running || total === 0 ? 'Runde' : 'Zurücksetzen'}
        </button>
        <button className={`clk-round ${running ? 'red' : 'green'}`} onClick={() => stopwatch.toggle()}>
          {running ? 'Stopp' : 'Start'}
        </button>
      </div>
      <div className="sw-laps">
        {(total > 0 || s.laps.length > 0) && (
          <div className="sw-lap">
            <span>Runde {s.laps.length + 1}</span>
            <span>{formatSw(current)}</span>
          </div>
        )}
        {splits.map((split, i) => (
          <div key={s.laps.length - i} className={`sw-lap${split === best ? ' best' : split === worst ? ' worst' : ''}`}>
            <span>Runde {s.laps.length - i}</span>
            <span>{formatSw(split)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const ITEM = 34;

function Wheel({ count, value, onChange, unit }: { count: number; value: number; onChange: (v: number) => void; unit: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef<number | null>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = value * ITEM;
  }, []);
  return (
    <div className="wheel">
      <div
        className="wheel-scroll"
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (settle.current !== null) window.clearTimeout(settle.current);
          settle.current = window.setTimeout(() => onChange(Math.max(0, Math.min(count - 1, Math.round(el.scrollTop / ITEM)))), 90);
        }}
      >
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className={`wheel-item${i === value ? ' current' : ''}`} onClick={() => ref.current?.scrollTo({ top: i * ITEM, behavior: 'smooth' })}>
            {i}
          </div>
        ))}
      </div>
      <span className="wheel-unit">{unit}</span>
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

function TimerTab() {
  const s = useStore(clockStore);
  const running = !!s.timerEndsAt;
  const now = useNow(200, running);
  const remaining = timerRemaining(s, running ? now : Date.now());
  const active = running || s.timerRemaining !== s.timerDuration;
  const h = Math.floor(s.timerDuration / 3_600_000);
  const m = Math.floor(s.timerDuration / 60_000) % 60;
  const sec = Math.floor(s.timerDuration / 1000) % 60;
  const set = (hh: number, mm: number, ss: number) => timer.setDuration(((hh * 60 + mm) * 60 + ss) * 1000);
  const left = Math.ceil(remaining / 1000);
  const label = left >= 3600 ? `${Math.floor(left / 3600)}:${pad(Math.floor(left / 60) % 60)}:${pad(left % 60)}` : `${pad(Math.floor(left / 60))}:${pad(left % 60)}`;
  const progress = s.timerDuration ? remaining / s.timerDuration : 0;
  const end = new Date((running ? s.timerEndsAt! : Date.now() + remaining)).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="clk-page clk-timer">
      {active ? (
        <div className="timer-ring" style={{ ['--p' as string]: progress } as CSSProperties}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx={50} cy={50} r={46} className="track" />
            <circle cx={50} cy={50} r={46} className="bar" pathLength={1} />
          </svg>
          <div className="timer-text">
            <b>{label}</b>
            <small>🔔 {end}</small>
          </div>
        </div>
      ) : (
        <div className="wheels">
          <div className="wheel-highlight" />
          <Wheel count={24} value={h} unit="Std." onChange={(v) => set(v, m, sec)} />
          <Wheel count={60} value={m} unit="Min." onChange={(v) => set(h, v, sec)} />
          <Wheel count={60} value={sec} unit="Sek." onChange={(v) => set(h, m, v)} />
        </div>
      )}
      <div className="clk-buttons">
        <button className="clk-round grey" onClick={() => timer.cancel()} disabled={!active}>
          Abbrechen
        </button>
        {running ? (
          <button className="clk-round orange" onClick={() => timer.pause()}>
            Pause
          </button>
        ) : (
          <button className="clk-round green" onClick={() => timer.start()} disabled={s.timerDuration === 0}>
            {active ? 'Fortsetzen' : 'Start'}
          </button>
        )}
      </div>
      {!active && (
        <div className="timer-presets">
          {[1, 3, 5, 10].map((min) => (
            <button key={min} onClick={() => timer.setDuration(min * 60_000)}>
              {min} Min.
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const GlobeGlyph = (p: GlyphProps) => (
  <G {...p}>
    <circle cx={12} cy={12} r={8.5} />
    <path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.2 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.2-3.5-8.5s1.1-6.1 3.5-8.5z" />
  </G>
);
const StopwatchGlyph = (p: GlyphProps) => (
  <G {...p}>
    <circle cx={12} cy={13.5} r={7.5} />
    <path d="M12 13.5V9.5M10 3h4M18 6.5l1.2-1.2" />
  </G>
);
const TimerGlyph = (p: GlyphProps) => (
  <G {...p}>
    <circle cx={12} cy={12} r={8.5} />
    <path d="M12 6.5V12l3.5 2" />
  </G>
);

export function ClockApp() {
  const { tab } = useStore(tabStore);
  const { timerRinging } = useStore(clockStore);
  useRoute((route) => {
    if (route === 'timer') tabStore.set({ tab: 'timer' });
  });
  const tabs: { id: Tab; label: string; icon: (p: GlyphProps) => ReactElement }[] = [
    { id: 'world', label: 'Weltuhr', icon: GlobeGlyph },
    { id: 'stopwatch', label: 'Stoppuhr', icon: StopwatchGlyph },
    { id: 'timer', label: 'Timer', icon: TimerGlyph }
  ];
  return (
    <div className="clock-app">
      <div className="clk-content">
        {tab === 'world' && <WorldClock />}
        {tab === 'stopwatch' && <Stopwatch />}
        {tab === 'timer' && <TimerTab />}
      </div>
      <nav className="clk-tabbar">
        {tabs.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => tabStore.set({ tab: t.id })}>
            <t.icon size={26} />
            {t.label}
          </button>
        ))}
      </nav>
      {timerRinging && (
        <div className="timer-alert" role="alertdialog" aria-label="Timer abgelaufen">
          <b>Timer abgelaufen</b>
          <button onClick={() => timer.dismiss()}>Stopp</button>
        </div>
      )}
    </div>
  );
}
