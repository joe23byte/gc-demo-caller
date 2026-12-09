import { useSyncExternalStore } from 'react';

type Listener = () => void;

/** Minimal observable state container that plugs into React via useSyncExternalStore. */
export class Store<T> {
  private state: T;
  private listeners = new Set<Listener>();

  constructor(initial: T) {
    this.state = initial;
  }

  get = (): T => this.state;

  set(update: Partial<T> | ((prev: T) => T)) {
    const next = typeof update === 'function' ? (update as (prev: T) => T)(this.state) : { ...this.state, ...update };
    if (Object.is(next, this.state)) return;
    this.state = next;
    this.listeners.forEach((l) => l());
  }

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
