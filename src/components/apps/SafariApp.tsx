import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useStore } from '../../lib/store';
import { activeProfile, profilesStore, showToast } from '../../lib/controller';
import { messaging } from '../../lib/messaging';
import type { BrandConfig } from '../../lib/storage';
import { BrandArt } from '../os/AppIcons';
import { ChatThread } from './ChatThread';
import { G, brandHandle, callService, ChatsGlyph, CallIcon, ChevronGlyph, type GlyphProps } from './common';

type Entry = { kind: 'start' } | { kind: 'brand' } | { kind: 'web'; url: string };

interface History {
  entries: Entry[];
  index: number;
}

const brandDomain = (brand: BrandConfig) => `www.${brandHandle(brand)}.de`;

/** Sites known to allow being framed; everything else gets the "open externally" hint. */
const EMBEDDABLE = /(^|\.)(wikipedia\.org|openstreetmap\.org|youtube\.com|example\.com)$/;

function embeddable(url: string): boolean {
  try {
    return EMBEDDABLE.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

function hostOf(entry: Entry, brand: BrandConfig): string {
  if (entry.kind === 'start') return '';
  if (entry.kind === 'brand') return brandDomain(brand).replace(/^www\./, '');
  try {
    return new URL(entry.url).hostname.replace(/^www\./, '');
  } catch {
    return entry.url;
  }
}

const fullUrl = (entry: Entry, brand: BrandConfig) => (entry.kind === 'start' ? '' : entry.kind === 'brand' ? `https://${brandDomain(brand)}/` : entry.url);

/** Address bar input → page: brand domain stays internal, things that look like a host are opened, the rest is searched on Wikipedia. */
function resolve(input: string, brand: BrandConfig): Entry {
  const text = input.trim();
  const host = text
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/.*$/, '')
    .toLowerCase();
  const handle = brandHandle(brand).toLowerCase();
  if (host === `${handle}.de` || host === handle || text.toLowerCase() === brand.name.toLowerCase()) return { kind: 'brand' };
  if (/^https?:\/\//i.test(text)) return { kind: 'web', url: text };
  if (!/\s/.test(text) && /^[^.]+(\.[^.]+)+/.test(text)) return { kind: 'web', url: `https://${text}` };
  return { kind: 'web', url: `https://de.wikipedia.org/w/index.php?search=${encodeURIComponent(text)}` };
}

const ShareGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M12 3.5v11M8 7l4-3.5L16 7" />
    <path d="M8.5 10.5H7a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1.5" />
  </G>
);
const BookGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M12 6.5c-1.8-1.4-4.6-2-8-1.8v13c3.4-.2 6.2.4 8 1.8 1.8-1.4 4.6-2 8-1.8v-13c-3.4-.2-6.2.4-8 1.8zM12 6.5v13" />
  </G>
);
const TabsGlyph = (p: GlyphProps) => (
  <G {...p}>
    <rect x={3.5} y={7.5} width={13} height={13} rx={2.5} />
    <path d="M8 4h10a2.5 2.5 0 0 1 2.5 2.5V16" />
  </G>
);
const ReloadGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M19 12a7 7 0 1 1-2.05-4.95M19 4.5V9h-4.5" />
  </G>
);
const LockGlyph = (p: GlyphProps) => (
  <G {...p} strokeWidth={2.2}>
    <rect x={5.5} y={10.5} width={13} height={10} rx={2} fill="currentColor" stroke="none" />
    <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
  </G>
);
const ExternalGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M14 4.5h5.5V10M19.5 4.5L11 13M17 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 4 18.5v-10A1.5 1.5 0 0 1 5.5 7H10" />
  </G>
);

function Favorite({ label, art, onClick }: { label: string; art: ReactNode; onClick: () => void }) {
  return (
    <button className="sf-fav" onClick={onClick}>
      {art}
      <span>{label}</span>
    </button>
  );
}

