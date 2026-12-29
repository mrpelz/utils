import { describe, expect, test } from '@jest/globals';

import {
  DynamicBuffer,
  DynamicString,
  DynamicStruct,
  MappedDynamicStruct,
  MappedStruct,
  UInt8,
  UIntLE,
} from './main.js';

describe('dynamic structs', () => {
  test('are as long as what is in them', () => {
    const struct = new DynamicStruct(
      new UInt8(),
      new DynamicBuffer(),
      new DynamicString('utf8'),
    );

    expect(struct.encode([1, Buffer.of(2, 3), 'ä'])).toEqual(
      Buffer.of(1, 2, 3, 0xc3, 0xa4),
    );
    expect(struct.encode([1, Buffer.alloc(0), ''])).toEqual(Buffer.of(1));
  });

  test('can be nested, with members of a fixed size as well', () => {
    const struct = new DynamicStruct(
      new UIntLE(2),
      new MappedStruct({ value: new UInt8() }),
      new MappedDynamicStruct({ text: new DynamicString() }),
    );

    expect(struct.encode([1, { value: 2 }, { text: 'a' }])).toEqual(
      Buffer.of(1, 0, 2, 0x61),
    );

    // @ts-expect-error `text` is a string
    expect(() => struct.encode([1, { value: 2 }, { text: 1 }])).toThrow();
  });

  test('can have names', () => {
    const struct = new MappedDynamicStruct({
      first: new UInt8(),
      second: new DynamicString(),
    });

    expect(struct.encode({ first: 1, second: 'a' })).toEqual(
      Buffer.of(1, 0x61),
    );
  });

  test('refuse more than the maximum', () => {
    expect(() => new DynamicBuffer(1).encode(Buffer.of(1, 2))).toThrow(
      'input buffer exceeds maxSize',
    );
  });
});
