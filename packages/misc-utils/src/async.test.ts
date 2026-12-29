import { describe, expect, test } from '@jest/globals';

import { safeAsync } from './async.js';
import { promiseGuard } from './promise.js';

describe('safeAsync', () => {
  test('returns the result or the error', async () => {
    const error = new Error('no');

    expect(await safeAsync(Promise.resolve(1))).toEqual([undefined, 1]);
    expect(await safeAsync(Promise.reject(error))).toEqual([error, undefined]);
  });

  test('wraps what is not an error', async () => {
    // eslint-disable-next-line prefer-promise-reject-errors
    const [error] = await safeAsync(Promise.reject('no'));

    expect(error?.cause).toBe('no');
  });
});

test('promiseGuard turns errors and undefined into null', async () => {
  expect(await promiseGuard(Promise.resolve(1))).toBe(1);
  expect(await promiseGuard(Promise.resolve(undefined))).toBeNull();
  expect(await promiseGuard(Promise.reject(new Error('no')))).toBeNull();
});