function StartPage({ brand, go }: { brand: BrandConfig; go: (entry: Entry) => void }) {
  const tile = (bg: string, content: ReactNode, color = '#fff') => (
    <span className="sf-fav-art" style={{ background: bg, color }}>
      {content}
    </span>
  );
  return (
    <div className="sf-start">
      <h2>Favoriten</h2>
      <div className="sf-favs">
        <Favorite label={brand.name || 'Service'} art={<BrandArt brand={brand} size={60} style={{ borderRadius: 14 }} />} onClick={() => go({ kind: 'brand' })} />
        <Favorite label="Wikipedia" art={tile('#fff', <b style={{ fontFamily: 'Georgia, serif', fontSize: 30 }}>W</b>, '#000')} onClick={() => go({ kind: 'web', url: 'https://de.wikipedia.org/wiki/Contact_Center' })} />
        <Favorite label="Karte" art={tile('linear-gradient(135deg,#6fcf97,#2d9cdb)', '🗺️')} onClick={() => go({ kind: 'web', url: 'https://www.openstreetmap.org/export/embed.html?bbox=13.30,52.47,13.48,52.56&layer=mapnik' })} />
        <Favorite label="Genesys" art={tile('#ff4f1f', <b style={{ fontSize: 26 }}>G</b>)} onClick={() => go({ kind: 'web', url: 'https://de.wikipedia.org/wiki/Genesys_(Unternehmen)' })} />
      </div>

      <h2>Datenschutzbericht</h2>
      <div className="sf-card sf-privacy">
        <span className="sf-shield">🛡️</span>
        <span>
          In den letzten sieben Tagen hat Safari <b>42 Tracker</b> daran gehindert, ein Profil von dir zu erstellen. Die Warteschleifenmusik konnte leider nicht blockiert werden.
        </span>
      </div>

      <h2>Leseliste</h2>
      <button className="sf-card sf-reading" onClick={() => go({ kind: 'web', url: 'https://de.wikipedia.org/wiki/Warteschleife' })}>
        <span className="sf-reading-art">📞</span>
        <span>
          <b>Warteschleife</b>
          <small>de.wikipedia.org</small>
        </span>
      </button>
    </div>
  );
}

function BrandSite({ brand, onChat }: { brand: BrandConfig; onChat: () => void }) {
  const cards = [
    { icon: '🩺', title: 'Leistungen', text: 'Vorsorge, Zahnersatz, Reiseimpfungen – alles auf einen Blick.' },
    { icon: '👨‍👩‍👧', title: 'Familienversicherung', text: 'Kinder und Ehepartner beitragsfrei mitversichern.' },
    { icon: '💳', title: 'Online-Geschäftsstelle', text: 'Bescheinigungen, Adressänderung und Postfach – rund um die Uhr.' }
  ];
  return (
    <div className="bs" style={{ ['--brand' as string]: brand.color } as CSSProperties}>
      <header className="bs-nav">
        <BrandArt brand={brand} size={30} />
        <b>{brand.name || 'Service'}</b>
        <span className="bs-burger" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </header>
      <section className="bs-hero">
        <small>{brand.tagline || 'Für Sie da'}</small>
        <h1>Wir sind für Sie da – digital, telefonisch und persönlich.</h1>
        <div className="bs-actions">
          <button className="bs-primary" onClick={onChat}>
            <ChatsGlyph size={18} /> Chat starten
          </button>
          <button className="bs-secondary" onClick={() => callService(brand)}>
            <CallIcon size={17} /> Anrufen
          </button>
        </div>
      </section>
      <section className="bs-cards">
        {cards.map((c) => (
          <button key={c.title} className="bs-card" onClick={() => showToast('Nur Dekoration in der Demo.')}>
            <span className="bs-card-icon">{c.icon}</span>
            <span>
              <b>{c.title}</b>
              <small>{c.text}</small>
            </span>
            <ChevronGlyph size={16} />
          </button>
        ))}
      </section>
      <section className="bs-faq">
        <h3>Häufige Fragen</h3>
        {['Wie ändere ich meine Adresse?', 'Wo finde ich meine Mitgliedsbescheinigung?', 'Wie reiche ich eine Rechnung ein?'].map((q) => (
          <button key={q} onClick={onChat}>
            {q}
            <ChevronGlyph size={14} />
          </button>
        ))}
      </section>
      <footer className="bs-footer">
        © {new Date().getFullYear()} {brand.name || 'Service'} · Impressum · Datenschutz · Barrierefreiheit
      </footer>
    </div>
  );
}

function Launcher({ brand, onClick }: { brand: BrandConfig; onClick: () => void }) {
  const unread = useStore(messaging.store).app.unread;
  return (
    <button className="bs-launcher" style={{ ['--brand' as string]: brand.color } as CSSProperties} onClick={onClick} aria-label="Chat öffnen">
      <ChatsGlyph size={26} />
      {!!unread && <span className="bs-launcher-badge">{unread}</span>}
    </button>
  );
}

