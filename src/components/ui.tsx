import { useEffect, useState, type ReactNode } from 'react';
import { CopyIcon, CheckIcon, ChevronRightIcon } from './Icons';
import { showToast } from '../lib/controller';

export function Collapsible({ title, children, defaultOpen = false, trailing }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean; trailing?: ReactNode }) {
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

export function Sheet({
  title,
  onClose,
  children,
  full,
  left,
  right
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  full?: boolean;
  left?: ReactNode;
  right?: ReactNode;
}) {
  const [closing, setClosing] = useState(false);
  const close = () => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(onClose, 220);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className={`sheet-layer${closing ? ' closing' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="sheet-scrim" onClick={close} />
      <div className={`sheet${full ? ' full' : ''}${closing ? ' closing' : ''}`}>
        <div className="sheet-grabber" />
        <div className="sheet-header">
          <div className="left">{left}</div>
          <div className="sheet-title">{title}</div>
          <div className="right">
            {right ?? (
              <button className="text-button bold" onClick={close}>
                Fertig
              </button>
            )}
          </div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button role="switch" aria-checked={on} aria-label={label} disabled={disabled} className={`switch${on ? ' on' : ''}`} onClick={() => onChange(!on)} />;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '#';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const isEmoji = (s: string) => /\p{Extended_Pictographic}/u.test(s);

export function Avatar({ name, icon, color, size }: { name: string; icon?: string; color: string; size?: 'large' }) {
  const content = icon?.trim() ? icon.trim() : initials(name);
  const emoji = isEmoji(content);
  return (
    <div className={`avatar${emoji ? ' emoji' : ''}${size === 'large' ? ' large' : ''}`} style={{ ['--c' as string]: color }} aria-hidden="true">
      {emoji ? content : content.slice(0, 2).toUpperCase()}
    </div>
  );
}

export async function copyText(text: string, label = 'Kopiert') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} ✓`, 'success');
  } catch {
    showToast('Kopieren nicht möglich – bitte manuell markieren.', 'error');
  }
}

export function CopyLine({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="copy-line">
      <span className="grow">{value}</span>
      <button
        onClick={() => {
          void copyText(value, label ?? 'Kopiert');
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        }}
        aria-label={`${label ?? value} kopieren`}
      >
        {done ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
        {done ? 'Kopiert' : 'Kopieren'}
      </button>
    </div>
  );
}

export function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatHistoryTime(ts: number): string {
  const date = new Date(ts);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (ts >= startOfToday) return date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  if (ts >= startOfToday - 86_400_000) return 'Gestern';
  if (ts >= startOfToday - 6 * 86_400_000) return date.toLocaleDateString('de-DE', { weekday: 'long' });
  return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function useNow(intervalMs: number, active = true) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs, active]);
  return now;
}
