import { describe, expect, test } from '@jest/globals';

import {
  arrayPadLeft,
  arrayPadRight,
  bufferChunks,
  jsonParseGuarded,
  numberToDigits,
  readNumber,
  swapByte,
  writeNumber,
} from './data.js';

describe('arrayPadLeft', () => {
  test('adds what is missing at the start', () => {
    expect(arrayPadLeft([1], 3, 0)).toEqual([0, 0, 1]);
  });

  test('leaves arrays alone which are long enough', () => {
    expect(arrayPadLeft([1, 2], 2, 0)).toEqual([1, 2]);
    expect(arrayPadLeft([1, 2], 1, 0)).toEqual([1, 2]);
  });
});

describe('arrayPadRight', () => {
  test('adds what is missing at the end', () => {
    expect(arrayPadRight([1], 3, 0)).toEqual([1, 0, 0]);
  });

  test('leaves arrays alone which are long enough', () => {
    expect(arrayPadRight([1, 2], 2, 0)).toEqual([1, 2]);
    expect(arrayPadRight([1, 2], 1, 0)).toEqual([1, 2]);
  });
});

describe('numbers in buffers', () => {
  test.each([
    [1, 0xab, 'ab'],
    [2, 0xab_cd, 'cdab'],
    [4, 0xab_cd_ef_01, '01efcdab'],
  ])('writes and reads %d bytes', (bytes, value, hex) => {
    const buffer = writeNumber(value, bytes);

    expect(buffer.toString('hex')).toBe(hex);
    expect(readNumber(buffer, bytes)).toBe(value);
  });

  test('refuses what does not fit', () => {
    expect(() => writeNumber(256)).toThrow('number cannot be represented');
    expect(() => writeNumber(-1)).toThrow('number cannot be represented');
    expect(() => writeNumber(1, 3)).toThrow('illegal number of bytes');
    expect(() => readNumber(Buffer.of(1), 2)).toThrow(
      'number cannot be represented',
    );
  });
});

test('bufferChunks: the last one may be shorter', () => {
  expect(bufferChunks(Buffer.of(1, 2, 3), 2)).toEqual([
    Buffer.of(1, 2),
    Buffer.of(3),
  ]);
  expect(() => bufferChunks(Buffer.of(1), 2)).toThrow('input buffer too small');
});

test('jsonParseGuarded returns errors', () => {
  expect(jsonParseGuarded('{"a":1}')).toEqual({ a: 1 });
  expect(jsonParseGuarded('{')).toHaveProperty(
    'message',
    'cannot JSON-parse input',
  );
  expect(jsonParseGuarded(1)).toHaveProperty(
    'message',
    'input is not a string',
  );
});

test('numberToDigits', () => {
  expect(numberToDigits(-120, 5)).toEqual([0, 0, 1, 2, 0]);
  expect(numberToDigits(0xf0, 0, 16)).toEqual([15, 0]);
  expect(() => numberToDigits(1.5)).toThrow('input not an integer');
});

test('swapByte reverses the bits', () => {
  expect(swapByte(0b1101_0000)).toBe(0b0000_1011);
});
