import type {
  BleManagerLike,
  CharacteristicLike,
  ScannedDeviceLike,
  SubscriptionLike,
} from '@/ble/provisioningClient';

/**
 * Controllable `BleManagerLike` stand-in for tests, mirroring the pattern of
 * `FakeWebSocket` — `react-native-ble-plx`'s real `BleManager` needs native
 * modules that don't exist under Jest, so tests drive this instead.
 */
export class FakeBleManager implements BleManagerLike {
  bleState: string = 'PoweredOn';
  connectedDeviceIds = new Set<string>();
  writes: { characteristicUUID: string; base64Value: string }[] = [];
  writeErrors = new Map<string, Error>();
  readResults = new Map<string, string | null>();

  private scanListener: ((error: Error | null, device: ScannedDeviceLike | null) => void) | null = null;
  private monitors = new Map<
    string,
    (error: Error | null, characteristic: CharacteristicLike | null) => void
  >();

  async state(): Promise<string> {
    return this.bleState;
  }

  startDeviceScan(
    _uuids: string[] | null,
    _options: unknown,
    listener: (error: Error | null, device: ScannedDeviceLike | null) => void,
  ): void {
    this.scanListener = listener;
  }

  stopDeviceScan(): void {
    this.scanListener = null;
  }

  /** Test helper: simulate a scanned advertisement. */
  emitScannedDevice(device: ScannedDeviceLike): void {
    this.scanListener?.(null, device);
  }

  emitScanError(error: Error): void {
    this.scanListener?.(error, null);
  }

  async connectToDevice(deviceId: string): Promise<unknown> {
    this.connectedDeviceIds.add(deviceId);
    return { id: deviceId };
  }

  async discoverAllServicesAndCharacteristicsForDevice(deviceId: string): Promise<unknown> {
    return { id: deviceId };
  }

  async cancelDeviceConnection(deviceId: string): Promise<unknown> {
    this.connectedDeviceIds.delete(deviceId);
    return { id: deviceId };
  }

  async writeCharacteristicWithResponseForDevice(
    _deviceId: string,
    _serviceUUID: string,
    characteristicUUID: string,
    base64Value: string,
  ): Promise<unknown> {
    this.writes.push({ characteristicUUID, base64Value });
    const err = this.writeErrors.get(characteristicUUID);
    if (err) {
      throw err;
    }
    return { value: base64Value };
  }

  async readCharacteristicForDevice(
    _deviceId: string,
    _serviceUUID: string,
    characteristicUUID: string,
  ): Promise<CharacteristicLike> {
    return { value: this.readResults.get(characteristicUUID) ?? null };
  }

  monitorCharacteristicForDevice(
    _deviceId: string,
    _serviceUUID: string,
    characteristicUUID: string,
    listener: (error: Error | null, characteristic: CharacteristicLike | null) => void,
  ): SubscriptionLike {
    this.monitors.set(characteristicUUID, listener);
    return {
      remove: () => {
        this.monitors.delete(characteristicUUID);
      },
    };
  }

  /** Test helper: simulate a notification on `characteristicUUID`. */
  emitCharacteristic(characteristicUUID: string, base64Value: string | null): void {
    this.monitors.get(characteristicUUID)?.(null, { value: base64Value });
  }

  emitMonitorError(characteristicUUID: string, error: Error): void {
    this.monitors.get(characteristicUUID)?.(error, null);
  }
}
