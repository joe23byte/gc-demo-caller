import { useEffect, useRef, useState } from 'react';
import { Store, useStore } from '../../lib/store';
import { showToast } from '../../lib/controller';
import { G, type GlyphProps } from './common';

/** Photos live only in memory of this tab: nothing is uploaded or stored. */
const photoStore = new Store<{ photos: string[] }>({ photos: [] });

const MODES = ['ZEITLUPE', 'VIDEO', 'FOTO', 'PORTRÄT', 'PANO'];

let shutterAudio: AudioContext | null = null;

function shutterSound() {
  shutterAudio ??= new AudioContext();
  const ctx = shutterAudio;
  void ctx.resume();
  const length = Math.floor(ctx.sampleRate * 0.09);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3 * (i < length * 0.4 || i > length * 0.55 ? 1 : 0.2);
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.value = 2400;
  gain.gain.value = 0.5;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start();
}

const FlipGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M4 9.5A8.2 8.2 0 0 1 18.6 7M20 14.5A8.2 8.2 0 0 1 5.4 17" />
    <path d="M19 3.5V7.5h-4M5 20.5v-4h4" />
  </G>
);
const BoltGlyph = (p: GlyphProps) => (
  <G {...p}>
    <path d="M13 3L5.5 13.5H11L10 21l7.5-10.5H12z" />
  </G>
);

function Viewer({ index, onClose }: { index: number; onClose: () => void }) {
  const { photos } = useStore(photoStore);
  const photo = photos[index];
  if (!photo) return null;
  return (
    <div className="cam-viewer">
      <div className="cam-viewer-head">
        <button onClick={onClose}>Fertig</button>
        <span>
          {index + 1} von {photos.length}
        </span>
        <a href={photo} download={`demo-foto-${photos.length - index}.jpg`}>
          Sichern
        </a>
      </div>
      <img src={photo} alt={`Foto ${index + 1}`} />
      <div className="cam-viewer-foot">
        <button
          className="destructive"
          onClick={() => {
            photoStore.set({ photos: photos.filter((_, i) => i !== index) });
            if (photos.length <= 1) onClose();
          }}
        >
          Löschen
        </button>
      </div>
    </div>
  );
}

export function CameraApp() {
  const video = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [flash, setFlash] = useState(0);
  const [flashOn, setFlashOn] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const { photos } = useStore(photoStore);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    setReady(false);
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Dieser Browser stellt keine Kamera bereit.');
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().then(() => setReady(true));
        }
      })
      .catch((e: DOMException) => {
        if (!cancelled) setError(e.name === 'NotAllowedError' ? 'Kein Zugriff auf die Kamera. Bitte im Browser erlauben (Schloss-Symbol in der Adressleiste).' : e.name === 'NotFoundError' ? 'Keine Kamera gefunden.' : `Kamera nicht verfügbar (${e.name}).`);
      });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [facing]);

  const capture = () => {
    const v = video.current;
    if (!v || !ready) return;
    const w = v.videoWidth;
    const h = v.videoHeight;
    const cw = w / zoom;
    const ch = h / zoom;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(cw);
    canvas.height = Math.round(ch);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (facing === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height);
    photoStore.set((s) => ({ photos: [canvas.toDataURL('image/jpeg', 0.85), ...s.photos].slice(0, 30) }));
    setFlash((n) => n + 1);
    shutterSound();
  };

  return (
    <div className="camera-app">
      <div className="cam-top">
        <button className={flashOn ? 'on' : ''} onClick={() => setFlashOn((f) => !f)} aria-label="Blitz">
          <BoltGlyph size={20} />
        </button>
        <span className="cam-badge">HD · 30</span>
      </div>
      <div className="cam-view">
        <video ref={video} muted playsInline className={facing === 'user' ? 'mirror' : ''} style={{ transform: `${facing === 'user' ? 'scaleX(-1) ' : ''}scale(${zoom})` }} />
        {error && <div className="cam-error">{error}</div>}
        {!error && !ready && <div className="cam-error">Kamera wird gestartet …</div>}
        {flash > 0 && <div className={`cam-flash${flashOn ? ' bright' : ''}`} key={flash} />}
        <div className="cam-zoom">
          {[1, 2, 3].map((z) => (
            <button key={z} className={zoom === z ? 'active' : ''} onClick={() => setZoom(z)}>
              {zoom === z ? `${z}×` : z}
            </button>
          ))}
        </div>
      </div>
      <div className="cam-modes">
        {MODES.map((m) => (
          <span key={m} className={m === 'FOTO' ? 'active' : ''} onClick={() => m !== 'FOTO' && showToast('In der Demo gibt es nur Fotos.')}>
            {m}
          </span>
        ))}
      </div>
      <div className="cam-controls">
        <button className="cam-thumb" onClick={() => photos.length && setViewing(0)} aria-label="Fotos ansehen" disabled={!photos.length}>
          {photos[0] && <img src={photos[0]} alt="" key={photos[0].length} />}
        </button>
        <button className="cam-shutter" onClick={capture} disabled={!ready} aria-label="Foto aufnehmen">
          <span />
        </button>
        <button className="cam-flip" onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))} aria-label="Kamera wechseln">
          <FlipGlyph size={26} />
        </button>
      </div>
      {viewing !== null && <Viewer index={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
