import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { handleOAuthCallback, type CallbackOutcome } from './lib/auth';
import { CheckIcon, XIcon } from './components/Icons';
import { log } from './lib/logger';

function resolveTheme(pref: string) {
  if (pref === 'light' || pref === 'dark') return pref;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readThemePreference(): string {
  try {
    return (JSON.parse(localStorage.getItem('gdc.settings.v1') ?? '{}') as { theme?: string }).theme ?? 'system';
  } catch {
    return 'system';
  }
}

document.documentElement.dataset.theme = resolveTheme(readThemePreference());

function PopupDone({ error }: { error?: string }) {
  return (
    <div className="callback-page">
      <div>
        <div className={`check${error ? ' err' : ''}`}>{error ? <XIcon size={30} /> : <CheckIcon size={32} />}</div>
        <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 6 }}>{error ? 'Anmeldung fehlgeschlagen' : 'Anmeldung abgeschlossen'}</div>
        <div style={{ color: 'var(--label-2)', fontSize: 15, maxWidth: 320, lineHeight: 1.4 }}>
          {error ?? 'Du kannst dieses Fenster schließen, falls es sich nicht automatisch schließt.'}
        </div>
      </div>
    </div>
  );
}

async function boot() {
  const root = createRoot(document.getElementById('root')!);
  let outcome: CallbackOutcome;
  try {
    outcome = await handleOAuthCallback();
  } catch (error) {
    outcome = { kind: 'error', message: (error as Error).message };
  }

  // The login popup only relays the result to the opening window. It must not start a second phone.
  if (outcome.kind === 'popup-relayed') {
    root.render(<PopupDone error={outcome.error} />);
    return;
  }

  const controller = await import('./lib/controller');
  const { App } = await import('./App');
  const { initDeviceWatch } = await import('./lib/devices');
  const { refreshLibrary } = await import('./lib/audioLibrary');
  const { audioEngine } = await import('./lib/audioEngine');

  const applyTheme = () => {
    document.documentElement.dataset.theme = resolveTheme(controller.settingsStore.get().theme);
  };
  controller.settingsStore.subscribe(applyTheme);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

  const settings = controller.settingsStore.get();
  audioEngine.setVolume(settings.injectionVolume);
  audioEngine.setMixMic(settings.injectionMixMic);
  audioEngine.setMonitor(settings.injectionMonitor);
  void audioEngine.setOutputDevice(settings.outputDeviceId);

  initDeviceWatch();
  controller.initFocusTracking();
  controller.initExpiryWatch();
  void refreshLibrary();

  root.render(
    <StrictMode>
      <App />
    </StrictMode>
  );

  const { phone } = await import('./lib/phone');
  window.addEventListener('beforeunload', (event) => {
    const call = phone.store.get().call;
    if (call && call.phase !== 'ended') event.preventDefault();
  });

  if (outcome.kind === 'direct') log.info('oauth', 'OAuth-Callback-Route ohne Anmeldedaten aufgerufen – normale App gestartet');

  if (outcome.kind === 'redirect-complete') {
    if (outcome.target.profileId !== controller.settingsStore.get().activeProfileId) controller.settingsStore.set({ activeProfileId: outcome.target.profileId });
    await controller.completeLogin(outcome.target, outcome.token, false);
    const otherRole = outcome.target.role === 'caller' ? 'agent' : 'caller';
    const profile = controller.activeProfile();
    const { readSessionToken } = await import('./lib/storage');
    const stored = controller.settingsStore.get().keepTokensInSession ? readSessionToken(otherRole, profile.id) : null;
    if (stored && (otherRole === 'caller' || profile.agent.enabled)) {
      await controller.completeLogin({ role: otherRole, profileId: profile.id, region: stored.region, clientId: stored.clientId }, { accessToken: stored.accessToken, expiresAt: stored.expiresAt }, !!stored.manual);
    }
  } else {
    if (outcome.kind === 'error') {
      controller.showToast(outcome.message, 'error');
      log.error('oauth', outcome.message);
    }
    await controller.restoreSessions();
  }
}

void boot();
