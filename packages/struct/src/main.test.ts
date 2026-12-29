import { describe, expect, test } from '@jest/globals';

import {
  Bitmap,
  DecodeOpenendedAlignment,
  Int8,
  IntBE,
  IntLE,
  MappedStruct,
  Struct,
  UInt8,
  UIntBE,
  UIntLE,
} from './main.js';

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

describe('decodeOpenended', () => {
  const input = Buffer.of(1, 2, 3, 4, 5);

  const struct = new Struct(new UInt8(), new UIntBE(2));
  const mappedStruct = new MappedStruct({
    first: new UInt8(),
    second: new UIntBE(2),
  });

  test('decodes the start and returns the rest', () => {
    const rest = Buffer.of(4, 5);

    expect(struct.decodeOpenended(input)).toEqual([[1, 0x02_03], rest]);
    expect(mappedStruct.decodeOpenended(input)).toEqual([
      { first: 1, second: 0x02_03 },
      rest,
    ]);
  });

  test('decodes the end and returns the rest', () => {
    const { END } = DecodeOpenendedAlignment;
    const rest = Buffer.of(1, 2);

    expect(struct.decodeOpenended(input, END)).toEqual([[3, 0x04_05], rest]);
    expect(mappedStruct.decodeOpenended(input, END)).toEqual([
      { first: 3, second: 0x04_05 },
      rest,
    ]);
  });

  test.each([DecodeOpenendedAlignment.START, DecodeOpenendedAlignment.END])(
    'there may be no rest, but not too little (%d)',
    (alignment) => {
      expect(struct.decodeOpenended(input.subarray(0, 3), alignment)).toEqual([
        [1, 0x02_03],
        Buffer.alloc(0),
      ]);
      expect(() =>
        struct.decodeOpenended(input.subarray(0, 2), alignment),
      ).toThrow('input buffer too short');
    },
  );
});
