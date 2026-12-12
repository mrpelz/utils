import './style.css';

import type { Popover as BasePopover } from '@base-ui/react/popover';
import {
  type Context,
  createContext,
  CSSProperties,
  forwardRef,
  FunctionComponent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  PointerEventHandler,
  ReactNode,
  Ref,
  RefObject,
  TouchEventHandler,
  useCallback,
  useContext,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import type {
  DelayedLens,
  FloatingPanelProps,
  LogicalSide,
  PointerDrag,
  PointerDragHandlers,
  PointerHandler,
  PointerPosition,
  PortalContainer,
  SecondaryClickHandlers,
  SecondaryClickProps,
} from './props.js';

export type {
  ColorScheme,
  DelayedLens,
  FloatingPanelProps,
  FloatingSide,
  FloatingSize,
  LogicalSide,
  PointerDrag,
  PointerDragHandlers,
  PortalContainer,
  SecondaryClickProps,
} from './props.js';

/**
 * A floating panel's side and width (see `FloatingPanelProps`), for its
 * element: `data-side`, and `--uikit-floating-size` (its width, clamped by
 * its stylesheet to its room less its margins: `fill` its room's whole,
 * up to `maxSize`).
 */
export const floatingPanelAttributes = ({
  maxSize,
  side = 'inline-start',
  size = 375,
}: FloatingPanelProps): {
  'data-side': NonNullable<FloatingPanelProps['side']>;
  style: { '--uikit-floating-size': string };
} => {
  // (`fill`: its room's whole, or up to `maxSize`.)
  const fill = maxSize === undefined ? '100%' : `${String(maxSize)}px`;

  return {
    'data-side': side,
    style: {
      '--uikit-floating-size': size === 'fill' ? fill : `${String(size)}px`,
    },
  };
};

/**
 * Joins CSS class name strings, dropping empty entries and duplicates.
 *
 * @example mergeClassNames('a b', undefined, 'b c') // 'a b c'
 */
export const mergeClassNames = (
  ...classNames: (string | undefined)[]
): string | undefined => {
  const result = new Set<string>();

  for (const className of classNames) {
    if (!className?.length) continue;

    for (const singleCSSClass of className.split(' ')) {
      if (singleCSSClass.length === 0 || result.has(singleCSSClass)) continue;

      result.add(singleCSSClass);
    }
  }

  return result.size > 0 ? Array.from(result).join(' ') : undefined;
};

/**
 * A part's own class name, merged with the `className` it's given: a
 * string, or (a Base UI part's) a function of its state.
 *
 * @example <span className={cn('uikit-menu-icon', className)} />
 */
export const cn: {
  (
    name: string,
    className?: string | { readonly value: string | undefined },
  ): string;
  <State>(
    name: string,
    className?: string | ((state: State) => string | undefined),
  ): string | ((state: State) => string);
} = (name: string, className?: unknown) => {
  if (typeof className === 'function') {
    return ((state: unknown) =>
      mergeClassNames(
        name,
        (className as (state: unknown) => string | undefined)(state),
      ) ?? name) as never;
  }

  // (Preact's class names can be signals: anything with a `value`.)
  const value =
    typeof className === 'object' && className !== null
      ? (className as { value: string | undefined }).value
      : (className as string | undefined);

  return (mergeClassNames(name, value) ?? name) as never;
};

/**
 * Style properties (e.g. custom properties set from props) merged under an
 * element's own `style`: an object, or (Base UI's) a function of its state.
 */
export const withStyle = <Style,>(
  properties: Record<string, string | undefined>,
  style: Style,
): Style extends (state: never) => unknown
  ? (state: unknown) => CSSProperties
  : CSSProperties =>
  (typeof style === 'function'
    ? (state: unknown) => ({
        ...properties,
        ...(style as (state: unknown) => CSSProperties | undefined)(state),
      })
    : { ...properties, ...(style as CSSProperties | undefined) }) as never;

/**
 * A logical side as a Base UI positioner's `side` (which maps inline sides
 * itself, by the direction).
 */
export const positionerSide = (
  side: LogicalSide | undefined,
): 'bottom' | 'inline-end' | 'inline-start' | 'top' | undefined => {
  if (side === 'block-start') return 'top';
  if (side === 'block-end') return 'bottom';
  return side;
};

/**
 * Attribute that forces a color scheme regardless of the browser's
 * preference: on the root element (`<html>`, see `Styles`), or on any
 * element, for what's within it.
 */
export const colorSchemeAttribute = 'data-color-scheme';

/**
 * Where popups given no `container` are portaled into (their portals':
 * the `Alert`'s, `Sheet`'s, `ActionSheet`'s, `Menu`'s, `Popover`'s,
 * `Tooltip`'s, `ContextualMenu`'s), for what's within it; none: Base UI's
 * default, the body. E.g. a device's screen in a page of demos, or an
 * app's layer above its own.
 */
export const PortalContainerContext = createContext<
  PortalContainer | undefined
>(undefined);

/** A portal's container: its own, or else the provided one (see above). */
export const usePortalContainer = (
  container: PortalContainer | null | undefined,
): PortalContainer | null | undefined => {
  const provided = useContext(PortalContainerContext);

  return container === undefined ? provided : container;
};

/** A shadow root (server-side, none: no `ShadowRoot`, e.g. prerendering). */
const isShadowRoot = (node: unknown): node is ShadowRoot =>
  typeof ShadowRoot !== 'undefined' && node instanceof ShadowRoot;

type CollisionProps = Pick<
  BasePopover.Positioner.Props,
  'collisionBoundary' | 'collisionPadding'
>;

/**
 * A positioner's collision defaults (Popover's, Menu's, Tooltip's,
 * ActionSheet's): within its portal's container (e.g. a device's screen in a
 * page of demos; else the clipping ancestors), `padding` clear of its safe
 * area (the container's `--uikit-safe-area-inset-*`, the window's `env()`
 * by default, see styles.css), so it shifts and shrinks to fit inside it;
 * at the bottom, less what the keyboard covers (`keyboardInset`, px, see
 * Viewport: the home indicator under it, as the anchors' padding is).
 * Either given, it wins.
 */
export const useCollision = (
  { collisionBoundary, collisionPadding }: CollisionProps,
  padding = 8,
  keyboardInset = 0,
): CollisionProps => {
  const container = usePortalContainer(undefined);
  const resolved =
    container && 'current' in container ? container.current : container;
  const element = isShadowRoot(resolved) ? resolved.host : resolved;

  if (collisionPadding !== undefined || typeof document === 'undefined') {
    return {
      collisionBoundary: collisionBoundary ?? element ?? undefined,
      collisionPadding: collisionPadding ?? padding,
    };
  }

  const style = getComputedStyle(element ?? document.documentElement);
  const inset = (side: 'bottom' | 'left' | 'right' | 'top') =>
    Number.parseFloat(
      style.getPropertyValue(`--uikit-safe-area-inset-${side}`),
    ) || 0;

  return {
    collisionBoundary: collisionBoundary ?? element ?? undefined,
    collisionPadding: {
      bottom: padding + Math.max(0, inset('bottom') - keyboardInset),
      left: padding + inset('left'),
      right: padding + inset('right'),
      top: padding + inset('top'),
    },
  };
};

type CollisionAvoidance = BasePopover.Positioner.Props['collisionAvoidance'];

/**
 * A positioner's growing (Menu's, Popover's, ActionSheet's, EditMenu's):
 * rather than scroll in the room on its side, its popup grows. On its
 * side if it fits there, else on the other (Base UI's flip, by `base`);
 * fitting on neither (its popup held at its room's height,
 * `--available-height`), shifted instead (`side: 'shift'`, while that
 * positioner is shown): in its collision boundary (see `useCollision`),
 * over its anchor as far as it needs, as tall as the boundary lets it be
 * (taller, it scrolls after all). Returns its collision avoidance, its
 * ref (also setting `ref`, if given: e.g. the component's own) and whether
 * it's shifted (e.g. for an arrow, which then can't point from its side).
 */
export const useGrowAvoidance = (
  base: CollisionAvoidance = {},
  ref?: { current: HTMLElement | null },
): [CollisionAvoidance, (element: HTMLElement | null) => void, boolean] => {
  const [positioner, setPositioner] = useState<HTMLElement | null>(null);
  // The positioner shifted (another one, e.g. reopened: not yet).
  const [shifted, setShifted] = useState<HTMLElement | null>(null);
  const isShifted = shifted !== null && shifted === positioner;

  const setRef = useCallback(
    (element: HTMLElement | null) => {
      if (ref) ref.current = element;
      setPositioner(element);
    },
    [ref],
  );

  useLayoutEffect(() => {
    if (isShifted || !positioner) return undefined;
    const check = () => {
      // (Measured, in px: not yet, Base UI's seed, `100vh`.)
      const value = positioner.style.getPropertyValue('--available-height');
      const room = value.endsWith('px') ? Number.parseFloat(value) : 0;
      // Its popup: its tallest child (beside focus guards).
      const popup = Math.max(
        0,
        ...[...positioner.children].map((child) =>
          child instanceof HTMLElement ? child.offsetHeight : 0,
        ),
      );
      if (room > 0 && popup >= room - 1) setShifted(positioner);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(positioner);
    return () => observer.disconnect();
  }, [isShifted, positioner]);

  // (Shifting on its side, its alignment shifts too, or stays.)
  return [
    isShifted
      ? {
          align: base.align === 'none' ? 'none' : 'shift',
          fallbackAxisSide: base.fallbackAxisSide,
          side: 'shift',
        }
      : base,
    setRef,
    isShifted,
  ];
};

/** A frame at 60 Hz, in ms: what `edgeScrollDelta`'s speed is per. */
const frameDuration = 1000 / 60;

/**
 * How far to scroll in a frame while a pointer drags near an end of a
 * scrolling area (as text selections scroll): within `edge` of its start
 * (`-`) or end (`+`), faster closer to it, at most `speed` (per 60 Hz frame)
 * at or beyond it; for the frame's `elapsed` ms, so as fast at any frame
 * rate (see `frameElapsed`).
 *
 * @param position the pointer's position along the area
 * @param start the area's start edge, along the same axis
 * @param end the area's end edge
 * @param elapsed the time since the last frame
 */
export const edgeScrollDelta = (
  position: number,
  start: number,
  end: number,
  elapsed = frameDuration,
  edge = 48,
  speed = 16,
): number => {
  const towardsStart = Math.min(1, (start + edge - position) / edge);
  const towardsEnd = Math.min(1, (position - end + edge) / edge);
  // At most a few frames' worth (e.g. after the page was hidden).
  const frames = Math.min(elapsed, 4 * frameDuration) / frameDuration;

  if (towardsStart > 0) return -towardsStart * speed * frames;
  if (towardsEnd > 0) return towardsEnd * speed * frames;
  return 0;
};

/**
 * Measures the time between animation frames (for `edgeScrollDelta`): call
 * with each frame's timestamp.
 */
export const frameElapsed = (): ((time: number) => number) => {
  let last: number | undefined;

  return (time: number) => {
    const elapsed = last === undefined ? frameDuration : time - last;
    last = time;
    return elapsed;
  };
};

/**
 * Renders `children`, but takes up the size of the largest of `children` and
 * `reserve` (e.g. a value's widest formatted values): the reserves are hidden
 * copies in the same grid cell, so the size is found by layout, in the actual
 * font, without measuring. The parent must be a grid (`display: grid`), and
 * places the content with `justify-items`/`align-items`.
 */
export const Reserve: FunctionComponent<{
  children: ReactNode;
  reserve: readonly ReactNode[];
}> = ({ children, reserve }) => (
  <>
    <span
      className="uikit-utils-reserve-layer"
      data-utils-part="reserve-layer"
    >
      {children}
    </span>
    {reserve.map((node, index) => (
      <span
        // Reserves are only ever replaced as a whole.
        key={index}
        aria-hidden="true"
        className="uikit-utils-reserve-layer uikit-utils-reserve-hidden"
        data-utils-part="reserve-layer"
      >
        {node}
      </span>
    ))}
  </>
);

/** How long a touch is held for a secondary click (a long press). */
const longPressDuration = 500;
/** How far (px) a long press may move (farther, it's a drag or a scroll). */
const longPressSlop = 10;

/**
 * Props with `onSecondaryClick` (see `SecondaryClickProps`) turned into
 * event handlers (chaining the props' own), for a button-like element.
 */
export const useSecondaryClick = <Props extends SecondaryClickProps>(
  props: Props,
): Omit<Props, 'onSecondaryClick'> => {
  const pressRef = useRef<
    | {
        pointerId: number;
        timer: ReturnType<typeof setTimeout>;
        x: number;
        y: number;
      }
    | undefined
  >(undefined);
  // Whether a touch is held (its `contextmenu`, see `onPointerDown`).
  const heldRef = useRef(false);
  // Whether the current press made one (its click, and Android's context
  // menu event, don't follow).
  const firedRef = useRef(false);

  const { onSecondaryClick, ...rest } = props;
  if (!onSecondaryClick) return rest;

  const handlers = rest as SecondaryClickHandlers;
  const cancel = () => {
    clearTimeout(pressRef.current?.timer);
    pressRef.current = undefined;
  };

  return {
    ...rest,
    onClickCapture: (event: ReactMouseEvent<HTMLElement>) => {
      handlers.onClickCapture?.(event);
      if (!firedRef.current) return;
      firedRef.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
      handlers.onContextMenu?.(event);
      if (handlers.disabled) return;
      event.preventDefault();
      if (firedRef.current) return;
      // A touch held (Android's own `contextmenu`: instead of the timer's).
      if (pressRef.current || heldRef.current) {
        cancel();
        firedRef.current = true;
      }
      onSecondaryClick(event);
    },
    // Taken over (e.g. by a drag of its container's).
    onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => {
      handlers.onLostPointerCapture?.(event);
      if (event.pointerId === pressRef.current?.pointerId) cancel();
    },
    onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => {
      handlers.onPointerCancel?.(event);
      cancel();
    },
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      handlers.onPointerDown?.(event);
      firedRef.current = false;
      cancel();
      if (
        handlers.disabled ||
        event.pointerType !== 'touch' ||
        !event.isPrimary
      ) {
        return;
      }
      const element = event.currentTarget;
      const { clientX, clientY, pointerId } = event;
      pressRef.current = {
        pointerId,
        // Held: a `contextmenu` of the touch, as a right click's.
        timer: setTimeout(() => {
          pressRef.current = undefined;
          heldRef.current = true;
          try {
            element.dispatchEvent(
              new PointerEvent('contextmenu', {
                bubbles: true,
                cancelable: true,
                clientX,
                clientY,
                isPrimary: true,
                pointerId,
                pointerType: 'touch',
                view: element.ownerDocument.defaultView,
              }),
            );
          } finally {
            heldRef.current = false;
          }
        }, longPressDuration),
        x: clientX,
        y: clientY,
      };
    },
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
      handlers.onPointerMove?.(event);
      const { current: press } = pressRef;
      if (press?.pointerId !== event.pointerId) return;
      const moved = Math.hypot(
        event.clientX - press.x,
        event.clientY - press.y,
      );
      if (moved > longPressSlop) cancel();
    },
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => {
      handlers.onPointerUp?.(event);
      cancel();
    },
  } as Omit<Props, 'onSecondaryClick'>;
};

