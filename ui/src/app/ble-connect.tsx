import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { createBleManager } from '@/ble/createBleManager';
import { BleProvisioningClient, type ScannedDeviceLike } from '@/ble/provisioningClient';
import { AppButton } from '@/components/AppButton';
import { AppCard } from '@/components/AppCard';
import { AppTextField } from '@/components/AppTextField';
import { Screen } from '@/components/Screen';

/**
 * BLE onboarding (I2, AD-6): scan for a nearby f-tank controller advertising
 * the provisioning GATT service, connect, optionally pick a WiFi network from
 * the device's own scan (E2), then apply credentials + timezone.
 *
 * On success the device issues a bearer token but not an IP — the app hands
 * the token off to the manual connect screen (I1) pre-filled with
 * `ftank.local` (the firmware advertises mDNS, E1), which the user confirms
 * with a normal Connect tap. Any failure to use BLE at all (no native module,
 * adapter off, scan/connect error) falls back to the same manual screen.
 */

type Step =
  | 'checking'
  | 'unavailable'
  | 'scanning'
  | 'connecting'
  | 'form'
  | 'scanning-wifi'
  | 'applying'
  | 'error';

export default function BleConnectScreen() {
  const router = useRouter();
  const clientRef = useRef<BleProvisioningClient | null>(null);

  const [step, setStep] = useState<Step>('checking');
  const [devices, setDevices] = useState<ScannedDeviceLike[]>([]);
  const [message, setMessage] = useState<string | undefined>();
  const [ssid, setSsid] = useState('');
  const [password, setPassword] = useState('');
  const [tz, setTz] = useState('UTC0');
  const [wifiNetworks, setWifiNetworks] = useState<string[]>([]);

  useEffect(() => {
    let client: BleProvisioningClient;
    try {
      client = new BleProvisioningClient(createBleManager());
    } catch {
      setStep('unavailable');
      setMessage('Bluetooth pairing isn’t available in this build. Use manual connect instead.');
      return;
    }
    clientRef.current = client;
    let cancelled = false;

    void (async () => {
      const available = await client.isAvailable();
      if (cancelled) {
        return;
      }
      if (!available) {
        setStep('unavailable');
        setMessage('Turn on Bluetooth to pair with your controller, or use manual connect.');
        return;
      }
      setStep('scanning');
      client.scanForDevices(
        (device) => {
          setDevices((prev) => (prev.some((d) => d.id === device.id) ? prev : [...prev, device]));
        },
        () => {
          if (!cancelled) {
            setStep('error');
            setMessage('Bluetooth scan failed. Try again or use manual connect.');
          }
        },
      );
    })();

    return () => {
      cancelled = true;
      client.stopScan();
      void client.disconnect();
    };
  }, []);

  const useManualConnect = () => router.replace('/connect');

  const onSelectDevice = async (device: ScannedDeviceLike) => {
    const client = clientRef.current;
    if (!client) {
      return;
    }
    client.stopScan();
    setStep('connecting');
    setMessage(undefined);
    try {
      await client.connect(device.id);
      setStep('form');
    } catch {
      setStep('error');
      setMessage('Could not connect to that device. Try again.');
    }
  };

  const onScanWifi = async () => {
    const client = clientRef.current;
    if (!client) {
      return;
    }
    setStep('scanning-wifi');
    setMessage(undefined);
    try {
      const ssids = await client.scanWifiNetworks();
      setWifiNetworks(ssids);
      setMessage(ssids.length === 0 ? 'No networks found nearby — enter the SSID manually.' : undefined);
    } catch {
      setMessage('WiFi scan failed — enter the SSID manually.');
    } finally {
      setStep('form');
    }
  };

  const onApply = async () => {
    const client = clientRef.current;
    if (!client) {
      return;
    }
    if (ssid.trim().length === 0) {
      setMessage('Enter the WiFi network name.');
      return;
    }
    setStep('applying');
    setMessage(undefined);
    const result = await client.applyCredentials({ ssid: ssid.trim(), password, tz: tz.trim() || 'UTC0' });
    if (result.ok) {
      router.replace({ pathname: '/connect', params: { token: result.token, host: 'ftank.local' } });
    } else {
      setStep('form');
      setMessage(result.error);
    }
  };

  return (
    <Screen>
      <Text style={styles.title}>Pair over Bluetooth</Text>

      {(step === 'checking' || step === 'connecting' || step === 'scanning-wifi' || step === 'applying') && (
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.subtitle}>
            {step === 'checking' && 'Checking Bluetooth…'}
            {step === 'connecting' && 'Connecting…'}
            {step === 'scanning-wifi' && 'Scanning for WiFi networks…'}
            {step === 'applying' && 'Applying settings…'}
          </Text>
        </View>
      )}

      {step === 'scanning' && (
        <AppCard title="Nearby controllers">
          {devices.length === 0 ? (
            <Text style={styles.subtitle}>Searching…</Text>
          ) : (
            devices.map((device) => (
              <Pressable
                key={device.id}
                onPress={() => onSelectDevice(device)}
                style={styles.deviceRow}
                testID={`ble-device-${device.id}`}
              >
                <Text style={styles.deviceLabel}>{device.name ?? device.id}</Text>
              </Pressable>
            ))
          )}
        </AppCard>
      )}

      {step === 'form' && (
        <AppCard>
          <AppButton label="Scan for WiFi networks" variant="outline" onPress={onScanWifi} testID="scan-wifi-button" />
          {wifiNetworks.length > 0 && (
            <View style={styles.networkList}>
              {wifiNetworks.map((n) => (
                <Pressable key={n} onPress={() => setSsid(n)} style={styles.networkChip}>
                  <Text style={styles.networkChipLabel}>{n}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <AppTextField label="WiFi network name (SSID)" value={ssid} onChangeText={setSsid} testID="ssid-input" />
          <AppTextField
            label="WiFi password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            testID="password-input"
          />
          <AppTextField label="Timezone (POSIX TZ)" value={tz} onChangeText={setTz} testID="tz-input" />
        </AppCard>
      )}

      {message ? (
        <View style={styles.messageBox}>
          <Text style={styles.message}>{message}</Text>
        </View>
      ) : null}

      {step === 'form' && <AppButton label="Apply" onPress={onApply} testID="apply-button" />}
      {(step === 'unavailable' || step === 'error') && (
        <AppButton label="Use manual connect" onPress={useManualConnect} testID="manual-connect-fallback" />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create((theme) => ({
  title: {
    fontSize: theme.fontSize.xl,
    fontWeight: '700',
    color: theme.colors.text,
  },
  subtitle: {
    fontSize: theme.fontSize.md,
    color: theme.colors.textMuted,
  },
  center: {
    alignItems: 'center',
    gap: theme.space.sm,
    paddingVertical: theme.space.lg,
  },
  deviceRow: {
    paddingVertical: theme.space.sm,
  },
  deviceLabel: {
    fontSize: theme.fontSize.md,
    color: theme.colors.text,
  },
  networkList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.space.xs,
  },
  networkChip: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.space.sm,
    paddingVertical: theme.space.xs,
  },
  networkChipLabel: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.text,
  },
  messageBox: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.danger,
    padding: theme.space.md,
  },
  message: {
    color: theme.colors.danger,
    fontSize: theme.fontSize.md,
  },
}));
