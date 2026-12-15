import { useEffect, useReducer } from 'react';

type Op = '+' | '−' | '×' | '÷';

interface CalcState {
  /** Current entry as typed, with "." as decimal separator. */
  entry: string;
  /** Next digit starts a new number (after an operator or "="). */
  fresh: boolean;
  sum: number | null;
  sumOp: '+' | '−' | null;
  product: number | null;
  productOp: '×' | '÷' | null;
  /** Operator button shown as selected until the next digit. */
  active: Op | null;
  repeat: { op: Op; operand: number } | null;
  error: boolean;
}

type Action = { type: 'digit'; digit: string } | { type: 'dot' } | { type: 'op'; op: Op } | { type: 'equals' } | { type: 'clear' } | { type: 'sign' } | { type: 'percent' } | { type: 'backspace' };

const INITIAL: CalcState = { entry: '0', fresh: false, sum: null, sumOp: null, product: null, productOp: null, active: null, repeat: null, error: false };

const MAX_DIGITS = 9;

function apply(a: number, op: Op, b: number): number {
  switch (op) {
    case '+':
      return a + b;
    case '−':
      return a - b;
    case '×':
      return a * b;
    case '÷':
      return b === 0 ? NaN : a / b;
  }
}

/** Rounds away binary noise like 0.1 + 0.2 = 0.30000000000000004. */
const clean = (n: number) => (Number.isFinite(n) ? Number.parseFloat(n.toPrecision(12)) : n);

const toEntry = (n: number) => String(clean(n));

function result(state: CalcState, value: number): CalcState {
  if (!Number.isFinite(value)) return { ...INITIAL, error: true, fresh: true };
  return { ...state, entry: toEntry(value), fresh: true };
}

function reducer(state: CalcState, action: Action): CalcState {
  if (state.error && action.type !== 'digit' && action.type !== 'dot' && action.type !== 'clear') return state;
  const value = Number(state.entry);
  switch (action.type) {
    case 'digit': {
      const base = state.error ? INITIAL : state;
      if (base.fresh || base.error) return { ...base, entry: action.digit, fresh: false, active: null, error: false };
      if (base.entry.replace(/[-.]/g, '').length >= MAX_DIGITS) return base;
      return { ...base, entry: base.entry === '0' ? action.digit : base.entry === '-0' ? `-${action.digit}` : base.entry + action.digit, active: null };
    }
    case 'dot': {
      const base = state.error ? INITIAL : state;
      if (base.fresh) return { ...base, entry: '0.', fresh: false, active: null, error: false };
      return base.entry.includes('.') ? base : { ...base, entry: `${base.entry}.`, active: null };
    }
    case 'op': {
      const op = action.op;
      const high = op === '×' || op === '÷';
      const select = (s: CalcState) => (s.error ? s : { ...s, active: op });
      if (state.active) {
        // Pressing another operator right after one replaces it.
        const wasHigh = state.active === '×' || state.active === '÷';
        if (wasHigh && high) return { ...state, productOp: op, active: op };
        if (!wasHigh && !high) return { ...state, sumOp: op, active: op };
        if (!wasHigh && high) return { ...state, product: state.sum, productOp: op, sum: null, sumOp: null, active: op };
        let x = state.product ?? value;
        if (state.sumOp && state.sum !== null) x = apply(state.sum, state.sumOp, x);
        return select(result({ ...state, sum: x, sumOp: op as '+' | '−', product: null, productOp: null }, x));
      }
      let x = value;
      if (state.productOp && state.product !== null) x = apply(state.product, state.productOp, x);
      if (high) return select(result({ ...state, product: x, productOp: op }, x));
      if (state.sumOp && state.sum !== null) x = apply(state.sum, state.sumOp, x);
      return select(result({ ...state, sum: x, sumOp: op, product: null, productOp: null }, x));
    }
    case 'equals': {
      let x = value;
      let repeat = state.repeat;
      if (state.productOp && state.product !== null) {
        repeat = { op: state.productOp, operand: x };
        x = apply(state.product, state.productOp, x);
        if (state.sumOp && state.sum !== null) {
          repeat = null;
          x = apply(state.sum, state.sumOp, x);
        }
      } else if (state.sumOp && state.sum !== null) {
        repeat = { op: state.sumOp, operand: x };
        x = apply(state.sum, state.sumOp, x);
      } else if (repeat) {
        x = apply(x, repeat.op, repeat.operand);
      }
      return { ...result({ ...state, sum: null, sumOp: null, product: null, productOp: null, repeat }, x), active: null };
    }
    case 'clear':
      return !state.error && !state.fresh && state.entry !== '0' ? { ...state, entry: '0' } : INITIAL;
    case 'sign':
      if (state.fresh && state.active) return { ...state, entry: '-0', fresh: false, active: null };
      return { ...state, entry: state.entry.startsWith('-') ? state.entry.slice(1) : `-${state.entry}` };
    case 'percent': {
      const base = state.sumOp && state.sum !== null && !state.productOp ? (state.sum * value) / 100 : value / 100;
      return { ...state, entry: toEntry(base), fresh: true, active: null };
    }
    case 'backspace':
      if (state.fresh) return state;
      return { ...state, entry: state.entry.length <= 1 || (state.entry.length === 2 && state.entry.startsWith('-')) ? '0' : state.entry.slice(0, -1) };
  }
}

