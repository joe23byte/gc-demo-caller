import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Store, useStore } from '../../lib/store';
import { osStore } from '../../lib/os';

/**
 * iOS-style navigation stack (push from the right, parallax of the page below, pop back). The state
 * lives in a module-level store so an app comes back exactly where it was left, like on an iPhone.
 */
export interface NavState<P> {
  stack: P[];
  leaving: boolean;
}

export type Nav<P> = Store<NavState<P>>;

const POP_MS = 300;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const createNav = <P,>(root: P): Nav<P> => new Store<NavState<P>>({ stack: [root], leaving: false });

export function navPush<P>(nav: Nav<P>, page: NoInfer<P>) {
  nav.set((s) => ({ stack: [...s.stack, page], leaving: false }));
}

export function navPop<P>(nav: Nav<P>) {
  const s = nav.get();
  if (s.stack.length < 2 || s.leaving) return;
  if (reduceMotion()) {
    nav.set({ stack: s.stack.slice(0, -1) });
    return;
  }
  nav.set({ leaving: true });
  window.setTimeout(() => nav.set((cur) => ({ stack: cur.stack.slice(0, -1), leaving: false })), POP_MS);
}

/** Jumps to a page without animation (deep links). */
export function navReset<P>(nav: Nav<P>, stack: NoInfer<P>[]) {
  nav.set({ stack, leaving: false });
}

/**
 * Applies deep links (osStore.route) of the foreground app: synchronously on mount so the target page
 * shows up without push animation, later with animation-free reset as well.
 */
export function useRoute(apply: (route: string) => void) {
  const { route, routeNonce } = useStore(osStore);
  const first = useRef(true);
  useState(() => {
    if (route) apply(route);
    return 0;
  });
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (route) apply(route);
  }, [routeNonce]);
}

export function StackView<P>({ nav, render, pageKey }: { nav: Nav<P>; render: (page: NoInfer<P>, depth: number) => ReactNode; pageKey: (page: NoInfer<P>) => string }) {
  const { stack, leaving } = useStore(nav);
  const mounted = useRef(false);
  const born = useRef(new Map<string, boolean>());

  useEffect(() => {
    mounted.current = true;
  }, []);

  const keys = new Set(stack.map((page, i) => `${i}:${pageKey(page)}`));
  for (const key of born.current.keys()) if (!keys.has(key)) born.current.delete(key);

  return (
    <div className="nav-stack">
      {stack.map((page, i) => {
        const key = `${i}:${pageKey(page)}`;
        if (!born.current.has(key)) born.current.set(key, mounted.current);
        const top = i === stack.length - 1;
        const below = i === stack.length - 2;
        const cls = ['nav-page', top && born.current.get(key) ? 'push-in' : '', top && leaving ? 'leaving' : '', below && !leaving ? 'covered' : '', i < stack.length - 2 ? 'hidden' : '']
          .filter(Boolean)
          .join(' ');
        return (
          <div className={cls} key={key} aria-hidden={!top} inert={!top}>
            {render(page, i)}
          </div>
        );
      })}
    </div>
  );
}
