import { describe, expect, test } from '@jest/globals';

import { Bitmap } from './main.js';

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
