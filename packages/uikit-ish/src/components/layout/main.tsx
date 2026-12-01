import './style.css';

import {
  createContext,
  forwardRef,
  FunctionComponent,
  KeyboardEvent,
  PointerEvent,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { cn, useForwardedRef, useHeldTouch, withStyle } from '../utils/main.js';
import { ViewportScopeContext } from '../viewport/main.js';
import type {
  LayoutColumnProps,
  LayoutRootProps,
  LayoutSwipeAreaProps,
} from './props.js';

export type {
  LayoutColumnOpenChangeDetails,
  LayoutColumnProps,
  LayoutRootProps,
  LayoutSwipeAreaProps,
} from './props.js';

// Layouts: columns side by
// side, filling their container (e.g. `Viewport.Content`): a sidebar, a list, a
// detail; each its own scroll container (put a `Page` in it). A column takes a
// size (the app's, in px; between `minSize` and `maxSize`), or shares the free
// space with the other flexible ones; a `resizable` one is resized by dragging
// its divider (or arrow keys on it). Columns are divided by a hairline in
// `separator`.
//
// Compact (e.g. on a phone, by the size class, `useSizeClass`: the app's
// choice), a column can be a `Drawer` instead (e.g. a sidebar), over the
// others from its side, hidden until opened: the app renders one or the
// other.
//
// Floating (a column's `floating`, e.g. for a `Sidebar`), a column
// floats over the others at the layout's start, which span the whole layout
// underneath it; a column next to it can keep its content clear of it
// (`clearFloating`: its pages' content and its bars' inset by the floating
// column's size, their backgrounds running underneath it).
//
// Behind it all, where columns have no background of their own, what's
// behind the layout: e.g. a `Viewport.Background` (the screen's), or the
// app's own (its root's CSS background, an element behind it).
//
// Each column is the containing block of its fixed layers (e.g. a header's
// bar, in a `Viewport.BlockStart`): they span it, not the screen.
//
// Open or closed (`open`, the app's state; e.g. a sidebar hidden by a
// button in its toolbar, shown again by one in the content's bars):
// closed, a column slides out (a floating one off its edge; the others at
// their size, by a negative margin, the columns beside them taking their
// place, their content never squeezed), keeping its size for when it opens
// again; inert, and hidden once out. A `clearFloating` column's inset
// follows a floating one's slide frame by frame (`useFloatingSize`).
// Transitions only while a column opens or closes (`data-transitioning`
// on the root, until its own have finished), not as it's first laid out,
// nor resized; then its layout's scrollers are drawn anew
// (`repaintScrollers`).

/**
 * A swipe opening a closed column released this quick (px/ms, over its
 * last 100ms) opens it, however far it got (see `SwipeArea`).
 */
const flingVelocity = 0.3;
const flingWindow = 100;

/** A column, for its swipe area (see `SwipeArea`). */
type ColumnContextValue = {
  /** Its element, once it's mounted (for its swipe area's place). */
  element: HTMLDivElement | null;
  isFloating: boolean;
  isOpen: boolean;
  /** Its smallest size (px): its size open, without one given. */
  minSize: number;
  open: (event: PointerEvent<HTMLDivElement>) => void;
  /** Its size (px), if it has one. */
  size: number | undefined;
};

const ColumnContext = createContext<ColumnContextValue | undefined>(undefined);

/** How far an arrow key resizes (Shift: further). */
const keyStep = 10;
const keyStepLarge = 50;

// Leading to trailing: wider towards the end (right to left: the left).
const towardsEnd = (element: HTMLElement) =>
  getComputedStyle(element).direction === 'rtl' ? -1 : 1;

const clamp = (size: number, min: number, max: number) =>
  Math.min(Math.max(size, min), max);

/**
 * How much of a floating column shows in its layout (px): as it slides
 * in or out, its visible part.
 */
const visibleSize = (column: HTMLElement, root: HTMLElement) => {
  const own = column.getBoundingClientRect();
  const layout = root.getBoundingClientRect();
  return Math.max(
    0,
    Math.round(
      towardsEnd(root) === 1
        ? own.right - layout.left
        : layout.right - own.left,
    ),
  );
};

/**
 * Publishes a floating column's size (regular) as
 * `--uikit-layout-floating-size` on its layout, as it changes (e.g.
 * resized), for the columns clear of it; closed, none. Opening or closing,
 * its visible part, frame by frame, until its slide has finished: the
 * columns clear of it following it. (Not a transition of a registered,
 * inherited property: see the docs' iOS Quirks, moving values and memory.
 * This one, inherited by a whole column, moves only while a sidebar opens
 * or closes, a few hundred milliseconds now and then, not on every
 * navigation.)
 */
const useFloatingSize = (
  columnRef: { current: HTMLDivElement | null },
  isFloating: boolean,
  isOpen: boolean,
) => {
  const wasOpen = useRef(isOpen);
  useLayoutEffect(() => {
    const { current: column } = columnRef;
    const root = column?.parentElement;
    if (!column || !root || !isFloating) return undefined;

    const property = '--uikit-layout-floating-size';
    const publish = (size: number) =>
      root.style.setProperty(property, `${String(size)}px`);

    let frame = 0;
    const settle = () => {
      frame = 0;
      if (isOpen) publish(column.getBoundingClientRect().width);
      else publish(0);
    };
    if (wasOpen.current === isOpen) {
      if (!isOpen) publish(0);
    } else {
      wasOpen.current = isOpen;
      // (After the style change starts its slide.)
      const follow = () => {
        if (column.getAnimations().length === 0) {
          settle();
          return;
        }
        publish(visibleSize(column, root));
        frame = requestAnimationFrame(follow);
      };
      frame = requestAnimationFrame(follow);
    }

    const resizeObserver = new ResizeObserver(([entry]) => {
      // (Not while it slides: followed, see above.)
      if (!isOpen || frame) return;
      publish(entry?.borderBoxSize[0]?.inlineSize ?? 0);
    });
    resizeObserver.observe(column);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      root.style.removeProperty(property);
    };
  }, [columnRef, isFloating, isOpen]);
};

