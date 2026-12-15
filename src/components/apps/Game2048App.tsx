import { useCallback, useEffect, useRef, useState } from 'react';

const SIZE = 4;
const BEST_KEY = 'gdc.2048.best';

type Dir = 'up' | 'down' | 'left' | 'right';

interface Tile {
  id: number;
  value: number;
  r: number;
  c: number;
  /** ghost: slides into a merge and disappears; merged/new: appear with an animation. */
  kind: 'normal' | 'new' | 'merged' | 'ghost';
}

interface Game {
  tiles: Tile[];
  score: number;
  won: boolean;
  keepPlaying: boolean;
  over: boolean;
}

let nextId = 1;

function spawn(tiles: Tile[]): Tile[] {
  const taken = new Set(tiles.filter((t) => t.kind !== 'ghost').map((t) => t.r * SIZE + t.c));
  const free = Array.from({ length: SIZE * SIZE }, (_, i) => i).filter((i) => !taken.has(i));
  if (!free.length) return tiles;
  const cell = free[Math.floor(Math.random() * free.length)];
  return [...tiles, { id: nextId++, value: Math.random() < 0.9 ? 2 : 4, r: Math.floor(cell / SIZE), c: cell % SIZE, kind: 'new' }];
}

const newGame = (): Game => ({ tiles: spawn(spawn([])), score: 0, won: false, keepPlaying: false, over: false });

function canMove(tiles: Tile[]): boolean {
  const grid: number[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  tiles.filter((t) => t.kind !== 'ghost').forEach((t) => (grid[t.r][t.c] = t.value));
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      if (!grid[r][c]) return true;
      if (c + 1 < SIZE && grid[r][c] === grid[r][c + 1]) return true;
      if (r + 1 < SIZE && grid[r][c] === grid[r + 1][c]) return true;
    }
  return false;
}

function slide(game: Game, dir: Dir): Game | null {
  const live: Tile[] = game.tiles.filter((t) => t.kind !== 'ghost').map((t) => ({ ...t, kind: 'normal' }));
  const out: Tile[] = [];
  let gained = 0;
  let moved = false;
  for (let line = 0; line < SIZE; line++) {
    // Cells of this line ordered from the edge the tiles move towards.
    const cells = Array.from({ length: SIZE }, (_, i) => {
      const k = dir === 'left' || dir === 'up' ? i : SIZE - 1 - i;
      return dir === 'left' || dir === 'right' ? { r: line, c: k } : { r: k, c: line };
    });
    const row = cells.map(({ r, c }) => live.find((t) => t.r === r && t.c === c)).filter((t): t is Tile => !!t);
    let pos = 0;
    for (let i = 0; i < row.length; i++) {
      const a = row[i];
      const b = row[i + 1];
      const { r, c } = cells[pos];
      if (b && a.value === b.value) {
        out.push({ ...a, r, c, kind: 'ghost' }, { ...b, r, c, kind: 'ghost' }, { id: nextId++, value: a.value * 2, r, c, kind: 'merged' });
        gained += a.value * 2;
        moved = true;
        i++;
      } else {
        if (a.r !== r || a.c !== c) moved = true;
        out.push({ ...a, r, c });
      }
      pos++;
    }
  }
  if (!moved) return null;
  const tiles = spawn(out);
  const won = game.won || tiles.some((t) => t.value === 2048 && t.kind !== 'ghost');
  return { ...game, tiles, score: game.score + gained, won, over: !canMove(tiles) };
}

export function Game2048App() {
  const [game, setGame] = useState<Game>(newGame);
  const [best, setBest] = useState(() => Number(localStorage.getItem(BEST_KEY)) || 0);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [gain, setGain] = useState<{ id: number; value: number } | null>(null);

  const move = useCallback((dir: Dir) => {
    setGame((g) => {
      if (g.over || (g.won && !g.keepPlaying)) return g;
      const next = slide(g, dir);
      if (!next) return g;
      if (next.score > g.score) setGain({ id: Date.now(), value: next.score - g.score });
      return next;
    });
  }, []);

  useEffect(() => {
    if (game.score > best) {
      setBest(game.score);
      localStorage.setItem(BEST_KEY, String(game.score));
    }
  }, [game.score, best]);

  useEffect(() => {
    const keys: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const dir = keys[e.key];
      if (!dir) return;
      e.preventDefault();
      move(dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  const showWin = game.won && !game.keepPlaying;

  return (
    <div className="g2048-app">
      <div className="g-head">
        <div className="g-logo">2048</div>
        <div className="g-scores">
          <div className="g-score">
            <small>PUNKTE</small>
            <b>{game.score}</b>
            {gain && (
              <span className="g-gain" key={gain.id}>
                +{gain.value}
              </span>
            )}
          </div>
          <div className="g-score">
            <small>REKORD</small>
            <b>{best}</b>
          </div>
        </div>
      </div>
      <div className="g-sub">
        <span>
          Verbinde die Zahlen und erreiche <b>2048!</b>
        </span>
        <button onClick={() => setGame(newGame())}>Neues Spiel</button>
      </div>
      <div
        className="g-board"
        onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const s = swipe.current;
          swipe.current = null;
          if (!s) return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
        }}
      >
        {Array.from({ length: SIZE * SIZE }, (_, i) => (
          <span key={i} className="g-cell" style={{ gridRow: Math.floor(i / SIZE) + 1, gridColumn: (i % SIZE) + 1 }} />
        ))}
        {game.tiles.map((t) => (
          <div key={t.id} className={`g-tile v${Math.min(t.value, 4096)} ${t.kind}`} style={{ ['--r' as string]: t.r, ['--c' as string]: t.c }}>
            <span>{t.value}</span>
          </div>
        ))}
        {(game.over || showWin) && (
          <div className={`g-overlay${showWin ? ' win' : ''}`}>
            <b>{showWin ? 'Gewonnen!' : 'Game over!'}</b>
            <div>
              {showWin && <button onClick={() => setGame((g) => ({ ...g, keepPlaying: true }))}>Weiterspielen</button>}
              <button onClick={() => setGame(newGame())}>Nochmal</button>
            </div>
          </div>
        )}
      </div>
      <div className="g-hint">Wischen oder Pfeiltasten</div>
    </div>
  );
}
