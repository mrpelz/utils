import {
  FunctionComponent,
  RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { useSettings } from '../settings/main.js';
import {
  edgeElementsIn,
  holdsScroller,
  subscribeEdgeElements,
  subscribeScrollers,
} from './edge.js';
import { useEdgeEffectOf } from './padding.js';

// A scroller's scroll edge effects (its bars reaching them): one at each block edge where its scope's anchors have one
// (see `Anchor`'s `edgeEffect`), drawn by the scroller (`Page.Root`, a
// sheet's content, the content layer: within it, fixed at its edge, as the
// anchors are, beneath them), as tall as the tallest of them; one, however
// many anchors stack there; none while it holds another (e.g. the content
// layer a page: the page's alone). It shows as content scrolls under the bars
// (`--uikit-viewport-edge-progress`, 0 to 1: over the first `ramp` px past
// the start, the last before the end), reaching beyond them under what's
// stuck to them (`useViewportEdgeElement`, `--uikit-viewport-edge-extent`):
// measured as the scroller scrolls (a listener: a scroll-driven animation
// there ends the scroller's fling, in Chrome). Its tint (an anchor's
// `edgeTint`) shows at rest too. A hard one's backing, untinted, its
// scroller's own background (`--uikit-viewport-edge-backing`, read from it:
// matching the page, as its background changes), or, the scroller without
// one, its surface's or the system background (see style.css).

type BlockEdge = 'block-start' | 'block-end';

/**
 * On a scroller: its start's and its end's progress (see `progressOf`), for
 * its own styles (e.g. a mask; its edge effect's on the effect).
 */
const scrollerProgress: Record<BlockEdge, string> = {
  'block-end': '--uikit-viewport-edge-end-progress',
  'block-start': '--uikit-viewport-edge-start-progress',
};

/** How far content scrolls under the bars for the effect to show (px). */
const ramp = 16;

/**
 * How far content's scrolled under an edge's bars, 0 to 1 (see `ramp`); a
 * pixel's none (a page bouncing always scrolls by one, see Page); pulled
 * past an end, as at that end.
 */
const progressOf = (scroller: Element, edge: BlockEdge) => {
  const range = Math.max(scroller.scrollHeight - scroller.clientHeight, 0);
  // (Pulled past an end, bouncing: as at that end. A change during a
  // bounce ends it on iOS: the page let go while still pulled.)
  const position = Math.min(Math.max(scroller.scrollTop, 0), range);
  const under = edge === 'block-start' ? position : range - position;
  return Math.min(Math.max((under - 1) / ramp, 0), 1);
};

/**
 * Its progress (see `progressOf`), and how far beyond the bars the edge
 * elements stuck to them reach (px, from the bars' inner side, `line`):
 * measured as the scroller scrolls or resizes, and as they change.
 */
const useMeasure = (
  layer: RefObject<HTMLDivElement | null>,
  line: RefObject<HTMLDivElement | null>,
  scroller: RefObject<HTMLElement | null>,
  edge: BlockEdge,
) => {
  useLayoutEffect(() => {
    const { current: element } = scroller;
    if (!element) return undefined;
    let frame = 0;
    let written = '';

    const measure = () => {
      frame = 0;
      // (Not rendered, e.g. a hidden tab's page: kept as last measured,
      // its sizes none, see the observer below.)
      if (element.getClientRects().length === 0) return;
      const progress = String(progressOf(element, edge));
      // (Also the scroller's: e.g. a sheet's content masked under its
      // header as far, see Sheet. Only as it changes: written each frame,
      // it'd be a change of the page's each frame, for whatever observes
      // them, e.g. Glass' sampler.)
      if (element.style.getPropertyValue(scrollerProgress[edge]) !== progress) {
        element.style.setProperty(scrollerProgress[edge], progress);
      }
      const { current: target } = layer;
      const lineRect = line.current?.getBoundingClientRect();
      if (!target || !lineRect) return;
      let extent = 0;
      for (const stuck of edgeElementsIn(element, edge)) {
        const box = stuck.getBoundingClientRect();
        if (edge === 'block-start' && box.top <= lineRect.top + 1) {
          extent = Math.max(extent, box.bottom - lineRect.top);
        }
        if (edge === 'block-end' && box.bottom >= lineRect.top - 1) {
          extent = Math.max(extent, lineRect.top - box.top);
        }
      }
      const value = `${String(Math.round(extent))}px`;
      if (`${progress} ${value}` === written) return;
      written = `${progress} ${value}`;
      target.style.setProperty('--uikit-viewport-edge-progress', progress);
      target.style.setProperty('--uikit-viewport-edge-extent', value);
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };

    measure();
    element.addEventListener('scroll', schedule, { passive: true });
    // (Resized, or shown again: measured before it paints, so a page shown
    // (e.g. a tab's) doesn't paint a frame without its effects first. Its
    // content resized too (its children, as they come and go): its range
    // changes, the scroller's size not, e.g. its end's padding as its bar's
    // measured, after it first rendered.)
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      measure();
    });
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    const children = new MutationObserver((records) => {
      for (const { addedNodes } of records) {
        for (const node of addedNodes) {
          if (node instanceof Element) observer.observe(node);
        }
      }
    });
    children.observe(element, { childList: true });
    const unsubscribe = subscribeEdgeElements(schedule);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener('scroll', schedule);
      observer.disconnect();
      children.disconnect();
      unsubscribe();
      element.style.removeProperty(scrollerProgress[edge]);
    };
  }, [edge, layer, line, scroller]);
};

