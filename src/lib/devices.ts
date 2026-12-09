import { Store } from './store';
import { log } from './logger';

export interface DeviceState {
  inputs: MediaDeviceInfo[];
  outputs: MediaDeviceInfo[];
  /** HTMLMediaElement.setSinkId support (Chrome, Edge, Firefox ≥ 116; not Safari). */
  outputSelectionSupported: boolean;
  hasLabels: boolean;
  permission: 'unknown' | 'granted' | 'denied' | 'prompt';
}

export const deviceStore = new Store<DeviceState>({
  inputs: [],
  outputs: [],
  outputSelectionSupported: typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype,
  hasLabels: false,
  permission: 'unknown'
});

export async function refreshDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const inputs = devices.filter((d) => d.kind === 'audioinput' && d.deviceId);
    const outputs = devices.filter((d) => d.kind === 'audiooutput' && d.deviceId);
    deviceStore.set({ inputs, outputs, hasLabels: inputs.some((d) => !!d.label) });
  } catch (error) {
    log.warn('audio', 'Geräte konnten nicht ermittelt werden', error);
  }
}

export async function requestMicPermission(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    deviceStore.set({ permission: 'granted' });
    await refreshDevices();
    return true;
  } catch (error) {
    log.warn('audio', 'Mikrofonzugriff verweigert', error);
    deviceStore.set({ permission: 'denied' });
    return false;
  }
}

export function initDeviceWatch() {
  void refreshDevices();
  navigator.mediaDevices?.addEventListener?.('devicechange', () => void refreshDevices());
  try {
    void navigator.permissions
      ?.query({ name: 'microphone' as PermissionName })
      .then((status) => {
        deviceStore.set({ permission: status.state });
        status.onchange = () => {
          deviceStore.set({ permission: status.state });
          void refreshDevices();
        };
      })
      .catch(() => undefined);
  } catch {
    /* Permissions API for microphone not available (e.g. older Firefox) */
  }
}

export function deviceLabel(device: MediaDeviceInfo | undefined, fallback: string) {
  if (!device) return fallback;
  return device.label || fallback;
}
