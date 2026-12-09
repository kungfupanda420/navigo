import { BleManager } from 'react-native-ble-plx';
import { Buffer } from 'buffer';

export const DEVICE_NAME = 'Navigo';
export const NUS_SERVICE = '6E400001-B5A3-F393-E0A9-E50E24DCCA9E';
export const NUS_RX_CHAR = '6E400002-B5A3-F393-E0A9-E50E24DCCA9E';
const MAPS_PKG = 'com.google.android.apps.maps';

export const bleManager = new BleManager();

let connectedDevice = null;
let autoReconnect = false;
let mapsOnlyMode = true;
let lastSent = '';
let ui = { onStatus: null, onLog: null };

export function setUiListeners(onStatus, onLog) {
  ui = { onStatus, onLog };
}

export function setMapsOnlyMode(enabled) {
  mapsOnlyMode = enabled;
}

function emitStatus(msg) {
  console.log('[Navigo BLE]', msg);
  if (ui.onStatus) ui.onStatus(msg);
}

function emitLog(entry) {
  console.log('[Navigo RX]', entry);
  if (ui.onLog) ui.onLog(entry);
}

export function connectToNavigo() {
  autoReconnect = true;
  emitStatus('Scanning for Navigo...');
  bleManager.stopDeviceScan();

  bleManager.startDeviceScan([NUS_SERVICE], null, async (error, device) => {
    if (error) {
      emitStatus(`Scan error: ${error.message}`);
      return;
    }

    const name = device?.name || device?.localName || '';
    if (name === DEVICE_NAME) {
      bleManager.stopDeviceScan();
      emitStatus('Connecting...');
      try {
        const d = await device.connect();
        await d.requestMTU(256);
        await d.discoverAllServicesAndCharacteristics();
        connectedDevice = d;
        lastSent = '';
        emitStatus('Connected to Navigo');

        d.onDisconnected(() => {
          connectedDevice = null;
          emitStatus('Disconnected');
          if (autoReconnect) {
            setTimeout(() => connectToNavigo(), 2000);
          }
        });
      } catch (e) {
        emitStatus(`Connect failed: ${e.message}`);
      }
    }
  });
}

export function disconnectNavigo() {
  autoReconnect = false;
  bleManager.stopDeviceScan();
  if (connectedDevice) {
    connectedDevice.cancelConnection().catch(() => {});
    connectedDevice = null;
  }
  emitStatus('Disconnected');
}

export async function sendNavText(text, force = false) {
  if (!text) return;
  const clean = text.replace(/\s+/g, ' ').trim().slice(0, 220);
  if (!clean || (!force && clean === lastSent)) return;
  if (!connectedDevice) return;

  lastSent = clean;
  try {
    const b64 = Buffer.from(clean, 'utf8').toString('base64');
    await connectedDevice.writeCharacteristicWithoutResponseForService(
      NUS_SERVICE,
      NUS_RX_CHAR,
      b64
    );
  } catch (e) {
    emitStatus(`Send failed: ${e.message}`);
  }
}

export async function handleNotification({ notification }) {
  if (!notification) return;

  try {
    const n = JSON.parse(notification);
    const pkg = n.app || 'unknown';
    const shortPkg = pkg.split('.').pop();

    const parts = [n.title, n.text, n.subText, n.bigText];
    if (Array.isArray(n.groupedMessages)) {
      for (const g of n.groupedMessages) {
        parts.push(g.title, g.text);
      }
    }

    const unique = [...new Set(parts.map((s) => (s || '').trim()).filter(Boolean))];
    const textBody = unique.length > 0 ? unique.join(' | ') : '(no text)';

    // Always log every notification read by the listener
    emitLog(`[${shortPkg}] ${textBody}`);

    // Filter only controls what gets forwarded to the ESP32
    if (mapsOnlyMode && pkg !== MAPS_PKG) return;
    if (unique.length === 0) return;

    const payload = mapsOnlyMode
      ? unique.join(' | ')
      : `[${shortPkg}] ${unique.join(' | ')}`;

    await sendNavText(payload);
  } catch (e) {
    emitLog(`[ERR] ${e.message}`);
  }
}

export async function handleNotification({ notification }) {
  if (!notification) return;

  try {
    const n = JSON.parse(notification);
    const pkg = n.app || 'unknown';

    if (mapsOnlyMode && pkg !== MAPS_PKG) return;

    const parts = [n.title, n.text, n.subText, n.bigText];
    if (Array.isArray(n.groupedMessages)) {
      for (const g of n.groupedMessages) {
        parts.push(g.title, g.text);
      }
    }

    const unique = [...new Set(parts.map((s) => (s || '').trim()).filter(Boolean))];
    if (unique.length === 0) return;

    const payload = mapsOnlyMode
      ? unique.join(' | ')
      : `[${pkg.split('.').pop()}] ${unique.join(' | ')}`;

    await sendNavText(payload);
  } catch (e) {
    emitLog(`[ERR] ${e.message}`);
  }
}