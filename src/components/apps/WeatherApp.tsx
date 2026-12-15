import { useEffect, useState, type CSSProperties } from 'react';
import { Store, useStore } from '../../lib/store';
import { G, type GlyphProps } from './common';

/**
 * Weather from Bright Sky (open DWD data, free incl. commercial use, no API key):
 * https://brightsky.dev/docs/ — hourly MOSMIX forecast for 10 days plus current observations.
 */

interface Place {
  name: string;
  lat: number;
  lon: number;
}

const PLACES: Place[] = [
  { name: 'Berlin', lat: 52.52, lon: 13.405 },
  { name: 'Hamburg', lat: 53.551, lon: 9.994 },
  { name: 'München', lat: 48.137, lon: 11.575 },
  { name: 'Köln', lat: 50.938, lon: 6.96 },
  { name: 'Frankfurt am Main', lat: 50.11, lon: 8.682 },
  { name: 'Stuttgart', lat: 48.776, lon: 9.183 },
  { name: 'Düsseldorf', lat: 51.227, lon: 6.774 },
  { name: 'Leipzig', lat: 51.34, lon: 12.375 },
  { name: 'Dresden', lat: 51.05, lon: 13.738 },
  { name: 'Hannover', lat: 52.375, lon: 9.732 },
  { name: 'Wuppertal', lat: 51.256, lon: 7.15 }
];

const PLACE_KEY = 'gdc.weather.place';

function loadPlace(): Place {
  try {
    const p = JSON.parse(localStorage.getItem(PLACE_KEY) ?? 'null') as Place | null;
    if (p && typeof p.lat === 'number' && typeof p.lon === 'number' && p.name) return p;
  } catch {
    /* ignore */
  }
  return PLACES[0];
}

const placeStore = new Store<{ place: Place; picking: boolean }>({ place: loadPlace(), picking: false });

function choose(place: Place) {
  localStorage.setItem(PLACE_KEY, JSON.stringify(place));
  placeStore.set({ place, picking: false });
}

interface Hour {
  time: Date;
  temp: number;
  icon: string;
  precip: number;
}

interface Forecast {
  fetchedAt: number;
  current: { temp: number; icon: string; condition: string; wind: number; humidity: number; precip: number; pressure: number; visibility: number };
  hours: Hour[];
}

const cache = new Map<string, Forecast>();

const ICONS: Record<string, { emoji: string; label: string }> = {
  'clear-day': { emoji: '☀️', label: 'Klar' },
  'clear-night': { emoji: '🌙', label: 'Klar' },
  'partly-cloudy-day': { emoji: '⛅️', label: 'Teilweise bewölkt' },
  'partly-cloudy-night': { emoji: '☁️', label: 'Teilweise bewölkt' },
  cloudy: { emoji: '☁️', label: 'Bewölkt' },
  fog: { emoji: '🌫️', label: 'Nebel' },
  wind: { emoji: '💨', label: 'Windig' },
  rain: { emoji: '🌧️', label: 'Regen' },
  sleet: { emoji: '🌨️', label: 'Schneeregen' },
  snow: { emoji: '❄️', label: 'Schnee' },
  hail: { emoji: '🌨️', label: 'Hagel' },
  thunderstorm: { emoji: '⛈️', label: 'Gewitter' }
};

