import { useEffect, useRef, useState } from 'react';
import { Sheet, Switch, formatDuration } from './ui';
import { PlayIcon, StopIcon, UploadIcon, TrashIcon, PinIcon, MusicNoteIcon, PencilIcon, CheckIcon } from './Icons';
import { useStore } from '../lib/store';
import { deviceStore, requestMicPermission, refreshDevices } from '../lib/devices';
import { settingsStore, updateSettings, showToast } from '../lib/controller';
import { phone } from '../lib/phone';
import { audioEngine } from '../lib/audioEngine';
import {
  libraryStore,
  refreshLibrary,
  importClips,
  getClipBlob,
  deleteClip,
  togglePinned,
  renameClip,
  markPlayed,
  quickAccessClips,
  ACCEPTED_AUDIO,
  type AudioClipMeta
} from '../lib/audioLibrary';

export function DeviceFields() {
  const devices = useStore(deviceStore);
  const settings = useStore(settingsStore);

  useEffect(() => {
    void refreshDevices();
  }, []);

  const changeInput = async (id: string) => {
    updateSettings({ inputDeviceId: id });
    await phone.setInputDevice(id).catch((e: Error) => showToast(e.message, 'error'));
  };

  const changeOutput = async (id: string) => {
    updateSettings({ outputDeviceId: id });
    await phone.setOutputDevice(id);
  };

  return (
    <>
      <div className="group">
        <div className="field">
          <label htmlFor="mic-select">Mikrofon</label>
          <select id="mic-select" value={settings.inputDeviceId} onChange={(e) => void changeInput(e.target.value)}>
            <option value="">Systemstandard</option>
            {devices.inputs
              .filter((d) => d.deviceId !== 'default')
              .map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Mikrofon ${i + 1}`}
                </option>
              ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="out-select">Ausgabe</label>
          {devices.outputSelectionSupported ? (
            <select id="out-select" value={settings.outputDeviceId} onChange={(e) => void changeOutput(e.target.value)}>
              <option value="">Systemstandard</option>
              {devices.outputs
                .filter((d) => d.deviceId !== 'default')
                .map((d, i) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Lautsprecher ${i + 1}`}
                  </option>
                ))}
            </select>
          ) : (
            <span className="value">Systemstandard</span>
          )}
        </div>
        {!devices.hasLabels && (
          <button className="button-row" onClick={() => void requestMicPermission()}>
            Mikrofonzugriff erlauben, um Geräte anzuzeigen
          </button>
        )}
      </div>
      {!devices.outputSelectionSupported && (
        <div className="group-footer">Dieser Browser erlaubt keine Auswahl des Ausgabegeräts. Es wird der Systemstandard verwendet.</div>
      )}
      {devices.permission === 'denied' && (
        <div className="notice error">Der Mikrofonzugriff ist blockiert. Bitte über das Schloss-Symbol in der Adressleiste erlauben und die Seite neu laden.</div>
      )}
    </>
  );
}

export function AudioDevicesSheet({ onClose }: { onClose: () => void }) {
  const engine = useStore(audioEngine.store);
  return (
    <Sheet title="Audio" onClose={onClose}>
      <div className="group-header" style={{ marginTop: 8 }}>Geräte</div>
      <DeviceFields />
      {engine.micError && <div className="notice error">{engine.micError}</div>}
      {engine.micActive && <div className="group-footer" style={{ marginTop: -8 }}>Aktiv: {engine.micDeviceLabel || 'Mikrofon'}</div>}
    </Sheet>
  );
}

function ClipRow({ clip, playing, onPlay }: { clip: AudioClipMeta; playing: boolean; onPlay: () => void }) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(clip.name);
  return (
    <div className={`row clip-row${playing ? ' playing' : ''}`} style={{ ['--inset' as string]: '64px' }}>
      <button className="play" onClick={onPlay} aria-label={playing ? 'Stoppen' : `${clip.name} abspielen`}>
        {playing ? <StopIcon size={16} /> : <PlayIcon size={16} />}
      </button>
      <div className="row-main">
        {renaming ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              void renameClip(clip.id, name);
              setRenaming(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            style={{ width: '100%', border: 'none', background: 'var(--fill)', borderRadius: 8, padding: '4px 8px', outline: 'none' }}
          />
        ) : (
          <div className="title">{clip.name}</div>
        )}
        <div className="subtitle">
          {formatDuration(clip.durationSec)} · {(clip.size / 1024 / 1024).toFixed(1)} MB{clip.playCount ? ` · ${clip.playCount}× gespielt` : ''}
        </div>
      </div>
      <div className="trailing">
        <button className="round-action" onClick={() => setRenaming(!renaming)} aria-label="Umbenennen">
          {renaming ? <CheckIcon size={16} /> : <PencilIcon size={16} />}
        </button>
        <button className="round-action" onClick={() => void togglePinned(clip.id, !clip.pinned)} aria-label={clip.pinned ? 'Aus Schnellzugriff entfernen' : 'Zum Schnellzugriff'} aria-pressed={clip.pinned}>
          <PinIcon size={17} filled={clip.pinned} />
        </button>
        <button
          className="round-action"
          style={{ color: 'var(--red)' }}
          onClick={() => {
            if (window.confirm(`„${clip.name}“ aus der Bibliothek löschen?`)) void deleteClip(clip.id);
          }}
          aria-label="Löschen"
        >
          <TrashIcon size={17} />
        </button>
      </div>
    </div>
  );
}

