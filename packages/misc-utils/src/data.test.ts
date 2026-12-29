import { describe, expect, test } from '@jest/globals';

import { arrayPadLeft, arrayPadRight } from './data.js';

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