/**
 * Its scrollers (pages, content layers) drawn anew, once a column has
 * opened or closed: iOS keeps the tiles it drew ahead of what's shown, off
 * screen, as they were before (e.g. the content beside a sidebar hidden,
 * inset as it was, for good). Each given a layer of its own for two frames
 * (`will-change`), its tiles then drawn afresh: at rest, after the slide
 * (not during a scroll, see iOS Quirks: layers changing under one).
 */
const repaintScrollers = (root: HTMLElement) => {
  const scrollers = Array.from(
    root.querySelectorAll<HTMLElement>(
      '.uikit-page-root, .uikit-viewport-content',
    ),
  );
  for (const scroller of scrollers) scroller.style.willChange = 'transform';
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      for (const scroller of scrollers) {
        scroller.style.removeProperty('will-change');
      }
    }),
  );
};

/**
 * Opening or closing (not as it's first laid out): its layout marked
 * transitioning (`data-transitioning`) until its own transitions have
 * finished (none, e.g. with reduced motion: at once). Closing, a column
 * that isn't floating keeps its size as it moves out (`--uikit-layout-
 * column-closing-size`, see style.css): its size as last laid out
 * open (observed; not measured then, which would lay it out closed before
 * it's marked, its change not transitioned).
 */
const useOpenTransition = (
  columnRef: { current: HTMLDivElement | null },
  isOpen: boolean,
) => {
  // Marked in the same commit as its change (`data-moving`, see style.css):
  // its transitions there before anything reads its style (e.g. another
  // part's layout effect measuring before the one below marks the root:
  // it would open or close at once), until they've finished.
  const [wasOpenShown, setWasOpenShown] = useState(isOpen);
  const [isMoving, setIsMoving] = useState(false);
  if (wasOpenShown !== isOpen) {
    setWasOpenShown(isOpen);
    setIsMoving(true);
  }

  const openSize = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    const { current: column } = columnRef;
    if (!column || !isOpen) return undefined;
    const resizeObserver = new ResizeObserver(([entry]) => {
      openSize.current = entry?.borderBoxSize[0]?.inlineSize;
    });
    resizeObserver.observe(column);
    return () => resizeObserver.disconnect();
  }, [columnRef, isOpen]);

  const wasOpen = useRef(isOpen);
  useLayoutEffect(() => {
    const { current: column } = columnRef;
    const root = column?.parentElement;
    if (!column || !root || wasOpen.current === isOpen) return undefined;
    wasOpen.current = isOpen;

    root.toggleAttribute('data-transitioning', true);
    if (!isOpen && openSize.current !== undefined) {
      column.style.setProperty(
        '--uikit-layout-column-closing-size',
        `${String(openSize.current)}px`,
      );
    }
    let isCancelled = false;
    // (After the style change starts them.)
    const frame = requestAnimationFrame(() => {
      Promise.allSettled(
        column.getAnimations().map(({ finished }) => finished),
      ).then(() => {
        if (isCancelled) return;
        delete root.dataset.transitioning;
        if (isOpen) {
          column.style.removeProperty('--uikit-layout-column-closing-size');
        }
        setIsMoving(false);
        repaintScrollers(root);
      });
    });

    return () => {
      isCancelled = true;
      cancelAnimationFrame(frame);
      delete root.dataset.transitioning;
    };
  }, [columnRef, isOpen]);

  return isMoving;
};

