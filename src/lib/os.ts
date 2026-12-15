import { Store } from './store';

/**
 * The simulated iPhone: which app is in the foreground, launch/close animations from and to the
 * home screen icon, the home gesture, the in-call screen vs. the Dynamic Island, and banners.
 */

export type AppId =
  | 'phone'
  | 'whatsapp'
  | 'instagram'
  | 'messenger'
  | 'mail'
  | 'app'
  | 'settings'
  | 'safari'
  | 'maps'
  | 'weather'
  | 'calendar'
  | 'clock'
  | 'camera'
  | 'notes'
  | 'music'
  | 'calculator'
  | 'snake'
  | 'game2048';

/** Apps without Genesys relevance; hidden via Einstellungen → Anzeige when a demo should stay serious. */
export const FUN_APPS: AppId[] = ['safari', 'maps', 'weather', 'calendar', 'clock', 'camera', 'notes', 'music', 'calculator', 'snake', 'game2048'];
export type SheetName = 'help' | 'audio' | 'injection' | null;

export interface Banner {
  id: number;
  app: AppId;
  title: string;
  body: string;
  route?: string;
}

export interface OsState {
  foreground: AppId | null;
  /** Deep link for the foreground app, e.g. a chat or a settings page. */
  route: string | null;
  routeNonce: number;
  callExpanded: boolean;
  /** How the in-call screen appears: fresh call or expanded from the Dynamic Island. */
  callAnim: 'new' | 'island';
  sheet: SheetName;
  banner: Banner | null;
}

export const osStore = new Store<OsState>({
  foreground: null,
  route: null,
  routeNonce: 0,
  callExpanded: false,
  callAnim: 'new',
  sheet: null,
  banner: null
});

/** DOM nodes the animations work on; registered by the components via ref callbacks. */
export const osDom: {
  device: HTMLElement | null;
  springboard: HTMLElement | null;
  appWindow: HTMLElement | null;
  launchCover: HTMLElement | null;
  incall: HTMLElement | null;
} = { device: null, springboard: null, appWindow: null, launchCover: null, incall: null };

const EASE_OPEN = 'cubic-bezier(0.32, 0.72, 0, 1)';
const EASE_CLOSE = 'cubic-bezier(0.25, 0.9, 0.3, 1)';
const OPEN_MS = 480;
const CLOSE_MS = 400;
const HOME_ZOOM = 1.12;

