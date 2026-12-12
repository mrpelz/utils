import { FunctionComponent } from 'react';

import { CodeView } from '../../tooling/frame/code-view.js';
import {
  Contents,
  Heading,
  PartLink,
  type Section,
} from '../../tooling/guide/sections.js';
import { publicUrl } from '../../tooling/public-url.js';

// `/layout/architecture`: how Layout is built, and what flows into it.

const floatingCode = `// useFloatingSize, in short: a floating column's visible size, published on
// its layout for the columns clear of it; while it slides, every frame.
const publish = (size) =>
  root.style.setProperty('--uikit-layout-floating-size', \`\${size}px\`);

const follow = () => {
  if (column.getAnimations().length === 0) return settle(); // slid
  publish(visibleSize(column, root));
  frame = requestAnimationFrame(follow);
};

/* style.css: a column clear of it insets its content by it. */
.uikit-layout-column[data-clear-floating] {
  --uikit-layout-inset-start: var(--uikit-layout-floating-size, 0px);
}`;

const openCode = `// useOpenTransition, in short: marked in the same commit as the change,
// unmarked once its own transitions have finished.
if (wasOpenShown !== isOpen) {
  setWasOpenShown(isOpen);
  setIsMoving(true);                       // data-moving, this render
}
useLayoutEffect(() => {
  root.toggleAttribute('data-transitioning', true);
  if (!isOpen) column.style.setProperty('--uikit-layout-column-closing-size', lastOpenSize);
  requestAnimationFrame(() =>
    Promise.allSettled(column.getAnimations().map((a) => a.finished)).then(() => {
      delete root.dataset.transitioning;
      setIsMoving(false);
      repaintScrollers(root);              // iOS's stale tiles redrawn
    }),
  );
}, [isOpen]);`;

const sections: readonly Section[] = [
  ['columns-in-a-row', 'Columns in a row'],
  ['resizing', 'Resizing'],
  ['opening-and-closing', 'Opening and closing'],
  ['swiping-a-column-in', 'Swiping a column in'],
  ['floating-and-clear-of-it', 'Floating, and clear of it'],
  ['what-flows-in-and-out', 'What flows in and out'],
];

