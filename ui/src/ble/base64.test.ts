import { base64ToBytes, bytesToBase64, bytesToString, stringToBytes } from './base64';

describe('base64', () => {
  it('round-trips arbitrary byte sequences', () => {
    const original = new Uint8Array([0, 1, 2, 254, 255, 128, 64, 32, 16, 8]);
    expect(base64ToBytes(bytesToBase64(original))).toEqual(original);
  });

  it('matches a known base64 vector', () => {
    // "Man" -> "TWFu" is the textbook base64 example.
    expect(bytesToBase64(stringToBytes('Man'))).toBe('TWFu');
    expect(bytesToString(base64ToBytes('TWFu'))).toBe('Man');
  });

  it('pads correctly for inputs not a multiple of 3 bytes', () => {
    expect(bytesToBase64(stringToBytes('M'))).toBe('TQ==');
    expect(bytesToBase64(stringToBytes('Ma'))).toBe('TWE=');
  });

  it('round-trips an empty buffer', () => {
    expect(bytesToBase64(new Uint8Array())).toBe('');
    expect(base64ToBytes('')).toEqual(new Uint8Array());
  });

  it('round-trips ASCII strings through stringToBytes/bytesToString', () => {
    const text = 'MyNetwork-123';
    expect(bytesToString(stringToBytes(text))).toBe(text);
  });
});
