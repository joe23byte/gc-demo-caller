import { Store } from './store';
import { log } from './logger';

/** Personal audio library, stored locally in IndexedDB. Files never leave the browser. */

export interface AudioClip {
  id: string;
  name: string;
  type: string;
  size: number;
  durationSec: number;
  createdAt: number;
  playCount: number;
  lastPlayedAt?: number;
  pinned: boolean;
  blob: Blob;
}

export type AudioClipMeta = Omit<AudioClip, 'blob'>;

const DB_NAME = 'gdc-audio-library';
const STORE = 'clips';
export const MAX_CLIP_BYTES = 50 * 1024 * 1024;
export const ACCEPTED_AUDIO = '.mp3,.wav,audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/wave';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

const toMeta = ({ blob: _blob, ...meta }: AudioClip): AudioClipMeta => meta;

export const libraryStore = new Store<{ clips: AudioClipMeta[]; loaded: boolean }>({ clips: [], loaded: false });

export async function refreshLibrary() {
  try {
    const all = await tx<AudioClip[]>('readonly', (s) => s.getAll() as IDBRequest<AudioClip[]>);
    libraryStore.set({ clips: all.map(toMeta).sort((a, b) => b.createdAt - a.createdAt), loaded: true });
  } catch (error) {
    log.error('audio', 'Audio-Bibliothek konnte nicht geladen werden', error);
    libraryStore.set({ loaded: true });
  }
}

export async function getClipBlob(id: string): Promise<Blob | null> {
  const clip = await tx<AudioClip | undefined>('readonly', (s) => s.get(id) as IDBRequest<AudioClip | undefined>);
  return clip?.blob ?? null;
}

async function probeDuration(file: Blob): Promise<number> {
  const ctx = new OfflineAudioContext(1, 1, 44100);
  const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
  return buffer.duration;
}

export async function importClips(files: FileList | File[]): Promise<{ imported: number; errors: string[] }> {
  const errors: string[] = [];
  let imported = 0;
  for (const file of Array.from(files)) {
    const isAudio = /\.(mp3|wav)$/i.test(file.name) || /audio\/(mpeg|mp3|wav|x-wav|wave)/.test(file.type);
    if (!isAudio) {
      errors.push(`${file.name}: nur MP3- und WAV-Dateien werden unterstützt.`);
      continue;
    }
    if (file.size > MAX_CLIP_BYTES) {
      errors.push(`${file.name}: Datei ist größer als 50 MB.`);
      continue;
    }
    try {
      const durationSec = await probeDuration(file);
      const clip: AudioClip = {
        id: crypto.randomUUID(),
        name: file.name.replace(/\.(mp3|wav)$/i, ''),
        type: file.type || (file.name.toLowerCase().endsWith('.wav') ? 'audio/wav' : 'audio/mpeg'),
        size: file.size,
        durationSec,
        createdAt: Date.now(),
        playCount: 0,
        pinned: false,
        blob: file
      };
      await tx('readwrite', (s) => s.put(clip));
      imported++;
      log.info('audio', `Audio-Clip importiert: ${clip.name}`, { durationSec: Math.round(durationSec), size: file.size });
    } catch (error) {
      errors.push(`${file.name}: Datei konnte nicht dekodiert werden.`);
      log.warn('audio', `Audio-Datei konnte nicht dekodiert werden: ${file.name}`, error);
    }
  }
  await refreshLibrary();
  return { imported, errors };
}

async function updateClip(id: string, patch: Partial<AudioClip>) {
  const clip = await tx<AudioClip | undefined>('readonly', (s) => s.get(id) as IDBRequest<AudioClip | undefined>);
  if (!clip) return;
  await tx('readwrite', (s) => s.put({ ...clip, ...patch }));
  await refreshLibrary();
}

export const renameClip = (id: string, name: string) => updateClip(id, { name: name.trim() || 'Clip' });
export const togglePinned = (id: string, pinned: boolean) => updateClip(id, { pinned });

export async function markPlayed(id: string) {
  const meta = libraryStore.get().clips.find((c) => c.id === id);
  await updateClip(id, { playCount: (meta?.playCount ?? 0) + 1, lastPlayedAt: Date.now() });
}

export async function deleteClip(id: string) {
  await tx('readwrite', (s) => s.delete(id));
  await refreshLibrary();
}

export async function clearLibrary() {
  await tx('readwrite', (s) => s.clear());
  await refreshLibrary();
}

/** Pinned clips first, then the most frequently used ones. */
export function quickAccessClips(clips: AudioClipMeta[], max = 4): AudioClipMeta[] {
  const pinned = clips.filter((c) => c.pinned);
  const frequent = clips
    .filter((c) => !c.pinned && c.playCount > 0)
    .sort((a, b) => b.playCount - a.playCount || (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0));
  return [...pinned, ...frequent].slice(0, Math.max(max, pinned.length));
}
