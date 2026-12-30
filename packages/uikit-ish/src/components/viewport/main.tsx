import './style.css';

import {
  createContext,
  forwardRef,
  FunctionComponent,
  RefObject,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { type WheelEventState, WheelGestures } from 'wheel-gestures';

import { useGlassMode } from '../glass/main.js';
import { useIsInSettingsProvider, useSettings } from '../settings/main.js';
import {
  cn,
  type PortalContainer,
  smoothScrollOf,
  useForwardedRef,
  usePortalContainer,
  withStyle,
} from '../utils/main.js';
import { useCrossfade } from './crossfade.js';
import { currentLayer, subscribeCurrent } from './current.js';
import {
  registerScroller,
  scrollerUnder,
  subscribeScrollers,
  useScrollerRegistration,
} from './edge.js';
import { EdgeEffects } from './edge-effect.js';
import { trackFocusScroll } from './focus-scroll.js';
import { fixedBottom, fixedProbe, hasKeyboardFocus } from './input.js';
import { isIos27, ViewportInsetContext } from './ios27.js';
import {
  createAnchorHandle,
  Padding,
  useAnchorRegistration,
  useAnchorSize,
  useBackgroundRegistration,
  useIsBackgroundShown,
  useOverscrollRoom,
  usePushedAnchorSize,
} from './padding.js';
import type {
  ElementGeometry,
  ElementGeometryOptions,
  ElementVisibilityOptions,
  Listener,
  SizeClass,
  ViewportAnchorProps,
  ViewportBackgroundProps,
  ViewportContentProps,
  ViewportKeyboardAccessoryProps,
  ViewportOverscrollProps,
  ViewportProviderProps,
  ViewportScrollEvent,
  ViewportScrollOptions,
  VisualViewportState,
} from './props.js';
import { useStatusBarTaps } from './status-bar.js';

export {
  preventFocusShift,
  preventInputZoom,
  preventTextActions,
  useFocusShiftPrevention,
  useInputZoomPrevention,
  useTextActionsPrevention,
} from './input.js';
export { useCurrentLayer } from './current.js';
export { type FocusScrollMode, useFocusScroll } from './focus-scroll.js';
export { trackStatusBarTaps, useStatusBarTaps } from './status-bar.js';
export { useScrollerRegistration, useViewportEdgeElement } from './edge.js';
export { EdgeEffects } from './edge-effect.js';
export { ios27Attribute, isIos27, ViewportInsetContext } from './ios27.js';
export {
  useAnchorRegistration,
  useAnchorSize,
  useChildViewportScope,
  useCreateViewportAnchorHandle,
  useInlineRoom,
  ViewportAnchorHandle,
  ViewportScopeContext,
} from './padding.js';
export type {
  ElementGeometry,
  ElementGeometryOptions,
  ElementVisibilityOptions,
  ViewportAnchorProps,
  ViewportBackgroundProps,
  ViewportContentProps,
  ViewportKeyboardAccessoryProps,
  ViewportContentSafeArea,
  ViewportEdge,
  ViewportEdgeEffect,
  ViewportOverscrollProps,
  ViewportPaddingProps,
  ViewportMinSafeArea,
  ViewportProviderProps,
  ViewportSafeArea,
  SizeClass,
  ViewportScrollEvent,
  ViewportScrollOptions,
  VisualViewportState,
} from './props.js';

// The viewport, for app logic (the Visual Viewport API):
//
// - The visual viewport (`Provider`, `useVisualViewport`): its size, offset,
//   the keyboard's height (what it covers of the layout viewport) and
//   whether the page is hidden (Page Visibility; meanwhile kept as it was), as
//   custom properties on the root element (`--uikit-viewport-height`,
//   `-width`, `-top`, `-left`, `-keyboard-inset`) and a hook.
// - Scroll tracking (`Provider`, `useViewportScroll`, `useScrollDirection`):
//   the direction a scroll container (the document's, by default) is
//   scrolled in (past each hook's threshold, so jitter doesn't flip it),
//   whether it's at its top or bottom, e.g. to collapse a tab bar while
//   scrolling down; and how far it's pulled past an end (overscroll), e.g.
//   to pull to refresh.
// - Anchors (`Anchor`; `Top`, `Bottom`): floating above the content at an
//   edge of the visual viewport: top (e.g. a toolbar), bottom (e.g. a tab
//   bar, or a message field pushed up by the keyboard), leading or trailing
//   (e.g. a compact sidebar swiping in).
// - The content layer (`Content`): the viewport's scroll container,
//   resized by the keyboard (or overlaid).
// - Anchors and content keep the safe area insets clear (as padding): all,
//   by dimension (block, inline), or none.
// - An element's visibility (`useElementVisibility`, an
//   `IntersectionObserver`) and its geometry in the visible area
//   (`useElementGeometry`: its edges' distances, how much of it shows), in
//   the viewport or a scroll container (`scroller`); no `Provider` needed.

/** A scroll, without its direction (each listener's own, see below). */
type Scroll = Omit<ViewportScrollEvent, 'direction'>;

type ScrollListener = (scroll: Scroll) => void;

/** Nothing to tell (no provider tracking, see `createScrollStore`). */
const noRefresh = () => undefined;

/** The latest scroll, and its listeners. */
const createScrollStore = () => {
  let latest: Scroll = {
    atBottom: false,
    atTop: true,
    isHeld: false,
    overscroll: 0,
    position: 0,
  };
  const listeners = new Set<ScrollListener>();
  // Bouncing by itself (seen past an end, see `Provider`).
  let isNative = false;
  // Otherwise moved along as it's pulled (not the document's, see
  // `Provider`), while an overscroll area holds it (see `Overscroll`):
  // without one, nothing's moved (the browser's own scrolling untouched).
  let isMoved = false;
  // Its overscroll areas' holds, each by where it is (see `holdsTracked`).
  const holds = new Set<() => Element | null>();
  // What it tracks (see `Provider`).
  let trackedElement: Element | undefined;
  // A hold counting: its area shown (not in a hidden tab, e.g. in a header
  // beside its page), and in no scroller (e.g. beside the content layer) or
  // in one holding what's tracked (its page, shown; the content layer around
  // it). Not on another page (e.g. a hidden tab's).
  const holdsTracked = (where: () => Element | null) => {
    const area = where();
    if (area && !area.checkVisibility({ visibilityProperty: true })) {
      return false;
    }
    const own = area?.parentElement?.closest('[data-viewport-scroller]');
    return !own || !trackedElement || own.contains(trackedElement);
  };
  // The provider's, told as holds come and go (see `Provider`).
  let refresh: () => void = noRefresh;
  // Counted up as another scroller's tracked (e.g. a tab's page shown): its
  // listeners' directions starting anew (see `trackDirection`), not by the
  // jump from the last one's position to its.
  let tracked = 0;

  return {
    current: () => latest,
    retrack: () => {
      tracked += 1;
    },
    tracked: () => tracked,
    hold: (where: () => Element | null = () => null) => {
      // (Its own entry, though two areas give the same.)
      const entry = () => where();
      holds.add(entry);
      refresh();
      return () => {
        if (!holds.delete(entry)) return;
        refresh();
      };
    },
    isMoved: () =>
      isMoved && !isNative && [...holds].some((where) => holdsTracked(where)),
    isNative: () => isNative,
    // Bouncing by itself, a scroller (not the document) not holding
    // `element` (e.g. an overscroll area beside its page): only its content
    // moving, its box (its background) staying over what's beneath.
    isCovering: (element: Element) =>
      isNative &&
      trackedElement !== undefined &&
      trackedElement !== document.scrollingElement &&
      !trackedElement.contains(element),
    setMoved: (value: boolean) => {
      isMoved = value;
    },
    setTracked: (element: Element | undefined) => {
      trackedElement = element;
    },
    setRefresh: (listener: () => void) => {
      refresh = listener;
    },
    setNative: () => {
      isNative = true;
    },
    emit: (event: Scroll) => {
      latest = event;
      for (const listener of listeners) listener(event);
    },
    subscribe: (listener: ScrollListener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

type ViewportContextValue = {
  /** The page filling its screen, tracked without a `scroller`. */
  filling: Element | undefined;
  /** Its screen (see `Provider`), as given: none, the window's. */
  screen: PortalContainer | null | undefined;
  scroll: ReturnType<typeof createScrollStore>;
  /** Its `scroller`, if given: tracked instead. */
  scroller: ViewportProviderProps['scroller'];
  visual: VisualViewportState;
};

const ViewportContext = createContext<ViewportContextValue | undefined>(
  undefined,
);

/**
 * The direction scrolled in, of the scrolls given it (from `start`): it
 * changes once scrolled `threshold` px the other way from where it last
 * turned. Another scroller tracked (`tracked`, see `createScrollStore`):
 * none, from its position.
 */
const trackDirection = (
  threshold: number,
  start: number,
  tracked: () => number,
) => {
  let turn = start;
  let direction: ViewportScrollEvent['direction'];
  let scroller = tracked();

  return (scroll: Scroll): ViewportScrollEvent => {
    const { position } = scroll;
    if (tracked() !== scroller) {
      scroller = tracked();
      turn = position;
      direction = undefined;
    }
    const isOn = direction === 'down' ? position > turn : position < turn;
    if (direction !== undefined && isOn) {
      turn = position;
    } else if (Math.abs(position - turn) >= threshold) {
      direction = position > turn ? 'down' : 'up';
      turn = position;
    }

    return { ...scroll, direction };
  };
};

// A wheel pulling (see `Provider`): held until quiet for this long (its
// gesture's own end, adapting to its events' pace, comes as soon as a
// finger pauses).
const wheelQuiet = 150;

// A fling's start, told apart as inertia after a few deltas (see
// `Provider`): its first delta at least this much of the largest (uneven,
// e.g. interpolated, its largest isn't always its first).
const flingStart = 0.75;

/**
 * Rubber-banding: how far content moves pulled `distance` px past
 * an end, in a scroll container `size` px high (never as far as that).
 */
const rubberBand = (distance: number, size: number) =>
  size > 0 ? (1 - 1 / ((distance * 0.55) / size + 1)) * size : 0;

/**
 * A wheel's rubber-banding (a trackpad's, a wheel's): stiffer, reaching half
 * as far (wheel deltas aren't a finger's distance on the screen, and
 * inertia is told apart only after a few of them, see `Provider`).
 */
const wheelRubberBand = (distance: number, size: number) =>
  size > 0 ? (1 - 1 / ((distance * 0.4) / (size / 2) + 1)) * (size / 2) : 0;

// Released, the pull bounces back this long (ms; see `Provider`).
const bounceDuration = 350;

const clamp = (value: number, max: number) =>
  Math.round(Math.min(Math.max(value, 0), max));

/**
 * The visual viewport: the window's; or, with a `screen` (the app's, when
 * it isn't the window: e.g. a device's frame in a page), within it: what
 * the keyboard covers of its bottom, how far its top is scrolled out of
 * view while the keyboard shows (as the window's offset), what remains.
 */
const readVisual = (
  screen?: HTMLElement | null,
  box?: HTMLElement | null,
): VisualViewportState => {
  if (typeof window === 'undefined') {
    return {
      height: 0,
      isHidden: false,
      keyboardInset: 0,
      left: 0,
      top: 0,
      width: 0,
    };
  }
  const { visualViewport: viewport } = window;
  const isHidden = document.visibilityState === 'hidden';
  const height = viewport?.height ?? window.innerHeight;
  const top = viewport?.offsetTop ?? 0;
  // (Against the fixed layers' box: not `innerHeight`, which iOS may
  // shrink to the visual viewport, see `fixedBottom`. None without
  // something it's for focused: e.g. resumed, the visual viewport read as
  // shrunk a while, see `hasKeyboardFocus`.)
  const keyboardInset = hasKeyboardFocus()
    ? Math.max(0, Math.round(fixedBottom() - height - top))
    : 0;
  if (!screen) {
    return {
      height,
      isHidden,
      keyboardInset,
      left: viewport?.offsetLeft ?? 0,
      top,
      width: viewport?.width ?? window.innerWidth,
    };
  }

  // Within the screen (its layers' box in the layout viewport, `box`: their
  // containing block's, see `Provider`): without the keyboard, all of it
  // (its own scrolling out of view is the page's).
  const rect = (box ?? screen).getBoundingClientRect();
  const screenKeyboard =
    keyboardInset > 0 ? clamp(rect.bottom - (top + height), rect.height) : 0;
  const screenTop = keyboardInset > 0 ? clamp(top - rect.top, rect.height) : 0;

  return {
    height: Math.max(0, Math.round(rect.height) - screenTop - screenKeyboard),
    isHidden,
    keyboardInset: screenKeyboard,
    left: 0,
    top: screenTop,
    width: Math.round(rect.width),
  };
};

/** An element, or a ref's (a portal container's, if it's one). */
const elementOf = (
  value: PortalContainer | null | undefined,
): HTMLElement | null => {
  const element = value && 'current' in value ? value.current : value;
  // (No DOM, e.g. prerendering: none.)
  return typeof HTMLElement !== 'undefined' && element instanceof HTMLElement
    ? element
    : null;
};

/**
 * The root's markers (see style.css): the window an app's (its layers in
 * it, or a provider tracking it), and an iOS Home Screen app's.
 */
const windowAttribute = 'data-uikit-viewport-window';
const standaloneAttribute = 'data-uikit-viewport-standalone';

/** Holds of the window's markers (see `useWindowHold`). */
let windowHolds = 0;

/**
 * The root's contrast (see style.css: the window's background):
 * its window holds' providers' (resolved: theirs, or the system's), the
 * last held's; none outside a provider (the system's apply within one
 * only, see Settings).
 */
const rootContrastAttribute = 'data-uikit-root-contrast';
const rootContrasts = new Map<object, string>();
const writeRootContrast = () => {
  const root = document.documentElement;
  const value = rootContrasts.values().toArray().at(-1);
  if (value !== undefined) {
    root.setAttribute(rootContrastAttribute, value);
    return;
  }
  root.removeAttribute(rootContrastAttribute);
};

/**
 * The window held as an app's while mounted, unless in a screen (its
 * portal container, e.g. a device's frame): the root marked (its
 * background beneath the layers, see style.css); in an iOS Home Screen app
 * (`navigator.standalone`; its display mode `browser` without a web app
 * manifest), its document as tall as the screen (WebKit's layout viewport
 * short otherwise). Unmarked with the last hold.
 */
const useWindowHold = (screen: PortalContainer | null | undefined) => {
  useLayoutEffect(() => {
    if (elementOf(screen)) return undefined;
    const root = document.documentElement;
    if (windowHolds === 0) {
      root.setAttribute(windowAttribute, '');
      if ((navigator as { standalone?: boolean }).standalone === true) {
        root.setAttribute(standaloneAttribute, '');
      }
    }
    windowHolds += 1;
    return () => {
      windowHolds -= 1;
      if (windowHolds > 0) return;
      root.removeAttribute(windowAttribute);
      root.removeAttribute(standaloneAttribute);
    };
  }, [screen]);

  // (Its provider's contrast on the root, while it holds the window.)
  const { contrast } = useSettings();
  const isInProvider = useIsInSettingsProvider();
  useLayoutEffect(() => {
    if (elementOf(screen) || !isInProvider) return undefined;
    const hold = {};
    rootContrasts.set(hold, contrast);
    writeRootContrast();
    return () => {
      rootContrasts.delete(hold);
      writeRootContrast();
    };
  }, [contrast, isInProvider, screen]);
};

/** A screen's marker: an app's (its background, see style.css). */
const screenAttribute = 'data-uikit-viewport-screen';

/** Holds of each screen's marker (its providers', see `useScreenHold`). */
const screenHolds = new WeakMap<HTMLElement, number>();

/**
 * A screen (not the window) held as an app's while mounted, as the window
 * is (see `useWindowHold`): marked (its background beneath the layers, see
 * style.css; e.g. a page of its own in a navigation stack, not the page
 * below showing through as it slides in). Unmarked with the last hold.
 */
const useScreenHold = (screen: PortalContainer | null | undefined) => {
  useLayoutEffect(() => {
    const element = elementOf(screen);
    if (!element) return undefined;
    const holds = screenHolds.get(element) ?? 0;
    if (holds === 0) element.setAttribute(screenAttribute, '');
    screenHolds.set(element, holds + 1);
    return () => {
      const rest = (screenHolds.get(element) ?? 1) - 1;
      screenHolds.set(element, rest);
      if (rest === 0) element.removeAttribute(screenAttribute);
    };
  }, [screen]);
};

/** A screen's marker: its layers following its box (see `Provider`). */
const boxDrivenAttribute = 'data-uikit-viewport-box-driven';

/** Provides the visual viewport and scroll tracking (see above). */
/** Its least safe area insets, per side (see `minSafeArea`). */
const minSafeAreaSides = (minSafeArea: ViewportProviderProps['minSafeArea']) =>
  (['top', 'right', 'bottom', 'left'] as const).map((side) => {
    const size =
      typeof minSafeArea === 'number' ? minSafeArea : minSafeArea?.[side];
    return [side, size] as const;
  });

/**
 * The window's least safe area insets, while mounted (a screen's
 * provider's not): each side given, the larger of the system's (`env()`,
 * measured on a probe, again as the window resizes, e.g. rotated) and it,
 * set on the root in px (scripts reading the custom properties parse a
 * length, see `useCollision`).
 */
const useMinSafeArea = (
  minSafeArea: ViewportProviderProps['minSafeArea'],
  isWindow: boolean,
) => {
  // (By value: an object written in place, new each render.)
  const key = JSON.stringify(
    isWindow
      ? minSafeAreaSides(minSafeArea).filter(
          ([, size]) => typeof size === 'number',
        )
      : [],
  );
  useLayoutEffect(() => {
    const sides = JSON.parse(key) as [
      'bottom' | 'left' | 'right' | 'top',
      number,
    ][];
    if (sides.length === 0) return undefined;
    const { style } = document.documentElement;
    const probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText =
      'position: fixed; inset: 0 auto auto 0; width: 0; height: 0; ' +
      'visibility: hidden; pointer-events: none; padding: ' +
      'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) ' +
      'env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);';
    document.body.append(probe);
    const apply = () => {
      const measured = getComputedStyle(probe);
      for (const [side, size] of sides) {
        const system = Number.parseFloat(
          measured.getPropertyValue(`padding-${side}`),
        );
        style.setProperty(
          `--uikit-safe-area-inset-${side}`,
          `${String(Math.max(system || 0, size))}px`,
        );
      }
    };
    apply();
    addEventListener('resize', apply);
    return () => {
      removeEventListener('resize', apply);
      probe.remove();
      for (const [side] of sides) {
        style.removeProperty(`--uikit-safe-area-inset-${side}`);
      }
    };
  }, [key]);
};

const Provider: FunctionComponent<ViewportProviderProps> = ({
  children,
  minSafeArea,
  screen: ownScreen,
  scroller,
  scrollsToTop = true,
}) => {
  // Its screen: its own, or the provided portal container's (e.g. a
  // device's frame), or none (the window's).
  const screen = usePortalContainer(ownScreen);
  useMinSafeArea(minSafeArea, screen === null || screen === undefined);
  const [visual, setVisual] = useState(() => readVisual());
  const [scroll] = useState(createScrollStore);
  // Tracked without a `scroller`: the page filling its screen (see
  // edge.ts), or the document's.
  const [filling, setFilling] = useState<Element | undefined>(undefined);

  // Its status bar tapped (the window's, see status-bar.ts): the current
  // scroller to its top, smoothly (not the document: its own scroll to its
  // top is the tap's). Not if it tracks the document (the app's own
  // scrolling: iOS's tap scrolls it as it is).
  const isDocumentTracked =
    !scroller &&
    (filling === undefined ||
      (typeof document !== 'undefined' &&
        filling === document.scrollingElement));
  const latestFilling = useRef(filling);
  useLayoutEffect(() => {
    latestFilling.current = filling;
  });
  useStatusBarTaps(
    () => {
      const target =
        currentLayer(null) ?? scroller?.current ?? latestFilling.current;
      if (!target || target === document.scrollingElement) return;
      target.scrollTo({ behavior: smoothScrollOf(target), top: 0 });
    },
    // (The window's: no screen given; not its ref read while rendering.)
    scrollsToTop &&
      (screen === null || screen === undefined) &&
      !isDocumentTracked,
  );

  useLayoutEffect(() => {
    if (scroller) return undefined;
    const element = elementOf(screen);
    const resolve = () => {
      const rect = element
        ? element.getBoundingClientRect()
        : new DOMRect(0, 0, innerWidth, innerHeight);
      setFilling(scrollerUnder(rect, element));
    };
    resolve();
    const unsubscribe = subscribeScrollers(resolve);
    // The document's, in the window: a scroller too (an app's own anchors'
    // without pages).
    const unregister =
      element || !document.scrollingElement
        ? undefined
        : registerScroller(document.scrollingElement);
    return () => {
      unsubscribe();
      unregister?.();
    };
  }, [screen, scroller]);

  // Tracking the window (or a screen): it's an app's.
  useWindowHold(screen);
  useScreenHold(screen);

  // Its text fields kept in view above the keyboard, by their scrollers
  // (see focus-scroll.ts): those in its screen; the window's, those in no
  // provider's screen.
  useEffect(
    () => trackFocusScroll(elementOf(screen), `[${screenAttribute}]`),
    [screen],
  );

  // The visual viewport (once per frame), as custom properties, too: on
  // the root element, or its screen.
  useLayoutEffect(() => {
    const element = elementOf(screen);
    const root = element ?? document.documentElement;
    let frame = 0;
    // A screen's layers' box: their containing block's (fixed, filling it,
    // see style.css), what the keyboard is measured against. Not the
    // screen's own box: its layers are fixed to the window unless it (or
    // an ancestor, e.g. a `Layout.Column`) contains them, and it may be
    // resized itself (e.g. within an app's content layer, resized above the
    // keyboard), its layers' box then the same, or not.
    let box: HTMLElement | undefined;
    // Changed by its box resizing (see below): its layers following it,
    // their keyboard transition off (the box moving as the keyboard does,
    // e.g. with an app's content layer's own transition), until the visual
    // viewport changes again.
    let isBoxDriven = false;
    if (element) {
      box = document.createElement('div');
      box.className = 'uikit-viewport-box';
      box.dataset.viewportPart = 'box';
      box.setAttribute('aria-hidden', 'true');
      element.append(box);
    }

    const apply = () => {
      const next = readVisual(element, box);
      element?.toggleAttribute(boxDrivenAttribute, isBoxDriven);
      for (const [name, value] of [
        ['height', next.height],
        ['width', next.width],
        ['top', next.top],
        ['left', next.left],
        ['keyboard-inset', next.keyboardInset],
      ] as const) {
        root.style.setProperty(`--uikit-viewport-${name}`, `${value}px`);
      }
      setVisual((current) =>
        (Object.keys(next) as (keyof VisualViewportState)[]).every(
          (key) => current[key] === next[key],
        )
          ? current
          : next,
      );
    };
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(apply);
    };
    // Hidden or shown (see `isHidden`): told at once (no frames while
    // hidden), the rest kept as it was (e.g. the keyboard's push: its field
    // focused again as it's shown, see `preventFocusShift`); shown, read
    // anew once the keyboard has settled (not back after all: none).
    let recheck: ReturnType<typeof setTimeout> | undefined;
    const onVisibility = () => {
      clearTimeout(recheck);
      const isHidden = document.visibilityState === 'hidden';
      setVisual((current) =>
        current.isHidden === isHidden ? current : { ...current, isHidden },
      );
      if (isHidden) {
        cancelAnimationFrame(frame);
        return;
      }
      recheck = setTimeout(update, 500);
    };

    update();
    document.addEventListener('visibilitychange', onVisibility);
    // Its layers' box resized (e.g. their containing block within an app's
    // content layer, resized above the keyboard as it shows): read anew,
    // what the keyboard covers of it now (none, its box above it). The
    // window's (no screen): its fixed layers' box, resized without the
    // visual viewport telling (iOS, after its own scroll to a field, laid
    // out shorter a frame, then back: the keyboard measured short, the
    // bars left too low), read anew too.
    const resizeObserver = new ResizeObserver(
      box
        ? () => {
            isBoxDriven = true;
            update();
          }
        : update,
    );
    resizeObserver.observe(box ?? fixedProbe());
    const onViewport = () => {
      isBoxDriven = false;
      update();
    };
    const { visualViewport: viewport } = window;
    viewport?.addEventListener('resize', onViewport);
    viewport?.addEventListener('scroll', onViewport);
    window.addEventListener('resize', onViewport);
    // (Focus coming or going: the keyboard's only with it, see
    // `readVisual`.)
    document.addEventListener('focusin', onViewport);
    document.addEventListener('focusout', onViewport);
    // A screen moves with its page (any scroller's).
    if (element) {
      addEventListener('scroll', update, { capture: true, passive: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
      resizeObserver.disconnect();
      clearTimeout(recheck);
      viewport?.removeEventListener('resize', onViewport);
      viewport?.removeEventListener('scroll', onViewport);
      window.removeEventListener('resize', onViewport);
      document.removeEventListener('focusin', onViewport);
      document.removeEventListener('focusout', onViewport);
      if (!element) return;
      removeEventListener('scroll', update, { capture: true });
      box?.remove();
      element.removeAttribute(boxDrivenAttribute);
      for (const name of ['height', 'width', 'top', 'left', 'keyboard-inset']) {
        element.style.removeProperty(`--uikit-viewport-${name}`);
      }
    };
  }, [screen]);

  // Scroll tracking: the position (within the scroll range), and how far
  // it's overscrolled: Safari's own bounce (the position past an end), or,
  // where browsers keep it in range, touches and wheels pulling at an end
  // (rubber-banded, as Safari's), moving it along while an overscroll area
  // holds it (its `--uikit-viewport-bounce`, see style.css; not the
  // document's; without one, the browser's own scrolling untouched).
  useEffect(() => {
    const element = scroller?.current ?? filling ?? document.scrollingElement;
    if (!element) return undefined;
    const isDocument = element === document.scrollingElement;
    const target: EventTarget = isDocument ? window : element;
    scroll.setMoved(!isDocument);
    // Pulled past an end (px, signed as `overscroll`), from where a touch
    // started pulling (`origin`).
    let pull = 0;
    let origin: number | undefined;
    let isTouching = false;
    // A wheel gesture pulling (fingers on a trackpad, a wheel turning; not
    // its inertia), until it ends (see `onGesture`).
    let isWheeling = false;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    // Pulled by a wheel (see `wheelRubberBand`), not a touch.
    let isWheelPull = false;
    // The held gesture's deltas, and the pull before each (see `onGesture`).
    let history: { delta: number; pull: number }[] = [];

    const range = () =>
      Math.max(0, element.scrollHeight - element.clientHeight);

    // A pull's bounce back (see `release`), and how far it's moved along.
    let bounce = 0;
    let shifted = 0;

    const emit = () => {
      const end = range();
      const raw = element.scrollTop;
      const position = Math.min(Math.max(raw, 0), end);
      if (raw !== position) scroll.setNative();
      // Moved away from the end it's pulled past (e.g. scrolled to the top
      // as the content changes): none left.
      if ((pull < 0 && position > 0) || (pull > 0 && position < end - 1)) {
        cancelAnimationFrame(bounce);
        pull = 0;
        origin = undefined;
      }
      const overscroll = scroll.isNative()
        ? raw - position
        : Math.sign(pull) *
          (isWheelPull ? wheelRubberBand : rubberBand)(
            Math.abs(pull),
            element.clientHeight,
          );
      const by = scroll.isMoved() ? -overscroll : 0;
      if (by !== shifted && element instanceof HTMLElement) {
        shifted = by;
        const { style } = element;
        if (by === 0) {
          style.removeProperty('--uikit-viewport-bounce');
        } else {
          style.setProperty('--uikit-viewport-bounce', `${String(by)}px`);
        }
      }

      scroll.emit({
        atBottom: position >= end - 1,
        atTop: position <= 0,
        isHeld: isTouching || isWheeling,
        overscroll,
        position,
      });
    };

    // Released: bouncing back (easing out, as Safari's), unless caught
    // again (a touch, a wheel: on from where it is).
    const release = () => {
      origin = undefined;
      const from = pull;
      let start: number | undefined;
      const step = (now: number) => {
        start ??= now;
        const progress = Math.min((now - start) / bounceDuration, 1);
        pull = progress < 1 ? from * (1 - progress) ** 3 : 0;
        emit();
        if (progress < 1) bounce = requestAnimationFrame(step);
      };
      cancelAnimationFrame(bounce);
      bounce = requestAnimationFrame(step);
    };

    const onTouchStart = () => {
      cancelAnimationFrame(bounce);
      isTouching = true;
      isWheelPull = false;
      origin = undefined;
    };

    // Pulling down at the start (or up at the end), from where it started
    // to; back the other way, scrolling again.
    const onTouchMove = (event: Event) => {
      const touch = (event as TouchEvent).touches[0];
      if (!touch) return;
      const y = touch.clientY;
      const raw = element.scrollTop;
      const isAtEdge = raw <= 0 || raw >= range();
      // (Caught bouncing back: on from its pull.)
      origin ??= isAtEdge ? y + pull : undefined;
      const moved = origin === undefined ? 0 : y - origin;
      if ((raw <= 0 && moved > 0) || (raw >= range() && moved < 0)) {
        pull = -moved;
      } else {
        pull = 0;
        origin = isAtEdge ? y : undefined;
      }
      emit();
    };

    const onTouchEnd = (event: Event) => {
      if ((event as TouchEvent).touches.length > 0) return;
      isTouching = false;
      release();
    };

    // Wheel gestures (`wheel-gestures`: where they start and end, and when
    // they're inertia, the fingers lifted, e.g. Chrome's interpolated
    // fling): pulling on past an end (or back) while held; inertia never
    // pulls (as no finger does), releasing at once; quiet, released (see
    // `wheelQuiet`).
    // Inertia is told apart only after a few of its deltas: those pulled
    // too, so once it is, the pull goes back to where it was before the
    // fling started (the fingers lifting: see `flingStart`), told while
    // still held (e.g. no longer armed), then released. (Where browsers
    // tell inertia, `WheelEvent.momentum`, e.g. Chrome, from its first.)
    // eslint-disable-next-line new-cap -- the library's factory
    const gestures = WheelGestures({
      preventWheelAction: false,
      reverseSign: false,
    });
    const onGesture = ({
      axisDelta,
      event,
      isEnding,
      isMomentum,
    }: WheelEventState) => {
      if (isEnding) return;
      if (isMomentum) {
        if (!isWheeling) return;
        clearTimeout(quiet);
        // Told apart late (no `momentum`): back to before the fling.
        if (typeof (event as { momentum?: unknown }).momentum !== 'boolean') {
          const largest = Math.max(
            ...history.map(({ delta }) => Math.abs(delta)),
          );
          const start = history.find(
            ({ delta }) => Math.abs(delta) >= largest * flingStart,
          );
          pull = start?.pull ?? pull;
          emit();
        }
        isWheeling = false;
        history = [];
        release();
        return;
      }
      cancelAnimationFrame(bounce);
      if (!isWheeling) history = [];
      isWheeling = true;
      clearTimeout(quiet);
      quiet = setTimeout(() => {
        isWheeling = false;
        history = [];
        release();
      }, wheelQuiet);
      isWheelPull = true;
      const [, delta] = axisDelta;
      history.push({ delta, pull });
      const raw = element.scrollTop;
      const isPast = (raw <= 0 && delta < 0) || (raw >= range() && delta > 0);
      if (isPast || pull !== 0) {
        const next = pull + delta;
        pull = pull !== 0 && Math.sign(next) !== Math.sign(pull) ? 0 : next;
      }
      emit();
    };
    const off = gestures.on('wheel', onGesture);
    const onWheel = (event: Event) => gestures.feedWheel(event as WheelEvent);

    const listeners: [string, (event: Event) => void][] = [
      ['scroll', emit],
      ['touchstart', onTouchStart],
      ['touchmove', onTouchMove],
      ['touchend', onTouchEnd],
      ['touchcancel', onTouchEnd],
      ['wheel', onWheel],
    ];
    for (const [type, listener] of listeners) {
      target.addEventListener(type, listener, { passive: true });
    }
    // Its state at once (e.g. another page tracked, scrolled already: no
    // direction, see `trackDirection`), and again as overscroll areas come
    // and go (moving it, or not).
    scroll.retrack();
    scroll.setTracked(element);
    emit();
    scroll.setRefresh(emit);
    return () => {
      scroll.setRefresh(noRefresh);
      scroll.setTracked(undefined);
      off();
      gestures.disconnect();
      clearTimeout(quiet);
      cancelAnimationFrame(bounce);
      for (const [type, listener] of listeners) {
        target.removeEventListener(type, listener);
      }
      if (element instanceof HTMLElement) {
        element.style.removeProperty('--uikit-viewport-bounce');
      }
    };
  }, [filling, scroll, scroller]);

  const value = useMemo<ViewportContextValue>(
    () => ({
      filling,
      screen,
      scroll,
      scroller,
      visual,
    }),
    [filling, screen, scroll, scroller, visual],
  );

  return (
    <ViewportContext.Provider value={value}>
      {children}
    </ViewportContext.Provider>
  );
};

// A regular width: the window's, from 768px.
const regularWidth = 768;
const regularQuery = `(width >= ${regularWidth}px)`;

// iPadOS' app switcher snapshots (measured on an iPad Air, iPadOS 26, a
// Home Screen app; see the docs' `useSizeClass`):
// - Opening the app switcher (also on the way to the Home Screen), iPadOS
//   resizes the window while the page is still shown, about half a second
//   before it's hidden: landscape 1180x820 turned portrait 820x1180, then
//   585x820 (a half-width Split View's size: compact).
// - Each resize is announced by an `orientationchange`, before it, whose
//   `screen.orientation` contradicts the window's shape (portrait, the
//   window still landscape; then landscape, the window still portrait).
// - A real rotation's `orientationchange` comes after its resize (~0.4s),
//   matching the window's shape; a real resize (Split View, Slide Over,
//   Stage Manager) has none. `screen.width`/`height` (always the portrait
//   ones) and the page's visibility (shown throughout) tell neither apart.
// - While hidden, the window still reads as the last snapshot's size, its
//   media queries already the real one's; shown again, it's resized back.
// In a Safari tab (iPadOS 26, measured on an iPad Air), the second
// snapshot's `orientationchange` reports the first's orientation again
// (portrait), its window (585x820-ish, the tab's height) portrait too:
// matching, though nothing turned. The window's then resized back to its
// size before them, and the page hidden.
// So: from an `orientationchange` contradicting the window's shape, the
// size class held (no remount of a layout by it), until one matching it
// in another orientation than the one that started the hold (a real
// rotation turns it), the window resized back to its size then, or the
// page shown anew (read anew). No timer. Only on iPadOS (see `isIpadOs`):
// elsewhere a window's shape contradicts the screen's orientation without
// any snapshot (e.g. desktop Chrome, reporting a touch point and a portrait
// screen, its window narrowed), never resized back by itself: held for
// good.
let isSnapshot = false;

/**
 * Whether it's iPadOS (any of its browsers: WebKit's): its own
 * `navigator.standalone`, and a multi-touch screen (an iPhone's never
 * changes size class; a Mac's has no touch points).
 */
const isIpadOs = () =>
  typeof (navigator as { standalone?: unknown }).standalone === 'boolean' &&
  navigator.maxTouchPoints > 1;
let heldSizeClass: SizeClass | undefined;
/** The hold's start: its orientation, the window's size before it. */
let heldFrom:
  { height: number; isPortrait: boolean; width: number } | undefined;

/** Whether the screen's orientation is portrait. */
const isScreenPortrait = () => {
  const { orientation } = window.screen;
  return typeof orientation === 'object'
    ? orientation.type.startsWith('portrait')
    : Math.abs((window as { orientation?: number }).orientation ?? 0) !== 90;
};

/** Whether the screen's orientation is the window's shape. */
const isOrientationTheWindows = () =>
  // eslint-disable-next-line unicorn/no-chained-comparison
  isScreenPortrait() === innerHeight >= innerWidth;

/** The hold released: the size class read anew. */
const release = () => {
  isSnapshot = false;
  heldFrom = undefined;
};

if (typeof window !== 'undefined') {
  window.addEventListener('orientationchange', () => {
    if (!isIpadOs()) return;
    const isPortrait = isScreenPortrait();
    if (!isOrientationTheWindows()) {
      if (!isSnapshot) {
        heldFrom = { height: innerHeight, isPortrait, width: innerWidth };
      }
      isSnapshot = true;
    } else if (heldFrom?.isPortrait !== isPortrait) {
      release();
    }
  });
  // eslint-disable-next-line unicorn/prefer-observer-apis -- the window's own size (innerWidth/innerHeight), as the snapshots' events report it
  window.addEventListener('resize', () => {
    if (
      isSnapshot &&
      innerWidth === heldFrom?.width &&
      innerHeight === heldFrom.height
    ) {
      release();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') release();
  });
}

const readSizeClass = (): SizeClass => {
  if (isSnapshot && heldSizeClass) return heldSizeClass;
  heldSizeClass = matchMedia(regularQuery).matches ? 'regular' : 'compact';
  return heldSizeClass;
};

const subscribeRegular = (onChange: () => void) => {
  const query = matchMedia(regularQuery);
  query.addEventListener('change', onChange);
  // (Released: read anew, see above.)
  window.addEventListener('orientationchange', onChange);
  window.addEventListener('resize', onChange);
  document.addEventListener('visibilitychange', onChange);

  return () => {
    query.removeEventListener('change', onChange);
    window.removeEventListener('orientationchange', onChange);
    window.removeEventListener('resize', onChange);
    document.removeEventListener('visibilitychange', onChange);
  };
};

/**
 * The current scroller: what the user is looking at and would scroll, for
 * the app to scroll for them (e.g. to its top, as its status bar is
 * tapped). An open popover's body or sheet's content (the one opened
 * last); else an island's content scrolled from its start; else the page
 * its `Provider` tracks (the page filling its screen: e.g. a tab's shown).
 * Again as any of that changes. Needs a `Provider`; without, `undefined`.
 */
export const useCurrentScroller = (): Element | undefined => {
  const context = useContext(ViewportContext);
  const screen = context?.screen;
  const layer = useSyncExternalStore(
    subscribeCurrent,
    // (Its screen read as it's asked, not while rendering: a ref's set
    // after.)
    () => currentLayer(elementOf(screen)),
    () => undefined,
  );
  if (!context) return undefined;
  // (Else what it tracks: its `scroller`, the page filling its screen, or
  // the document's.)
  return (
    layer ??
    context.scroller?.current ??
    context.filling ??
    // (No DOM, e.g. prerendering: none.)
    (typeof document === 'undefined' ? undefined : document.scrollingElement) ??
    undefined
  );
};

/**
 * The window's horizontal size class (no `Provider` needed): e.g. a sheet
 * on `compact` (a phone), a popover on `regular` (a tablet); `compact` before
 * hydration (server rendering). Held while iPadOS resizes the window for
 * its app switcher's snapshots (not its user: see above).
 */
export const useSizeClass = (): SizeClass =>
  useSyncExternalStore(subscribeRegular, readSizeClass, () => 'compact');

/**
 * The size class of an element's room (its parent's content box, e.g. a
 * column's anchor, beside a sidebar and clear of a floating one): regular
 * from 768px, as the window's. The window's until it's measured; held as
 * the window's is (see above).
 */
export const useRoomSizeClass = (ref: RefObject<Element | null>): SizeClass => {
  const windowClass = useSizeClass();
  const [own, setOwn] = useState<SizeClass>();

  useLayoutEffect(() => {
    const room = ref.current?.parentElement;
    if (!room) return undefined;
    const measure = () => {
      if (isSnapshot) return;
      const style = getComputedStyle(room);
      const width =
        room.clientWidth -
        (Number.parseFloat(style.paddingInlineStart) || 0) -
        (Number.parseFloat(style.paddingInlineEnd) || 0);
      setOwn(width >= regularWidth ? 'regular' : 'compact');
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(room);
    // (The hold released: read anew.)
    const unsubscribe = subscribeRegular(measure);

    return () => {
      observer.disconnect();
      unsubscribe();
    };
  }, [ref]);

  // (A compact window: never a regular room.)
  return windowClass === 'compact' ? 'compact' : (own ?? windowClass);
};

/** The visual viewport and the keyboard's height (needs a `Provider`). */
export const useVisualViewport = (): VisualViewportState => {
  const context = useContext(ViewportContext);
  return context?.visual ?? readVisual();
};

/**
 * Calls `listener` on every scroll of the tracked scroll container, and as
 * it's overscrolled (needs a `Provider`); the direction past its own
 * `threshold`. It can change without resubscribing.
 */
export const useViewportScroll = (
  listener: Listener,
  { threshold = 8 }: ViewportScrollOptions = {},
): void => {
  const context = useContext(ViewportContext);
  const latest = useRef(listener);
  useLayoutEffect(() => {
    latest.current = listener;
  });

  useEffect(() => {
    if (!context) return undefined;
    const track = trackDirection(
      threshold,
      context.scroll.current().position,
      context.scroll.tracked,
    );
    return context.scroll.subscribe((scroll) => latest.current(track(scroll)));
  }, [context, threshold]);
};

/**
 * The direction the tracked scroll container is scrolled in (past
 * `threshold`), and whether it's at its top or bottom (re-rendering when
 * these change).
 */
export const useScrollDirection = (
  options?: ViewportScrollOptions,
): Pick<ViewportScrollEvent, 'atBottom' | 'atTop' | 'direction'> => {
  const context = useContext(ViewportContext);
  const [state, setState] = useState<
    Pick<ViewportScrollEvent, 'atBottom' | 'atTop' | 'direction'>
  >(() => {
    const { atBottom, atTop } = context?.scroll.current() ?? {
      atBottom: false,
      atTop: true,
    };
    return { atBottom, atTop, direction: undefined };
  });

  useViewportScroll(
    ({ atBottom, atTop, direction }) =>
      setState((current) =>
        current.atBottom === atBottom &&
        current.atTop === atTop &&
        current.direction === direction
          ? current
          : { atBottom, atTop, direction },
      ),
    options,
  );

  return state;
};

/**
 * Whether the element (`ref`'s, as first mounted) is in the visible area:
 * the viewport, or `scroller`'s box (an `IntersectionObserver`; `false`
 * until it reports, and on the server).
 */
export const useElementVisibility = (
  ref: RefObject<Element | null>,
  {
    rootMargin = '0px',
    scroller,
    threshold = 0,
  }: ElementVisibilityOptions = {},
): boolean => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry) return;
        setIsVisible(
          entry.isIntersecting && entry.intersectionRatio >= threshold,
        );
      },
      { root: scroller?.current ?? null, rootMargin, threshold },
    );
    observer.observe(element);

    return () => observer.disconnect();
  }, [ref, rootMargin, scroller, threshold]);

  return isVisible;
};

/** The visible area's edges (client coordinates): the scroller's box, inside its borders and scroll bars, or the layout viewport's. */
const readArea = (scroller: HTMLElement | null) => {
  if (!scroller) {
    const { clientHeight, clientWidth } = document.documentElement;
    return { bottom: clientHeight, left: 0, right: clientWidth, top: 0 };
  }
  const box = scroller.getBoundingClientRect();
  const left = box.left + scroller.clientLeft;
  const top = box.top + scroller.clientTop;
  return {
    bottom: top + scroller.clientHeight,
    left,
    right: left + scroller.clientWidth,
    top,
  };
};

const share = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

const readGeometry = (
  element: Element,
  scroller: HTMLElement | null,
): ElementGeometry => {
  const box = element.getBoundingClientRect();
  const area = readArea(scroller);
  const visibleWidth = Math.max(
    0,
    Math.min(box.right, area.right) - Math.max(box.left, area.left),
  );
  const visibleHeight = Math.max(
    0,
    Math.min(box.bottom, area.bottom) - Math.max(box.top, area.top),
  );

  return {
    bottom: area.bottom - box.bottom,
    height: box.height,
    left: box.left - area.left,
    right: area.right - box.right,
    top: box.top - area.top,
    visibleHeight,
    visibleHeightRatio: share(visibleHeight, box.height),
    visibleRatio: share(visibleWidth * visibleHeight, box.width * box.height),
    visibleWidth,
    visibleWidthRatio: share(visibleWidth, box.width),
    width: box.width,
  };
};

/**
 * Calls `listener` with where the element (`ref`'s, as first mounted) is in
 * the visible area (the viewport, or `scroller`'s box): its edges'
 * distances to the area's, how much of it shows. Measured once per frame
 * while anything scrolls or resizes, and only while it's visible (once
 * more as it leaves), and once as it mounts; the listener can change
 * without resubscribing (as `useViewportScroll`'s), and nothing re-renders
 * unless it does (e.g. setting state).
 */
export const useElementGeometry = (
  ref: RefObject<Element | null>,
  listener: (geometry: ElementGeometry) => void,
  { scroller }: ElementGeometryOptions = {},
): void => {
  const isVisible = useElementVisibility(ref, { scroller });
  const latest = useRef(listener);
  useLayoutEffect(() => {
    latest.current = listener;
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    const update = () =>
      latest.current(readGeometry(element, scroller?.current ?? null));
    // (Visible or not: where it is now, e.g. having just left.)
    update();
    if (!isVisible) return undefined;

    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };
    // (Scrolls of any container moving it: they don't bubble, so captured.)
    addEventListener('scroll', schedule, { capture: true, passive: true });
    addEventListener('resize', schedule, { passive: true });
    const resizes = new ResizeObserver(schedule);
    resizes.observe(element);
    if (scroller?.current) resizes.observe(scroller.current);

    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', schedule, { capture: true });
      removeEventListener('resize', schedule);
      resizes.disconnect();
    };
  }, [ref, scroller, isVisible]);
};

