import type { CSSProperties } from 'react';
import type { AppId } from '../../lib/os';
import type { BrandConfig } from '../../lib/storage';
import { initials, useNow } from '../ui';

const isEmoji = (s: string) => /\p{Extended_Pictographic}/u.test(s);

/** Rounded-square artwork in the style of the respective iOS app icons. */
export function AppIconArt({ app, brand, size = 60, style }: { app: AppId; brand: BrandConfig; size?: number; style?: CSSProperties }) {
  const box: CSSProperties = { width: size, height: size, borderRadius: size * 0.225, ...style };
  switch (app) {
    case 'phone':
      return (
        <div className="app-art art-phone" style={box}>
          <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} fill="#fff" aria-hidden="true">
            <path d="M17.46 14.32c-.94-.55-2.02-1.13-2.9-.73-.67.31-1.11 1.31-1.57 1.89-.24.3-.53.34-.89.19-2.67-1.06-4.71-2.84-6.18-5.29-.25-.38-.2-.68.1-1.04.44-.52 1-1.12 1.13-1.83.25-1.57-1.36-4.75-3.1-3.97-3.91 1.76-.82 9.25 3.15 12.7 3.04 2.63 8.19 4.6 9.96 1.43.5-.9.13-1.96-.8-2.52z" />
          </svg>
        </div>
      );
    case 'whatsapp':
      return (
        <div className="app-art art-whatsapp" style={box}>
          <svg viewBox="0 0 24 24" width={size * 0.66} height={size * 0.66} aria-hidden="true">
            <path d="M12 3.4a8.4 8.4 0 0 0-7.2 12.75L3.6 20.5l4.5-1.18A8.4 8.4 0 1 0 12 3.4z" fill="none" stroke="#fff" strokeWidth={1.7} strokeLinejoin="round" />
            <path
              d="M15.6 13.7c-.2-.1-1.18-.58-1.36-.65-.18-.07-.32-.1-.45.1-.13.2-.52.65-.64.78-.12.13-.24.15-.44.05-.2-.1-.85-.31-1.62-1-.6-.53-1-1.19-1.12-1.39-.12-.2-.01-.31.09-.41.09-.09.2-.24.3-.35.1-.12.13-.2.2-.34.07-.13.03-.25-.02-.35-.05-.1-.45-1.08-.61-1.48-.16-.39-.33-.33-.45-.34h-.38c-.13 0-.35.05-.53.25-.18.2-.7.68-.7 1.66 0 .98.71 1.92.81 2.06.1.13 1.4 2.14 3.4 3 .47.2.84.33 1.13.42.48.15.91.13 1.25.08.38-.06 1.18-.48 1.34-.95.17-.46.17-.86.12-.95-.05-.08-.18-.13-.38-.23z"
              fill="#fff"
            />
          </svg>
        </div>
      );
    case 'instagram':
      return (
        <div className="app-art art-instagram" style={box}>
          <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} fill="none" stroke="#fff" strokeWidth={1.9} aria-hidden="true">
            <rect x={3.5} y={3.5} width={17} height={17} rx={5} />
            <circle cx={12} cy={12} r={4} />
            <circle cx={17.1} cy={6.9} r={0.6} fill="#fff" stroke="none" />
          </svg>
        </div>
      );
    case 'messenger':
      return (
        <div className="app-art art-messenger" style={box}>
          <svg viewBox="0 0 24 24" width={size * 0.66} height={size * 0.66} aria-hidden="true">
            <path d="M12 3C6.93 3 3 6.71 3 11.72c0 2.62 1.08 4.89 2.83 6.45.15.13.24.32.25.52l.05 1.6c.02.51.54.84 1.01.63l1.79-.79c.15-.07.32-.08.48-.04.82.23 1.7.35 2.59.35 5.07 0 9-3.71 9-8.72S17.07 3 12 3z" fill="#fff" />
            <path d="M6.6 14.3l2.64-4.19a1.35 1.35 0 0 1 1.95-.36l2.1 1.58c.19.14.46.14.65 0l2.84-2.15c.38-.29.87.17.62.57l-2.64 4.19a1.35 1.35 0 0 1-1.95.36l-2.1-1.58a.54.54 0 0 0-.65 0l-2.84 2.15c-.38.29-.87-.17-.62-.57z" fill="#8a3ffc" />
          </svg>
        </div>
      );
    case 'mail':
      return (
        <div className="app-art art-mail" style={box}>
          <svg viewBox="0 0 24 24" width={size * 0.66} height={size * 0.66} aria-hidden="true">
            <rect x={3} y={6} width={18} height={12.5} rx={2.2} fill="#fff" />
            <path d="M3.6 7.2l7.3 5.6c.65.5 1.55.5 2.2 0l7.3-5.6" fill="none" stroke="#1a7cf5" strokeWidth={1.5} strokeLinejoin="round" />
          </svg>
        </div>
      );
    case 'settings':
      return (
        <div className="app-art art-settings" style={box}>
          <svg viewBox="0 0 24 24" width={size * 0.78} height={size * 0.78} fill="none" aria-hidden="true">
            <circle cx={12} cy={12} r={8.6} stroke="#5a5a5f" strokeWidth={2.6} strokeDasharray="1.5 1.32" />
            <circle cx={12} cy={12} r={6.6} stroke="#636366" strokeWidth={1.3} />
            <circle cx={12} cy={12} r={2.3} stroke="#636366" strokeWidth={1.3} />
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <path key={deg} d="M12 9.7V5.4" stroke="#636366" strokeWidth={1.3} strokeLinecap="round" transform={`rotate(${deg} 12 12)`} />
            ))}
          </svg>
        </div>
      );
    case 'safari':
      return (
        <div className="app-art art-safari" style={box}>
          <svg viewBox="0 0 24 24" width={size * 0.84} height={size * 0.84} aria-hidden="true">
            <circle cx={12} cy={12} r={10.2} fill="#168cf6" />
            <circle cx={12} cy={9} r={8} fill="#2ec5fb" opacity={0.45} />
            {Array.from({ length: 36 }, (_, i) => (
              <path key={i} d={i % 9 === 0 ? 'M12 2.6v2' : 'M12 2.6v1'} stroke="#fff" strokeWidth={i % 9 === 0 ? 0.7 : 0.35} opacity={0.9} transform={`rotate(${i * 10} 12 12)`} />
            ))}
            <g transform="rotate(45 12 12)">
              <path d="M12 4.6l1.6 7.4h-3.2z" fill="#ff3b30" />
              <path d="M12 19.4l1.6-7.4h-3.2z" fill="#fff" />
            </g>
          </svg>
        </div>
      );
    case 'music':
      return (
        <div className="app-art art-music" style={box}>
          <svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56} fill="#fff" aria-hidden="true">
            <path d="M9 17.2V6.6c0-.5.3-.9.8-1l8.4-2c.6-.1 1.2.3 1.2 1v11.3" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinejoin="round" />
            <ellipse cx={6.6} cy={17.6} rx={2.9} ry={2.4} />
            <ellipse cx={17} cy={15.9} rx={2.9} ry={2.4} />
          </svg>
        </div>
      );
    case 'calculator':
      return (
        <div className="app-art art-calculator" style={box}>
          <svg viewBox="0 0 24 24" width={size * 0.7} height={size * 0.7} aria-hidden="true">
            {[0, 1, 2, 3].map((row) =>
              [0, 1, 2, 3].map((col) => (
                <circle key={`${row}-${col}`} cx={4.5 + col * 5} cy={4.5 + row * 5} r={2.05} fill={col === 3 ? '#ff9f0a' : row === 0 ? '#a5a5a5' : '#505050'} />
              ))
            )}
          </svg>
        </div>
      );
    case 'snake':
      return (
        <div className="app-art art-snake" style={box}>
          <svg viewBox="0 0 12 12" width={size * 0.66} height={size * 0.66} shapeRendering="crispEdges" aria-hidden="true">
            {[
              [2, 3],
              [3, 3],
              [4, 3],
              [5, 3],
              [5, 4],
              [5, 5],
              [5, 6],
              [6, 6],
              [7, 6],
              [8, 6],
              [8, 7],
              [8, 8]
            ].map(([x, y], i) => (
              <rect key={i} x={x} y={y} width={1} height={1} fill={i % 2 ? '#306230' : '#0f380f'} />
            ))}
            <rect x={2} y={8} width={1} height={1} fill="#0f380f" />
          </svg>
        </div>
      );
    case 'maps':
      return (
        <div className="app-art art-maps" style={box}>
          <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
            <path d="M0 15.5L24 8.5V12L0 19z" fill="#f5d36b" />
            <path d="M13.5 0h3.2L11 24H7.8z" fill="#fff" opacity={0.95} />
            <path d="M0 4.5c5 1.5 7 4.5 9 9" stroke="#8fd3ff" strokeWidth={2.4} fill="none" />
            <circle cx={16.5} cy={14.5} r={3.4} fill="#fff" />
            <path d="M18.6 12.4l-4.9 1.9 2 .6.6 2z" fill="#1a7cf5" />
          </svg>
        </div>
      );
    case 'weather':
      return (
        <div className="app-art art-weather" style={box}>
          <svg viewBox="0 0 24 24" width={size * 0.78} height={size * 0.78} aria-hidden="true">
            <circle cx={9} cy={9} r={4.6} fill="#ffd60a" />
            <path d="M8.5 19.5h9a3.6 3.6 0 0 0 .4-7.2 5 5 0 0 0-9.5 1.4 2.9 2.9 0 0 0 .1 5.8z" fill="#fff" />
          </svg>
        </div>
      );
    case 'calendar':
      return <CalendarIconArt box={box} size={size} />;
    case 'clock':
      return <ClockIconArt box={box} size={size} />;
    case 'camera':
      return (
        <div className="app-art art-camera" style={box}>
          <svg viewBox="0 0 24 24" width={size * 0.72} height={size * 0.72} aria-hidden="true">
            <path d="M4.5 7.5h3l1.6-2.2h5.8l1.6 2.2h3a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V9a1.5 1.5 0 0 1 1.5-1.5z" fill="#2c2c2e" />
            <circle cx={12} cy={13.2} r={4.2} fill="#48484a" stroke="#1c1c1e" strokeWidth={1.2} />
            <circle cx={12} cy={13.2} r={2.1} fill="#0a2a4a" />
            <circle cx={11.2} cy={12.4} r={0.6} fill="#9ad0ff" />
            <circle cx={18} cy={9.6} r={0.7} fill="#ffd60a" />
          </svg>
        </div>
      );
    case 'notes':
      return (
        <div className="app-art art-notes" style={box}>
          <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
            <rect x={0} y={0} width={24} height={6.5} fill="#ffd52e" />
            <path d="M0 6.5h24" stroke="#e8b923" strokeWidth={0.6} />
            {[10.5, 14, 17.5, 21].map((y) => (
              <path key={y} d={`M3 ${y}h18`} stroke="#d6d6db" strokeWidth={0.6} />
            ))}
            {[3.5, 7, 10.5, 14, 17.5, 21].map((x) => (
              <circle key={x} cx={x} cy={3.3} r={0.55} fill="#c9a20f" />
            ))}
          </svg>
        </div>
      );
    case 'game2048':
      return (
        <div className="app-art art-2048" style={box}>
          <span style={{ fontSize: size * 0.3 }}>2048</span>
        </div>
      );
    case 'app':
      return <BrandArt brand={brand} size={size} style={style} />;
  }
}

