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

function isBase64OrNoise(str) {
  if (str.length > 260) return true;
  if (/^(data:image|iVBOR|\/9j\/)/i.test(str)) return true;
  if (/^\d{10,}$/.test(str)) return true; // epoch timestamp
  return false;
}

function extractNotificationData(raw) {
  const n = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!n || typeof n !== 'object') {
    return { pkg: 'unknown', texts: [], rawPreview: String(raw).slice(0, 120) };
  }

  // 1. Standard package name lookup, or fallback scan if keys were obfuscated
  let pkg = n.app || n.packageName || '';
  if (!pkg) {
    for (const v of Object.values(n)) {
      if (typeof v === 'string' && /^[a-z][a-z0-9_]*(\.[a-z0-9_]+){2,}$/i.test(v)) {
        pkg = v;
        break;
      }
    }
  }
  pkg = pkg || 'unknown';

  // 2. Standard notification text fields
  const parts = [
    n.title,
    n.titleBig,
    n.text,
    n.bigText,
    n.subText,
    n.summaryText,
    n.infoText,
    n.extraInfoText,
  ];

  if (Array.isArray(n.groupedMessages)) {
    for (const g of n.groupedMessages) {
      parts.push(g?.title, g?.text);
    }
  }

  let texts = [...new Set(parts.map((s) => (typeof s === 'string' ? s.trim() : '')).filter(Boolean))];

  // 3. Fallback: if standard keys were empty/obfuscated, pull readable strings from any field
  if (texts.length === 0) {
    const fallback = [];
    for (const v of Object.values(n)) {
      if (typeof v === 'string') {
        const s = v.trim();
        if (s && s !== pkg && !isBase64OrNoise(s)) fallback.push(s);
      } else if (Array.isArray(v)) {
        for (const item of v) {
          if (typeof item === 'string' && !isBase64OrNoise(item.trim())) {
            fallback.push(item.trim());
          } else if (item && typeof item === 'object') {
            for (const sub of Object.values(item)) {
              if (typeof sub === 'string' && !isBase64OrNoise(sub.trim())) {
                fallback.push(sub.trim());
              }
            }
          }
        }
      }
    }
    texts = [...new Set(fallback.filter(Boolean))];
  }

  // Compact debug preview without huge base64 icon strings
  const cleanPreviewObj = {};
  for (const [k, v] of Object.entries(n)) {
    cleanPreviewObj[k] = typeof v === 'string' && v.length > 60 ? `${v.slice(0, 40)}...` : v;
  }

  return { pkg, texts, rawPreview: JSON.stringify(cleanPreviewObj).slice(0, 140) };
}

export async function handleNotification(data) {
  const raw = data?.notification ?? data;
  if (!raw) return;

  try {
    const { pkg, texts, rawPreview } = extractNotificationData(raw);
    const shortPkg = pkg === 'unknown' ? 'unknown' : pkg.split('.').pop();
    const textBody = texts.length > 0 ? texts.join(' | ') : `RAW: ${rawPreview}`;

    emitLog(`[${shortPkg}] ${textBody}`);

    // Only skip if Maps-only is ON and we KNOW this came from a different app
    if (mapsOnlyMode && pkg !== 'unknown' && pkg !== MAPS_PKG) return;

    const payload =
      texts.length > 0
        ? mapsOnlyMode
          ? texts.join(' | ')
          : `[${shortPkg}] ${texts.join(' | ')}`
        : `[${shortPkg}] ${rawPreview}`;

    await sendNavText(payload);
  } catch (e) {
    emitLog(`[ERR] ${e.message}`);
  }
}