/**
 * Floats above the content (and its scroll container) at an edge of the
 * visual viewport (see the custom properties above): a bar at the top or
 * bottom, a (compact) sidebar at the leading or trailing edge; its safe
 * area insets kept clear (as padding).
 */
const Anchor = forwardRef<HTMLDivElement, ViewportAnchorProps>(
  (
    {
      className,
      edge,
      edgeEffect: ownEdgeEffect,
      edgeTint,
      handle,
      keyboard = 'push',
      safeArea = 'all',
      style,
      ...props
    },
    forwardedRef,
  ) => {
    const ref = useForwardedRef(forwardedRef);
    // (Unset: soft; on iOS 27, at the screen's top, hard, beneath the
    // system's status bar, see ios27.ts: not in a popup inset from it, nor
    // in a portal container, e.g. a device's frame, nor while its page
    // shows a background, see `useIsBackgroundShown`.)
    const isInset = useContext(ViewportInsetContext);
    const portalContainer = usePortalContainer(undefined);
    const isBackgroundShown = useIsBackgroundShown();
    const edgeEffect =
      ownEdgeEffect ??
      (edge === 'block-start' &&
      !isInset &&
      portalContainer === undefined &&
      !isBackgroundShown &&
      isIos27()
        ? 'hard'
        : 'soft');
    // Its size, for the paddings making room for it (see `Padding`); its
    // edge effect, for the scrollers drawing it (see `EdgeEffects`).
    useAnchorRegistration(ref, edge, handle, {
      effect: edgeEffect,
      keyboard,
      tint: edgeTint,
    });
    useWindowHold(portalContainer);

    return (
      <div
        ref={ref}
        data-edge={edge}
        // (Its own, as it's drawn: e.g. none, what's behind its bars not
        // hidden, presses between them let through, see Toolbar.)
        data-edge-effect={edgeEffect}
        data-keyboard={keyboard}
        data-safe-area={safeArea}
        style={style}
        {...props}
        className={cn('uikit-viewport-anchor', className)}
        data-viewport-part="anchor"
      />
    );
  },
);