interface Frame {
  transform: string;
  clipPath: string;
  opacity?: string;
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function deviceRadius(): number {
  const device = osDom.device;
  if (!device) return 0;
  return parseFloat(getComputedStyle(device).borderTopLeftRadius) || 0;
}

const fullFrame = (): Frame => ({ transform: 'translate(0px, 0px) scale(1)', clipPath: `inset(0px 0px round ${deviceRadius()}px)`, opacity: '1' });

/** Icon position as it is when the home screen rests, independent of the current zoom. */
function measureIcon(app: AppId): DOMRect | null {
  const icon = document.querySelector<HTMLElement>(`[data-app-icon="${app}"]`);
  if (!icon) return null;
  const sb = osDom.springboard;
  if (!sb) return icon.getBoundingClientRect();
  const running = sb.getAnimations();
  running.forEach((a) => a.pause());
  const previous = sb.style.transform;
  sb.style.transform = 'none';
  const rect = icon.getBoundingClientRect();
  sb.style.transform = previous;
  running.forEach((a) => a.play());
  return rect.width > 0 ? rect : null;
}

/** Transform that maps the full-screen app window onto the icon: scaled to icon width, clipped to a rounded square. */
function iconFrame(app: AppId): Frame | null {
  const icon = measureIcon(app);
  const screen = osDom.device?.getBoundingClientRect();
  if (!icon || !screen) return null;
  const scale = icon.width / screen.width;
  const tx = icon.left + icon.width / 2 - (screen.left + screen.width / 2);
  const ty = icon.top + icon.height / 2 - (screen.top + screen.height / 2);
  const insetY = Math.max(0, (screen.height - screen.width) / 2);
  const radius = (icon.width * 0.225) / scale;
  return { transform: `translate(${tx}px, ${ty}px) scale(${scale})`, clipPath: `inset(${insetY}px 0px round ${radius}px)`, opacity: '1' };
}

function setHomeOrigin(app: AppId | null) {
  const sb = osDom.springboard;
  if (!sb) return;
  const icon = app ? measureIcon(app) : null;
  const box = sb.getBoundingClientRect();
  sb.style.transformOrigin = icon ? `${icon.left + icon.width / 2 - box.left}px ${icon.top + icon.height / 2 - box.top}px` : '50% 50%';
}

function applyFrame(el: HTMLElement, frame: Partial<Frame>) {
  if (frame.transform !== undefined) el.style.transform = frame.transform;
  if (frame.clipPath !== undefined) el.style.clipPath = frame.clipPath;
  if (frame.opacity !== undefined) el.style.opacity = frame.opacity;
}

function clearFrame(el: HTMLElement) {
  el.style.transform = '';
  el.style.clipPath = '';
  el.style.opacity = '';
}

/** Plays a transition and leaves the element in the end state (as inline style) without lingering animations. */
function play(el: HTMLElement, frames: Partial<Frame>[], duration: number, easing: string, done?: () => void) {
  el.getAnimations().forEach((a) => a.cancel());
  const animation = el.animate(frames as Keyframe[], { duration, easing, fill: 'forwards' });
  animation.onfinish = () => {
    applyFrame(el, frames[frames.length - 1]);
    animation.cancel();
    done?.();
  };
  return animation;
}

function homeScale(to: number, duration: number, easing: string) {
  const sb = osDom.springboard;
  if (!sb) return;
  const from = sb.style.transform || 'scale(1)';
  if (reduceMotion()) {
    sb.style.transform = to === 1 ? '' : `scale(${to})`;
    return;
  }
  play(sb, [{ transform: from }, { transform: `scale(${to})` }], duration, easing, () => {
    if (to === 1) sb.style.transform = '';
  });
}

/* ---------------- Apps ---------------- */

let openingApp: AppId | null = null;

export function openApp(app: AppId, route?: string) {
  const state = osStore.get();
  if (state.callExpanded) osStore.set({ callExpanded: false });
  if (state.foreground === app) {
    if (route) osStore.set({ route, routeNonce: state.routeNonce + 1 });
    return;
  }
  openingApp = app;
  setHomeOrigin(app);
  osStore.set({ foreground: app, route: route ?? null, routeNonce: state.routeNonce + 1, banner: state.banner?.app === app ? null : state.banner });
}

/** Called by the app host right after the app window is mounted. */
export function runOpenAnimation(app: AppId) {
  if (openingApp !== app) return;
  openingApp = null;
  const win = osDom.appWindow;
  if (!win || reduceMotion()) return;
  const from = iconFrame(app) ?? { transform: 'translate(0px, 24px) scale(0.92)', clipPath: fullFrame().clipPath, opacity: '0' };
  play(win, [from, fullFrame()], OPEN_MS, EASE_OPEN, () => clearFrame(win));
  const cover = osDom.launchCover;
  if (cover) cover.animate([{ opacity: 1 }, { opacity: 1, offset: 0.12 }, { opacity: 0 }], { duration: OPEN_MS * 0.55, easing: 'ease-out', fill: 'forwards' });
  homeScale(HOME_ZOOM, OPEN_MS, EASE_OPEN);
}

function closeForeground(from?: Frame) {
  const state = osStore.get();
  const app = state.foreground;
  const win = osDom.appWindow;
  if (!app) return;
  if (!win || reduceMotion()) {
    osStore.set({ foreground: null, route: null });
    homeScale(1, 0, EASE_CLOSE);
    return;
  }
  setHomeOrigin(app);
  const target = iconFrame(app) ?? { transform: 'translate(0px, 40px) scale(0.85)', clipPath: fullFrame().clipPath, opacity: '0' };
  const cover = osDom.launchCover;
  if (cover) cover.animate([{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1 }], { duration: CLOSE_MS, easing: 'ease-in', fill: 'forwards' });
  play(win, [from ?? fullFrame(), target], CLOSE_MS, EASE_CLOSE, () => {
    if (osStore.get().foreground === app) osStore.set({ foreground: null, route: null });
  });
  homeScale(1, CLOSE_MS, EASE_CLOSE);
}

/** Leaves the in-call screen for the Dynamic Island and closes the app below it. */
function minimizeCall(from?: Frame) {
  const el = osDom.incall;
  const finish = () => {
    osStore.set({ callExpanded: false, foreground: null, route: null });
    homeScale(1, CLOSE_MS, EASE_CLOSE);
  };
  if (!el || reduceMotion()) {
    finish();
    return;
  }
  osDom.springboard?.style.setProperty('transform-origin', '50% 0%');
  play(el, [from ?? fullFrame(), { transform: 'translate(0px, -46%) scale(0.12)', clipPath: `inset(0px 0px round 400px)`, opacity: '0' }], CLOSE_MS, EASE_CLOSE, finish);
}

export function goHome(from?: Frame) {
  const state = osStore.get();
  if (state.sheet) osStore.set({ sheet: null });
  if (state.callExpanded) {
    minimizeCall(from);
    return;
  }
  closeForeground(from);
}

export const expandCall = () => osStore.set({ callExpanded: true, callAnim: 'island' });

export const openSheet = (sheet: SheetName) => osStore.set({ sheet });

/* ---------------- Home gesture ---------------- */

function gestureTarget(): HTMLElement | null {
  const state = osStore.get();
  if (state.callExpanded) return osDom.incall;
  return state.foreground ? osDom.appWindow : null;
}

function dragFrame(dy: number): Frame {
  const progress = Math.min(1, Math.max(0, dy / 340));
  const scale = 1 - 0.42 * progress;
  return {
    transform: `translate(0px, ${-dy * 0.55}px) scale(${scale})`,
    clipPath: `inset(0px 0px round ${(deviceRadius() + 6 * progress) / scale}px)`,
    opacity: '1'
  };
}

export function homeDragUpdate(dy: number) {
  const target = gestureTarget();
  if (!target) return;
  target.getAnimations().forEach((a) => a.cancel());
  applyFrame(target, dragFrame(Math.max(0, dy)));
  const sb = osDom.springboard;
  if (sb && !osStore.get().callExpanded) {
    sb.getAnimations().forEach((a) => a.cancel());
    const progress = Math.min(1, Math.max(0, dy / 340));
    sb.style.transform = `scale(${HOME_ZOOM - (HOME_ZOOM - 1) * progress})`;
  }
}

export function homeDragEnd(dy: number, velocity: number) {
  const target = gestureTarget();
  if (!target) return;
  if (dy > 80 || velocity > 0.5) {
    goHome(dragFrame(Math.max(0, dy)));
    return;
  }
  play(target, [dragFrame(Math.max(0, dy)), fullFrame()], 320, EASE_OPEN, () => clearFrame(target));
  if (!osStore.get().callExpanded) homeScale(HOME_ZOOM, 320, EASE_OPEN);
}

/* ---------------- Banners ---------------- */

let bannerTimer: number | null = null;
let bannerId = 0;

export function showBanner(banner: Omit<Banner, 'id'>) {
  if (bannerTimer !== null) window.clearTimeout(bannerTimer);
  osStore.set({ banner: { ...banner, id: ++bannerId } });
  bannerTimer = window.setTimeout(() => osStore.set({ banner: null }), 5000);
}

export const dismissBanner = () => osStore.set({ banner: null });
