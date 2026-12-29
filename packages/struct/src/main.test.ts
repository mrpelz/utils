import { describe, expect, test } from '@jest/globals';

import { Bitmap, Int8, IntBE, IntLE, UInt8, UIntBE, UIntLE } from './main.js';

describe('Bitmap', () => {
  test('starts with the lowest bit', () => {
    const value = new Bitmap().decode(Buffer.of(0b1000_0110));

    expect(value).toEqual([
      false,
      true,
      true,
      false,
      false,
      false,
      false,
      true,
    ]);
  });

  test('encodes what it has decoded', () => {
    const bitmap = new Bitmap();

    for (let byte = 0; byte < 256; byte += 1) {
      expect(bitmap.encode(bitmap.decode(Buffer.of(byte)))).toEqual(
        Buffer.of(byte),
      );
    }
  });
});

describe('integers', () => {
  test.each([
    ['UInt8', new UInt8(), 0, 255, 'ff'],
    ['UIntBE', new UIntBE(2), 0, 65_535, 'ffff'],
    ['UIntLE', new UIntLE(2), 0, 65_535, 'ffff'],
    ['Int8', new Int8(), -128, 127, '7f'],
    ['IntBE', new IntBE(2), -32_768, 32_767, '7fff'],
    ['IntLE', new IntLE(2), -32_768, 32_767, 'ff7f'],
  ])('%s takes its whole range, but no more', (_, member, min, max, hex) => {
    expect(member.encode(max).toString('hex')).toBe(hex);
    for (const value of [min, 1, max]) {
      expect(member.decode(member.encode(value))).toBe(value);
    }

    expect(() => member.encode(min - 1)).toThrow(`(${min})`);
    expect(() => member.encode(max + 1)).toThrow(`(${max})`);
    expect(() => member.encode(0.5)).toThrow('input is not integer');
  });
});