/** German formatting with thousands separators; switches to scientific notation when too long. */
function display(entry: string): string {
  const negative = entry.startsWith('-');
  const raw = negative ? entry.slice(1) : entry;
  const [int, frac] = raw.split('.');
  const n = Number(raw);
  if (raw.includes('e') || int.length > MAX_DIGITS || (n !== 0 && n < 1e-8)) {
    const [mantissa, exp] = n.toExponential(5).split('e');
    return `${negative ? '-' : ''}${mantissa.replace(/\.?0+$/, '').replace('.', ',')}e${Number(exp)}`;
  }
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  let out = frac !== undefined ? `${grouped},${frac}` : grouped;
  const digits = out.replace(/\D/g, '').length;
  if (digits > MAX_DIGITS && frac !== undefined) out = `${grouped},${frac.slice(0, Math.max(0, MAX_DIGITS - int.length))}`.replace(/,$/, '');
  return `${negative ? '-' : ''}${out}`;
}

const KEYS: { label: string; action: Action; kind: 'fn' | 'num' | 'op'; wide?: boolean; aria?: string }[] = [
  { label: 'AC', action: { type: 'clear' }, kind: 'fn' },
  { label: '±', action: { type: 'sign' }, kind: 'fn', aria: 'Vorzeichen' },
  { label: '%', action: { type: 'percent' }, kind: 'fn', aria: 'Prozent' },
  { label: '÷', action: { type: 'op', op: '÷' }, kind: 'op', aria: 'geteilt' },
  ...['7', '8', '9'].map((d) => ({ label: d, action: { type: 'digit', digit: d } as Action, kind: 'num' as const })),
  { label: '×', action: { type: 'op', op: '×' }, kind: 'op', aria: 'mal' },
  ...['4', '5', '6'].map((d) => ({ label: d, action: { type: 'digit', digit: d } as Action, kind: 'num' as const })),
  { label: '−', action: { type: 'op', op: '−' }, kind: 'op', aria: 'minus' },
  ...['1', '2', '3'].map((d) => ({ label: d, action: { type: 'digit', digit: d } as Action, kind: 'num' as const })),
  { label: '+', action: { type: 'op', op: '+' }, kind: 'op', aria: 'plus' },
  { label: '0', action: { type: 'digit', digit: '0' }, kind: 'num', wide: true },
  { label: ',', action: { type: 'dot' }, kind: 'num', aria: 'Komma' },
  { label: '=', action: { type: 'equals' }, kind: 'op', aria: 'gleich' }
];

const KEYBOARD: Record<string, Action> = {
  '+': { type: 'op', op: '+' },
  '-': { type: 'op', op: '−' },
  '*': { type: 'op', op: '×' },
  x: { type: 'op', op: '×' },
  '/': { type: 'op', op: '÷' },
  ':': { type: 'op', op: '÷' },
  '=': { type: 'equals' },
  Enter: { type: 'equals' },
  ',': { type: 'dot' },
  '.': { type: 'dot' },
  '%': { type: 'percent' },
  Escape: { type: 'clear' },
  Delete: { type: 'clear' },
  Backspace: { type: 'backspace' }
};

export function CalculatorApp() {
  const [state, dispatch] = useReducer(reducer, INITIAL);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const action = /^\d$/.test(e.key) ? ({ type: 'digit', digit: e.key } as Action) : KEYBOARD[e.key];
      if (!action) return;
      e.preventDefault();
      dispatch(action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const text = state.error ? 'Fehler' : display(state.entry);
  const size = text.length <= 6 ? 88 : text.length <= 8 ? 72 : text.length <= 10 ? 60 : 50;
  const showC = !state.error && !state.fresh && state.entry !== '0';

  return (
    <div className="calc-app">
      <div
        className="calc-display"
        style={{ fontSize: size }}
        aria-live="polite"
        title="Nach links oder rechts wischen löscht die letzte Ziffer"
        onPointerDown={(e) => (e.currentTarget.dataset.x = String(e.clientX))}
        onPointerUp={(e) => {
          const start = Number(e.currentTarget.dataset.x ?? e.clientX);
          if (Math.abs(e.clientX - start) > 30) dispatch({ type: 'backspace' });
        }}
      >
        {text}
      </div>
      <div className="calc-keys">
        {KEYS.map((k) => {
          const label = k.label === 'AC' && showC ? 'C' : k.label;
          const selected = k.action.type === 'op' && state.active === k.action.op;
          return (
            <button
              key={k.label}
              className={`calc-key ${k.kind}${k.wide ? ' wide' : ''}${selected ? ' selected' : ''}`}
              onClick={() => dispatch(k.action)}
              aria-label={k.aria ?? label}
              aria-pressed={k.action.type === 'op' && k.label !== '=' ? selected : undefined}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
