import { ReactNode } from 'react';

import { code, PropRow, union } from '../tooling/guide/props-table.js';

/**
 * A floating panel's `side`, `size` and `maxSize` (a regular Island, a
 * Sheet card), their rows: the same for both, but for the room they're in
 * (`room`: e.g. “its anchor, beside a sidebar”).
 */
export const floatingPanelRows = (room: ReactNode): readonly PropRow[] => [
  [
    'side',
    union('inline-start', 'inline-end', 'center'),
    code(union('inline-start')),
    <>
      Where it sits on a regular width, such as a tablet’s: at the leading edge,
      the trailing edge, or centered in {room}. The edges follow the writing
      direction. On a compact width, such as a phone’s, it spans the screen
      instead.
    </>,
  ],
  [
    'size',
    'number | "fill"',
    code('375'),
    <>
      Its width on a regular width, in px. <code>fill</code> spans {room}.
      Either way, it stays at least 10px from the sides, so a wide size in a
      narrow window doesn’t overflow.
    </>,
  ],
  [
    'maxSize',
    'number',
    undefined,
    <>
      With <code>size</code> set to <code>fill</code>: the widest it grows, in
      px. In a wider room, <code>side</code> decides where it sits. Ignored for
      a width in px.
    </>,
  ],
];

/**
 * A floating panel's `side`, `size` and `maxSize`, as part demo controls
 * (a regular Island, a Sheet card): the same for both.
 */
export const propOptionsFloatingPanel = {
  side: [undefined, 'inline-start', 'inline-end', 'center'] as const,
  size: [undefined, 320, 480, 'fill'] as const,
  maxSize: [undefined, 560, 720] as const,
};