// A content layer's `alwaysBounce`, as its attribute: on, off (none), or
// unset (`auto`, see style.css).
const bounceAttribute = (alwaysBounce: boolean | undefined) => {
  if (alwaysBounce === undefined) return 'auto';
  return alwaysBounce ? '' : undefined;
};

/**
 * The content layer: filling the viewport, scrolling its content (a
 * scroller, tracked by its `Provider` unless a page within it fills the
 * screen, see edge.ts), below the anchors; its safe area insets kept clear
 * (as padding), or not, by what it holds (`auto`, see style.css). For
 * what's in it (e.g. a map's controls, kept clear of a bar or an island),
 * its scope's anchors' sizes at its block edges, as a padding there makes
 * room for them (beyond the safe area inset): `--uikit-viewport-anchor-block-start`
 * and `-end` (px).
 */
const Content = forwardRef<HTMLDivElement, ViewportContentProps>(
  (
    {
      alwaysBounce,
      children,
      className,
      glass = 'auto',
      keyboard = 'resize',
      safeArea = 'auto',
      style,
      ...props
    },
    forwardedRef,
  ) => {
    const ref = useForwardedRef(forwardedRef);
    useWindowHold(usePortalContainer(undefined));
    useScrollerRegistration(ref);
    const glassMode = useGlassMode(ref, glass, alwaysBounce === true);
    const start = useAnchorSize('block-start');
    const end = useAnchorSize('block-end');

    return (
      <div
        ref={ref}
        data-always-bounce={bounceAttribute(alwaysBounce)}
        data-glass={glassMode}
        data-keyboard={keyboard}
        data-safe-area={safeArea}
        // (Its text fields kept in view above the keyboard, see
        // focus-scroll.ts.)
        data-viewport-focus-scroll="target"
        style={withStyle(
          {
            '--uikit-viewport-anchor-block-end': `${String(end)}px`,
            '--uikit-viewport-anchor-block-start': `${String(start)}px`,
          },
          style,
        )}
        {...props}
        className={cn('uikit-viewport-content', className)}
        data-viewport-part="content"
        data-viewport-scroller=""
      >
        {children}
        <EdgeEffects scroller={ref} />
      </div>
    );
  },
);