export function AudioInjectionSheet({ onClose }: { onClose: () => void }) {
  const library = useStore(libraryStore);
  const engine = useStore(audioEngine.store);
  const fileInput = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (!libraryStore.get().loaded) void refreshLibrary();
  }, []);

  const play = async (clip: AudioClipMeta) => {
    if (engine.injection.clipId === clip.id) {
      audioEngine.stopClip();
      return;
    }
    try {
      await audioEngine.playClip(clip.id, clip.name, () => getClipBlob(clip.id));
      void markPlayed(clip.id);
    } catch (error) {
      showToast(`Wiedergabe fehlgeschlagen: ${(error as Error).message}`, 'error');
    }
  };

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setImporting(true);
    const result = await importClips(files);
    setImporting(false);
    if (result.imported) showToast(`${result.imported} Audio-Datei${result.imported > 1 ? 'en' : ''} importiert`, 'success');
    if (result.errors.length) showToast(result.errors.join(' '), 'error');
    if (fileInput.current) fileInput.current.value = '';
  };

  const quick = quickAccessClips(library.clips);
  const progress = engine.injection.playing ? engine.injection.positionSec / Math.max(0.1, engine.injection.durationSec) : 0;

  return (
    <Sheet title="Audio einspielen" onClose={onClose} full>
      {engine.injection.playing && (
        <div className="notice" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{engine.injection.clipName}</div>
            <div className="progress" style={{ color: 'var(--blue)' }}>
              <div style={{ width: `${progress * 100}%` }} />
            </div>
            <div className="mono" style={{ marginTop: 4, color: 'var(--label-2)' }}>
              {formatDuration(engine.injection.positionSec)} / {formatDuration(engine.injection.durationSec)}
            </div>
          </div>
          <button className="round-action green" style={{ background: 'var(--red)' }} onClick={() => audioEngine.stopClip()} aria-label="Stopp">
            <StopIcon size={16} />
          </button>
        </div>
      )}

      {quick.length > 0 && (
        <>
          <div className="group-header">Schnellzugriff</div>
          <div className="quick-clips">
            {quick.map((clip) => (
              <button key={clip.id} className={`quick-clip${engine.injection.clipId === clip.id ? ' playing' : ''}`} onClick={() => void play(clip)}>
                {engine.injection.clipId === clip.id ? <StopIcon size={16} /> : <PlayIcon size={16} />}
                <span>{clip.name}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="group-header">Wiedergabe</div>
      <div className="group">
        <div className="field">
          <span className="field-label">Lautstärke</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={engine.volume}
            onChange={(e) => {
              const v = Number(e.target.value);
              audioEngine.setVolume(v);
              updateSettings({ injectionVolume: v });
            }}
            aria-label="Lautstärke der Einspielung"
          />
          <span className="mono" style={{ width: 38, textAlign: 'right', color: 'var(--label-2)' }}>
            {Math.round(engine.volume * 100)}%
          </span>
        </div>
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>Mikrofon mischen</span>
          <Switch
            on={engine.mixMic}
            label="Mikrofon mischen"
            onChange={(v) => {
              audioEngine.setMixMic(v);
              updateSettings({ injectionMixMic: v });
            }}
          />
        </div>
        <div className="field">
          <span className="field-label" style={{ flex: 1, width: 'auto' }}>Lokal mithören</span>
          <Switch
            on={engine.monitor}
            label="Lokal mithören"
            onChange={(v) => {
              audioEngine.setMonitor(v);
              updateSettings({ injectionMonitor: v });
            }}
          />
        </div>
      </div>
      <div className="group-footer">
        Die Datei wird direkt in den ausgehenden WebRTC-Audiostrom gemischt. Ohne „Mikrofon mischen“ ist das Mikrofon während der Wiedergabe stumm.
      </div>

      <div className="group-header">
        Bibliothek
        <span style={{ textTransform: 'none' }}>{library.clips.length ? `${library.clips.length} Clips` : ''}</span>
      </div>
      <div className="group">
        {library.clips.map((clip) => (
          <ClipRow key={clip.id} clip={clip} playing={engine.injection.clipId === clip.id} onPlay={() => void play(clip)} />
        ))}
        {library.loaded && library.clips.length === 0 && (
          <div className="row" style={{ justifyContent: 'center', color: 'var(--label-2)', fontSize: 15, padding: '22px 16px', flexDirection: 'column', gap: 6 }}>
            <MusicNoteIcon size={30} />
            Noch keine Audiodateien
          </div>
        )}
        <button className="button-row" onClick={() => fileInput.current?.click()} disabled={importing}>
          {importing ? <span className="spinner" /> : <UploadIcon size={18} />} MP3 / WAV importieren
        </button>
      </div>
      <div className="group-footer">Audiodateien bleiben ausschließlich lokal in diesem Browser (IndexedDB) und werden an keinen externen Dienst übertragen.</div>
      <input ref={fileInput} type="file" accept={ACCEPTED_AUDIO} multiple hidden onChange={(e) => void onFiles(e.target.files)} />
    </Sheet>
  );
}
