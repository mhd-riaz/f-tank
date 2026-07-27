import { bytesToBase64, stringToBytes } from '@/ble/base64';
import { BleProvisioningClient } from '@/ble/provisioningClient';
import {
  APPLY_CHARACTERISTIC_UUID,
  PASSWORD_CHARACTERISTIC_UUID,
  ProvisioningStatus,
  SCAN_RESULTS_CHARACTERISTIC_UUID,
  SCAN_TRIGGER_CHARACTERISTIC_UUID,
  SSID_CHARACTERISTIC_UUID,
  STATUS_CHARACTERISTIC_UUID,
  TOKEN_CHARACTERISTIC_UUID,
  TZ_CHARACTERISTIC_UUID,
} from '@/ble/uuids';
import { FakeBleManager } from '@/test-utils/fakeBle';

function statusByte(status: ProvisioningStatus): string {
  return bytesToBase64(new Uint8Array([status]));
}

describe('BleProvisioningClient', () => {
  it('reports availability from the adapter state', async () => {
    const manager = new FakeBleManager();
    const client = new BleProvisioningClient(manager);
    expect(await client.isAvailable()).toBe(true);

    manager.bleState = 'PoweredOff';
    expect(await client.isAvailable()).toBe(false);
  });

  it('scans and reports discovered devices', () => {
    const manager = new FakeBleManager();
    const client = new BleProvisioningClient(manager);
    const found: string[] = [];
    client.scanForDevices(
      (d) => found.push(d.id),
      () => {},
    );
    manager.emitScannedDevice({ id: 'dev-1', name: 'f-tank-setup' });
    expect(found).toEqual(['dev-1']);
  });

  it('connects and discovers services', async () => {
    const manager = new FakeBleManager();
    const client = new BleProvisioningClient(manager);
    await client.connect('dev-1');
    expect(manager.connectedDeviceIds.has('dev-1')).toBe(true);
  });

  it('rejects operations before a device is connected', async () => {
    const manager = new FakeBleManager();
    const client = new BleProvisioningClient(manager);
    await expect(client.scanWifiNetworks()).rejects.toThrow('Not connected');
  });

  it('applies credentials and resolves the token on success', async () => {
    const manager = new FakeBleManager();
    const client = new BleProvisioningClient(manager);
    await client.connect('dev-1');

    manager.readResults.set(TOKEN_CHARACTERISTIC_UUID, bytesToBase64(stringToBytes('tok-123')));

    const resultPromise = client.applyCredentials({ ssid: 'Net', password: 'pw', tz: 'UTC0' });
    manager.emitCharacteristic(STATUS_CHARACTERISTIC_UUID, statusByte(ProvisioningStatus.Applied));

    await expect(resultPromise).resolves.toEqual({ ok: true, token: 'tok-123' });
    expect(manager.writes.map((w) => w.characteristicUUID)).toEqual([
      SSID_CHARACTERISTIC_UUID,
      PASSWORD_CHARACTERISTIC_UUID,
      TZ_CHARACTERISTIC_UUID,
      APPLY_CHARACTERISTIC_UUID,
    ]);
  });

  it('resolves an application-level error when the device rejects credentials', async () => {
    const manager = new FakeBleManager();
    const client = new BleProvisioningClient(manager);
    await client.connect('dev-1');

    const resultPromise = client.applyCredentials({ ssid: 'Net', password: 'pw', tz: 'UTC0' });
    manager.emitCharacteristic(STATUS_CHARACTERISTIC_UUID, statusByte(ProvisioningStatus.Error));

    await expect(resultPromise).resolves.toEqual({
      ok: false,
      error: 'The device rejected the credentials.',
    });
  });

  it('rejects if the write itself fails', async () => {
    const manager = new FakeBleManager();
    const client = new BleProvisioningClient(manager);
    await client.connect('dev-1');
    manager.writeErrors.set(SSID_CHARACTERISTIC_UUID, new Error('gatt write failed'));

    await expect(
      client.applyCredentials({ ssid: 'Net', password: 'pw', tz: 'UTC0' }),
    ).rejects.toThrow('gatt write failed');
  });

  it('scans WiFi networks and decodes the results', async () => {
    const manager = new FakeBleManager();
    const client = new BleProvisioningClient(manager);
    await client.connect('dev-1');

    const scanPromise = client.scanWifiNetworks();
    // Wire format: [count][len][bytes...] — one SSID "Home".
    const payload = new Uint8Array([1, 4, 72, 111, 109, 101]);
    manager.emitCharacteristic(SCAN_RESULTS_CHARACTERISTIC_UUID, bytesToBase64(payload));

    await expect(scanPromise).resolves.toEqual(['Home']);
    expect(manager.writes.map((w) => w.characteristicUUID)).toEqual([SCAN_TRIGGER_CHARACTERISTIC_UUID]);
  });

  it('times out the WiFi scan if no results arrive', async () => {
    jest.useFakeTimers();
    const manager = new FakeBleManager();
    const client = new BleProvisioningClient(manager);
    await client.connect('dev-1');

    const scanPromise = client.scanWifiNetworks(50);
    jest.advanceTimersByTime(51);

    await expect(scanPromise).rejects.toThrow('timed out');
    jest.useRealTimers();
  });

  it('disconnects and clears the active device', async () => {
    const manager = new FakeBleManager();
    const client = new BleProvisioningClient(manager);
    await client.connect('dev-1');
    await client.disconnect();
    expect(manager.connectedDeviceIds.has('dev-1')).toBe(false);
    await expect(client.scanWifiNetworks()).rejects.toThrow('Not connected');
  });
});