/**
 * What shows past an end of the tracked scroll container as it's pulled
 * there (needs a `Provider`): e.g. a refresh indicator. A layer beneath the
 * content layer (rendered before it), from its edge's bars (`anchor`), the
 * content's end moving it along as it bounces (Safari's own bounce; other
 * browsers', the scroll container moved along as it's pulled, while an
 * overscroll area is shown: it holds that); where the
 * content stays (the document's, there), sliding in over it. Its pull, as
 * custom properties: `--uikit-viewport-overscroll` (px), and
 * `--uikit-viewport-overscroll-progress` (0 to 1, of its own size; open, 1).
 * Open, it's kept shown at rest, the padding at its edge making room for it
 * (see `useOverscrollRoom`).
 */
const Overscroll = forwardRef<HTMLDivElement, ViewportOverscrollProps>(
  (
    {
      anchor,
      className,
      edge = 'block-start',
      open = false,
      safeArea = 'all',
      style,
      ...props
    },
    forwardedRef,
  ) => {
    const context = useContext(ViewportContext);
    const ref = useForwardedRef(forwardedRef);
    const layer = useRef<HTMLDivElement>(null);
    const inset = useAnchorSize(edge, anchor);
    const [size, setSize] = useState(0);
    const isOpen = useRef(open);
    const pull = useRef(0);
    useOverscrollRoom(edge, open ? size : 0);
    useWindowHold(usePortalContainer(undefined));
    // The content moved along as it's pulled, while it's shown (see
    // `Provider`): only while its page is what's tracked (not a hidden
    // tab's, see `createScrollStore`).
    useLayoutEffect(() => context?.scroll.hold(() => layer.current), [context]);

    // Its pull, and how far along (of its size; open, all the way).
    const update = useCallback(() => {
      const { current: element } = layer;
      if (!element) return;
      const height = ref.current?.offsetHeight ?? 0;
      const progress = height > 0 ? Math.min(pull.current / height, 1) : 0;
      element.style.setProperty(
        '--uikit-viewport-overscroll',
        `${String(pull.current)}px`,
      );
      element.style.setProperty(
        '--uikit-viewport-overscroll-progress',
        String(isOpen.current ? 1 : progress),
      );
      // Where the content stays (a document's, not bouncing): over it.
      const scroll = context?.scroll;
      // (Or bouncing by itself, a scroller beside it, its box staying over
      // it: e.g. beside its page, in its header.)
      element.toggleAttribute(
        'data-overlay',
        (!(scroll?.isNative() ?? false) && !(scroll?.isMoved() ?? false)) ||
          (scroll?.isCovering(element) ?? false),
      );
    }, [context, ref]);

    useLayoutEffect(() => {
      isOpen.current = open;
      update();
    }, [open, update]);

    useViewportScroll(({ overscroll }) => {
      pull.current = Math.max(
        0,
        edge === 'block-start' ? -overscroll : overscroll,
      );
      update();
    });

    // Its size (the room made for it, open).
    useLayoutEffect(() => {
      const { current: element } = ref;
      if (!element) return undefined;
      const observer = new ResizeObserver(([record]) => {
        setSize(Math.round(record?.borderBoxSize[0]?.blockSize ?? 0));
      });
      observer.observe(element);
      return () => observer.disconnect();
    }, [ref]);

    return (
      <div
        ref={layer}
        className="uikit-viewport-overscroll"
        data-edge={edge}
        data-safe-area={safeArea}
        data-viewport-part="overscroll"
        style={{ '--uikit-viewport-overscroll-inset': `${String(inset)}px` }}
      >
        <div
          ref={ref}
          data-open={open ? '' : undefined}
          style={withStyle(
            {
              '--uikit-viewport-overscroll-room': `${String(open ? size : 0)}px`,
            },
            style,
          )}
          {...props}
          className={cn('uikit-viewport-overscroll-area', className)}
          data-viewport-part="overscroll-area"
        />
      </div>
    );
  },
);