function CalendarIconArt({ box, size }: { box: CSSProperties; size: number }) {
  const now = new Date(useNow(60_000));
  return (
    <div className="app-art art-calendar" style={box}>
      <span className="cal-icon-day" style={{ fontSize: size * 0.17 }}>
        {now.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '').toUpperCase()}
      </span>
      <span className="cal-icon-date" style={{ fontSize: size * 0.5 }}>
        {now.getDate()}
      </span>
    </div>
  );
}

function ClockIconArt({ box, size }: { box: CSSProperties; size: number }) {
  const now = new Date(useNow(20_000));
  const h = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5;
  const m = now.getMinutes() * 6;
  return (
    <div className="app-art art-clock" style={box}>
      <svg viewBox="0 0 24 24" width={size * 0.86} height={size * 0.86} aria-hidden="true">
        <circle cx={12} cy={12} r={11} fill="#fff" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M12 2.2v1.6" stroke="#000" strokeWidth={i % 3 === 0 ? 0.9 : 0.5} transform={`rotate(${i * 30} 12 12)`} />
        ))}
        <path d="M12 12V6.8" stroke="#000" strokeWidth={1.4} strokeLinecap="round" transform={`rotate(${h} 12 12)`} />
        <path d="M12 12V3.9" stroke="#000" strokeWidth={1} strokeLinecap="round" transform={`rotate(${m} 12 12)`} />
        <circle cx={12} cy={12} r={0.9} fill="#ff9f0a" />
      </svg>
    </div>
  );
}