const iconOf = (icon: string) => ICONS[icon] ?? ICONS.cloudy;

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function fetchForecast(place: Place): Promise<Forecast> {
  const key = `${place.lat.toFixed(3)},${place.lon.toFixed(3)}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.fetchedAt < 10 * 60_000) return cached;
  const today = new Date();
  const until = new Date(today.getTime() + 10 * 86_400_000);
  const q = `lat=${place.lat}&lon=${place.lon}&tz=Europe/Berlin`;
  const [cur, fc] = await Promise.all([
    fetch(`https://api.brightsky.dev/current_weather?${q}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))),
    fetch(`https://api.brightsky.dev/weather?${q}&date=${ymd(today)}&last_date=${ymd(until)}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
  ]);
  type Raw = { timestamp: string; temperature: number | null; icon: string | null; precipitation: number | null };
  const hours: Hour[] = (fc.weather as Raw[])
    .filter((w) => w.temperature !== null)
    .map((w) => ({ time: new Date(w.timestamp), temp: w.temperature!, icon: w.icon ?? 'cloudy', precip: w.precipitation ?? 0 }));
  const c = cur.weather;
  const nowHour = hours.find((h) => h.time.getTime() >= Date.now() - 3_600_000);
  const forecast: Forecast = {
    fetchedAt: Date.now(),
    current: {
      temp: c.temperature ?? nowHour?.temp ?? 0,
      icon: c.icon ?? nowHour?.icon ?? 'cloudy',
      condition: c.condition ?? '',
      wind: c.wind_speed_10 ?? c.wind_speed_30 ?? 0,
      humidity: c.relative_humidity ?? 0,
      precip: c.precipitation_60 ?? 0,
      pressure: c.pressure_msl ?? 0,
      visibility: c.visibility ?? 0
    },
    hours
  };
  cache.set(key, forecast);
  return forecast;
}

function useForecast(place: Place) {
  const [state, setState] = useState<{ data: Forecast | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fetchForecast(place)
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((e: Error) => alive && setState({ data: null, error: e.message, loading: false }));
    return () => {
      alive = false;
    };
  }, [place]);
  return state;
}

function scene(icon: string): string {
  if (icon.includes('night')) return 'night';
  if (icon === 'clear-day') return 'clear';
  if (icon === 'partly-cloudy-day') return 'partly';
  if (icon === 'rain' || icon === 'thunderstorm' || icon === 'sleet' || icon === 'hail') return 'rain';
  if (icon === 'snow') return 'snow';
  return 'cloudy';
}

const ListGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12" />
    <circle cx={4.2} cy={6.5} r={0.9} fill="currentColor" />
    <circle cx={4.2} cy={12} r={0.9} fill="currentColor" />
    <circle cx={4.2} cy={17.5} r={0.9} fill="currentColor" />
  </G>
);
const PinGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M12 21s6.5-6.1 6.5-11.2a6.5 6.5 0 1 0-13 0C5.5 14.9 12 21 12 21z" />
    <circle cx={12} cy={9.8} r={2.3} />
  </G>
);

function PlacePicker({ current }: { current: Place }) {
  const [locating, setLocating] = useState(false);
  const locate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        choose({ name: 'Mein Standort', lat: Math.round(pos.coords.latitude * 1000) / 1000, lon: Math.round(pos.coords.longitude * 1000) / 1000 });
      },
      () => setLocating(false),
      { timeout: 10_000, maximumAge: 600_000 }
    );
  };
  return (
    <div className="wx-picker">
      <div className="wx-picker-head">
        <b>Orte</b>
        <button onClick={() => placeStore.set({ picking: false })}>Fertig</button>
      </div>
      <button className="wx-place locate" onClick={locate} disabled={locating}>
        <PinGlyph size={18} />
        {locating ? 'Standort wird ermittelt …' : 'Mein Standort'}
      </button>
      {PLACES.map((p) => (
        <button key={p.name} className={`wx-place${p.name === current.name ? ' current' : ''}`} onClick={() => choose(p)}>
          {p.name}
        </button>
      ))}
      <small>Daten: Deutscher Wetterdienst via Bright Sky</small>
    </div>
  );
}

const round = (n: number) => Math.round(n);

export function WeatherApp() {
  const { place, picking } = useStore(placeStore);
  const { data, error, loading } = useForecast(place);

  const now = Date.now();
  const upcoming = data ? data.hours.filter((h) => h.time.getTime() >= now - 3_600_000).slice(0, 25) : [];
  const days = data
    ? Object.values(
        data.hours.reduce<Record<string, Hour[]>>((acc, h) => {
          (acc[ymd(h.time)] ??= []).push(h);
          return acc;
        }, {})
      )
        .filter((list) => list.length >= 6)
        .slice(0, 10)
    : [];
  const dayStats = days.map((list) => {
    const temps = list.map((h) => h.temp);
    const midday = list.find((h) => h.time.getHours() === 13) ?? list[Math.floor(list.length / 2)];
    return { date: list[0].time, min: Math.min(...temps), max: Math.max(...temps), icon: midday.icon.replace('night', 'day'), rain: list.reduce((s, h) => s + h.precip, 0) };
  });
  const lo = Math.min(...dayStats.map((d) => d.min));
  const hi = Math.max(...dayStats.map((d) => d.max));
  const today = dayStats[0];
  const icon = data?.current.icon ?? 'cloudy';

  return (
    <div className={`weather-app wx-${scene(icon)}`}>
      <div className="wx-scroll">
        <header className="wx-hero">
          <small className="wx-place-label">{place.name === 'Mein Standort' ? '📍 Mein Standort' : 'Aktuell'}</small>
          <h1>{place.name === 'Mein Standort' ? 'Hier' : place.name}</h1>
          {data ? (
            <>
              <div className="wx-temp">{round(data.current.temp)}°</div>
              <div className="wx-cond">{iconOf(icon).label}</div>
              {today && (
                <div className="wx-hilo">
                  H: {round(today.max)}° T: {round(today.min)}°
                </div>
              )}
            </>
          ) : (
            <div className="wx-cond">{loading ? 'Wird geladen …' : `Keine Daten (${error})`}</div>
          )}
        </header>

        {data && (
          <>
            <section className="wx-card">
              <div className="wx-card-head">STÜNDLICHE VORHERSAGE</div>
              <div className="wx-hours">
                {upcoming.map((h, i) => (
                  <div className="wx-hour" key={h.time.getTime()}>
                    <small>{i === 0 ? 'Jetzt' : `${h.time.getHours()} Uhr`}</small>
                    <span>{iconOf(h.icon).emoji}</span>
                    <b>{round(i === 0 ? data.current.temp : h.temp)}°</b>
                  </div>
                ))}
              </div>
            </section>

            <section className="wx-card">
              <div className="wx-card-head">VORHERSAGE FÜR {dayStats.length} TAGE</div>
              {dayStats.map((d, i) => (
                <div className="wx-day" key={d.date.getTime()}>
                  <span className="wx-day-name">{i === 0 ? 'Heute' : d.date.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')}</span>
                  <span className="wx-day-icon">
                    {iconOf(d.icon).emoji}
                    {d.rain >= 1 && <small>{round(d.rain)} mm</small>}
                  </span>
                  <span className="wx-day-min">{round(d.min)}°</span>
                  <span className="wx-range">
                    <i style={{ left: `${((d.min - lo) / Math.max(1, hi - lo)) * 100}%`, right: `${100 - ((d.max - lo) / Math.max(1, hi - lo)) * 100}%` } as CSSProperties} />
                  </span>
                  <span className="wx-day-max">{round(d.max)}°</span>
                </div>
              ))}
            </section>

            <div className="wx-tiles">
              <section className="wx-card wx-tile">
                <div className="wx-card-head">💨 WIND</div>
                <b>{round(data.current.wind)}</b>
                <small>km/h</small>
              </section>
              <section className="wx-card wx-tile">
                <div className="wx-card-head">💧 LUFTFEUCHTE</div>
                <b>{round(data.current.humidity)} %</b>
                <small>relativ</small>
              </section>
              <section className="wx-card wx-tile">
                <div className="wx-card-head">☔️ NIEDERSCHLAG</div>
                <b>{data.current.precip.toLocaleString('de-DE', { maximumFractionDigits: 1 })} mm</b>
                <small>letzte Stunde</small>
              </section>
              <section className="wx-card wx-tile">
                <div className="wx-card-head">🧭 LUFTDRUCK</div>
                <b>{round(data.current.pressure)}</b>
                <small>hPa</small>
              </section>
            </div>
            <p className="wx-credit">Wetterdaten: Deutscher Wetterdienst (DWD) via Bright Sky</p>
          </>
        )}
      </div>
      <div className="wx-bar">
        <button onClick={() => placeStore.set({ picking: true })} aria-label="Orte">
          <ListGlyph size={24} />
        </button>
      </div>
      {picking && <PlacePicker current={place} />}
    </div>
  );
}
