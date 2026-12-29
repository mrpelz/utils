import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from '@jest/globals';

import { Timer } from './timer.js';

beforeEach(() => {
  jest.useFakeTimers({ now: 5000 });
});

afterEach(() => {
  jest.useRealTimers();
});

const setup = (enabled = true) => {
  const fired = jest.fn();
  const timer = new Timer(1000, enabled);
  timer.observe(() => fired());

  return { fired, timer };
};

describe('Timer', () => {
  test('fires once', () => {
    const { fired, timer } = setup();

    timer.start();
    expect(timer.isActive.value).toBe(true);
    expect(timer.triggerTime.value).toBe(5000);
    expect(timer.runoutTime.value).toBe(6000);

    jest.advanceTimersByTime(999);
    expect(fired).not.toHaveBeenCalled();

    jest.advanceTimersByTime(5000);
    expect(fired).toHaveBeenCalledTimes(1);
    expect(timer.isActive.value).toBe(false);
    expect(timer.runoutTime.value).toBeNull();
  });

  test('begins anew if started again, unless told otherwise', () => {
    const { fired, timer } = setup();

    timer.start();
    jest.advanceTimersByTime(900);
    timer.start();
    jest.advanceTimersByTime(900);
    expect(fired).not.toHaveBeenCalled();

    timer.start(false);
    jest.advanceTimersByTime(100);
    expect(fired).toHaveBeenCalledTimes(1);
  });

  test('begins anew with another time', () => {
    const { fired, timer } = setup();

    timer.start();
    jest.advanceTimersByTime(900);
    timer.time.set(2000);

    jest.advanceTimersByTime(1999);
    expect(fired).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(fired).toHaveBeenCalledTimes(1);
  });

  test('does nothing while disabled', () => {
    const { fired, timer } = setup(false);

    timer.start();
    expect(timer.isActive.value).toBe(false);

    timer.enable();
    timer.start();
    timer.disable();
    jest.advanceTimersByTime(5000);

    expect(fired).not.toHaveBeenCalled();
  });
});