export function BrandArt({ brand, size = 60, style, round }: { brand: BrandConfig; size?: number; style?: CSSProperties; round?: boolean }) {
  const glyph = brand.glyph.trim() || initials(brand.name || brand.appName || 'App');
  const emoji = isEmoji(glyph);
  return (
    <div
      className="app-art art-brand"
      style={{
        width: size,
        height: size,
        borderRadius: round ? '50%' : size * 0.225,
        ['--brand' as string]: brand.color,
        fontSize: emoji ? size * 0.56 : size * (glyph.length > 2 ? 0.3 : 0.4),
        ...style
      }}
    >
      {brand.logo ? <img src={brand.logo} alt="" draggable={false} /> : <span>{emoji ? glyph : glyph.slice(0, 3)}</span>}
    </div>
  );
}

export const SignalIcon = () => (
  <svg width={18} height={12} viewBox="0 0 18 12" fill="currentColor" aria-hidden="true">
    <rect x={0} y={8} width={3} height={4} rx={0.8} />
    <rect x={5} y={5.5} width={3} height={6.5} rx={0.8} />
    <rect x={10} y={3} width={3} height={9} rx={0.8} />
    <rect x={15} y={0} width={3} height={12} rx={0.8} />
  </svg>
);

export const WifiIcon = () => (
  <svg width={16} height={12} viewBox="0 0 16 12" fill="currentColor" aria-hidden="true">
    <path d="M8 2.3c2.3 0 4.4.9 6 2.4.2.2.5.2.7 0l.9-.9c.2-.2.2-.5 0-.7A10.8 10.8 0 0 0 8 0C5.1 0 2.4 1.1.4 3.1c-.2.2-.2.5 0 .7l.9.9c.2.2.5.2.7 0A8.6 8.6 0 0 1 8 2.3z" />
    <path d="M8 6c1.3 0 2.5.5 3.4 1.3.2.2.5.2.7 0l.9-.9c.2-.2.2-.5 0-.7A7.2 7.2 0 0 0 8 3.7c-1.9 0-3.7.7-5 2-.2.2-.2.5 0 .7l.9.9c.2.2.5.2.7 0C5.5 6.5 6.7 6 8 6z" />
    <path d="M10.2 9.1c.2-.2.2-.5 0-.7a3.3 3.3 0 0 0-4.4 0c-.2.2-.2.5 0 .7l1.8 1.8c.2.2.5.2.7 0z" />
  </svg>
);

export const BatteryIcon = () => (
  <svg width={27} height={13} viewBox="0 0 27 13" aria-hidden="true">
    <rect x={0.5} y={0.5} width={23} height={12} rx={3.8} fill="none" stroke="currentColor" strokeOpacity={0.4} />
    <rect x={2} y={2} width={20} height={9} rx={2.5} fill="currentColor" />
    <path d="M25 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2z" fill="currentColor" fillOpacity={0.45} />
  </svg>
);