/**
 * A resizable column's divider, at its end: a 10px hit area over the
 * hairline (a keyboard-focusable separator), dragged (or its keys) to
 * resize it; with `closeOnDrag`, dragged past half its smallest size to
 * close it (see `LayoutColumnProps`).
 */
const Divider: FunctionComponent<{
  closeOnDrag: boolean;
  isDragging: boolean;
  maxSize: number;
  minSize: number;
  onDraggingChange: (isDragging: boolean) => void;
  onOpenChange: (open: boolean, event: PointerEvent<HTMLDivElement>) => void;
  onResize: (size: number) => void;
  size: number | undefined;
}> = ({
  closeOnDrag,
  isDragging,
  maxSize,
  minSize,
  onDraggingChange,
  onOpenChange,
  onResize,
  size,
}) => {
  const dragRef = useRef<
    | { isClosed: boolean; pointerId: number; size: number; x: number }
    | undefined
  >(undefined);

  // Its column's current size: the given one, or (flexible) as laid out.
  const sizeOf = (divider: HTMLElement) =>
    size ?? divider.parentElement?.getBoundingClientRect().width ?? minSize;

  return (
    <div
      aria-orientation="vertical"
      aria-valuemax={Number.isFinite(maxSize) ? maxSize : undefined}
      aria-valuemin={minSize}
      aria-valuenow={size}
      className="uikit-layout-divider"
      data-dragging={isDragging ? '' : undefined}
      data-layout-part="divider"
      role="separator"
      tabIndex={0}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        const step = event.shiftKey ? keyStepLarge : keyStep;
        const direction = towardsEnd(event.currentTarget);
        const current = sizeOf(event.currentTarget);
        const sizes: Record<string, number> = {
          ArrowLeft: current - step * direction,
          ArrowRight: current + step * direction,
          End: maxSize,
          Home: minSize,
        };
        const next = sizes[event.key];
        if (next === undefined || !Number.isFinite(next)) return;
        event.preventDefault();
        onResize(next);
      }}
      onLostPointerCapture={() => {
        dragRef.current = undefined;
        onDraggingChange(false);
      }}
      onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = {
          isClosed: false,
          pointerId: event.pointerId,
          size: sizeOf(event.currentTarget),
          x: event.clientX,
        };
        onDraggingChange(true);
      }}
      onPointerMove={(event: PointerEvent<HTMLDivElement>) => {
        const { current: drag } = dragRef;
        if (drag?.pointerId !== event.pointerId) return;
        const moved =
          (event.clientX - drag.x) * towardsEnd(event.currentTarget);
        const next = drag.size + moved;
        // (Past half its smallest size: closed, its size as the drag
        // started; back again, open, at its smallest size or more.)
        const isPast = closeOnDrag && next < minSize / 2;
        if (isPast !== drag.isClosed) {
          drag.isClosed = isPast;
          if (isPast) onResize(drag.size);
          onOpenChange(!isPast, event);
        }
        if (!isPast) onResize(next);
      }}
    />
  );
};

