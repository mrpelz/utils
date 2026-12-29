import { describe, expect, test } from '@jest/globals';

import { ModifiableDate, Unit } from './main.js';

const at = (second: number, millisecond = 0) =>
  new Date(2026, 0, 1, 12, 0, second, millisecond);
const ceil = (date: Date) => new ModifiableDate(date).ceil(Unit.SECOND, 5).date;
const floor = (date: Date) =>
  new ModifiableDate(date).floor(Unit.SECOND, 5).date;

describe('ModifiableDate', () => {
  test('a clone is independent', () => {
    const original = new ModifiableDate(new Date(2026, 0, 1));
    const clone = original.clone().add(1, Unit.DAY);

    expect(original.date).toEqual(new Date(2026, 0, 1));
    expect(clone.date).toEqual(new Date(2026, 0, 2));
  });

  test('changes the date it was given', () => {
    // the schedules of iot-monolith depend on it
    const date = new Date(2026, 0, 1);
    new ModifiableDate(date).add(1, Unit.DAY);

    expect(date).toEqual(new Date(2026, 0, 2));
  });

  test('adds and subtracts beyond the end of a month and year', () => {
    const date = new ModifiableDate(new Date(2026, 11, 31, 23, 59, 59));

    date.add(1, Unit.SECOND);
    expect(date.date).toEqual(new Date(2027, 0, 1));

    date.subtract(1, Unit.DAY);
    expect(date.date).toEqual(new Date(2026, 11, 31));

    date.add(1, Unit.MONTH);
    expect(date.date).toEqual(new Date(2027, 0, 31));
  });

  test.each([
    [Unit.SECOND, new Date(2026, 6, 15, 12, 34, 56)],
    [Unit.MINUTE, new Date(2026, 6, 15, 12, 34)],
    [Unit.HOUR, new Date(2026, 6, 15, 12)],
    [Unit.DAY, new Date(2026, 6, 15)],
    [Unit.WEEK, new Date(2026, 6, 13)],
    [Unit.MONTH, new Date(2026, 6, 1)],
    [Unit.YEAR, new Date(2026, 0, 1)],
  ])('truncates to unit %d', (unit, expected) => {
    const date = new ModifiableDate(new Date(2026, 6, 15, 12, 34, 56, 789));

    expect(date.truncateTo(unit).date).toEqual(expected);
  });

  test('adds and subtracts weeks', () => {
    const date = new ModifiableDate(new Date(2026, 11, 31));

    expect(date.add(1, Unit.WEEK).date).toEqual(new Date(2027, 0, 7));
    expect(date.subtract(3, Unit.WEEK).date).toEqual(new Date(2026, 11, 17));
  });

  test('floor and ceil find the monday of every other week', () => {
    // in week 29
    const wednesday = () => new ModifiableDate(new Date(2026, 6, 15, 12));

    expect(wednesday().floor(Unit.WEEK, 2).date).toEqual(new Date(2026, 6, 6));
    expect(wednesday().ceil(Unit.WEEK, 2).date).toEqual(new Date(2026, 6, 20));
    expect(wednesday().floor(Unit.WEEK, 1).date).toEqual(new Date(2026, 6, 13));
    expect(wednesday().ceil(Unit.WEEK, 5).date).toEqual(new Date(2026, 6, 20));
  });

  test('ceil is always later, floor never is', () => {
    expect(ceil(at(4, 1))).toEqual(at(5));
    expect(ceil(at(5))).toEqual(at(10));
    expect(ceil(at(58))).toEqual(at(60));

    expect(floor(at(4, 1))).toEqual(at(0));
    expect(floor(at(5))).toEqual(at(5));
  });

  test('forwardUntil finds the next match', () => {
    const nextMorning = (date: Date) =>
      new ModifiableDate(date)
        .forwardUntil({ [Unit.HOUR]: 6 })
        .truncateTo(Unit.HOUR).date;

    expect(nextMorning(new Date(2026, 0, 1, 5, 30))).toEqual(
      new Date(2026, 0, 1, 6),
    );
    expect(nextMorning(new Date(2026, 0, 1, 6))).toEqual(
      new Date(2026, 0, 2, 6),
    );
  });

  test('knows the weekend', () => {
    const friday = new ModifiableDate(new Date(2026, 0, 2));
    const saturday = new ModifiableDate(new Date(2026, 0, 3));

    expect([friday.isWeekday, friday.isWeekend]).toEqual([true, false]);
    expect([saturday.isWeekday, saturday.isWeekend]).toEqual([false, true]);
  });
});