/** A background color painting nothing (`transparent`, alpha 0). */
const isClear = (color: string) =>
  color === 'transparent' ||
  (color.startsWith('rgba(') && color.replaceAll(' ', '').endsWith(',0)'));

/** An element's background color (computed; painting nothing, empty). */
const backgroundOf = (element: Element) => {
  const color = getComputedStyle(element).backgroundColor;
  return isClear(color) ? '' : color;
};

/**
 * The scroller's own background (computed: its class's, its style's, its
 * color scheme's) on the layer, as `--uikit-viewport-edge-backing` (a hard
 * effect's backing, see style.css); none painted, none set. Read again as
 * the scroller's attributes change (its inline background, not its other
 * styles: written as it scrolls), a color scheme's set within the
 * document, or the color scheme or contrast changes (see `useSettings`:
 * the system's, or a provider's).
 */
const useBacking = (
  layer: RefObject<HTMLDivElement | null>,
  scroller: RefObject<HTMLElement | null>,
  isHard: boolean,
) => {
  // (Read again as the color scheme or contrast changes, the system's or a
  // provider's: the effect's dependencies.)
  const { colorScheme, contrast } = useSettings();
  useLayoutEffect(() => {
    const { current: element } = scroller;
    const { current: target } = layer;
    if (!element || !target || !isHard) return undefined;
    let inline = '';
    let frame = 0;

    const read = () => {
      frame = 0;
      inline = element.style.background + element.style.backgroundColor;
      const backing = backgroundOf(element);
      if (backing === '') {
        target.style.removeProperty('--uikit-viewport-edge-backing');
      } else {
        target.style.setProperty('--uikit-viewport-edge-backing', backing);
      }
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(read);
    };

    read();
    const own = new MutationObserver((records) => {
      const isStyleOnly = records.every(
        ({ attributeName }) => attributeName === 'style',
      );
      if (
        isStyleOnly &&
        element.style.background + element.style.backgroundColor === inline
      ) {
        return;
      }
      schedule();
    });
    own.observe(element, { attributes: true });
    const schemes = new MutationObserver(schedule);
    schemes.observe(document.documentElement, {
      attributeFilter: ['data-color-scheme'],
      subtree: true,
    });
    return () => {
      cancelAnimationFrame(frame);
      own.disconnect();
      schemes.disconnect();
      target.style.removeProperty('--uikit-viewport-edge-backing');
    };
  }, [colorScheme, contrast, isHard, layer, scroller]);
};

const Layer: FunctionComponent<{
  edge: BlockEdge;
  scroller: RefObject<HTMLElement | null>;
}> = ({ edge, scroller }) => {
  const effect = useEdgeEffectOf(edge);
  const layer = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  useMeasure(layer, line, scroller, edge);
  // (Transparency reduced with solid headers, a provider's: a soft or
  // veiled one hard, the bars solid, as their glass, see Glass. Reduced
  // alone, as the system's, soft or veiled still.)
  const { reducedTransparency } = useSettings();
  const kind =
    reducedTransparency === 'solidHeaders' &&
    (effect?.effect === 'soft' || effect?.effect === 'veiled')
      ? 'hard'
      : effect?.effect;
  // (A veiled one's veil, a hard one's backing: its scroller's own.)
  useBacking(layer, scroller, kind === 'hard' || kind === 'veiled');

  if (!effect) return null;

  return (
    <div
      ref={layer}
      aria-hidden="true"
      className="uikit-viewport-edge-effect"
      data-edge={edge}
      data-edge-effect={kind}
      data-edge-tinted={effect.tint ? '' : undefined}
      data-keyboard={effect.keyboard}
      data-viewport-part="edge-effect"
      style={{
        '--uikit-viewport-edge-size': `${String(effect.size)}px`,
        '--uikit-viewport-edge-tint': effect.tint,
      }}
    >
      <div
        ref={line}
        className="uikit-viewport-edge-line"
      />
    </div>
  );
};

/**
 * A scroller's edge effects (see above): render it in the scroller,
 * given its element (internal; `Page.Root`'s, a sheet's content's, the
 * content layer's).
 */
export const EdgeEffects: FunctionComponent<{
  scroller: RefObject<HTMLElement | null>;
}> = ({ scroller }) => {
  const [isHolding, setHolding] = useState(false);

  useLayoutEffect(() => {
    const resolve = () => {
      const { current: element } = scroller;
      setHolding(element ? holdsScroller(element) : false);
    };
    resolve();
    return subscribeScrollers(resolve);
  }, [scroller]);

  if (isHolding) return null;

  return (
    <>
      <Layer
        edge="block-start"
        scroller={scroller}
      />
      <Layer
        edge="block-end"
        scroller={scroller}
      />
    </>
  );
};
