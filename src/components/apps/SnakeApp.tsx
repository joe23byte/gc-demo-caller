import { useCallback, useEffect, useRef, useState } from 'react';

const COLS = 18;
const ROWS = 18;
const CELL = 18;
const HIGH_KEY = 'gdc.snake.high';
const PALETTE = { bg: '#9bbc0f', grid: '#8fb10e', dark: '#0f380f', mid: '#306230' };

type Dir = 'up' | 'down' | 'left' | 'right';
type Point = { x: number; y: number };
type Phase = 'ready' | 'running' | 'paused' | 'over';

const VECTORS: Record<Dir, Point> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

interface Game {
  snake: Point[];
  dir: Dir;
  queue: Dir[];
  food: Point;
  score: number;
  delay: number;
}

function placeFood(snake: Point[]): Point {
  for (;;) {
    const p = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) };
    if (!snake.some((s) => s.x === p.x && s.y === p.y)) return p;
  }
}

function newGame(): Game {
  const snake = [
    { x: 6, y: 9 },
    { x: 5, y: 9 },
    { x: 4, y: 9 }
  ];
  return { snake, dir: 'right', queue: [], food: placeFood(snake), score: 0, delay: 150 };
}

const readHigh = () => Number(localStorage.getItem(HIGH_KEY)) || 0;

function draw(canvas: HTMLCanvasElement, game: Game, blink: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);
  ctx.fillStyle = PALETTE.grid;
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) ctx.fillRect(x * CELL + CELL / 2 - 1, y * CELL + CELL / 2 - 1, 2, 2);

  if (blink) {
    const f = game.food;
    ctx.fillStyle = PALETTE.dark;
    const cx = f.x * CELL + CELL / 2;
    const cy = f.y * CELL + CELL / 2;
    ctx.fillRect(cx - 2, cy - 6, 4, 12);
    ctx.fillRect(cx - 6, cy - 2, 12, 4);
  }

  game.snake.forEach((s, i) => {
    ctx.fillStyle = i === 0 ? PALETTE.dark : i % 2 ? PALETTE.mid : PALETTE.dark;
    ctx.fillRect(s.x * CELL + 1, s.y * CELL + 1, CELL - 2, CELL - 2);
  });
  const head = game.snake[0];
  const v = VECTORS[game.dir];
  ctx.fillStyle = PALETTE.bg;
  const eye = (dx: number, dy: number) => ctx.fillRect(head.x * CELL + CELL / 2 + dx - 1.5, head.y * CELL + CELL / 2 + dy - 1.5, 3, 3);
  if (v.x) {
    eye(v.x * 3, -4);
    eye(v.x * 3, 4);
  } else {
    eye(-4, v.y * 3);
    eye(4, v.y * 3);
  }
}

const Arrow = ({ rotate }: { rotate: number }) => (
  <svg width={22} height={22} viewBox="0 0 24 24" style={{ transform: `rotate(${rotate}deg)` }} aria-hidden="true">
    <path d="M12 6l7 9H5z" fill="currentColor" />
  </svg>
);

export function SnakeApp() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game>(newGame());
  const [phase, setPhase] = useState<Phase>('ready');
  const [score, setScore] = useState(0);
  const [high, setHigh] = useState(readHigh);
  const phaseRef = useRef<Phase>('ready');
  const swipe = useRef<Point | null>(null);

  const changePhase = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const start = useCallback(() => {
    if (phaseRef.current === 'running') return;
    if (phaseRef.current !== 'paused') {
      game.current = newGame();
      setScore(0);
    }
    changePhase('running');
  }, []);

  const steer = useCallback(
    (dir: Dir) => {
      if (phaseRef.current !== 'running') start();
      const g = game.current;
      const last = g.queue[g.queue.length - 1] ?? g.dir;
      if (dir !== last && dir !== OPPOSITE[last] && g.queue.length < 3) g.queue.push(dir);
    },
    [start]
  );

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const dpr = window.devicePixelRatio || 1;
    el.width = COLS * CELL * dpr;
    el.height = ROWS * CELL * dpr;
    draw(el, game.current, true);
  }, []);

  useEffect(() => {
    if (phase !== 'running') return;
    let timer = 0;
    let frame = 0;
    const tick = () => {
      const g = game.current;
      const nextDir = g.queue.shift();
      if (nextDir) g.dir = nextDir;
      const v = VECTORS[g.dir];
      const head = { x: (g.snake[0].x + v.x + COLS) % COLS, y: (g.snake[0].y + v.y + ROWS) % ROWS };
      const eats = head.x === g.food.x && head.y === g.food.y;
      const body = eats ? g.snake : g.snake.slice(0, -1);
      if (body.some((s) => s.x === head.x && s.y === head.y)) {
        changePhase('over');
        navigator.vibrate?.(200);
        if (g.score > readHigh()) {
          localStorage.setItem(HIGH_KEY, String(g.score));
          setHigh(g.score);
        }
        if (canvas.current) draw(canvas.current, g, true);
        return;
      }
      g.snake = [head, ...body];
      if (eats) {
        g.score += 10;
        g.delay = Math.max(70, g.delay - 4);
        g.food = placeFood(g.snake);
        setScore(g.score);
      }
      frame++;
      if (canvas.current) draw(canvas.current, g, frame % 6 !== 0);
      timer = window.setTimeout(tick, g.delay);
    };
    timer = window.setTimeout(tick, game.current.delay);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    const keys: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const dir = keys[e.key];
      if (dir) {
        e.preventDefault();
        steer(dir);
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (phaseRef.current === 'running') changePhase('paused');
        else start();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [steer, start]);

  const overlay =
    phase === 'ready' ? { title: 'SNAKE', text: 'Tippen zum Starten' } : phase === 'paused' ? { title: 'PAUSE', text: 'Tippen zum Weiterspielen' } : phase === 'over' ? { title: 'GAME OVER', text: `${score} Punkte · Tippen für neue Runde` } : null;

  return (
    <div className="snake-app">
      <div className="snake-head">
        <span>
          <small>Punkte</small>
          <b>{String(score).padStart(4, '0')}</b>
        </span>
        <span className="snake-title">Snake</span>
        <span style={{ textAlign: 'right' }}>
          <small>Rekord</small>
          <b>{String(Math.max(high, score)).padStart(4, '0')}</b>
        </span>
      </div>
      <div
        className="snake-board"
        onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const s = swipe.current;
          swipe.current = null;
          if (!s) return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) {
            if (phaseRef.current === 'running') changePhase('paused');
            else start();
            return;
          }
          steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
        }}
      >
        <canvas ref={canvas} style={{ width: COLS * CELL, height: ROWS * CELL }} aria-label="Spielfeld" />
        {overlay && (
          <div className="snake-overlay">
            <b>{overlay.title}</b>
            <span>{overlay.text}</span>
          </div>
        )}
      </div>
      <div className="snake-pad">
        <button className="up" onClick={() => steer('up')} aria-label="Hoch">
          <Arrow rotate={0} />
        </button>
        <button className="left" onClick={() => steer('left')} aria-label="Links">
          <Arrow rotate={-90} />
        </button>
        <button className="right" onClick={() => steer('right')} aria-label="Rechts">
          <Arrow rotate={90} />
        </button>
        <button className="down" onClick={() => steer('down')} aria-label="Runter">
          <Arrow rotate={180} />
        </button>
      </div>
      <div className="snake-hint">Wischen, Steuerkreuz oder Pfeiltasten · Leertaste pausiert</div>
    </div>
  );
}
