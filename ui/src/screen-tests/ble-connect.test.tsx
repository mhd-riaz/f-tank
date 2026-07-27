import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import BleConnectScreen from '@/app/ble-connect';
import { bytesToBase64, stringToBytes } from '@/ble/base64';
import { APPLY_CHARACTERISTIC_UUID, ProvisioningStatus, STATUS_CHARACTERISTIC_UUID, TOKEN_CHARACTERISTIC_UUID } from '@/ble/uuids';
import type { FakeBleManager as FakeBleManagerType } from '@/test-utils/fakeBle';

/**
 * Render + behavior test for BLE onboarding (I2). `createBleManager` is mocked
 * so the real `react-native-ble-plx` native module (unavailable under Jest)
 * is never touched — the fake manager gives deterministic control over
 * scan/connect/notify events, the same seam `FakeWebSocket` gives the live
 * status hook.
 */
let mockFakeManager: FakeBleManagerType | undefined;
let mockThrowOnCreate = false;

jest.mock('@/ble/createBleManager', () => ({
  createBleManager: () => {
    if (mockThrowOnCreate) {
      throw new Error('BLE native module not available');
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { FakeBleManager } = require('@/test-utils/fakeBle');
    mockFakeManager = new FakeBleManager();
    return mockFakeManager;
  },
}));

function ConnectParamsMarker() {
  const params = useLocalSearchParams<{ host?: string; token?: string }>();
  return <Text testID="connect-route">{`${params.host ?? ''}|${params.token ?? ''}`}</Text>;
}

describe('BleConnectScreen', () => {
  beforeEach(() => {
    mockFakeManager = undefined;
    mockThrowOnCreate = false;
  });

  it('falls back to manual connect when the native BLE module is unavailable', async () => {
    mockThrowOnCreate = true;
    renderRouter({ index: BleConnectScreen, connect: ConnectParamsMarker });

    await waitFor(() => {
      expect(screen.getByTestId('manual-connect-fallback')).toBeTruthy();
    });
    fireEvent.press(screen.getByTestId('manual-connect-fallback'));
    await waitFor(() => {
      expect(screen.getByTestId('connect-route')).toBeTruthy();
    });
  });

  it('scans, connects, applies credentials, and hands the token off to /connect', async () => {
    renderRouter({ index: BleConnectScreen, connect: ConnectParamsMarker });

    await waitFor(() => {
      expect(mockFakeManager).toBeDefined();
    });
    act(() => {
      mockFakeManager!.emitScannedDevice({ id: 'dev-1', name: 'f-tank-setup' });
    });

    await waitFor(() => {
      expect(screen.getByTestId('ble-device-dev-1')).toBeTruthy();
    });
    fireEvent.press(screen.getByTestId('ble-device-dev-1'));

    await waitFor(() => {
      expect(screen.getByTestId('ssid-input')).toBeTruthy();
    });
    fireEvent.changeText(screen.getByTestId('ssid-input'), 'MyNetwork');
    fireEvent.changeText(screen.getByTestId('password-input'), 'secretpass');

    fireEvent.press(screen.getByTestId('apply-button'));
    await waitFor(() => {
      expect(mockFakeManager!.writes.map((w) => w.characteristicUUID)).toContain(APPLY_CHARACTERISTIC_UUID);
    });

    mockFakeManager!.readResults.set(TOKEN_CHARACTERISTIC_UUID, bytesToBase64(stringToBytes('tok-xyz')));
    mockFakeManager!.emitCharacteristic(
      STATUS_CHARACTERISTIC_UUID,
      bytesToBase64(new Uint8Array([ProvisioningStatus.Applied])),
    );

    await waitFor(() => {
      expect(screen.getByTestId('connect-route').props.children).toBe('ftank.local|tok-xyz');
    });
  });

  it('shows the device error and lets the user fall back to manual connect', async () => {
    renderRouter({ index: BleConnectScreen, connect: ConnectParamsMarker });

    await waitFor(() => {
      expect(mockFakeManager).toBeDefined();
    });
    act(() => {
      mockFakeManager!.emitScannedDevice({ id: 'dev-1', name: 'f-tank-setup' });
    });
    await waitFor(() => {
      expect(screen.getByTestId('ble-device-dev-1')).toBeTruthy();
    });
    fireEvent.press(screen.getByTestId('ble-device-dev-1'));
    await waitFor(() => {
      expect(screen.getByTestId('ssid-input')).toBeTruthy();
    });

    fireEvent.changeText(screen.getByTestId('ssid-input'), 'MyNetwork');
    fireEvent.press(screen.getByTestId('apply-button'));
    await waitFor(() => {
      expect(mockFakeManager!.writes.map((w) => w.characteristicUUID)).toContain(APPLY_CHARACTERISTIC_UUID);
    });
    mockFakeManager!.emitCharacteristic(
      STATUS_CHARACTERISTIC_UUID,
      bytesToBase64(new Uint8Array([ProvisioningStatus.Error])),
    );

    await waitFor(() => {
      expect(screen.getByText(/rejected the credentials/i)).toBeTruthy();
    });
    expect(screen.getByTestId('apply-button')).toBeTruthy(); // stays on the form to retry
  });
});
