import { useState } from 'react';
import { Store, useStore } from '../../lib/store';
import { activeProfile, profilesStore } from '../../lib/controller';
import { G, SearchGlyph, type GlyphProps } from './common';

/** Google Maps embed without API key (the classic "output=embed" target, addressed directly to avoid the framing-protected redirect). */
const embedUrl = (query: string, zoom: number) => `https://www.google.com/maps/embed?origin=mfe&pb=!1m3!2m1!1s${encodeURIComponent(query).replace(/!/g, '%21')}!6i${zoom}!3m1!1sde!5m1!1sde`;

interface MapState {
  query: string;
  zoom: number;
  /** Place that category searches are anchored to (last searched place or own position). */
  area: string;
  label: string;
}

const mapStore = new Store<MapState>({ query: 'Berlin', zoom: 12, area: 'Berlin', label: 'Berlin' });

const isCoords = (q: string) => /^-?\d+\.\d+,-?\d+\.\d+$/.test(q);

const LocateGlyph = (p: GlyphProps) => (
  <G {...p} strokeWidth={2}>
    <path d="M20.5 3.5L3.5 10.6l7.2 2.7 2.7 7.2z" fill="currentColor" />
  </G>
);

export function MapsApp() {
  useStore(profilesStore);
  const { query, zoom, area, label } = useStore(mapStore);
  const [draft, setDraft] = useState('');
  const [locating, setLocating] = useState(false);
  const brand = activeProfile().brand;
  const search = (q: string, z = 14) => {
    if (!q.trim()) return;
    mapStore.set({ query: q.trim(), zoom: z, area: q.trim(), label: q.trim() });
    setDraft('');
    (document.activeElement as HTMLElement | null)?.blur();
  };
  const chips = [
    { label: `🏢 ${brand.name || 'Geschäftsstelle'}`, q: `${brand.name || 'Krankenkasse'} Geschäftsstelle`, title: brand.name || 'Geschäftsstelle' },
    { label: '💊 Apotheke', q: 'Apotheke', title: 'Apotheken' },
    { label: '🩺 Arzt', q: 'Hausarzt', title: 'Hausärzte' },
    { label: '🏥 Krankenhaus', q: 'Krankenhaus', title: 'Krankenhäuser' },
    { label: '☕️ Café', q: 'Café', title: 'Cafés' }
  ];
  const locate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const here = `${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`;
        mapStore.set({ query: here, zoom: 15, area: here, label: 'Mein Standort' });
      },
      () => setLocating(false),
      { timeout: 10_000, maximumAge: 300_000 }
    );
  };

  return (
    <div className="maps-app">
      <iframe className="maps-frame" key={`${query}#${zoom}`} src={embedUrl(query, zoom)} title="Karte" referrerPolicy="no-referrer-when-downgrade" allow="geolocation" />
      <button className={`maps-locate${locating ? ' busy' : ''}`} onClick={locate} aria-label="Mein Standort">
        <LocateGlyph size={20} />
      </button>
      <div className="maps-sheet">
        <span className="maps-grabber" />
        <form
          className="maps-search"
          onSubmit={(e) => {
            e.preventDefault();
            search(draft);
          }}
        >
          <SearchGlyph size={17} />
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Karten durchsuchen" enterKeyHint="search" aria-label="Karten durchsuchen" />
        </form>
        <div className="maps-chips">
          {chips.map((c) => (
            <button key={c.label} onClick={() => mapStore.set({ query: `${c.q} near ${area}`, zoom: 14, area, label: `${c.title} · ${isCoords(area) ? 'in der Nähe' : area}` })}>
              {c.label}
            </button>
          ))}
        </div>
        <div className="maps-current">
          <b>{label}</b>
          <small>Kartendaten © Google</small>
        </div>
      </div>
    </div>
  );
}
