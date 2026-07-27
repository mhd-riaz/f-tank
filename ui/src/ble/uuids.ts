/**
 * BLE provisioning GATT identifiers.
 *
 * MUST match `embedded/src/provisioning/BleProvisioner.cpp` exactly (the
 * `kSvcUuid`..`kScanResultsUuid` constants) — this is the wire contract
 * between the app and the firmware's provisioning service.
 */

export const PROVISIONING_SERVICE_UUID = '6e6b0001-b5a3-f393-e0a9-e50e24dcca9e';
export const SSID_CHARACTERISTIC_UUID = '6e6b0002-b5a3-f393-e0a9-e50e24dcca9e';
export const PASSWORD_CHARACTERISTIC_UUID = '6e6b0003-b5a3-f393-e0a9-e50e24dcca9e';
export const TZ_CHARACTERISTIC_UUID = '6e6b0004-b5a3-f393-e0a9-e50e24dcca9e';
export const APPLY_CHARACTERISTIC_UUID = '6e6b0005-b5a3-f393-e0a9-e50e24dcca9e';
export const STATUS_CHARACTERISTIC_UUID = '6e6b0006-b5a3-f393-e0a9-e50e24dcca9e';
export const TOKEN_CHARACTERISTIC_UUID = '6e6b0007-b5a3-f393-e0a9-e50e24dcca9e';
export const SCAN_TRIGGER_CHARACTERISTIC_UUID = '6e6b0008-b5a3-f393-e0a9-e50e24dcca9e';
export const SCAN_RESULTS_CHARACTERISTIC_UUID = '6e6b0009-b5a3-f393-e0a9-e50e24dcca9e';

/** Mirrors `provisioning::ProvStatus` in `BleProvisioner.h`. */
export enum ProvisioningStatus {
  Idle = 0,
  Advertising = 1,
  Connected = 2,
  Applied = 3,
  Error = 4,
}
