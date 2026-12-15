import { useEffect, type ReactNode, type SVGProps } from 'react';
import { authStore, startCall, normalizeNumber, showToast, settingsStore } from '../../lib/controller';
import { phone, WEBRTC_STATION_TYPE } from '../../lib/phone';
import { openApp } from '../../lib/os';
import type { BrandConfig } from '../../lib/storage';
import { dialStore } from '../PhoneTab';

/* ---------------- Helpers ---------------- */

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '');

export const brandHandle = (brand: BrandConfig) => brand.handle.trim().replace(/^@/, '') || slug(brand.name) || 'service';

export function personaHandle() {
  const p = settingsStore.get().persona;
  return [slug(p.firstName), slug(p.lastName)].filter(Boolean).join('.') || 'kunde';
}

export const formatClock = (ts: number) => new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

/** Time label of list rows: today → time, yesterday → "Gestern", this week → weekday, else date. */
export function formatListTime(ts: number) {
  const date = new Date(ts);
  const today = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(today) - startOfDay(date)) / 86_400_000);
  if (days <= 0) return formatClock(ts);
  if (days === 1) return 'Gestern';
  if (days < 7) return date.toLocaleDateString('de-DE', { weekday: 'long' });
  return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function formatDayLabel(ts: number) {
  const label = formatListTime(ts);
  return /^\d{2}:\d{2}$/.test(label) ? 'Heute' : label;
}

/** Calls the service number of the brand, or puts it into the keypad when the phone is not ready. */
export function callService(brand: BrandConfig) {
  const number = brand.servicePhone.trim();
  if (!number) {
    showToast('Keine Service-Nummer hinterlegt (Einstellungen → Kunden-App).');
    return;
  }
  const state = phone.store.get();
  const ready = !!authStore.get().caller && state.status === 'ready' && state.station?.type === WEBRTC_STATION_TYPE;
  if (ready) {
    void startCall(number, brand.name);
    return;
  }
  dialStore.set({ number: normalizeNumber(number), view: 'keypad' });
  openApp('phone');
  showToast('Telefon ist noch nicht bereit – Nummer wurde ins Tastenfeld übernommen.');
}

/* ---------------- iOS action sheet ---------------- */

export interface SheetAction {
  label: string;
  destructive?: boolean;
  onSelect: () => void;
}

