import { describe, expect, jest, test } from '@jest/globals';

import { Observable } from './main.js';
import {
  BooleanGroupStrategy,
  BooleanNullableStateGroup,
  BooleanState,
  BooleanStateGroup,
  EnumState,
  NullState,
} from './state.js';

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

describe('BooleanStateGroup', () => {
  test.each([
    [BooleanGroupStrategy.IS_TRUE_IF_ALL_TRUE, false],
    [BooleanGroupStrategy.IS_TRUE_IF_SOME_TRUE, true],
  ])('strategy %d', (strategy, expected) => {
    const first = new BooleanState(true);
    const second = new BooleanState(false);
    const group = new BooleanStateGroup(strategy, [first, second]);

    expect(group.value).toBe(expected);
    expect([group.allOn, group.someOn]).toEqual([false, true]);

    // all of them get the opposite
    expect(group.flip()).toBe(!expected);
    expect([first.value, second.value]).toEqual([!expected, !expected]);
  });

  test('takes null for false', () => {
    const group = new BooleanNullableStateGroup(
      BooleanGroupStrategy.IS_TRUE_IF_ALL_TRUE,
      [
        new Observable<boolean | null>(true),
        new Observable<boolean | null>(null),
      ],
    );

    expect(group.value).toBe(false);
  });
});

test('NullState reports every trigger, but not its own', () => {
  const callback = jest.fn();
  const state = new NullState<number>();
  const observer = state.observe((value) => callback(value));

  state.trigger(1);
  state.trigger(1);
  state.trigger(2, state);
  expect(callback.mock.calls).toEqual([[1], [1]]);

  observer.remove();
  state.trigger(3);
  expect(callback).toHaveBeenCalledTimes(2);
  expect(state.listeners).toBe(0);
});