/** A bar at the block start (the top; an `Anchor`). */
const BlockStart = forwardRef<
  HTMLDivElement,
  Omit<ViewportAnchorProps, 'edge'>
>((props, ref) => (
  <Anchor
    ref={ref}
    edge="block-start"
    {...props}
  />
));

/** A bar at the block end (the bottom), above the keyboard (an `Anchor`). */
const BlockEnd = forwardRef<HTMLDivElement, Omit<ViewportAnchorProps, 'edge'>>(
  (props, ref) => (
    <Anchor
      ref={ref}
      edge="block-end"
      {...props}
    />
  ),
);

/** Frames an accessory waits at most for what's around it to settle. */
const settleFrames = 60;

/**
 * An accessory's bottom without its lift: the lift it shows now (its
 * translation, also mid-transition), not the one it's moving to.
 */
const unlifted = (element: HTMLElement) => {
  const [, shown = '0'] = getComputedStyle(element).translate.split(' ');
  return (
    element.getBoundingClientRect().bottom - (Number.parseFloat(shown) || 0)
  );
};

/**
 * What's typed into, kept above the keyboard (e.g. a field's row, with its
 * slider): while focus is within it and the keyboard covers it, lifted
 * (its own box moved up, its place kept) until its end is `gap` above the
 * keyboard, and above the bar the keyboard pushes up (a bottom anchor of
 * `keyboard` `push`, e.g. a message field's: on the keyboard, covering it
 * too); back as focus leaves, or the keyboard hides. Nested, the innermost
 * around the focused element lifts, those around it staying (e.g. a color
 * picker's row in a popover, itself one). Needs a `Provider` (the
 * keyboard's height); without one, it stays.
 */
