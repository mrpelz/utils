import { describe, expect, test } from '@jest/globals';

import { gammaCorrect, maxmin, NUMBER_RANGES, round } from './number.js';

describe('NUMBER_RANGES', () => {
  test.each([1, 2, 3, 4, 5, 6] as const)('are right for %d bytes', (bytes) => {
    const [intMin, intMax] = NUMBER_RANGES.int[bytes];
    const [uintMin, uintMax] = NUMBER_RANGES.uint[bytes];

    const buffer = Buffer.alloc(bytes);

    // Node.js itself refuses what does not fit
    expect(() => buffer.writeIntLE(intMin, 0, bytes)).not.toThrow();
    expect(() => buffer.writeIntLE(intMin - 1, 0, bytes)).toThrow(
      'out of range',
    );
    expect(() => buffer.writeIntLE(intMax, 0, bytes)).not.toThrow();
    expect(() => buffer.writeIntLE(intMax + 1, 0, bytes)).toThrow(
      'out of range',
    );

    expect(() => buffer.writeUIntLE(uintMin, 0, bytes)).not.toThrow();
    expect(() => buffer.writeUIntLE(uintMin - 1, 0, bytes)).toThrow(
      'out of range',
    );
    expect(() => buffer.writeUIntLE(uintMax, 0, bytes)).not.toThrow();
    expect(() => buffer.writeUIntLE(uintMax + 1, 0, bytes)).toThrow(
      'out of range',
    );
  });
});

test('maxmin', () => {
  expect([-1, 0.5, 2].map((value) => maxmin(value))).toEqual([0, 0.5, 1]);
  expect(maxmin(7, 5, 3)).toBe(5);
});

test('gammaCorrect keeps both ends', () => {
  expect(gammaCorrect(0, 255)).toBe(0);
  expect(gammaCorrect(255, 255)).toBe(255);
  expect(gammaCorrect(128, 255)).toBe(21);
});

test('round', () => {
  expect(round(1.255, 1)).toBe(1.3);
  expect(round(1.5)).toBe(2);
});
