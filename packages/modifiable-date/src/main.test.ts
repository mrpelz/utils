import { describe, expect, test } from '@jest/globals';

import { ModifiableDate, Unit } from './main.js';

describe('ModifiableDate', () => {
  test('a clone is independent', () => {
    const original = new ModifiableDate(new Date(2026, 0, 1));
    const clone = original.clone().add(1, Unit.DAY);

    expect(original.date).toEqual(new Date(2026, 0, 1));
    expect(clone.date).toEqual(new Date(2026, 0, 2));
  });
});
