import { describe, expect, test } from '@jest/globals';

import { EnumState } from './state.js';

describe('EnumState', () => {
  test('goes through all values, in both directions', () => {
    const values = ['a', '', 0, false, null, 1];
    const state = new EnumState(values, 'a');

    const forwards = values.map(() => state.next().value);
    expect(forwards).toEqual(['', 0, false, null, 1, 'a']);

    const backwards = values.map(() => state.previous().value);
    expect(backwards).toEqual([1, null, false, 0, '', 'a']);
  });

  test('refuses what is not part of it', () => {
    const state = new EnumState([1, 2], 1);

    expect(() => state.set(3)).toThrow('"3" is not an allowed value');
    expect(() => state.setIndex(2)).toThrow(RangeError);
    expect(() => state.setIndex(-1)).toThrow(RangeError);
    expect(() => new EnumState([1, 2], 3)).toThrow(RangeError);
    expect(state.value).toBe(1);
  });
});
