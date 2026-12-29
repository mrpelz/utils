import { expect, test } from '@jest/globals';

import { parse } from './string.js';

test.each([
  ['true', true],
  ['false', false],
  ['1.5', 1.5],
  ['', 0],
  ['on', 'on'],
])('parse(%j)', (input, expected) => {
  expect(parse(input)).toBe(expected);
});