/**
 * `Component`, taking `onSecondaryClick` (see `useSecondaryClick`). (Typed
 * loosely inside: Base UI's `ref` types, unions with their own callbacks,
 * take no forwarded ref.)
 */
export const withSecondaryClick = <Props extends SecondaryClickProps>(
  Component: FunctionComponent<Props>,
): FunctionComponent<Props> => {
  const Loose = Component as FunctionComponent<Record<string, unknown>>;

  return forwardRef<unknown, Omit<Props, 'ref'>>((props, ref) => (
    <Loose
      ref={ref}
      {...useSecondaryClick(props)}
    />
  )) as unknown as FunctionComponent<Props>;
};

// What a popup's first tabbable element can be (roughly: enabled, in the
// tab order).
const tabbable = [
  'a[href]',
  'button:not(:disabled)',
  'input:not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * A Base UI popup's `initialFocus` as its default (its first tabbable
 * element; opened by touch, or without one, the popup itself), but not
 * scrolling: Base UI focuses the element scrolling it into view, which
 * Safari does before the popup is in place, scrolling its content down.
 */
export const useInitialFocus = (
  popup: RefObject<HTMLElement | null>,
): ((openType: string) => boolean) =>
  useCallback(
    (openType: string) => {
      if (openType === 'touch') return true;
      const first = popup.current?.querySelector<HTMLElement>(tabbable);
      if (!first) return true;
      first.focus({ preventScroll: true });
      return false;
    },
    [popup],
  );

// The last input: a key pressed (Tab, arrows), or a pointer down (also a
// touch, wherever it focuses: e.g. beside a field, see
// `preventFocusShift`). Tracked from the module's load, in a browser.
let isKeyboardLast = false;
if (typeof window !== 'undefined') {
  window.addEventListener(
    'keydown',
    () => {
      isKeyboardLast = true;
    },
    { capture: true },
  );
  window.addEventListener(
    'pointerdown',
    () => {
      isKeyboardLast = false;
    },
    { capture: true },
  );
}

/**
 * Whether motion is reduced for an element, as its stylesheets see it (as
 * a `MediaQueryList`'s `matches`, read anew each time): the nearest
 * provider's override (its `data-uikit-reduced-motion`, or its portal's),
 * else, within a provider, the system's (its media query); outside one,
 * not (see Settings).
 */
export const reducedMotionOf = (
  element: Element,
): { readonly matches: boolean } => ({
  get matches() {
    const overridden = element.closest<HTMLElement>(
      '[data-uikit-reduced-motion]',
    );
    if (overridden) return overridden.dataset.uikitReducedMotion === 'true';
    return (
      element.closest('[data-uikit-settings]') !== null &&
      matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  },
});

/**
 * How a script's scroll of an element goes (also a drag's, let go):
 * smoothly, or, motion reduced, at once.
 */
export const smoothScrollOf = (element: Element): ScrollBehavior =>
  reducedMotionOf(element).matches ? 'instant' : 'smooth';

/**
 * Whether a focus now is the keyboard's (a key pressed last, not a
 * pointer): for a ring on keyboard focus only where `:focus-visible` can't
 * tell (a text field matches it however it's focused).
 */
export const isKeyboardFocus = (): boolean => isKeyboardLast;

/**
 * Returns an internal ref object for a `forwardRef` component's element that
 * is also exposed through the forwarded ref.
 */
export const useForwardedRef = <T,>(
  forwardedRef: Ref<T> | undefined = null,
): { current: T | null } => {
  const ref = useRef<T | null>(null);

  useImperativeHandle(forwardedRef, () => ref.current as T, []);

  return ref;
};

/**
 * A touch on `ref`'s element (while it's shown, `isShown`) its own, held
 * as long as it goes on: its default (a long press's selection or callout,
 * the page panned) cancelled from its start, by a listener that isn't
 * passive (React's and Preact's touch handlers are). Held still or slowly,
 * iOS otherwise takes it as a long press, its pointer cancelled (e.g. a
 * swipe area's swipe, snapping back). Nothing in it is tapped (no clicks
 * follow).
 *
 * Its start cancelled only once it's reached the window, after the
 * element's own handlers: one ignoring a start already cancelled (Base
 * UI's swipes, e.g. `Drawer.SwipeArea`'s) still takes it, whichever of
 * them was added first (Preact adds a handler again, after this one, once
 * it was taken away: e.g. a drawer's swipe area's, while it's open).
 */
export const useHeldTouch = (
  ref: { current: HTMLElement | null },
  isShown: boolean,
): void => {
  useLayoutEffect(() => {
    const { current: element } = ref;
    if (!element || !isShown) return undefined;
    const view = element.ownerDocument.defaultView;
    const hold = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault();
    };
    // (Added as it passes the element: listened to at the window in the
    // same dispatch, for this event only; cancelable, as the element's own
    // listener isn't passive.)
    const holdLater = (event: TouchEvent) => {
      view?.addEventListener(
        'touchstart',
        (later: TouchEvent) => {
          if (later === event) hold(later);
        },
        { once: true, passive: false },
      );
    };
    element.addEventListener('touchstart', holdLater, { passive: false });
    element.addEventListener('touchmove', hold, { passive: false });
    return () => {
      element.removeEventListener('touchstart', holdLater);
      element.removeEventListener('touchmove', hold);
    };
  }, [isShown, ref]);
};

// How long a press waits before its glass lens shows (ms), and how far (px)
// its pointer moves to show it at once: a quick tap (also a click, e.g. a
// trackpad pressed down) only selects; held or dragged, the lens shows.
const lensDelay = 120;
const lensSlop = 4;

/**
 * Calls `show` (showing a press's lens) after `lensDelay`, or once the
 * pointer, down at `start`, moved past `lensSlop` along `axis` (mostly: not
 * a swipe across it, e.g. scrolling); unless cancelled first.
 */
export const delayLens = (
  start: PointerPosition,
  show: () => void,
  axis: 'x' | 'y' = 'x',
): DelayedLens => {
  let isShown = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const showNow = () => {
    clearTimeout(timer);
    if (isShown) return;
    isShown = true;
    show();
  };
  timer = setTimeout(showNow, lensDelay);

  return {
    cancel: () => clearTimeout(timer),
    isShown: () => isShown,
    move: ({ clientX, clientY }) => {
      const along = Math.abs(
        axis === 'x' ? clientX - start.clientX : clientY - start.clientY,
      );
      const across = Math.abs(
        axis === 'x' ? clientY - start.clientY : clientX - start.clientX,
      );
      if (along > lensSlop && along >= across) showNow();
    },
  };
};

/** Handlers of a touch hold (see `useTouchHold`). */
type TouchHoldHandlers<T extends HTMLElement> = {
  onPointerCancel?: PointerEventHandler<T>;
  onPointerDown?: PointerEventHandler<T>;
  onPointerUp?: PointerEventHandler<T>;
  onTouchMove?: TouchEventHandler<T>;
};

/**
 * Handlers keeping a touch held on an element (a moment, or dragged along
 * `axis`, see `delayLens`) from scrolling, for a drag whose `touch-action`
 * lets a swipe across it scroll (e.g. a slider's). They call the given
 * `handlers` (e.g. the component's own props) first.
 */
export const useTouchHold = <T extends HTMLElement>(
  axis: 'x' | 'y',
  {
    onPointerCancel,
    onPointerDown,
    onPointerUp,
    onTouchMove,
  }: TouchHoldHandlers<T> = {},
): Required<TouchHoldHandlers<T>> => {
  const hold = useRef<DelayedLens>(undefined);
  const release = () => {
    hold.current?.cancel();
    hold.current = undefined;
  };

  return {
    onPointerCancel: (event) => {
      onPointerCancel?.(event);
      release();
    },
    onPointerDown: (event) => {
      onPointerDown?.(event);
      release();
      if (event.pointerType === 'mouse') return;
      hold.current = delayLens(event, () => undefined, axis);
    },
    onPointerUp: (event) => {
      onPointerUp?.(event);
      release();
    },
    onTouchMove: (event) => {
      onTouchMove?.(event);
      const [touch] = event.changedTouches;
      if (!hold.current || !touch || !event.cancelable) return;
      hold.current.move(touch);
      if (hold.current.isShown()) event.preventDefault();
    },
  };
};

/**
 * Tracks a drag gesture of a single pointer on an element: captures the
 * pointer on `start`, throttles `move` to animation frames and calls `end`
 * once. Returns pointer event handler props for the element, which also call
 * the given `handlers` (e.g. the component's own props) first.
 */
export const usePointerDrag = <T extends HTMLElement, State>(
  drag: PointerDrag<T, State>,
  handlers: { [K in keyof PointerDragHandlers<T>]?: unknown } = {},
): PointerDragHandlers<T> => {
  const dragRef = useRef(drag);
  const handlersRef = useRef(handlers);

  useLayoutEffect(() => {
    dragRef.current = drag;
    handlersRef.current = handlers;
  });

  const activeRef = useRef<{
    event?: PointerEvent;
    frame?: number;
    pointerId: number;
    state: State;
  } | null>(null);

  const call = useCallback(
    <Name extends keyof PointerDragHandlers<T>>(
      name: Name,
      event: Parameters<PointerDragHandlers<T>[Name]>[0],
    ) =>
      (
        handlersRef.current[name] as
          ((handledEvent: typeof event) => void) | undefined
      )?.(event),
    [],
  );

  const flush = useCallback((element: T) => {
    const { current: active } = activeRef;
    if (!active) return;

    if (active.frame !== undefined) cancelAnimationFrame(active.frame);
    active.frame = undefined;

    if (!active.event) return;
    const { event } = active;
    active.event = undefined;

    dragRef.current.move?.(element, active.state, event);
  }, []);

  const finish = useCallback(
    (element: T, pointerId: number, isCancelled: boolean) => {
      const { current: active } = activeRef;
      if (active?.pointerId !== pointerId) return;

      if (isCancelled) {
        if (active.frame !== undefined) cancelAnimationFrame(active.frame);
      } else {
        flush(element);
      }

      activeRef.current = null;
      dragRef.current.end(element, active.state, isCancelled);
    },
    [flush],
  );

  const onPointerDown = useCallback<PointerHandler<T>>(
    (event) => {
      call('onPointerDown', event);
      if (event.button !== 0 || activeRef.current) return;

      const element = event.currentTarget;
      const state = dragRef.current.start(element, event);
      if (state === undefined) return;

      element.setPointerCapture(event.pointerId);
      activeRef.current = { pointerId: event.pointerId, state };
    },
    [call],
  );

  const onPointerMove = useCallback<PointerHandler<T>>(
    (event) => {
      call('onPointerMove', event);

      const { current: active } = activeRef;
      if (active?.pointerId !== event.pointerId) return;

      const element = event.currentTarget;
      active.event = event;
      active.frame ??= requestAnimationFrame(() => flush(element));
    },
    [call, flush],
  );

  const onPointerUp = useCallback<PointerHandler<T>>(
    (event) => {
      call('onPointerUp', event);
      finish(event.currentTarget, event.pointerId, false);
    },
    [call, finish],
  );

  const onPointerCancel = useCallback<PointerHandler<T>>(
    (event) => {
      call('onPointerCancel', event);
      finish(event.currentTarget, event.pointerId, true);
    },
    [call, finish],
  );

  const onLostPointerCapture = useCallback<PointerHandler<T>>(
    (event) => {
      call('onLostPointerCapture', event);
      finish(event.currentTarget, event.pointerId, true);
    },
    [call, finish],
  );

  const onTouchMove = useCallback<TouchEventHandler<T>>(
    (event) => {
      call('onTouchMove', event);

      const { current: active } = activeRef;
      const [touch] = event.changedTouches;
      if (!active || !touch || !event.cancelable) return;
      if (dragRef.current.isHolding?.(active.state, touch)) {
        event.preventDefault();
      }
    },
    [call],
  );

  return {
    onLostPointerCapture,
    onPointerCancel,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onTouchMove,
  };
};

/**
 * Up and down chevrons, as SVG strokes at the current font size (pop-up
 * buttons).
 */
export const UpDownChevrons: FunctionComponent = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="0.94em"
    stroke="currentcolor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="1.6"
    viewBox="0 0 10 16"
    width="0.59em"
  >
    <path d="M2 6l3-3.5L8 6M2 10l3 3.5L8 10" />
  </svg>
);

