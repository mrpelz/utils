import { describe, expect, test } from '@jest/globals';

import { NUMBER_RANGES } from './number.js';

describe('NUMBER_RANGES', () => {
  test.each([1, 2, 3, 4, 5, 6] as const)('are right for %d bytes', (bytes) => {
    const [intMin, intMax] = NUMBER_RANGES.int[bytes];
    const [uintMin, uintMax] = NUMBER_RANGES.uint[bytes];

    const buffer = Buffer.alloc(bytes);

    // Node.js itself refuses what does not fit
    expect(() => buffer.writeIntLE(intMin, 0, bytes)).not.toThrow();
    expect(() => buffer.writeIntLE(intMin - 1, 0, bytes)).toThrow(
      'out of range',
    );
    expect(() => buffer.writeIntLE(intMax, 0, bytes)).not.toThrow();
    expect(() => buffer.writeIntLE(intMax + 1, 0, bytes)).toThrow(
      'out of range',
    );

    expect(() => buffer.writeUIntLE(uintMin, 0, bytes)).not.toThrow();
    expect(() => buffer.writeUIntLE(uintMin - 1, 0, bytes)).toThrow(
      'out of range',
    );
    expect(() => buffer.writeUIntLE(uintMax, 0, bytes)).not.toThrow();
    expect(() => buffer.writeUIntLE(uintMax + 1, 0, bytes)).toThrow(
      'out of range',
    );
  });
});