const KeyboardAccessory = forwardRef<
  HTMLDivElement,
  ViewportKeyboardAccessoryProps
>(({ className, gap = 8, ...props }, forwardedRef) => {
  const ref = useForwardedRef(forwardedRef);
  const { keyboardInset } = useVisualViewport();
  // (The bar on the keyboard, while it shows: covering it too.)
  const pushed = usePushedAnchorSize();
  // Focus within it, its own: not within another one in it (that one
  // lifting instead).
  const [isFocused, setIsFocused] = useState(false);

  // (Its screen's keyboard, or the window's: a screen resized above it,
  // e.g. within an app's resized content layer, has none, its accessory
  // still covered.)
  const isKeyboard = useCallback(() => {
    const { visualViewport: viewport } = window;
    return (
      keyboardInset > 0 ||
      (viewport !== null &&
        fixedBottom() > viewport.height + viewport.offsetTop)
    );
  }, [keyboardInset]);

  // Lifted by what the keyboard covers of it (the visual viewport's bottom,
  // the window's: where the keyboard's top is, whatever the screen).
  const update = useCallback(() => {
    const { current: element } = ref;
    if (!element) return;
    const { visualViewport: viewport } = window;
    let lift = 0;
    if (isFocused && isKeyboard() && viewport) {
      const keyboardTop = viewport.offsetTop + viewport.height - pushed;
      lift = Math.max(0, Math.round(unlifted(element) + gap - keyboardTop));
    }
    element.style.setProperty(
      '--uikit-viewport-keyboard-lift',
      `${String(lift)}px`,
    );
    element.toggleAttribute('data-lifted', lift > 0);
  }, [gap, isFocused, isKeyboard, pushed, ref]);

  // As the keyboard shows (or focus moves in; the visual viewport changed,
  // as the keyboard does): lifted once what's around it has settled
  // (unmoved for two frames: e.g. a sheet the keyboard lifts itself, moving
  // it up with it, by as much less: not lifted twice, nor apart). Back down
  // at once (no keyboard, or focus gone).
  const frame = useRef(0);
  const settle = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const { current: element } = ref;
    if (!element || !isFocused || !isKeyboard()) {
      update();
      return;
    }
    let last = Number.NaN;
    let stable = 0;
    let frames = 0;
    const step = () => {
      const bottom = Math.round(unlifted(element));
      stable = bottom === last ? stable + 1 : 0;
      last = bottom;
      frames += 1;
      if (stable >= 2 || frames >= settleFrames) {
        update();
        return;
      }
      frame.current = requestAnimationFrame(step);
    };
    step();
  }, [isFocused, isKeyboard, ref, update]);

  useLayoutEffect(() => {
    settle();
    return () => {
      cancelAnimationFrame(frame.current);
    };
  }, [settle]);

  // Focus within it (`focusin`, `focusout`: they bubble, unlike a `focus`
  // listener's events, e.g. Preact's `onFocus`).
  useEffect(() => {
    const { current: element } = ref;
    if (!element) return undefined;
    // (Its own: the focused element's nearest accessory is it.)
    const isOwn = (target: EventTarget | null) =>
      target instanceof Element &&
      element.contains(target) &&
      target.closest('[data-viewport-part="keyboard-accessory"]') === element;
    const onFocusIn = ({ target }: FocusEvent) => setIsFocused(isOwn(target));
    const onFocusOut = ({ relatedTarget }: FocusEvent) => {
      // (Focus moving within it: told by its `focusin`.)
      if (relatedTarget instanceof Node && element.contains(relatedTarget)) {
        return;
      }
      setIsFocused(false);
    };
    // (Focused already: e.g. a sheet's initial focus, before this.)

    setIsFocused(isOwn(document.activeElement));
    element.addEventListener('focusin', onFocusIn);
    element.addEventListener('focusout', onFocusOut);
    return () => {
      element.removeEventListener('focusin', onFocusIn);
      element.removeEventListener('focusout', onFocusOut);
    };
  }, [ref]);

  // Moved meanwhile: scrolled, anew at once; the visual viewport changed
  // (the keyboard), once settled (see above).
  useEffect(() => {
    if (!isFocused) return undefined;
    const { visualViewport: viewport } = window;
    const options = { capture: true, passive: true };
    addEventListener('scroll', update, options);
    viewport?.addEventListener('resize', settle);
    viewport?.addEventListener('scroll', settle);
    return () => {
      removeEventListener('scroll', update, options);
      viewport?.removeEventListener('resize', settle);
      viewport?.removeEventListener('scroll', settle);
    };
  }, [isFocused, settle, update]);

  return (
    <div
      ref={ref}
      // (Its text fields placed by it, not scrolled, see focus-scroll.ts.)
      data-viewport-focus-scroll="none"
      {...props}
      className={cn('uikit-viewport-keyboard-accessory', className)}
      data-viewport-part="keyboard-accessory"
    />
  );
});