/**
 * A checkmark, as an SVG stroke at the current font size (menus' checked
 * items, a copy button's copied).
 */
export const Checkmark: FunctionComponent = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="0.8em"
    stroke="currentcolor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="2.2"
    viewBox="0 0 16 16"
    width="0.8em"
  >
    <path d="M2.5 8.5l3.8 3.8L13.5 3.5" />
  </svg>
);

// How long the moving highlight stays between items (see `MovingHighlight`).
const hideDelay = 100;

/**
 * On the root element while a touch drags over menus' items (hovering them,
 * see `dragOverItems`): the moving highlight follows it as it does a
 * hovering pointer.
 */
export const draggingAttribute = 'data-dragging-items';

/**
 * The selection of a popup's highlighted item (the first of `selectors`
 * found, in order, e.g. `[data-highlighted]`), as one pill moving from item
 * to item instead of each item showing its own. Rendered last in the
 * items' container (in a stacking context), it takes the item's place, size
 * and corners (those of its `::before`, where the items draw their selection
 * otherwise); it fades out in place when none is highlighted, and in where
 * one is.
 */
export const MovingHighlight: FunctionComponent<{
  selectors: readonly string[];
}> = ({ selectors }) => {
  const key = selectors.join('\n');
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const { current: highlight } = ref;
    const container = highlight?.parentElement;
    if (!highlight || !container) return undefined;
    let isShown = false;
    // Between items (e.g. over a separator), it stays a moment: the next
    // highlighted item moves it there.
    let hiding: ReturnType<typeof setTimeout> | undefined;

    // Instantly while its items scroll (it scrolls with them).
    const update = (isInstant = false) => {
      const item = key
        .split('\n')
        .map((selector) => container.querySelector<HTMLElement>(selector))
        .find(Boolean);
      if (!item) {
        if (!isShown || hiding !== undefined) return;
        hiding = setTimeout(() => {
          hiding = undefined;
          isShown = false;
          highlight.style.opacity = '0';
        }, hideDelay);
        return;
      }
      clearTimeout(hiding);
      hiding = undefined;

      // Relative to its containing block: the container (scrolled), or the
      // nearest positioned ancestor (its place following the scroll). In
      // layout px: popups scale while they open (or a submenu over them).
      const parent =
        highlight.offsetParent instanceof HTMLElement
          ? highlight.offsetParent
          : container;
      const scrolled = parent === container ? container : undefined;
      const box = parent.getBoundingClientRect();
      const rect = item.getBoundingClientRect();
      const scaleX = parent.offsetWidth ? box.width / parent.offsetWidth : 1;
      const scaleY = parent.offsetHeight ? box.height / parent.offsetHeight : 1;
      const x = (rect.left - box.left) / scaleX - parent.clientLeft;
      const y = (rect.top - box.top) / scaleY - parent.clientTop;
      const place = {
        borderRadius: getComputedStyle(item, '::before').borderRadius,
        height: `${String(rect.height / scaleY)}px`,
        translate: `${String(x + (scrolled?.scrollLeft ?? 0))}px ${String(y + (scrolled?.scrollTop ?? 0))}px`,
        width: `${String(rect.width / scaleX)}px`,
      };
      // Appearing (or scrolling): in place, not moving there.
      if (isShown && !isInstant) {
        Object.assign(highlight.style, place);
      } else {
        highlight.style.transitionProperty = 'opacity';
        Object.assign(highlight.style, place);
        highlight.getBoundingClientRect();
        highlight.style.removeProperty('transition-property');
      }
      isShown = true;
      highlight.style.opacity = '1';
    };

    update();
    const observer = new MutationObserver(() => update());
    observer.observe(container, {
      attributeFilter: ['data-highlighted', 'data-popup-open'],
      attributes: true,
      childList: true,
      subtree: true,
    });
    const resizeObserver = new ResizeObserver(() => update());
    resizeObserver.observe(container);
    const onScroll = () => update(true);
    container.addEventListener('scroll', onScroll, { passive: true });
    // Measured again once the popup (or its items) stopped moving.
    const onSettle = () => update();
    const popup = container.closest<HTMLElement>('[role=menu]') ?? container;
    popup.addEventListener('transitionend', onSettle);
    popup.addEventListener('animationend', onSettle);
    return () => {
      clearTimeout(hiding);
      container.removeEventListener('scroll', onScroll);
      popup.removeEventListener('transitionend', onSettle);
      popup.removeEventListener('animationend', onSettle);
      observer.disconnect();
      resizeObserver.disconnect();
    };
  }, [key]);

  return (
    // The pill: absolutely positioned in its parent (scrolling with its
    // content), behind the items (below them, in the popup's stacking
    // context: glass makes one), its place and size set above (see
    // style.css).
    <span
      ref={ref}
      aria-hidden="true"
      className="uikit-utils-highlight"
      data-moving-highlight=""
      data-utils-part="highlight"
    />
  );
};

