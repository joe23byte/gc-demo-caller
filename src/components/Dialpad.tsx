import { useRef, useState } from 'react';

const KEYS: { digit: string; letters: string }[] = [
  { digit: '1', letters: '' },
  { digit: '2', letters: 'ABC' },
  { digit: '3', letters: 'DEF' },
  { digit: '4', letters: 'GHI' },
  { digit: '5', letters: 'JKL' },
  { digit: '6', letters: 'MNO' },
  { digit: '7', letters: 'PQRS' },
  { digit: '8', letters: 'TUV' },
  { digit: '9', letters: 'WXYZ' },
  { digit: '*', letters: '' },
  { digit: '0', letters: '+' },
  { digit: '#', letters: '' }
];

const LONG_PRESS_MS = 550;

/** Circular iOS-style keypad. A long press on 0 enters "+". */
export function Dialpad({ onKey, pressedKey }: { onKey: (key: string) => void; pressedKey?: string | null }) {
  const timer = useRef<number | null>(null);
  const longPressed = useRef(false);
  const [active, setActive] = useState<string | null>(null);

  const down = (digit: string) => {
    setActive(digit);
    longPressed.current = false;
    if (digit === '0') {
      timer.current = window.setTimeout(() => {
        longPressed.current = true;
        onKey('+');
      }, LONG_PRESS_MS);
    }
  };

  const up = (digit: string) => {
    setActive(null);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    if (!longPressed.current) onKey(digit);
  };

  const cancel = () => {
    setActive(null);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    longPressed.current = true;
  };

  return (
    <div className="dialpad" role="group" aria-label="Tastenfeld">
      {KEYS.map(({ digit, letters }) => (
        <button
          key={digit}
          className={`key${digit === '*' || digit === '#' ? ' symbol' : ''}${active === digit || pressedKey === digit ? ' pressed' : ''}`}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            down(digit);
          }}
          onPointerUp={() => up(digit)}
          onPointerLeave={() => active === digit && cancel()}
          onPointerCancel={cancel}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onKey(digit);
            }
          }}
          aria-label={digit === '0' ? '0, lange drücken für +' : digit}
        >
          <span className={`digit${digit === '#' ? ' hash' : ''}`}>{digit === '*' ? '∗' : digit}</span>
          {letters || digit === '1' ? <span className="letters">{letters}</span> : null}
        </button>
      ))}
    </div>
  );
}
