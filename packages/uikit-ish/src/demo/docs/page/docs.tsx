import {
  code,
  elementRows,
  PropRow,
  union,
} from '../../tooling/guide/props-table.js';
import { PartLink } from '../../tooling/guide/sections.js';
import { publicUrl } from '../../tooling/public-url.js';
import { glassModeRow } from '../glass-mode.js';

// Every part's props, for the parts page (all) and the overview (its key
// ones).

export const pageRootRows: readonly PropRow[] = [
  [
    'background',
    union('grouped', 'plain', 'none'),
    code(union('grouped')),
    <>
      The page background. <code>grouped</code> (the grouped background) suits
      grouped lists (<code>insetGrouped</code>, <code>grouped</code>).{' '}
      <code>plain</code> (the system background) suits plain lists and other
      content. <code>none</code> is for something behind the page, such as one{' '}
      <PartLink
        component="viewport"
        part="Viewport.Background"
      />{' '}
      shared by all the pages: the page draws no color, flat glass on it is
      see-through, and lists on it have no box around their groups, while the
      groups keep their own surface.
    </>,
  ],
  [
    'alwaysBounce',
    'boolean',
    code('true'),
    <>
      Bounces even when its content fits: it always has at least 1px to scroll.
      A drag on it then rubber-bands the page while the bars stay put, instead
      of moving the document (on iOS, the whole app). <code>false</code>: only
      content taller than it scrolls.
    </>,
  ],
  [
    'fill',
    'boolean',
    code('false'),
    <>
      Lets its content fill it without scrolling, for example a map under its
      bars. It’s then not a scroller: its provider tracks nothing here, and
      there are no edge effects. Its content runs under the bars and the safe
      areas, and keeps clear of their insets itself where it needs to. It still
      sits on the page background.
    </>,
  ],
  [
    'followsBounce',
    'boolean',
    code('false'),
    <>
      Whether it moves along while it’s pulled past an end where it doesn’t
      bounce by itself, as the content layer does. That’s while an overscroll
      area holds it, such as a refresh indicator (see{' '}
      <PartLink
        component="viewport"
        part="Viewport.Overscroll"
      />
      ).
    </>,
  ],
  [
    'children',
    'ReactNode',
    undefined,
    <>
      What it scrolls (or, with <code>fill</code>, what fills it). For example a{' '}
      <a href={publicUrl('header')}>Header</a>’s large title at its start (below
      the header’s bar), then lists.
    </>,
  ],
  glassModeRow,
  ...elementRows('div', 'HTMLDivElement'),
];