/**
 * The screen's background (a layer): behind its content layer and all its
 * other layers, filling its screen (the window, or a provider's screen),
 * not scrolling, not moved by the keyboard. Its children layered, each
 * filling it (images and videos covering it): e.g. a picture, a map or a
 * video, showing where nothing in front paints (e.g. beside a layout's
 * floating column, or between its columns). On iOS 27, its page's top bars
 * (its scope's, see `useBackgroundRegistration`) soft by default while
 * it's shown (see ios27.ts). A single keyed child crossfaded to the next
 * as its key changes (once loaded; then the backdrops sampled again, see
 * crossfade.tsx). In a `Navigation`'s page: that page's, moving with it,
 * over the pages beneath (see Navigation's style.css).
 */
const Background = forwardRef<HTMLDivElement, ViewportBackgroundProps>(
  ({ children, className, ...props }, forwardedRef) => {
    const ref = useForwardedRef(forwardedRef);
    useBackgroundRegistration();
    // (Its child faded to another, by its key: see crossfade.tsx.)
    const layers = useCrossfade(children, ref);
    return (
      <div
        ref={ref}
        {...props}
        className={cn('uikit-viewport-background', className)}
        data-viewport-part="background"
      >
        {layers}
      </div>
    );
  },
);

export const Viewport = {
  Provider,
  Background,
  Anchor,
  Content,
  BlockStart,
  BlockEnd,
  Overscroll,
  Padding,
  KeyboardAccessory,
  createAnchorHandle,
};