/** A column side by side: sized (resizable), or sharing the free space. */
const Column = forwardRef<HTMLDivElement, LayoutColumnProps>(
  (
    {
      className,
      children,
      clearFloating = false,
      closeOnDrag = false,
      defaultOpen = true,
      defaultSize,
      floating = false,
      maxSize = Infinity,
      minSize = 240,
      onOpenChange,
      onSizeChange,
      open: controlledOpen,
      resizable = false,
      size: controlledSize,
      style,
      ...props
    },
    forwardedRef,
  ) => {
    const ref = useForwardedRef(forwardedRef);
    const [ownOpen, setOwnOpen] = useState(defaultOpen);
    const isOpen = controlledOpen ?? ownOpen;
    useFloatingSize(ref, floating, isOpen);
    const isMoving = useOpenTransition(ref, isOpen);
    const [ownSize, setOwnSize] = useState(defaultSize);
    const size = controlledSize ?? ownSize;
    const [isDragging, setIsDragging] = useState(false);

    const resize = (next: number) => {
      const clamped = clamp(Math.round(next), minSize, maxSize);
      setOwnSize(clamped);
      onSizeChange?.(clamped);
    };

    // Opened or closed by its divider (see `closeOnDrag`), or opened by its
    // swipe area: told; its own state, uncontrolled.
    const setOpen = (
      next: boolean,
      event: PointerEvent<HTMLDivElement>,
      reason: 'divider-drag' | 'swipe' = 'divider-drag',
    ) => {
      onOpenChange?.(next, { event, reason });
      if (controlledOpen === undefined) setOwnOpen(next);
    };
    const [element, setElement] = useState<HTMLDivElement | null>(null);
    const columnContext: ColumnContextValue = {
      element,
      isFloating: floating,
      isOpen,
      minSize,
      open: (event) => setOpen(true, event, 'swipe'),
      size,
    };

    const columnStyle = withStyle(
      {
        '--uikit-layout-column-flex':
          size === undefined ? undefined : `0 0 ${String(size)}px`,
        '--uikit-layout-column-size':
          size === undefined ? undefined : `${String(size)}px`,
        '--uikit-layout-column-max': Number.isFinite(maxSize)
          ? `${String(maxSize)}px`
          : undefined,
        '--uikit-layout-column-min': `${String(minSize)}px`,
      },
      style,
    );

    // Its anchors' scope: fixed to it (`contain: layout`, see Viewport.Padding).
    const [scope] = useState(() => ({}));

    return (
      <ColumnContext.Provider value={columnContext}>
        <ViewportScopeContext.Provider value={scope}>
          <div
            ref={(node) => {
              ref.current = node;
              setElement(node);
            }}
            data-clear-floating={clearFloating ? '' : undefined}
            data-closed={isOpen ? undefined : ''}
            data-floating={floating ? '' : undefined}
            data-layout-part="column"
            data-moving={isMoving ? '' : undefined}
            data-resizable={resizable ? '' : undefined}
            // (Closed by a drag still going on: not inert until it ends, its
            // divider still dragged (and so it may open again).)
            inert={!isOpen && !isDragging}
            style={columnStyle}
            {...props}
            className={cn('uikit-layout-column', className)}
          >
            {children}
            {resizable ? (
              <Divider
                closeOnDrag={closeOnDrag}
                isDragging={isDragging}
                maxSize={maxSize}
                minSize={minSize}
                size={size}
                onDraggingChange={setIsDragging}
                onOpenChange={setOpen}
                onResize={resize}
              />
            ) : null}
          </div>
        </ViewportScopeContext.Provider>
      </ColumnContext.Provider>
    );
  },
);

/** The layout's edge a column comes in from: its start; a last one's, its end. */
const edgeOf = (column: HTMLElement): 'end' | 'start' => {
  if (Object.hasOwn(column.dataset, 'floating')) return 'start';
  const columns = Array.from(
    column.parentElement?.querySelectorAll(
      ':scope > [data-layout-part="column"]',
    ) ?? [],
  );
  return columns.length > 1 && columns.at(-1) === column ? 'end' : 'start';
};

/**
 * A closed column's swipe area (in it; shown in its layout, outside it, at
 * the edge it comes in from: its own is inert, closed): a strip there,
 * dragged to pull the column in under the finger (as far as it's dragged,
 * see style.css), let go past half its size (or flung) opening it (its
 * `onOpenChange`, reason `swipe`), else back. Open, nothing. Its swipes
 * its own (`touch-action`).
 */
