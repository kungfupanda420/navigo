import React, { useEffect, useState } from 'react';
import {
  PermissionsAndroid,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import RNAndroidNotificationListener from 'react-native-android-notification-listener';
import { connectToNavigo, sendNavText, setUiListeners } from './bleNav';

export default function App() {
  const [status, setStatus] = useState('Disconnected');
  const [notifPerm, setNotifPerm] = useState('unknown');
  const [lastNav, setLastNav] = useState('No navigation updates yet');

  useEffect(() => {
    setUiListeners(setStatus, setLastNav);
    checkNotifPermission();
    return () => setUiListeners(null, null);
  }, []);

  async function checkNotifPermission() {
    const res = await RNAndroidNotificationListener.getPermissionStatus();
    setNotifPerm(res);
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
    const allGranted = Object.values(res).every(
      (v) => v === PermissionsAndroid.RESULTS.GRANTED
    );
    setStatus(allGranted ? 'BLE permissions granted' : 'BLE permissions denied');
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Navigo</Text>

      <View style={styles.card}>
        <Text style={styles.label}>BLE Status</Text>
        <Text style={styles.value}>{status}</Text>
        <Text style={styles.label}>Notification Access</Text>
        <Text style={styles.value}>{notifPerm}</Text>
        <Text style={styles.label}>Last Maps Instruction</Text>
        <Text style={styles.navText}>{lastNav}</Text>
      </View>

      <TouchableOpacity style={styles.btn} onPress={requestBlePermissions}>
        <Text style={styles.btnText}>1. Grant BLE Permissions</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.btn}
        onPress={() => {
          RNAndroidNotificationListener.requestPermission();
          setTimeout(checkNotifPermission, 2000);
        }}
      >
        <Text style={styles.btnText}>2. Enable Notification Access</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.btnPrimary} onPress={connectToNavigo}>
        <Text style={styles.btnText}>3. Connect to Navigo ESP32</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.btnTest}
        onPress={() => sendNavText('200 m | Turn right onto MG Road', true)}
      >
        <Text style={styles.btnText}>4. Send Test Packet</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111', padding: 20, justifyContent: 'center' },
  title: { color: '#fff', fontSize: 28, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
  card: { backgroundColor: '#1e1e1e', padding: 16, borderRadius: 12, marginBottom: 20 },
  label: { color: '#888', fontSize: 12, marginTop: 8 },
  value: { color: '#4ade80', fontSize: 15, fontWeight: '600' },
  navText: { color: '#fff', fontSize: 16, marginTop: 4 },
  btn: { backgroundColor: '#2a2a2a', padding: 14, borderRadius: 10, marginBottom: 10 },
  btnPrimary: { backgroundColor: '#2563eb', padding: 14, borderRadius: 10, marginBottom: 10 },
  btnTest: { backgroundColor: '#16a34a', padding: 14, borderRadius: 10 },
  btnText: { color: '#fff', textAlign: 'center', fontWeight: '600', fontSize: 15 },
});