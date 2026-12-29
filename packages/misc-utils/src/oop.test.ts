import { expect, test } from '@jest/globals';

import { isPlainObject, objectKeys, objectValues, rebind } from './oop.js';

test('isPlainObject refuses instances of classes', () => {
  class Test {}

  expect(isPlainObject({})).toBe(true);
  expect(isPlainObject(new Test())).toBe(false);
  expect(isPlainObject(null)).toBe(false);
  expect(isPlainObject('')).toBe(false);
});

test('objectKeys and objectValues include symbols', () => {
  const symbol = Symbol('test');
  const object = { a: 1, [symbol]: 2 };

  expect(objectKeys(object)).toEqual([symbol, 'a']);
  expect(objectValues(object)).toEqual([2, 1]);
});

test('rebind keeps "this"', () => {
  class Test {
    readonly value = 1;

    constructor() {
      rebind(this, 'get');
    }

    get() {
      return this.value;
    }
  }

  const { get } = new Test();

  expect(get()).toBe(1);
});
