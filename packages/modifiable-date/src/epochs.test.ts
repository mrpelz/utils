import { describe, expect, test } from '@jest/globals';

import {
  daysInMonth,
  epochs,
  isLeapYear,
  startDayOfFirstWeekOfYear,
  weekNumber,
} from './epochs.js';

describe('weekNumber', () => {
  test.each([
    [2020, 12, 31, 53],
    [2021, 1, 1, 53],
    [2021, 1, 4, 1],
    [2024, 12, 30, 1],
    [2026, 12, 31, 53],
    [2027, 1, 3, 53],
    [2027, 1, 4, 1],
    [2027, 1, 7, 1],
    [2027, 7, 1, 26],
    [2027, 12, 31, 52],
  ])('%d-%d-%d is in week %d', (year, month, day, week) => {
    for (const hour of [0, 1, 12, 23]) {
      expect(weekNumber(new Date(year, month - 1, day, hour, 59))).toBe(week);
    }
  });

  test('counts up on mondays only', () => {
    const date = new Date(2020, 0, 1, 12);
    let last = weekNumber(date);

    while (date.getFullYear() < 2050) {
      date.setDate(date.getDate() + 1);
      const current = weekNumber(date);

      if (date.getDay() === 1) expect([1, last + 1]).toContain(current);
      else expect(current).toBe(last);

      last = current;
    }
  });
});

test('leap years', () => {
  expect([1900, 2000, 2023, 2024].map((year) => isLeapYear(year))).toEqual([
    false,
    true,
    false,
    true,
  ]);
  expect(daysInMonth(1, 2024)).toBe(29);
  expect(epochs.month(1, 2023)).toBe(28 * epochs.day);
  expect(epochs.year(2024)).toBe(366 * epochs.day);
});

test('startDayOfFirstWeekOfYear is the monday of week 1', () => {
  for (let year = 2000; year < 2050; year += 1) {
    const date = startDayOfFirstWeekOfYear(year);

    expect(date.getDay()).toBe(1);
    expect(weekNumber(date)).toBe(1);

    date.setDate(date.getDate() - 1);
    expect(weekNumber(date)).toBeGreaterThan(51);
  }
});