export function SafariApp() {
  useStore(profilesStore);
  const brand = activeProfile().brand;
  const [history, setHistory] = useState<History>({ entries: [{ kind: 'start' }], index: 0 });
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [hint, setHint] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const entry = history.entries[history.index];

  useEffect(() => {
    setHint(false);
    if (entry.kind !== 'web' || embeddable(entry.url)) return;
    setHint(true);
    const t = window.setTimeout(() => setHint(false), 7000);
    return () => window.clearTimeout(t);
  }, [entry, reloadKey]);

  const startLoading = () => setLoading((n) => n + 1);

  const go = (next: Entry) => {
    setHistory((h) => ({ entries: [...h.entries.slice(0, h.index + 1), next], index: h.index + 1 }));
    setEditing(false);
    setChatOpen(false);
    startLoading();
  };
  const step = (delta: number) => {
    setHistory((h) => ({ ...h, index: Math.max(0, Math.min(h.entries.length - 1, h.index + delta)) }));
    setChatOpen(false);
    startLoading();
  };

  const url = fullUrl(entry, brand);
  const host = hostOf(entry, brand);

  return (
    <div className="safari-app">
      <div className={`sf-top${entry.kind === 'brand' ? ' brand' : ''}`} style={{ ['--brand' as string]: brand.color } as CSSProperties} />
      <div className="sf-viewport">
        <div className="sf-page">
          {entry.kind === 'start' && <StartPage brand={brand} go={go} />}
          {entry.kind === 'brand' && <BrandSite brand={brand} onChat={() => setChatOpen(true)} />}
        </div>
        {entry.kind === 'brand' && !chatOpen && <Launcher brand={brand} onClick={() => setChatOpen(true)} />}
        {entry.kind === 'web' && (
          <iframe
            key={`${url}#${reloadKey}`}
            className="sf-frame"
            src={url}
            title={host}
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
        )}
        {entry.kind === 'web' && hint && (
          <button className="sf-hint" onClick={() => window.open(url, '_blank', 'noopener')}>
            Seite bleibt leer? Viele Websites verbieten die Einbettung. <b>Extern öffnen</b> <ExternalGlyph size={14} />
          </button>
        )}
        {chatOpen && (
          <div className="sf-webchat custom-app" style={{ ['--brand' as string]: brand.color } as CSSProperties}>
            <ChatThread channel="app" skin="app" onBack={() => setChatOpen(false)} />
          </div>
        )}
      </div>

      <div className="sf-bar">
        <form
          className={`sf-address${editing ? ' editing' : ''}`}
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) go(resolve(draft, brand));
            input.current?.blur();
          }}
        >
          {loading > 0 && <span className="sf-progress" key={loading} onAnimationEnd={() => setLoading(0)} />}
          {!editing && entry.kind !== 'start' && <LockGlyph size={12} />}
          <input
            ref={input}
            value={editing ? draft : host}
            placeholder="Suchen oder Website eingeben"
            onFocus={(e) => {
              setEditing(true);
              setDraft(url);
              requestAnimationFrame(() => e.target.select());
            }}
            onBlur={() => setEditing(false)}
            onChange={(e) => setDraft(e.target.value)}
            inputMode="url"
            enterKeyHint="go"
            autoCapitalize="off"
            autoComplete="off"
            spellCheck={false}
            aria-label="Adresse"
          />
          {!editing && entry.kind !== 'start' && (
            <button
              type="button"
              className="sf-reload"
              onClick={() => {
                setReloadKey((k) => k + 1);
                startLoading();
              }}
              aria-label="Neu laden"
            >
              <ReloadGlyph size={16} />
            </button>
          )}
        </form>
        <div className="sf-tools">
          <button onClick={() => step(-1)} disabled={history.index === 0} aria-label="Zurück">
            <G size={24} strokeWidth={2.2}>
              <path d="M15 4.5L7.5 12l7.5 7.5" />
            </G>
          </button>
          <button onClick={() => step(1)} disabled={history.index >= history.entries.length - 1} aria-label="Vorwärts">
            <G size={24} strokeWidth={2.2}>
              <path d="M9 4.5l7.5 7.5L9 19.5" />
            </G>
          </button>
          <button
            onClick={() => {
              if (!url) return;
              void navigator.clipboard?.writeText(url).then(() => showToast('Link kopiert'));
            }}
            disabled={!url}
            aria-label="Teilen"
          >
            <ShareGlyph size={24} />
          </button>
          <button onClick={() => go({ kind: 'start' })} aria-label="Favoriten">
            <BookGlyph size={24} />
          </button>
          <button onClick={() => go({ kind: 'start' })} aria-label="Neuer Tab">
            <TabsGlyph size={24} />
          </button>
        </div>
      </div>
    </div>
  );
}
