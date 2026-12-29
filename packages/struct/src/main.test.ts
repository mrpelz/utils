import { describe, expect, test } from '@jest/globals';

import {
  Bitmap,
  Bool,
  DecodeOpenendedAlignment,
  DoubleBE,
  DoubleLE,
  FloatBE,
  FloatLE,
  Int8,
  IntBE,
  IntLE,
  MappedStruct,
  StaticBuffer,
  StaticString,
  staticValue,
  StringPadding,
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

test.each([
  ['Bool', new Bool(), true, '01'],
  ['FloatBE', new FloatBE(), 1.5, '3fc00000'],
  ['FloatLE', new FloatLE(), 1.5, '0000c03f'],
  ['DoubleBE', new DoubleBE(), 1.5, '3ff8000000000000'],
  ['DoubleLE', new DoubleLE(), 1.5, '000000000000f83f'],
  ['StaticBuffer', new StaticBuffer(2), Buffer.of(1, 2), '0102'],
  ['StaticString', new StaticString(3), 'ab', '006162'],
  [
    'StaticString, padded at the end',
    new StaticString(3, { padding: StringPadding.END }),
    'ab',
    '616200',
  ],
])('%s', (_, member, value, hex) => {
  expect(member.encode(value as never).toString('hex')).toBe(hex);
  expect(member.decode(Buffer.from(hex, 'hex'))).toEqual(value);
});

test('refuses what does not fit', () => {
  expect(() => new StaticString(2).encode('abc')).toThrow('string too long');
  expect(() => new StaticBuffer(2).encode(Buffer.of(1))).toThrow(
    'input buffer does not match',
  );
  expect(() => new FloatLE().encode(1e39)).toThrow('above representable value');
  expect(() => new DoubleLE().encode(Number.NaN)).toThrow('not finite');
  expect(() => new UIntLE(2).decode(Buffer.of(1))).toThrow(
    'assigned buffer does not match',
  );
});

test('structs can be nested', () => {
  const inner = new MappedStruct({ value: new IntLE(2) });
  // the types are too deep for TypeScript
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore
  const outer = new Struct(new UInt8(), inner);

  const buffer = outer.encode([1, { value: -2 }]);

  expect(buffer.toString('hex')).toBe('01feff');
  expect(outer.decode(buffer)).toEqual([1, { value: -2 }]);
});

test('fixed values are written, no matter what is given', () => {
  const struct = new MappedStruct({
    header: staticValue(0x12_34, new UIntBE(2)),
    value: new UInt8(),
  });

  // `header` is not even part of the type
  expect(struct.encode({ value: 1 }).toString('hex')).toBe('123401');
});
