import { useState } from 'react';
import { Avatar, Sheet } from './ui';
import { PlusIcon, StarIcon, InfoIcon, TrashIcon, GripIcon, PhoneIcon } from './Icons';
import { useStore } from '../lib/store';
import { AVATAR_COLORS, uid, type Favorite } from '../lib/storage';
import {
  favoritesStore,
  saveFavorite,
  deleteFavorite,
  reorderFavorites,
  moveFavorite,
  sortFavoritesByName,
  startCall,
  normalizeNumber,
  authStore,
  showToast
} from '../lib/controller';
import { phone, WEBRTC_STATION_TYPE } from '../lib/phone';
import { dialStore } from './PhoneTab';

const EMOJIS = ['🏦', '🏥', '🛒', '✈️', '🚗', '📦', '🔌', '📱', '🏨', '🍕', '🎓', '🏛️', '⚡️', '🛡️', '💳', '🤖'];

export function FavoritesTab({ onGoToKeypad }: { onGoToKeypad: () => void }) {
  const favorites = useStore(favoritesStore);
  const auth = useStore(authStore);
  const phoneState = useStore(phone.store);
  const [editing, setEditing] = useState(false);
  const [editor, setEditor] = useState<Favorite | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const canCall = !!auth.caller && phoneState.status === 'ready' && phoneState.station?.type === WEBRTC_STATION_TYPE;

  const call = (f: Favorite) => {
    if (canCall) {
      void startCall(f.number, f.name);
    } else {
      dialStore.set({ number: normalizeNumber(f.number), view: 'keypad' });
      onGoToKeypad();
      showToast('Telefon ist noch nicht bereit – Nummer wurde ins Tastenfeld übernommen.');
    }
  };

  const newFavorite = (): Favorite => ({
    id: uid(),
    name: '',
    number: dialStore.get().number,
    description: '',
    icon: '',
    color: AVATAR_COLORS[favorites.length % AVATAR_COLORS.length]
  });

  const indexAtPoint = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest('[data-fav-index]');
    return el ? Number((el as HTMLElement).dataset.favIndex) : null;
  };

  return (
    <div className="screen">
      <div className="nav-row">
        {favorites.length > 0 ? (
          <button className="text-button" onClick={() => setEditing(!editing)}>
            {editing ? 'Fertig' : 'Bearbeiten'}
          </button>
        ) : (
          <span />
        )}
        <button className="icon-button" onClick={() => setEditor(newFavorite())} aria-label="Favorit hinzufügen">
          <PlusIcon size={22} />
        </button>
      </div>
      <h1 className="large-title">Favoriten</h1>

      {favorites.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">
            <StarIcon size={46} />
          </div>
          <div className="empty-title">Keine Favoriten</div>
          Lege Demo-Zielrufnummern an, z. B. die Service-Hotline einer Kunden-Organisation, um sie mit einem Tipp anzurufen.
          <div style={{ marginTop: 18 }}>
            <button className="pill-button" style={{ width: 'auto' }} onClick={() => setEditor(newFavorite())}>
              <PlusIcon size={18} /> Favorit hinzufügen
            </button>
          </div>
        </div>
      ) : (
        <>
          <ul className="list plain" style={{ ['--inset' as string]: editing ? '100px' : '68px' }}>
            {favorites.map((f, index) => (
              <li
                key={f.id}
                data-fav-index={index}
                className={`row fav-row tappable${dragIndex === index ? ' dragging' : ''}${overIndex === index && dragIndex !== null && dragIndex !== index ? ' drop-target' : ''}`}
              >
                {editing && (
                  <button
                    className="round-action danger"
                    onClick={() => {
                      if (window.confirm(`„${f.name}“ löschen?`)) deleteFavorite(f.id);
                    }}
                    aria-label={`${f.name} löschen`}
                  >
                    <TrashIcon size={13} />
                  </button>
                )}
                <Avatar name={f.name} icon={f.icon} color={f.color} />
                <button className="row-main" style={{ textAlign: 'left' }} onClick={() => (editing ? setEditor(f) : call(f))}>
                  <div className="title">{f.name}</div>
                  <div className="subtitle">{f.description || f.number}</div>
                </button>
                {editing ? (
                  <span
                    className="drag-handle"
                    role="button"
                    tabIndex={0}
                    aria-label={`${f.name} verschieben (Pfeiltasten)`}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        moveFavorite(f.id, -1);
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        moveFavorite(f.id, 1);
                      }
                    }}
                    onPointerDown={(e) => {
                      (e.target as HTMLElement).setPointerCapture(e.pointerId);
                      setDragIndex(index);
                      setOverIndex(index);
                    }}
                    onPointerMove={(e) => {
                      if (dragIndex === null) return;
                      const i = indexAtPoint(e.clientX, e.clientY);
                      if (i !== null) setOverIndex(i);
                    }}
                    onPointerUp={() => {
                      if (dragIndex !== null && overIndex !== null) reorderFavorites(dragIndex, overIndex);
                      setDragIndex(null);
                      setOverIndex(null);
                    }}
                    onPointerCancel={() => {
                      setDragIndex(null);
                      setOverIndex(null);
                    }}
                  >
                    <GripIcon size={20} />
                  </span>
                ) : (
                  <div className="trailing">
                    <button className="round-action" onClick={() => setEditor(f)} aria-label={`${f.name} bearbeiten`}>
                      <InfoIcon size={22} />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {editing && (
            <div style={{ padding: '18px 16px' }}>
              <button className="pill-button secondary" onClick={sortFavoritesByName}>
                Nach Name sortieren
              </button>
            </div>
          )}
        </>
      )}

      {editor && <FavoriteEditor favorite={editor} isNew={!favorites.some((f) => f.id === editor.id)} onClose={() => setEditor(null)} onCall={call} />}
    </div>
  );
}