const SwipeArea = forwardRef<HTMLDivElement, LayoutSwipeAreaProps>(
  ({ className, style, width = 20, ...props }, forwardedRef) => {
    const ref = useForwardedRef(forwardedRef);
    const column = useContext(ColumnContext);
    // (Its layout, and the edge its column comes in from, by its column's
    // place in it.)
    const root = column?.element?.parentElement ?? null;
    const edge = column?.element ? edgeOf(column.element) : 'start';
    // (Its column, for its handlers: as last rendered.)
    const columnRef = useRef<HTMLDivElement | null>(null);
    useLayoutEffect(() => {
      columnRef.current = column?.element ?? null;
    });
    const swipeRef = useRef<
      | {
          moves: [number, number][];
          pointerId: number;
          size: number;
          x: number;
        }
      | undefined
    >(undefined);
    // (Its touch its own, held or slow too: see `useHeldTouch`.)
    const isShown =
      Boolean(column?.element) && !column?.isOpen && root !== null;
    useHeldTouch(ref, isShown);

    if (!column?.element || column.isOpen || !root) return null;
    const { isFloating } = column;
    // (Its layout, for what's set on it: read from its column, not held.)
    const layoutOf = () => columnRef.current?.parentElement ?? undefined;

    // How far it's revealed, 0 to 1 (its layout's floating size, for the
    // columns clear of a floating one, following).
    const reveal = (amount: number) => {
      const { current: element } = columnRef;
      if (!element) return;
      element.style.setProperty('--uikit-layout-column-reveal', String(amount));
      const layout = layoutOf();
      if (isFloating && layout) {
        layout.style.setProperty(
          '--uikit-layout-floating-size',
          `${String(Math.round(amount * (swipeRef.current?.size ?? 0)))}px`,
        );
      }
    };
    // Let go: on (opened, its own transition from here, see style.css) or
    // back, its layout transitioning meanwhile.
    const release = (
      event: PointerEvent<HTMLDivElement>,
      isOpening: boolean,
    ) => {
      const { current: element } = columnRef;
      const layout = layoutOf();
      if (!element || !layout) return;
      layout.toggleAttribute('data-transitioning', true);
      delete element.dataset.revealing;
      element.style.removeProperty('--uikit-layout-column-reveal');
      if (isOpening) {
        column.open(event);
        return;
      }
      if (isFloating) {
        layout.style.setProperty('--uikit-layout-floating-size', '0px');
      }
      requestAnimationFrame(() => {
        Promise.allSettled(
          element.getAnimations().map(({ finished }) => finished),
        ).then(() => {
          if (!Object.hasOwn(element.dataset, 'revealing')) {
            delete layout.dataset.transitioning;
          }
        });
      });
    };
    const end = (event: PointerEvent<HTMLDivElement>) => {
      const { current: swipe } = swipeRef;
      if (swipe?.pointerId !== event.pointerId) return;
      swipeRef.current = undefined;
      const now = performance.now();
      const last = swipe.moves.at(-1)?.[1] ?? 0;
      const first = swipe.moves.find(([time]) => now - time < flingWindow);
      const velocity = first
        ? ((last - first[1]) * swipe.size) / Math.max(now - first[0], 1)
        : 0;
      release(
        event,
        event.type !== 'pointercancel' &&
          (last > 0.5 || velocity > flingVelocity),
      );
    };

    return createPortal(
      <div
        ref={ref}
        data-edge={edge}
        data-layout-part="swipe-area"
        style={withStyle(
          { '--uikit-layout-swipe-area-width': `${String(width)}px` },
          style,
        )}
        {...props}
        className={cn('uikit-layout-swipe-area', className)}
        onLostPointerCapture={end}
        onPointerCancel={end}
        onPointerUp={end}
        onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
          const { current: element } = columnRef;
          if (!element || event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          // (At the size it'll open at: given; flexible, as it closed, or
          // its smallest.)
          const closing = Number.parseFloat(
            element.style.getPropertyValue(
              '--uikit-layout-column-closing-size',
            ),
          );
          const size =
            column.size ??
            (Number.isFinite(closing) ? closing : column.minSize);
          element.style.setProperty(
            '--uikit-layout-column-closing-size',
            `${String(size)}px`,
          );
          swipeRef.current = {
            moves: [[performance.now(), 0]],
            pointerId: event.pointerId,
            size,
            x: event.clientX,
          };
          const layout = layoutOf();
          if (layout) delete layout.dataset.transitioning;
          element.dataset.revealing = '';
          reveal(0);
        }}
        onPointerMove={(event: PointerEvent<HTMLDivElement>) => {
          const { current: swipe } = swipeRef;
          if (swipe?.pointerId !== event.pointerId) return;
          const direction = towardsEnd(root) * (edge === 'end' ? -1 : 1);
          const moved = (event.clientX - swipe.x) * direction;
          const amount = clamp(moved / swipe.size, 0, 1);
          swipe.moves = [...swipe.moves.slice(-8), [performance.now(), amount]];
          reveal(amount);
        }}
      />,
      root,
    );
  },
);

/**
 * A layout: its columns side by side (floating ones over the others),
 * what's behind it showing where they have no background.
 */
const Root = forwardRef<HTMLDivElement, LayoutRootProps>(
  ({ className, separators = true, ...props }, ref) => (
    <div
      ref={ref}
      data-layout-part="root"
      data-separators={separators ? undefined : 'hidden'}
      {...props}
      className={cn('uikit-layout-root', className)}
    />
  ),
);

export const Layout = {
  Root,
  Column,
  SwipeArea,
};
