import { useEffect, useRef, useState } from 'react';
import { Store, useStore } from '../../lib/store';
import { createNav, navPop, navPush, StackView } from './nav';
import { G, BackIcon, ComposeGlyph, SearchGlyph, formatListTime, type GlyphProps } from './common';

interface Note {
  id: string;
  text: string;
  updated: number;
}

const KEY = 'gdc.notes';

const SEED: Note[] = [
  {
    id: 'demo',
    text: 'Demo-Ablauf\n\n1. Kunde schreibt per WhatsApp – Bot begrüßt\n2. Übergabe an Agent mit Kontext\n3. Rückruf über die Telefon-App\n4. Bestätigung per E-Mail\n\nNicht vergessen: Agent-Tab stummschalten!',
    updated: Date.now() - 3_600_000
  },
  { id: 'shopping', text: 'Einkaufsliste\n\n- Kaffee (viel)\n- Headset-Akku\n- Kekse für die Warteschleife', updated: Date.now() - 86_400_000 * 2 }
];

function load(): Note[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Note[] | null;
    if (Array.isArray(list)) return list;
  } catch {
    /* ignore */
  }
  return SEED;
}

const notesStore = new Store<{ notes: Note[] }>({ notes: load() });

function save(notes: Note[]) {
  notesStore.set({ notes });
  localStorage.setItem(KEY, JSON.stringify(notes));
}

const update = (id: string, text: string) => save(notesStore.get().notes.map((n) => (n.id === id ? { ...n, text, updated: Date.now() } : n)));
const remove = (id: string) => save(notesStore.get().notes.filter((n) => n.id !== id));

function create(): string {
  const id = crypto.randomUUID();
  save([{ id, text: '', updated: Date.now() }, ...notesStore.get().notes]);
  return id;
}

const title = (n: Note) => n.text.trim().split('\n')[0]?.trim() || 'Neue Notiz';
const preview = (n: Note) =>
  n.text
    .trim()
    .split('\n')
    .slice(1)
    .map((l) => l.trim())
    .find(Boolean) ?? 'Kein zusätzlicher Text';

type Page = 'list' | `note:${string}`;
const nav = createNav<Page>('list');

const TrashGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13h9l1-13M10 10v6.5M14 10v6.5" />
  </G>
);

function NoteList() {
  const { notes } = useStore(notesStore);
  const [query, setQuery] = useState('');
  const list = [...notes].sort((a, b) => b.updated - a.updated).filter((n) => !query || n.text.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="notes-page">
      <div className="notes-scroll">
        <h1 className="notes-title">Notizen</h1>
        <label className="notes-search">
          <SearchGlyph size={16} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Suchen" />
        </label>
        {list.length > 0 && (
          <div className="notes-group">
            {list.map((n) => (
              <button key={n.id} className="notes-row" onClick={() => navPush(nav, `note:${n.id}`)}>
                <b>{title(n)}</b>
                <span>
                  <time>{formatListTime(n.updated)}</time> {preview(n)}
                </span>
              </button>
            ))}
          </div>
        )}
        {list.length === 0 && <p className="notes-empty">{query ? 'Keine Treffer' : 'Keine Notizen'}</p>}
      </div>
      <div className="notes-toolbar">
        <span />
        <span>{notes.length === 1 ? '1 Notiz' : `${notes.length} Notizen`}</span>
        <button onClick={() => navPush(nav, `note:${create()}`)} aria-label="Neue Notiz">
          <ComposeGlyph size={24} />
        </button>
      </div>
    </div>
  );
}

function Editor({ id }: { id: string }) {
  const note = useStore(notesStore).notes.find((n) => n.id === id);
  const area = useRef<HTMLTextAreaElement>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (note && !note.text) area.current?.focus();
    return () => {
      // Deferred so a remount of the same page (StrictMode, app switch) keeps the fresh empty note.
      window.setTimeout(() => {
        if (nav.get().stack.includes(`note:${id}`)) return;
        const current = notesStore.get().notes.find((n) => n.id === id);
        if (current && !current.text.trim()) remove(id);
      }, 0);
    };
  }, [id]);

  if (!note) return <div className="notes-page" />;
  return (
    <div className="notes-page">
      <div className="notes-head">
        <button className="notes-back" onClick={() => navPop(nav)}>
          <BackIcon size={22} />
          Notizen
        </button>
        {focused && (
          <button className="notes-done" onClick={() => area.current?.blur()}>
            Fertig
          </button>
        )}
      </div>
      <div className="notes-date">{new Date(note.updated).toLocaleString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
      <textarea
        ref={area}
        className="notes-editor"
        value={note.text}
        onChange={(e) => update(id, e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="Notiz"
        aria-label="Notiz"
      />
      <div className="notes-toolbar">
        <button
          onClick={() => {
            remove(id);
            navPop(nav);
          }}
          aria-label="Notiz löschen"
        >
          <TrashGlyph size={23} />
        </button>
        <span />
        <button onClick={() => navPush(nav, `note:${create()}`)} aria-label="Neue Notiz">
          <ComposeGlyph size={24} />
        </button>
      </div>
    </div>
  );
}

export function NotesApp() {
  useState(() => {
    // Empty notes are dropped when the editor closes; don't come back to a deleted one.
    const ids = new Set(notesStore.get().notes.map((n) => n.id));
    nav.set((s) => ({ stack: s.stack.filter((p) => p === 'list' || ids.has(p.slice(5))), leaving: false }));
    return 0;
  });
  return (
    <div className="notes-app">
      <StackView nav={nav} pageKey={(p) => p} render={(page) => (page === 'list' ? <NoteList /> : <Editor id={page.slice(5)} />)} />
    </div>
  );
}