/** A cut-out backdrop's properties (see `cutOut`, the CSS). */
const cutOutProperties = ['x', 'y', 'width', 'height', 'radius'] as const;

/**
 * A backdrop with a hole where an element is (its box, its corners'
 * radius: its own, or `radius`; or a box, where one's drawn this frame),
 * so it shows through (a contextual menu's
 * lifted trigger, a grid's opened item): a mask (also its blur's, which a
 * clip path leaves whole), drawn by the backdrop's CSS from these
 * properties (`--uikit-cut-out-*`, see ContextualMenu's): gradients, no
 * image to decode (a new one each frame would show a frame late).
 */
export const cutOut = (
  backdrop: HTMLElement,
  element:
    Element | { height: number; left: number; top: number; width: number },
  radius?: number,
): void => {
  const outer = backdrop.getBoundingClientRect();
  const isElement = element instanceof Element;
  const { height, left, top, width } = isElement
    ? element.getBoundingClientRect()
    : element;
  const own = isElement
    ? Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0
    : 0;
  const r = Math.min(radius ?? own, width / 2, height / 2);
  const values = {
    height,
    radius: r,
    width,
    x: left - outer.left,
    y: top - outer.top,
  };
  const { style } = backdrop;
  for (const name of cutOutProperties) {
    style.setProperty(`--uikit-cut-out-${name}`, `${String(values[name])}px`);
  }
  backdrop.dataset.cutOut = '';
};

