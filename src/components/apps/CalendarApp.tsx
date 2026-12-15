import { useState } from 'react';
import { Store, useStore } from '../../lib/store';
import { ActionSheet, PlusGlyph } from './common';

interface CalEvent {
  id: string;
  date: string;
  start: string;
  end: string;
  title: string;
  color: string;
}

const KEY = 'gdc.calendar';
const COLORS = ['#ff3b30', '#007aff', '#34c759', '#ff9500', '#af52de'];

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function seed(): CalEvent[] {
  const today = new Date();
  return [
    { id: 's1', date: ymd(today), start: '10:00', end: '11:00', title: 'Kundendemo Genesys Cloud', color: '#007aff' },
    { id: 's2', date: ymd(today), start: '14:30', end: '14:45', title: 'Rückruf der Krankenkasse', color: '#34c759' },
    { id: 's3', date: ymd(addDays(today, 1)), start: '09:00', end: '09:30', title: 'Zahnarzt', color: '#ff9500' },
    { id: 's4', date: ymd(addDays(today, 3)), start: '16:00', end: '17:00', title: 'Feierabend-Snake-Turnier', color: '#af52de' }
  ];
}

function load(): CalEvent[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? 'null') as CalEvent[] | null;
    if (Array.isArray(list)) return list;
  } catch {
    /* ignore */
  }
  return seed();
}

const calStore = new Store<{ events: CalEvent[]; month: Date; selected: string }>({
  events: load(),
  month: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  selected: ymd(new Date())
});

function saveEvents(events: CalEvent[]) {
  calStore.set({ events });
  localStorage.setItem(KEY, JSON.stringify(events));
}

const WEEKDAYS = ['M', 'D', 'M', 'D', 'F', 'S', 'S'];

function AddEvent({ date, onClose }: { date: string; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('12:00');
  const [end, setEnd] = useState('13:00');
  const add = () => {
    if (!title.trim()) return;
    const events = calStore.get().events;
    saveEvents([...events, { id: crypto.randomUUID(), date, start, end: end < start ? start : end, title: title.trim(), color: COLORS[events.length % COLORS.length] }]);
    onClose();
  };
  return (
    <div className="cal-sheet-layer" onClick={onClose}>
      <form
        className="cal-sheet"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="cal-sheet-head">
          <button type="button" onClick={onClose}>
            Abbrechen
          </button>
          <b>Neues Ereignis</b>
          <button type="submit" disabled={!title.trim()}>
            Hinzufügen
          </button>
        </div>
        <div className="group">
          <div className="field">
            <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titel" aria-label="Titel" style={{ textAlign: 'left' }} />
          </div>
        </div>
        <div className="group">
          <div className="field">
            <label>Datum</label>
            <span className="value">{new Date(`${date}T12:00`).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
          </div>
          <div className="field">
            <label htmlFor="cal-start">Beginn</label>
            <input id="cal-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="cal-end">Ende</label>
            <input id="cal-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
      </form>
    </div>
  );
}

export function CalendarApp() {
  const { events, month, selected } = useStore(calStore);
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState<CalEvent | null>(null);
  const today = ymd(new Date());

  const first = month;
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((lead + daysInMonth) / 7) * 7 }, (_, i) => {
    const day = i - lead + 1;
    return day >= 1 && day <= daysInMonth ? new Date(first.getFullYear(), first.getMonth(), day) : null;
  });
  const busy = new Set(events.map((e) => e.date));
  const dayEvents = events.filter((e) => e.date === selected).sort((a, b) => a.start.localeCompare(b.start));
  const shift = (n: number) => calStore.set({ month: new Date(month.getFullYear(), month.getMonth() + n, 1) });
  const selDate = new Date(`${selected}T12:00`);

  return (
    <div className="calendar-app">
      <div className="cal-head">
        <button className="cal-nav" onClick={() => shift(-1)} aria-label="Vorheriger Monat">
          ‹
        </button>
        <button
          className="cal-today"
          onClick={() => {
            const now = new Date();
            calStore.set({ month: new Date(now.getFullYear(), now.getMonth(), 1), selected: ymd(now) });
          }}
        >
          Heute
        </button>
        <button className="cal-nav" onClick={() => shift(1)} aria-label="Nächster Monat">
          ›
        </button>
        <span style={{ flex: 1 }} />
        <button className="cal-add" onClick={() => setAdding(true)} aria-label="Ereignis hinzufügen">
          <PlusGlyph size={24} />
        </button>
      </div>
      <h1 className="cal-month">
        {month.toLocaleDateString('de-DE', { month: 'long' })} <span>{month.getFullYear()}</span>
      </h1>
      <div className="cal-weekdays">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className={i >= 5 ? 'weekend' : ''}>
            {d}
          </span>
        ))}
      </div>
      <div className="cal-grid">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const key = ymd(d);
          return (
            <button key={i} className={`cal-day${key === today ? ' today' : ''}${key === selected ? ' selected' : ''}${i % 7 >= 5 ? ' weekend' : ''}`} onClick={() => calStore.set({ selected: key })}>
              <span>{d.getDate()}</span>
              {busy.has(key) && <i />}
            </button>
          );
        })}
      </div>
      <div className="cal-agenda">
        <div className="cal-agenda-head">{selDate.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        {dayEvents.length === 0 && <div className="cal-empty">Keine Ereignisse</div>}
        {dayEvents.map((e) => (
          <button key={e.id} className="cal-event" style={{ ['--ev' as string]: e.color }} onClick={() => setMenu(e)}>
            <span className="cal-event-bar" />
            <span className="cal-event-text">
              <b>{e.title}</b>
              <small>
                {e.start} – {e.end}
              </small>
            </span>
          </button>
        ))}
      </div>
      {adding && <AddEvent date={selected} onClose={() => setAdding(false)} />}
      {menu && (
        <ActionSheet
          title={menu.title}
          message={`${menu.start} – ${menu.end}`}
          actions={[{ label: 'Ereignis löschen', destructive: true, onSelect: () => saveEvents(calStore.get().events.filter((x) => x.id !== menu.id)) }]}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

