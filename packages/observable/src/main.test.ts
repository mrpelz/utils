import { describe, expect, jest, test } from '@jest/globals';

import {
  isObservable,
  isReadOnlyObservable,
  isWritableObservable,
  Observable,
  observify,
  ProxyObservable,
  ReadOnlyObservable,
  ReadOnlyProxyObservable,
} from './main.js';

describe('Observable', () => {
  test('reports changes, and the same value only if wanted', () => {
    const changes = jest.fn();
    const all = jest.fn();

    const observable = new Observable(0);
    observable.observe((value) => changes(value));
    observable.observe(
      (value, _observer, changed) => all(value, changed),
      true,
    );

    observable.set(1);
    observable.set(1);

    expect(changes.mock.calls).toEqual([[1]]);
    expect(all.mock.calls).toEqual([
      [1, true],
      [1, false],
    ]);
  });

  test('observers can be removed, also by themselves', () => {
    const report = jest.fn();

    const observable = new Observable(0);
    observable.observe((value, observer) => {
      report(value);
      observer.remove();
    });

    observable.set(1);
    observable.set(2);

    expect(report.mock.calls).toEqual([[1]]);
    expect(observable.listeners).toBe(0);
  });

  test('two of them can follow each other without an endless loop', () => {
    const a = new Observable(0);
    const b = new Observable(0);
    const report = jest.fn();

    a.observe((value, _observer, _changed, origin) => b.set(value, origin));
    b.observe((value, _observer, _changed, origin) => a.set(value, origin));
    a.observe((value) => report(value), true);

    a.set(1);
    expect(b.value).toBe(1);

    b.set(2);
    expect(a.value).toBe(2);
    expect(report.mock.calls).toEqual([[1], [2]]);
  });
});

describe('proxies', () => {
  test('ReadOnlyProxyObservable converts values', () => {
    const report = jest.fn();
    const observable = new Observable(1);
    const proxy = new ReadOnlyProxyObservable(observable, String);
    proxy.observe((value) => report(value));

    observable.set(2);

    expect(proxy.value).toBe('2');
    expect(report.mock.calls).toEqual([['2']]);
  });

  test('ProxyObservable converts in both directions, or does not set', () => {
    const observable = new Observable(1);
    const proxy = new ProxyObservable(observable, String, (value) =>
      Number.isNaN(Number(value)) ? ProxyObservable.doNotSet : Number(value),
    );

    proxy.set('2');
    expect(observable.value).toBe(2);

    proxy.set('two');
    expect(observable.value).toBe(2);
  });

  test('ProxyObservable does not write to what is read-only', () => {
    const proxy = new ProxyObservable(
      new ReadOnlyObservable(new Observable(1)),
      (value) => value,
      (value) => value,
    );

    proxy.set(2);

    expect(proxy.value).toBe(1);
  });
});

test('says what is what', () => {
  const observable = new Observable(1);
  const readOnly = new ReadOnlyObservable(observable);

  expect([observable, readOnly, 1].map((input) => isObservable(input))).toEqual(
    [true, true, false],
  );
  expect(isReadOnlyObservable(readOnly)).toBe(true);
  expect(isWritableObservable(readOnly)).toBe(false);
  expect(isWritableObservable(observable)).toBe(true);
});

test('observify keeps the value after an error', async () => {
  const getter = jest
    .fn<() => Promise<number>>()
    .mockResolvedValueOnce(1)
    .mockRejectedValueOnce(new Error('no'));
  const [observable, trigger] = observify(getter);
  expect(observable.value).toBeNull();

  await trigger();
  await trigger();

  expect(getter).toHaveBeenCalledTimes(2);
  expect(observable.value).toBe(1);
});
