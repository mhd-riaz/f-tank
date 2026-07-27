/**
 * Minimal, dependency-free base64 codec for BLE characteristic payloads.
 *
 * `react-native-ble-plx` exchanges characteristic values as base64 strings.
 * We avoid pulling in a `buffer`/`atob` polyfill dependency just for this —
 * the payloads here are always small (a few hundred bytes at most).
 */

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : undefined;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : undefined;

    const triple = (b0 << 16) | ((b1 ?? 0) << 8) | (b2 ?? 0);
    result += CHARS[(triple >> 18) & 0x3f];
    result += CHARS[(triple >> 12) & 0x3f];
    result += b1 === undefined ? '=' : CHARS[(triple >> 6) & 0x3f];
    result += b2 === undefined ? '=' : CHARS[triple & 0x3f];
  }
  return result;
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/=+$/, '');
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    const value = CHARS.indexOf(char);
    if (value === -1) {
      continue; // skip whitespace/invalid chars defensively
    }
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

/** ASCII-only: the provisioning characteristics never carry non-ASCII text. */
export function stringToBytes(s: string): Uint8Array {
  return new Uint8Array([...s].map((c) => c.charCodeAt(0) & 0xff));
}

export function bytesToString(bytes: Uint8Array): string {
  return String.fromCharCode(...bytes);
}
