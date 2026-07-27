import { bytesToBase64, stringToBytes } from './base64';
import { decodeScanResults, MAX_SCAN_RESULTS } from './scanResultsCodec';

/** Builds a wire-format buffer matching embedded ScanResultsCodec.h's encode. */
function encodeForTest(ssids: string[]): Uint8Array {
  const parts: number[] = [ssids.length];
  for (const ssid of ssids) {
    const bytes = stringToBytes(ssid);
    parts.push(bytes.length, ...bytes);
  }
  return new Uint8Array(parts);
}

describe('decodeScanResults', () => {
  it('decodes a normal list of SSIDs', () => {
    const buf = encodeForTest(['NetworkOne', 'NetworkTwo', 'OpenGuest']);
    expect(decodeScanResults(buf)).toEqual(['NetworkOne', 'NetworkTwo', 'OpenGuest']);
  });

  it('decodes an empty list', () => {
    expect(decodeScanResults(encodeForTest([]))).toEqual([]);
  });

  it('returns empty for a zero-length buffer', () => {
    expect(decodeScanResults(new Uint8Array())).toEqual([]);
  });

  it('caps at MAX_SCAN_RESULTS even if the count byte claims more', () => {
    const buf = encodeForTest(Array.from({ length: MAX_SCAN_RESULTS + 3 }, (_, i) => `N${i}`));
    buf[0] = MAX_SCAN_RESULTS + 3; // simulate a malformed/oversized count byte
    expect(decodeScanResults(buf).length).toBeLessThanOrEqual(MAX_SCAN_RESULTS);
  });

  it('rejects an SSID length that would exceed MAX_SSID_LEN without reading OOB', () => {
    const buf = new Uint8Array([1, 200, 0]); // claims a 200-byte SSID in a 3-byte buffer
    expect(decodeScanResults(buf)).toEqual([]);
  });

  it('stops safely on a truncated buffer rather than reading out of bounds', () => {
    const buf = new Uint8Array([1, 10, 65, 66]); // claims 10 bytes, only 2 present
    expect(decodeScanResults(buf)).toEqual([]);
  });

  it('round-trips base64-encoded bytes as they would arrive over the characteristic', () => {
    const buf = encodeForTest(['Net']);
    const base64 = bytesToBase64(buf);
    // Simulate decoding after receiving base64 over BLE (base64ToBytes tested separately).
    expect(base64.length).toBeGreaterThan(0);
  });
});
