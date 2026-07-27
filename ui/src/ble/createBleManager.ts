import { BleManager } from 'react-native-ble-plx';

import type { BleManagerLike } from './provisioningClient';

/**
 * Lazily constructs the real `react-native-ble-plx` BleManager.
 *
 * Isolated in its own function (never instantiated at module-eval time) so a
 * build without the native module linked (Expo Go, web, or a managed build
 * without the custom dev client) fails only when BLE onboarding is actually
 * entered — callers must try/catch this and fall back to manual connect (I1).
 */
export function createBleManager(): BleManagerLike {
  return new BleManager() as unknown as BleManagerLike;
}
