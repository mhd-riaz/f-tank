import { bytesToString } from './base64';

/**
 * Decoder for the BLE wifi-scan-results characteristic (E2, AD-6).
 *
 * MUST match the wire format produced by
 * `embedded/src/provisioning/ScanResultsCodec.h::encodeScanResults`:
 *   [count:1] { [ssidLen:1][ssid bytes, no null terminator] } * count
 *
 * Bounds-checked against the buffer length so a malformed/truncated payload
 * can never read out of range — it just yields fewer entries.
 */

export const MAX_SCAN_RESULTS = 8;
export const MAX_SSID_LEN = 32;

export function decodeScanResults(bytes: Uint8Array): string[] {
  if (bytes.length < 1) {
    return [];
  }
  const count = Math.min(bytes[0], MAX_SCAN_RESULTS);
  const ssids: string[] = [];
  let pos = 1;
  for (let i = 0; i < count; i++) {
    if (pos + 1 > bytes.length) {
      break;
    }
    const len = bytes[pos++];
    if (len > MAX_SSID_LEN || pos + len > bytes.length) {
      break; // malformed; stop rather than read out of bounds
    }
    ssids.push(bytesToString(bytes.slice(pos, pos + len)));
    pos += len;
  }
  return ssids;
}
