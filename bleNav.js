import { BleManager } from 'react-native-ble-plx';
import { Buffer } from 'buffer';

export const DEVICE_NAME = 'Navigo';
export const NUS_SERVICE = '6E400001-B5A3-F393-E0A9-E50E24DCCA9E';
export const NUS_RX_CHAR = '6E400002-B5A3-F393-E0A9-E50E24DCCA9E';

export const bleManager = new BleManager();

let connectedDevice = null;
let lastSent = '';
let uiListeners = { onStatus: null, onNav: null };

export function setUiListeners(onStatus, onNav) {
  uiListeners = { onStatus, onNav };
}

function emitStatus(msg) {
  console.log('[Navigo BLE]', msg);
  if (uiListeners.onStatus) uiListeners.onStatus(msg);
}

export function connectToNavigo() {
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
        });
      } catch (e) {
        emitStatus(`Connect failed: ${e.message}`);
      }
    }
  });
}

export async function sendNavText(text, force = false) {
  if (!text) return;
  if (!force && text === lastSent) return;

  if (uiListeners.onNav) uiListeners.onNav(text);

  if (!connectedDevice) {
    console.log('[Navigo BLE] Not connected, skipped:', text);
    return;
  }

  lastSent = text;
  try {
    const b64 = Buffer.from(text, 'utf8').toString('base64');
    await connectedDevice.writeCharacteristicWithoutResponseForService(
      NUS_SERVICE,
      NUS_RX_CHAR,
      b64
    );
    console.log('[Navigo BLE] Sent:', text);
  } catch (e) {
    emitStatus(`Send failed: ${e.message}`);
  }
}

export async function handleNotification({ notification }) {
  if (!notification) return;

  try {
    const n = JSON.parse(notification);
    if (n.app !== 'com.google.android.apps.maps') return;

    const parts = [n.title, n.text, n.subText, n.bigText]
      .map((s) => (s || '').trim())
      .filter(Boolean);

    // Deduplicate identical strings across fields
    const unique = [...new Set(parts)];
    const payload = unique.join(' | ');

    console.log('[Navigo Maps Raw]', JSON.stringify(n));
    if (payload) {
      await sendNavText(payload);
    }
  } catch (e) {
    console.log('[Navigo Notif Error]', e.message);
  }
}