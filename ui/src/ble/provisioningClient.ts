import { base64ToBytes, bytesToBase64, bytesToString, stringToBytes } from './base64';
import { decodeScanResults } from './scanResultsCodec';
import { createSettleOnce } from './settleOnce';
import {
  APPLY_CHARACTERISTIC_UUID,
  PASSWORD_CHARACTERISTIC_UUID,
  PROVISIONING_SERVICE_UUID,
  ProvisioningStatus,
  SCAN_RESULTS_CHARACTERISTIC_UUID,
  SCAN_TRIGGER_CHARACTERISTIC_UUID,
  SSID_CHARACTERISTIC_UUID,
  STATUS_CHARACTERISTIC_UUID,
  TOKEN_CHARACTERISTIC_UUID,
  TZ_CHARACTERISTIC_UUID,
} from './uuids';

/**
 * BLE onboarding client (I2, E2) for the firmware's provisioning GATT service.
 *
 * Depends only on this narrow slice of `react-native-ble-plx`'s `BleManager`
 * API (`BleManagerLike`) so tests can supply a fake implementation — same DI
 * seam as `DeviceClient`'s injectable `fetchImpl`.
 */

export interface ScannedDeviceLike {
  id: string;
  name: string | null;
}

export interface CharacteristicLike {
  value: string | null;
}

export interface SubscriptionLike {
  remove(): void;
}

export interface BleManagerLike {
  state(): Promise<string>;
  startDeviceScan(
    uuids: string[] | null,
    options: unknown,
    listener: (error: Error | null, device: ScannedDeviceLike | null) => void,
  ): void;
  stopDeviceScan(): void;
  connectToDevice(deviceId: string): Promise<unknown>;
  discoverAllServicesAndCharacteristicsForDevice(deviceId: string): Promise<unknown>;
  cancelDeviceConnection(deviceId: string): Promise<unknown>;
  writeCharacteristicWithResponseForDevice(
    deviceId: string,
    serviceUUID: string,
    characteristicUUID: string,
    base64Value: string,
  ): Promise<unknown>;
  readCharacteristicForDevice(
    deviceId: string,
    serviceUUID: string,
    characteristicUUID: string,
  ): Promise<CharacteristicLike>;
  monitorCharacteristicForDevice(
    deviceId: string,
    serviceUUID: string,
    characteristicUUID: string,
    listener: (error: Error | null, characteristic: CharacteristicLike | null) => void,
  ): SubscriptionLike;
}

export type ApplyResult = { ok: true; token: string } | { ok: false; error: string };

const WIFI_SCAN_TIMEOUT_MS = 8000;

export class BleProvisioningClient {
  private deviceId: string | null = null;

  constructor(private readonly manager: BleManagerLike) {}

  /** True once the platform's Bluetooth adapter is powered on and usable. */
  async isAvailable(): Promise<boolean> {
    try {
      return (await this.manager.state()) === 'PoweredOn';
    } catch {
      return false;
    }
  }

  /** Scan for nearby f-tank controllers advertising the provisioning service. */
  scanForDevices(onDevice: (device: ScannedDeviceLike) => void, onError: (error: Error) => void): void {
    this.manager.startDeviceScan([PROVISIONING_SERVICE_UUID], null, (error, device) => {
      if (error) {
        onError(error);
        return;
      }
      if (device) {
        onDevice(device);
      }
    });
  }

  stopScan(): void {
    this.manager.stopDeviceScan();
  }

  async connect(deviceId: string): Promise<void> {
    await this.manager.connectToDevice(deviceId);
    await this.manager.discoverAllServicesAndCharacteristicsForDevice(deviceId);
    this.deviceId = deviceId;
  }

  async disconnect(): Promise<void> {
    if (this.deviceId) {
      await this.manager.cancelDeviceConnection(this.deviceId);
      this.deviceId = null;
    }
  }

  /** Ask the device to scan WiFi networks and return the discovered SSIDs (E2). */
  async scanWifiNetworks(timeoutMs: number = WIFI_SCAN_TIMEOUT_MS): Promise<string[]> {
    const deviceId = this.requireDevice();
    const settle = createSettleOnce<string[]>();

    const subscription = this.manager.monitorCharacteristicForDevice(
      deviceId,
      PROVISIONING_SERVICE_UUID,
      SCAN_RESULTS_CHARACTERISTIC_UUID,
      (error, characteristic) => {
        if (error) {
          settle.reject(error);
          return;
        }
        if (characteristic?.value) {
          settle.resolve(decodeScanResults(base64ToBytes(characteristic.value)));
        }
      },
    );

    const timer = setTimeout(() => settle.reject(new Error('WiFi scan timed out')), timeoutMs);

    try {
      await this.manager.writeCharacteristicWithResponseForDevice(
        deviceId,
        PROVISIONING_SERVICE_UUID,
        SCAN_TRIGGER_CHARACTERISTIC_UUID,
        bytesToBase64(new Uint8Array([1])),
      );
    } catch (err) {
      settle.reject(err as Error);
    }

    return settle.promise.finally(() => {
      clearTimeout(timer);
      subscription.remove();
    });
  }

  /** Write SSID/password/timezone, apply, and return the issued device token. */
  async applyCredentials(input: { ssid: string; password: string; tz: string }): Promise<ApplyResult> {
    const deviceId = this.requireDevice();
    const settle = createSettleOnce<ApplyResult>();

    const subscription = this.manager.monitorCharacteristicForDevice(
      deviceId,
      PROVISIONING_SERVICE_UUID,
      STATUS_CHARACTERISTIC_UUID,
      (error, characteristic) => {
        if (error) {
          settle.reject(error);
          return;
        }
        const status = characteristic?.value ? base64ToBytes(characteristic.value)[0] : undefined;
        if (status === ProvisioningStatus.Applied) {
          this.readToken().then(
            (token) => settle.resolve({ ok: true, token }),
            (err: Error) => settle.resolve({ ok: false, error: err.message }),
          );
        } else if (status === ProvisioningStatus.Error) {
          settle.resolve({ ok: false, error: 'The device rejected the credentials.' });
        }
      },
    );

    try {
      await this.writeText(SSID_CHARACTERISTIC_UUID, input.ssid);
      await this.writeText(PASSWORD_CHARACTERISTIC_UUID, input.password);
      await this.writeText(TZ_CHARACTERISTIC_UUID, input.tz);
      await this.manager.writeCharacteristicWithResponseForDevice(
        deviceId,
        PROVISIONING_SERVICE_UUID,
        APPLY_CHARACTERISTIC_UUID,
        bytesToBase64(new Uint8Array([1])),
      );
    } catch (err) {
      settle.reject(err as Error);
    }

    return settle.promise.finally(() => subscription.remove());
  }

  private async readToken(): Promise<string> {
    const deviceId = this.requireDevice();
    const characteristic = await this.manager.readCharacteristicForDevice(
      deviceId,
      PROVISIONING_SERVICE_UUID,
      TOKEN_CHARACTERISTIC_UUID,
    );
    if (!characteristic.value) {
      throw new Error('No token received from the device.');
    }
    return bytesToString(base64ToBytes(characteristic.value));
  }

  private async writeText(characteristicUUID: string, text: string): Promise<void> {
    const deviceId = this.requireDevice();
    await this.manager.writeCharacteristicWithResponseForDevice(
      deviceId,
      PROVISIONING_SERVICE_UUID,
      characteristicUUID,
      bytesToBase64(stringToBytes(text)),
    );
  }

  private requireDevice(): string {
    if (!this.deviceId) {
      throw new Error('Not connected to a device.');
    }
    return this.deviceId;
  }
}
