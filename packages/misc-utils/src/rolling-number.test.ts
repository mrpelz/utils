import { expect, test } from '@jest/globals';

import { RollingNumber } from './rolling-number.js';

test('RollingNumber starts anew after the last one, without reserved ones', () => {
  const number = new RollingNumber(0, 4, [0, 3]);

  expect(Array.from({ length: 7 }, () => number.get())).toEqual([
    1, 2, 4, 1, 2, 4, 1,
  ]);
});