function FavoriteEditor({ favorite, isNew, onClose, onCall }: { favorite: Favorite; isNew: boolean; onClose: () => void; onCall: (f: Favorite) => void }) {
  const [draft, setDraft] = useState<Favorite>(favorite);
  const valid = draft.name.trim() && normalizeNumber(draft.number);
  const set = (patch: Partial<Favorite>) => setDraft((d) => ({ ...d, ...patch }));

  const save = () => {
    if (!valid) return;
    saveFavorite({ ...draft, name: draft.name.trim(), number: draft.number.trim(), description: draft.description.trim() });
    onClose();
  };

  return (
    <Sheet
      title={isNew ? 'Neuer Favorit' : 'Favorit'}
      onClose={onClose}
      full
      left={
        <button className="text-button" onClick={onClose}>
          Abbrechen
        </button>
      }
      right={
        <button className="text-button bold" onClick={save} disabled={!valid}>
          {isNew ? 'Hinzufügen' : 'Sichern'}
        </button>
      }
    >
      <div className="editor-avatar">
        <Avatar name={draft.name || '?'} icon={draft.icon} color={draft.color} size="large" />
        <div className="color-swatches" role="radiogroup" aria-label="Farbe">
          {AVATAR_COLORS.map((c) => (
            <button key={c} className={draft.color === c ? 'selected' : ''} style={{ ['--c' as string]: c }} onClick={() => set({ color: c })} aria-label={`Farbe ${c}`} role="radio" aria-checked={draft.color === c} />
          ))}
        </div>
        <div className="emoji-picker">
          <button className={!draft.icon ? 'selected' : ''} onClick={() => set({ icon: '' })} style={{ fontSize: 13, fontWeight: 600 }} aria-label="Initialen verwenden">
            AB
          </button>
          {EMOJIS.map((e) => (
            <button key={e} className={draft.icon === e ? 'selected' : ''} onClick={() => set({ icon: e })} aria-label={`Icon ${e}`}>
              {e}
            </button>
          ))}
        </div>
      </div>

      <div className="group">
        <div className="field">
          <label htmlFor="fav-name">Name</label>
          <input id="fav-name" autoFocus={isNew} placeholder="Kunde / Demo" value={draft.name} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="fav-number">Rufnummer</label>
          <input id="fav-number" inputMode="tel" placeholder="+49 …" value={draft.number} onChange={(e) => set({ number: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="fav-icon">Icon</label>
          <input id="fav-icon" placeholder="Emoji oder Kürzel" maxLength={4} value={draft.icon} onChange={(e) => set({ icon: e.target.value })} />
        </div>
        <div className="field stacked">
          <label htmlFor="fav-desc">Beschreibung (optional)</label>
          <input id="fav-desc" placeholder="z. B. IVR mit Bot, Queue Premium" value={draft.description} onChange={(e) => set({ description: e.target.value })} />
        </div>
      </div>

      {!isNew && (
        <div className="group">
          <button className="button-row primary" onClick={() => { onClose(); onCall(favorite); }}>
            <PhoneIcon size={18} /> Anrufen
          </button>
          <button
            className="button-row destructive"
            onClick={() => {
              if (window.confirm(`„${favorite.name}“ löschen?`)) {
                deleteFavorite(favorite.id);
                onClose();
              }
            }}
          >
            Favorit löschen
          </button>
        </div>
      )}
    </Sheet>
  );
}