/** The backdrop whole again (see `cutOut`). */
export const fillIn = (backdrop: HTMLElement): void => {
  for (const name of cutOutProperties) {
    backdrop.style.removeProperty(`--uikit-cut-out-${name}`);
  }
  delete backdrop.dataset.cutOut;
};

/**
 * A component's built-in words (e.g. its `…Label` props; its `defaults`,
 * English): a context (its root's words, for its parts within) and a
 * hook giving a part's words: its own (given in its props), else its
 * root's, else the defaults.
 */
export const createLabels = <Labels extends Record<string, unknown>>(
  defaults: Required<Labels>,
): {
  LabelsContext: Context<Required<Labels>>;
  /** Props without the words (e.g. for an element's). */
  omitLabels: <Props extends Partial<Labels>>(
    props: Props,
  ) => Omit<Props, keyof Labels>;
  useLabels: (props: Partial<Labels>) => Required<Labels>;
} => {
  const keys = Object.keys(defaults) as (keyof Labels)[];
  const LabelsContext = createContext<Required<Labels>>(defaults);
  const merged = (inherited: Required<Labels>, own: readonly unknown[]) => {
    const labels = { ...inherited };
    for (const [index, key] of keys.entries()) {
      const value = own[index];
      if (value !== undefined) {
        labels[key] = value as Required<Labels>[keyof Labels];
      }
    }
    return labels;
  };
  const useLabels = (props: Partial<Labels>) => {
    const inherited = useContext(LabelsContext);
    const own = keys.map((key) => props[key]);
    // Kept while its root's and its own words are (each the same: by their
    // values, not the props object), changed with them (as React has a
    // previous render's information kept).
    const [last, setLast] = useState(() => ({
      inherited,
      labels: merged(inherited, own),
      own,
    }));
    if (
      last.inherited === inherited &&
      own.every((value, index) => Object.is(value, last.own[index]))
    ) {
      return last.labels;
    }
    const next = { inherited, labels: merged(inherited, own), own };
    setLast(next);
    return next.labels;
  };
  const omitLabels = <Props extends Partial<Labels>>(props: Props) => {
    const rest: Partial<Props> = { ...props };
    for (const key of keys) delete rest[key];
    return rest as Omit<Props, keyof Labels>;
  };
  return { LabelsContext, omitLabels, useLabels };
};