export function ActionSheet({ title, message, actions, onClose }: { title?: string; message?: string; actions: SheetAction[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="action-layer" onClick={onClose}>
      <div className="action-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title ?? 'Aktionen'}>
        <div className="action-group">
          {(title || message) && (
            <div className="action-head">
              {title && <b>{title}</b>}
              {message && <span>{message}</span>}
            </div>
          )}
          {actions.map((a) => (
            <button
              key={a.label}
              className={a.destructive ? 'destructive' : ''}
              onClick={() => {
                onClose();
                a.onSelect();
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
        <div className="action-group">
          <button className="cancel" onClick={onClose}>
            Abbrechen
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Glyphs ---------------- */

export type GlyphProps = SVGProps<SVGSVGElement> & { size?: number };

export function G({ size = 24, children, ...rest }: GlyphProps & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export const BackIcon = (p: GlyphProps) => (
  <G {...p} strokeWidth={2.4}>
    <path d="M15 4.5L7.5 12l7.5 7.5" />
  </G>
);
export const VideoIcon = (p: GlyphProps) => (
  <G {...p}>
    <rect x={2.5} y={6} width={13} height={12} rx={3} />
    <path d="M15.5 10.5l5-3v9l-5-3z" />
  </G>
);
export const CallIcon = (p: GlyphProps) => (
  <G {...p}>
    <path d="M6.6 3.5h-2a1.6 1.6 0 0 0-1.6 1.8 17 17 0 0 0 15.7 15.2 1.6 1.6 0 0 0 1.8-1.6v-2.1a1.6 1.6 0 0 0-1.3-1.6l-3-.6a1.6 1.6 0 0 0-1.5.5l-1.2 1.3a13 13 0 0 1-5.8-5.8l1.3-1.2a1.6 1.6 0 0 0 .5-1.5l-.6-3a1.6 1.6 0 0 0-1.6-1.4z" />
  </G>
);
export const CameraIcon = (p: GlyphProps) => (
  <G {...p}>
    <path d="M3 8.5A2 2 0 0 1 5 6.5h2l1.5-2h7l1.5 2h2a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <circle cx={12} cy={13} r={3.6} />
  </G>
);
export const MicGlyph = (p: GlyphProps) => (
  <G {...p}>
    <rect x={9} y={3} width={6} height={11} rx={3} />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </G>
);
export const PlusGlyph = (p: GlyphProps) => (
  <G {...p} strokeWidth={2.2}>
    <path d="M12 5v14M5 12h14" />
  </G>
);
export const ImageGlyph = (p: GlyphProps) => (
  <G {...p}>
    <rect x={3} y={4} width={18} height={16} rx={3} />
    <circle cx={8.5} cy={9.5} r={1.6} />
    <path d="M21 15.5l-5-5-9 9.5" />
  </G>
);
export const StickerGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M20.5 12.5V7a3.5 3.5 0 0 0-3.5-3.5H7A3.5 3.5 0 0 0 3.5 7v10A3.5 3.5 0 0 0 7 20.5h5.5z" />
    <path d="M20.5 12.5h-4.5a3.5 3.5 0 0 0-3.5 3.5v4.5M8.5 9.5h.01M14.5 9.5h.01" />
  </G>
);
export const SendGlyph = (p: GlyphProps) => (
  <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M3.4 20.1l17.4-7.5c.8-.4.8-1.5 0-1.8L3.4 3.3c-.7-.3-1.4.3-1.3 1l1.1 6.1c.1.4.4.7.8.8l7.4.8-7.4.8c-.4.1-.7.4-.8.8l-1.1 6.1c-.1.8.6 1.4 1.3 1.1z" />
  </svg>
);
export const ArrowUpGlyph = (p: GlyphProps) => (
  <G {...p} strokeWidth={2.6}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </G>
);
export const ThumbGlyph = (p: GlyphProps) => (
  <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M2 10.5c0-.8.7-1.5 1.5-1.5h2c.8 0 1.5.7 1.5 1.5v9c0 .8-.7 1.5-1.5 1.5h-2c-.8 0-1.5-.7-1.5-1.5zM9 10l3.4-6.7c.3-.6 1-.9 1.6-.6 1.3.5 1.9 1.9 1.6 3.2L15 9h4.6a2.4 2.4 0 0 1 2.3 3l-1.9 7.2A2.4 2.4 0 0 1 17.7 21H10a1 1 0 0 1-1-1z" />
  </svg>
);
export const ComposeGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M12 4H6a2.5 2.5 0 0 0-2.5 2.5v11.5A2.5 2.5 0 0 0 6 20.5h11.5A2.5 2.5 0 0 0 20 18v-6" />
    <path d="M18.4 3.6a2 2 0 0 1 2.9 2.9L12 15.8l-3.6.8.8-3.6z" />
  </G>
);
export const SearchGlyph = (p: GlyphProps) => (
  <G {...p} strokeWidth={2.2}>
    <circle cx={10.5} cy={10.5} r={6.5} />
    <path d="M15.5 15.5L20 20" />
  </G>
);
export const InfoGlyph = (p: GlyphProps) => (
  <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 8.2c-.6 0-1.1.5-1.1 1.1v5.4a1.1 1.1 0 0 0 2.2 0v-5.4c0-.6-.5-1.1-1.1-1.1zm0-4a1.35 1.35 0 1 0 0 2.7 1.35 1.35 0 0 0 0-2.7z" />
  </svg>
);
export const DotsGlyph = (p: GlyphProps) => (
  <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
    <circle cx={5.5} cy={12} r={1.8} />
    <circle cx={12} cy={12} r={1.8} />
    <circle cx={18.5} cy={12} r={1.8} />
  </svg>
);
export const ChatsGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M20.5 11.5a8.5 8 0 0 1-12.4 7.1L3.5 20l1.4-4.1A8.5 8 0 1 1 20.5 11.5z" />
  </G>
);
export const PeopleGlyph = (p: GlyphProps) => (
  <G {...p}>
    <circle cx={9} cy={8} r={3.5} />
    <path d="M2.5 19.5c.6-3.3 3.1-5.3 6.5-5.3s5.9 2 6.5 5.3M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.6c1.6.8 2.6 2.4 3 4.9" />
  </G>
);
export const StatusGlyph = (p: GlyphProps) => (
  <G {...p}>
    <circle cx={12} cy={12} r={8.5} strokeDasharray="3.2 2.4" />
    <circle cx={12} cy={12} r={4.5} />
  </G>
);
export const GearGlyph = (p: GlyphProps) => (
  <G {...p}>
    <circle cx={12} cy={12} r={3} />
    <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5v.2a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1h-.2a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5v-.2a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1h.2a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z" />
  </G>
);
export const HomeGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M3.5 10.5L12 3.5l8.5 7V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-6v6H5A1.5 1.5 0 0 1 3.5 19z" />
  </G>
);
export const DocGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8z" />
    <path d="M14 3.5V8h4.5M8.5 12.5h7M8.5 16h5" />
  </G>
);
export const MailGlyph = (p: GlyphProps) => (
  <G {...p}>
    <rect x={3} y={5.5} width={18} height={13} rx={2.5} />
    <path d="M3.5 7l8.5 6.5L20.5 7" />
  </G>
);
export const ChevronGlyph = (p: GlyphProps) => (
  <G {...p} strokeWidth={2.2}>
    <path d="M9 5l7 7-7 7" />
  </G>
);

export const VerifiedBadge = ({ size = 15, color = '#25D366' }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-label="Verifiziert">
    <path
      d="M12 1.8l2.4 1.8 3-.2.9 2.9 2.5 1.7-.9 2.9.9 2.9-2.5 1.7-.9 2.9-3-.2L12 22.2l-2.4-1.8-3 .2-.9-2.9-2.5-1.7.9-2.9-.9-2.9 2.5-1.7.9-2.9 3 .2z"
      fill={color}
    />
    <path d="M8 12.2l2.7 2.7L16.2 9.4" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Ticks = ({ state }: { state: 'sending' | 'sent' | 'read' | 'failed' }) => {
  if (state === 'sending')
    return (
      <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="ticks sending" aria-label="Wird gesendet">
        <circle cx={12} cy={12} r={8} />
        <path d="M12 7.5V12l3 2" strokeLinecap="round" />
      </svg>
    );
  if (state === 'failed')
    return (
      <svg width={14} height={14} viewBox="0 0 24 24" className="ticks failed" aria-label="Nicht gesendet">
        <circle cx={12} cy={12} r={10} fill="#ff3b30" />
        <path d="M12 7v6M12 16.5v.5" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" />
      </svg>
    );
  return (
    <svg width={17} height={11} viewBox="0 0 17 11" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={`ticks ${state}`} aria-label={state === 'read' ? 'Gelesen' : 'Zugestellt'}>
      <path d="M1 6l3.2 3.2L11 1.5" />
      <path d="M7.5 9.2L15.5 1.5" />
    </svg>
  );
};
