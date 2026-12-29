import {
  code,
  elementRows,
  glassSurfaceRow,
  type PropRow,
  union,
} from '../../tooling/guide/props-table.js';
import { PartLink } from '../../tooling/guide/sections.js';
import { publicUrl } from '../../tooling/public-url.js';
import { floatingPanelRows } from '../floating-panel.js';
import { glassModeRow } from '../glass-mode.js';

// Every part's props, for the parts page (all) and the overview (its key
// ones).

export const islandRootRows: readonly PropRow[] = [
  [
    'defaultSnapPoint',
    'string',
    undefined,
    <>
      The stop it shows at first, uncontrolled: a{' '}
      <PartLink
        component="island"
        part="Island.SnapGroup"
      />
      ’s <code>value</code>. The lowest by default.
    </>,
  ],
  [
    'snapPoint',
    'string',
    undefined,
    <>
      The stop it shows, controlled (a group’s <code>value</code>). The app sets
      it, and the island moves there. The app follows{' '}
      <code>onSnapPointChange</code>.
    </>,
  ],
  [
    'onSnapPointChange',
    '(snapPoint: string, details) => void',
    undefined,
    <>
      Called when it’s swiped to a stop (its group’s <code>value</code>), as it
      comes to rest. When uncontrolled, <code>details.cancel()</code> keeps it
      at its current stop.
    </>,
  ],
  [
    'compact',
    'boolean',
    'by its anchor’s width (compact below 768px)',
    <>
      Spans the screen less 8px on each side, as on a phone. When it isn’t
      compact, it’s a floating panel, placed by <code>side</code> and as wide as{' '}
      <code>size</code>. By default it’s compact when its anchor is narrower
      than 768px, so an island in a column beside a sidebar is compact while the
      column is narrow, even on a wide screen.
    </>,
  ],
  ...floatingPanelRows(
    <>
      its room: its anchor’s width, so beside a sidebar, and clear of a{' '}
      <PartLink
        component="layout"
        part="Layout.Column"
      />{' '}
      floating over it
    </>,
  ),
  glassSurfaceRow('the island'),
  [
    'children',
    'ReactNode',
    undefined,
    <>
      Its{' '}
      <PartLink
        component="island"
        part="Island.Header"
      />{' '}
      and its{' '}
      <PartLink
        component="island"
        part="Island.Content"
      />
      .
    </>,
  ],
  ...elementRows('div', 'HTMLDivElement'),
];

export const islandHeaderRows: readonly PropRow[] = [
  [
    'children',
    'ReactNode',
    undefined,
    <>
      Its{' '}
      <PartLink
        component="island"
        part="Island.Grabber"
      />{' '}
      and its bar (a <a href={publicUrl('toolbar')}>Toolbar</a>,{' '}
      <code>placement=&quot;block-start&quot;</code>). Also a sliver’s stop (an
      empty{' '}
      <PartLink
        component="island"
        part="Island.SnapGroup"
      />{' '}
      right after the grabber).
    </>,
  ],
  [
    'edgeEffect',
    union('soft', 'veiled', 'hard', 'none'),
    code(union('soft')),
    <>
      Its scroll edge effect, as the content scrolls under it (like a{' '}
      <PartLink
        component="viewport"
        part="Viewport.Anchor"
      />
      ’s). <code>soft</code>: the content fades out under it, without a blur on
      the island’s glass. <code>veiled</code>: the same here. <code>hard</code>:
      a solid backing with a dividing line. <code>none</code>: nothing, which is
      also what a header with only a grabber gets.
    </>,
  ],
  [
    'edgeTint',
    'string',
    undefined,
    <>
      A color for its edge effect, shown at rest too (like a{' '}
      <PartLink
        component="viewport"
        part="Viewport.Anchor"
      />
      ’s).
    </>,
  ],
  ...elementRows('div', 'HTMLDivElement'),
];

export const islandGrabberRows: readonly PropRow[] = [
  [
    'cursor',
    'string',
    code(union('grab')),
    'The cursor shown while a pointer hovers it.',
  ],
  ...elementRows('div', 'HTMLDivElement'),
];

export const islandContentRows: readonly PropRow[] = [
  [
    'children',
    'ReactNode',
    undefined,
    <>
      What scrolls below its header, for example a{' '}
      <a href={publicUrl('list')}>List</a>. With stops, its snap groups.
    </>,
  ],
  glassModeRow,
  ...elementRows('div', 'HTMLDivElement'),
];

export const islandAccessoryRows: readonly PropRow[] = [
  [
    'children',
    'ReactNode',
    undefined,
    'What floats above the island, for example a map’s buttons.',
  ],
  ...elementRows('div', 'HTMLDivElement'),
];

export const islandSnapGroupRows: readonly PropRow[] = [
  [
    'value',
    'string',
    undefined,
    <>
      Its stop’s name (required). The island shows everything up to the group’s
      end, its header included. The root’s <code>snapPoint</code>,{' '}
      <code>defaultSnapPoint</code> and <code>onSnapPointChange</code> use this
      name.
    </>,
  ],
  [
    'children',
    'ReactNode',
    undefined,
    <>
      What it reveals: the content after the group before it, up to its own end.
      Left empty, it makes a stop with only the header (in the content), or a
      sliver (in the header, right after the grabber). It’s the same part as{' '}
      <PartLink part="Sheet.SnapGroup" />: it finds the sheet or island it’s in
      by itself. In neither (on a page, in a{' '}
      <a href={publicUrl('popover')}>Popover</a>), it’s only a box around its
      children, so the same content can be shown anywhere. The content margin
      below it counts towards its stop whatever comes after it.
    </>,
  ],
  ...elementRows('div', 'HTMLDivElement'),
];
