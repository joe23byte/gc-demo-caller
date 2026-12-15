import type { CSSProperties } from 'react';
import { useStore } from '../../lib/store';
import { music, TRACKS, trackDuration, type Track } from '../../lib/music';
import { G, type GlyphProps } from './common';

const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const PlayGlyph = (p: GlyphProps) => (
  <G {...p} fill="currentColor" stroke="none">
    <path d="M7 4.6v14.8c0 .8.9 1.3 1.6.9l11.6-7.4c.6-.4.6-1.4 0-1.8L8.6 3.7C7.9 3.3 7 3.8 7 4.6z" />
  </G>
);
const PauseGlyph = (p: GlyphProps) => (
  <G {...p} fill="currentColor" stroke="none">
    <rect x={5.5} y={4} width={4.5} height={16} rx={1.3} />
    <rect x={14} y={4} width={4.5} height={16} rx={1.3} />
  </G>
);
const SkipGlyph = ({ back, ...p }: GlyphProps & { back?: boolean }) => (
  <G {...p} fill="currentColor" stroke="none" style={back ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M2.5 6.2v11.6c0 .7.8 1.1 1.4.7l8.1-5.8c.5-.4.5-1.1 0-1.4L3.9 5.5c-.6-.4-1.4 0-1.4.7z" />
    <path d="M11.5 6.2v11.6c0 .7.8 1.1 1.4.7l8.1-5.8c.5-.4.5-1.1 0-1.4l-8.1-5.8c-.6-.4-1.4 0-1.4.7z" />
  </G>
);
const SpeakerGlyph = ({ loud, ...p }: GlyphProps & { loud?: boolean }) => (
  <G {...p} strokeWidth={1.8}>
    <path d="M4 9.5h3l4-3.5v12l-4-3.5H4z" fill="currentColor" stroke="none" />
    {loud && <path d="M14.5 9a4.5 4.5 0 0 1 0 6M17 6.5a8 8 0 0 1 0 11" />}
  </G>
);

function Artwork({ track, size, playing }: { track: Track; size: number; playing?: boolean }) {
  return (
    <div
      className={`music-art${playing === false ? ' paused' : ''}`}
      style={{ width: size, height: size, ['--c1' as string]: track.colors[0], ['--c2' as string]: track.colors[1], fontSize: size * 0.42 } as CSSProperties}
    >
      <span>{track.emoji}</span>
    </div>
  );
}

export function MusicArt({ size }: { size: number }) {
  const { index } = useStore(music.store);
  return <Artwork track={TRACKS[index]} size={size} />;
}

export function MusicApp() {
  const state = useStore(music.store);
  const track = TRACKS[state.index];
  const duration = trackDuration(track);

  return (
    <div className="music-app" style={{ ['--c1' as string]: track.colors[0], ['--c2' as string]: track.colors[1] } as CSSProperties}>
      <div className="music-scroll">
        <div className="music-now">
          <span className="music-grabber" />
          <Artwork track={track} size={300} playing={state.playing} />
          <div className="music-meta">
            <div>
              <b>{track.title}</b>
              <span>{track.artist}</span>
            </div>
          </div>
          <div className="music-progress">
            <input
              type="range"
              min={0}
              max={duration}
              step={0.1}
              value={Math.min(state.position, duration)}
              onChange={(e) => music.seek(Number(e.target.value))}
              aria-label="Position"
              style={{ ['--p' as string]: `${(Math.min(state.position, duration) / duration) * 100}%` } as CSSProperties}
            />
            <div className="music-times">
              <span>{formatTime(state.position)}</span>
              <span>-{formatTime(Math.max(0, duration - state.position))}</span>
            </div>
          </div>
          <div className="music-controls">
            <button onClick={() => music.previous()} aria-label="Zurück">
              <SkipGlyph back size={36} />
            </button>
            <button className="music-play" onClick={() => music.toggle()} aria-label={state.playing ? 'Pause' : 'Wiedergabe'}>
              {state.playing ? <PauseGlyph size={46} /> : <PlayGlyph size={46} />}
            </button>
            <button onClick={() => music.next()} aria-label="Weiter">
              <SkipGlyph size={36} />
            </button>
          </div>
          <div className="music-volume">
            <SpeakerGlyph size={18} />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={state.volume}
              onChange={(e) => music.setVolume(Number(e.target.value))}
              aria-label="Lautstärke"
              style={{ ['--p' as string]: `${state.volume * 100}%` } as CSSProperties}
            />
            <SpeakerGlyph loud size={18} />
          </div>
        </div>

        <div className="music-queue">
          <div className="music-queue-head">
            <b>Warteschleifen-Hits</b>
            <span>Live synthetisiert · garantiert GEMA-frei</span>
          </div>
          {TRACKS.map((t, i) => (
            <button key={t.id} className={`music-row${i === state.index ? ' current' : ''}`} onClick={() => (i === state.index ? music.toggle() : music.select(i))}>
              <Artwork track={t} size={46} />
              <span className="music-row-text">
                <b>{t.title}</b>
                <small>
                  {t.artist} · {t.album}
                </small>
              </span>
              {i === state.index && state.playing ? (
                <span className="music-eq" aria-label="Läuft">
                  <i />
                  <i />
                  <i />
                </span>
              ) : (
                <small className="music-len">{formatTime(trackDuration(t))}</small>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