/** `/layout/architecture`: how it's built, and what flows into it. */
export const LayoutArchitecture: FunctionComponent = () => (
  <>
    <Contents sections={sections} />
    <ul className="demo-lead">
      <li>
        A layout is a row of columns. Each column is its own screen for what’s
        inside it. CSS does the sizing, driven by custom properties. The script
        handles three things: resizing a column by its divider, opening and
        closing a column with a slide, and a floating column that the others
        keep clear of. To learn how to use it, see its{' '}
        <a href={publicUrl('layout/parts')}>parts</a>.
      </li>
    </ul>

    <Heading
      id="columns-in-a-row"
      level={2}
    >
      Columns in a row
    </Heading>
    <ul>
      <li>
        <PartLink part="Layout.Root" /> is a flex row that fills its container.
      </li>
      <li>
        Each <PartLink part="Layout.Column" /> takes a size, or shares the free
        space. Its size, minimum and maximum are custom properties for the
        stylesheet.
      </li>
      <li>
        Each column provides its own Viewport scope, and it’s the containing
        block for the fixed layers inside it. So a header’s bar in a column
        spans that column, not the whole screen. A{' '}
        <PartLink
          component="page"
          part="Page.Root"
        />{' '}
        in a column scrolls on its own.
      </li>
      <li>
        Where columns have no background, what’s behind the layout shows
        through, for example a{' '}
        <PartLink
          component="viewport"
          part="Viewport.Background"
        />
        .
      </li>
    </ul>

    <Heading
      id="resizing"
      level={2}
    >
      Resizing
    </Heading>
    <ul>
      <li>
        A <code>resizable</code> column renders a divider at its end. The
        divider is a focusable element with the separator role. Its hit area is
        wider than the hairline you see.
      </li>
      <li>
        Dragging the divider captures the pointer. The column grows or shrinks
        by the distance you move toward its end, following the layout’s
        direction.
      </li>
      <li>
        With the keyboard, the arrow keys step the size, further with Shift.
        Home and End go to the column’s limits.
      </li>
      <li>
        The size is your app’s (<code>size</code>, reported by{' '}
        <code>onSizeChange</code>), or the column’s own. Either way, it’s always
        clamped to the minimum and maximum. For a flexible column, the current
        size is read from its box when a drag starts.
      </li>
      <li>
        With <code>closeOnDrag</code>, a drag below the minimum slides the
        column out under your finger, at its minimum. It uses the same reveal as
        a swipe area (<code>--uikit-layout-column-reveal</code>, see Swiping a
        column in below), just in the other direction. Dragging back above the
        minimum resizes it again.
      </li>
      <li>
        A column with <code>closeOnDrag</code> that isn’t resizable still gets a
        divider, but one that only closes it. It slides the column out from the
        first move, at its size. The divider has no keys and no value for
        assistive technology, since it doesn’t resize anything.
      </li>
      <li>
        Let go past half of the size it slides at, or faster than 0.3px per
        millisecond outward, and the column closes: <code>onOpenChange</code> is
        called once, with <code>divider-drag</code>, and the layout’s own
        transition carries on from where your finger left it. Otherwise it
        slides back. Closing also puts back the size from when the drag started.
      </li>
      <li>
        Any column with a divider (<code>data-divided</code>) sits above the
        next one, so the divider’s hit area can overhang it. That hit area is
        10px wide, or 28px for a touch (<code>pointer: coarse</code>), centered
        on the hairline. A touch on a divider is its own from its start, as on a
        swipe area, so iOS doesn’t take a slow drag for a long press.
      </li>
    </ul>

    <Heading
      id="opening-and-closing"
      level={2}
    >
      Opening and closing
    </Heading>
    <ul>
      <li>
        A closed column is <code>inert</code> and slides out. A floating column
        slides off its edge. Other columns slide out by a negative margin at
        their size. The columns beside it take its place, and its content is
        never squeezed.
      </li>
      <li>
        A closing column keeps the size it had while open, for the slide. That
        size is observed while the column is open.
      </li>
      <li>
        Transitions only run while a column opens or closes. They don’t run when
        the column is first laid out, or when it’s resized.
      </li>
      <li>
        The column marks itself as moving in the same render as its change,
        before anything measures it. The layout is marked as transitioning until
        the column’s own animations have finished.
      </li>
      <li>
        Afterwards, each of the layout’s scrollers gets a layer for two frames,
        then loses it again. iOS keeps tiles it drew off screen as they were,
        and this redraws them at rest (see{' '}
        <a href={publicUrl('ios-quirks#layers-under-a-scroll')}>iOS Quirks</a>).
      </li>
    </ul>
    <CodeView code={openCode} />

    <Heading
      id="swiping-a-column-in"
      level={2}
    >
      Swiping a column in
    </Heading>
    <ul>
      <li>
        <PartLink part="Layout.SwipeArea" /> goes inside a column. While the
        column is closed, it shows a strip at the layout’s edge the column comes
        in from: its start, or its end for a last column. The closed column is{' '}
        <code>inert</code>, so the strip is rendered into the layout instead, in
        a portal. The layout’s rule for a last column counts its columns only,
        so the strip doesn’t change which one that is.
      </li>
      <li>
        A swipe sets <code>--uikit-layout-column-reveal</code> on the column,
        from 0 to 1, and the column follows the finger with no transition. It’s
        revealed at the size it’ll open at: its own, or the one it closed at, or
        its smallest. Next to a floating column, the inset of the column clear
        of it follows too.
      </li>
      <li>
        When you let go past half, or faster than 0.3px per millisecond over the
        last 100ms, the column calls <code>onOpenChange</code> with{' '}
        <code>swipe</code>. Otherwise it goes back. Either way, the layout’s own
        transitions take it from where the finger left it.
      </li>
      <li>
        A touch on the strip is its own from its start, as on{' '}
        <PartLink
          component="navigation"
          part="Navigation.SwipeArea"
        />
        . Its default is cancelled by a listener that isn’t passive, so iOS
        doesn’t take a slow or held swipe for a long press.
      </li>
    </ul>

    <Heading
      id="floating-and-clear-of-it"
      level={2}
    >
      Floating, and clear of it
    </Heading>
    <ul>
      <li>
        A <code>floating</code> column sits over the others at the layout’s
        start. The other columns span the whole layout underneath it.
      </li>
      <li>
        The floating column publishes how much of it is visible as{' '}
        <code>--uikit-layout-floating-size</code> on the layout. It updates that
        as it’s resized, and on every frame while it slides.
      </li>
      <li>
        A <code>clearFloating</code> column turns that size into{' '}
        <code>--uikit-layout-inset-start</code>. Its pages and bars pad by it.
        Their content stays clear of the floating column, while their
        backgrounds run beneath it.
      </li>
      <li>
        Content that isn’t in a page, such as a scroller of your own or a
        pager’s pages filling the screen, does the same inside a{' '}
        <PartLink part="Layout.Inset" />, which pads its start by that size.
      </li>
      <li>
        This is an inherited property that changes on every frame, which the iOS
        rules otherwise avoid. It only happens during a sidebar’s slide, now and
        then, and the property isn’t registered or transitioned.
      </li>
    </ul>
    <CodeView code={floatingCode} />

    <Heading
      id="what-flows-in-and-out"
      level={2}
    >
      What flows in and out
    </Heading>
    <ul>
      <li>
        <strong>From the app:</strong> the sizes, which columns are open or
        closed, and which ones float. Whether a column becomes a{' '}
        <a href={publicUrl('drawer')}>Drawer</a> in a compact width is your
        app’s choice too.
      </li>
      <li>
        <strong>From Viewport:</strong> a scope for each column.
      </li>
      <li>
        <strong>Out:</strong> its inset, to the{' '}
        <PartLink
          component="page"
          part="Page.Root"
        />{' '}
        and the bars in a column clear of a floating one. It also gives a{' '}
        <PartLink
          component="sidebar"
          part="Sidebar.Root"
        />{' '}
        the room it’s placed in.
      </li>
    </ul>
  </>
);
