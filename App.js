import React, { useEffect, useState } from 'react';
import {
  AppState,
  PermissionsAndroid,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import RNAndroidNotificationListener from 'react-native-android-notification-listener';
import {
  connectToNavigo,
  disconnectNavigo,
  sendNavText,
  setMapsOnlyMode,
  setUiListeners,
} from './bleNav';

export default function App() {
  const [status, setStatus] = useState('Disconnected');
  const [notifPerm, setNotifPerm] = useState('unknown');
  const [mapsOnly, setMapsOnly] = useState(true);
  const [logs, setLogs] = useState([]);

  async function refreshNotifPerm() {
    const res = await RNAndroidNotificationListener.getPermissionStatus();
    setNotifPerm(res);
  }

  useEffect(() => {
    setUiListeners(setStatus, (entry) => {
      const ts = new Date().toLocaleTimeString();
      setLogs((prev) => [`${ts} ${entry}`, ...prev].slice(0, 30));
    });
    refreshNotifPerm();

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshNotifPerm();
    });
    return () => {
      sub.remove();
      setUiListeners(null, null);
    };
  }, []);

  function toggleMapsOnly(val) {
    setMapsOnly(val);
    setMapsOnlyMode(val);
  }

  async function requestBlePermissions() {
    if (Platform.OS !== 'android') return;
    const perms =
      Platform.Version >= 31
        ? [
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          ]
        : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];

    const res = await PermissionsAndroid.requestMultiple(perms);
    const ok = Object.values(res).every((v) => v === PermissionsAndroid.RESULTS.GRANTED);
    setStatus(ok ? 'BLE permissions granted' : 'BLE permissions denied');
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Navigo</Text>

      <View style={styles.card}>
        <Text style={styles.label}>BLE Status</Text>
        <Text style={styles.value}>{status}</Text>

        <Text style={styles.label}>Notification Access</Text>
        <Text style={styles.value}>{notifPerm}</Text>

        <View style={styles.row}>
          <Text style={styles.switchLabel}>
            {mapsOnly ? 'Filter: Google Maps Only' : 'Filter: ALL Apps (Debug)'}
          </Text>
          <Switch value={mapsOnly} onValueChange={toggleMapsOnly} />
        </View>
      </View>

      <TouchableOpacity style={styles.btn} onPress={requestBlePermissions}>
        <Text style={styles.btnText}>1. Grant BLE Permissions</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.btn}
        onPress={() => RNAndroidNotificationListener.requestPermission()}
      >
        <Text style={styles.btnText}>2. Enable Notification Access</Text>
      </TouchableOpacity>

      <View style={styles.btnRow}>
        <TouchableOpacity style={[styles.btnPrimary, { flex: 1 }]} onPress={connectToNavigo}>
          <Text style={styles.btnText}>3. Connect ESP32</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btnDanger} onPress={disconnectNavigo}>
          <Text style={styles.btnText}>Stop</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.btnTest}
        onPress={() => sendNavText('200 m | Turn right onto MG Road', true)}
      >
        <Text style={styles.btnText}>4. Send Test Packet</Text>
      </TouchableOpacity>

      <Text style={styles.logHeader}>Live Sent Feed</Text>
      <ScrollView style={styles.logBox}>
        {logs.length === 0 ? (
          <Text style={styles.logEmpty}>Waiting for notifications...</Text>
        ) : (
          logs.map((line, i) => (
            <Text key={i} style={styles.logLine}>
              {line}
            </Text>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111', padding: 16 },
  title: { color: '#fff', fontSize: 24, fontWeight: '700', marginBottom: 10, textAlign: 'center' },
  card: { backgroundColor: '#1e1e1e', padding: 14, borderRadius: 12, marginBottom: 12 },
  label: { color: '#888', fontSize: 12, marginTop: 4 },
  value: { color: '#4ade80', fontSize: 14, fontWeight: '600' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  switchLabel: { color: '#fff', fontSize: 14 },
  btn: { backgroundColor: '#2a2a2a', padding: 12, borderRadius: 10, marginBottom: 8 },
  btnRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  btnPrimary: { backgroundColor: '#2563eb', padding: 12, borderRadius: 10 },
  btnDanger: { backgroundColor: '#b91c1c', padding: 12, borderRadius: 10, paddingHorizontal: 18 },
  btnTest: { backgroundColor: '#16a34a', padding: 12, borderRadius: 10, marginBottom: 10 },
  btnText: { color: '#fff', textAlign: 'center', fontWeight: '600', fontSize: 14 },
  logHeader: { color: '#aaa', fontSize: 12, marginBottom: 4 },
  logBox: { flex: 1, backgroundColor: '#181818', borderRadius: 10, padding: 10 },
  logEmpty: { color: '#666', fontSize: 13 },
  logLine: { color: '#e5e7eb', fontSize: 12, marginBottom: 6, fontFamily: 'monospace' },
});