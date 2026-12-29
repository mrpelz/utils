import './style.css';

import { useRender } from '@base-ui/react/use-render';
import {
  Children,
  ComponentProps,
  createContext,
  CSSProperties,
  forwardRef,
  FunctionComponent,
  isValidElement,
  MouseEvent,
  PointerEvent,
  ReactElement,
  RefObject,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { useLayoutElement } from '../layout/main.js';
import {
  cn,
  reducedMotionOf,
  useForwardedRef,
  useHeldTouch,
  withStyle,
} from '../utils/main.js';
import {
  useAnchorSize,
  useChildViewportScope,
  ViewportScopeContext,
} from '../viewport/main.js';
import type {
  NavigationBackEventDetails,
  NavigationBackProps,
  NavigationPageProps,
  NavigationPersistentProps,
  NavigationRootProps,
  NavigationStackProps,
  NavigationSwipeAreaProps,
  NavigationTransitionCompleteDetails,
  Role,
  Transition,
} from './props.js';

export type {
  NavigationBackEventDetails,
  NavigationBackProps,
  NavigationPageProps,
  NavigationPersistentProps,
  NavigationRootProps,
  NavigationStackProps,
  NavigationSwipeAreaProps,
  NavigationTransitionCompleteDetails,
} from './props.js';

// Navigation (after Framework7's views and
// `router` transitions, without its routing): a stack of pages, the app's
// (no router of its own). The app renders its stack's pages as its
// `Stack`'s children, each with a key; the navigation transitions between
// them:
//
// - a page added on top (keys extended): pushed, sliding in from the
//   trailing edge over the page under it, which moves on a little and dims;
// - the top page removed (keys cut back, by one or more): popped, the
//   reverse;
// - anything else (e.g. another stack, a sibling's): shown at once, no
//   transition.
//
// Swiping from the top page's leading edge (its `SwipeArea`: touch, or a
// mouse) pops it interactively: released past half the width (or flung),
// `onBack` is called for the app to pop its stack, its pop on from where
// the swipe left it; otherwise it settles back. A `Back` (e.g. a bar's back
// button) calls `onBack` too, the app's pop transitioning as any.
//
// Popped again while popping (e.g. a back button pressed again, or swiped
// again), each pop runs its own transition: the page on top leaves on its
// own, on from where it is, and the page it revealed starts leaving too (a
// cascade; swiped, by the swipe); pushed back mid-transition, the push
// reverses from where it is. (Not swiped while pushing.)
//
// Pages under the top one stay mounted (their state and scroll positions
// kept), hidden. A page's `Header` moves with its page, its bar too; its
// persistent items (e.g. its back button, see `Persistent`) stay put while
// the other page moving has them too. What stays regardless (e.g. a bar of
// the app's) is in the `Root`, outside its `Stack`.
//
// Also:
// - Each page's bar moves with it, its title too; the back button stays, in a bar of
//   the app's outside the stack (see above), or in each page's bar, a
//   persistent item (see `Persistent`): staying put between pages having
//   one, moving with a page where only it has one.

/** Pushing and popping (350ms, an ease-out curve). */
const duration = 350;
const easing = 'cubic-bezier(0.2, 0.9, 0.3, 1)';
/**
 * A swipe back released this quick (px/ms, over its last 100ms) pops,
 * however far.
 */
const flingVelocity = 0.3;
const flingWindow = 100;

const isPrefix = (shorter: string[], longer: string[]) =>
  shorter.length < longer.length &&
  shorter.every((key, index) => longer[index] === key);

const sameKeys = (a: string[], b: string[]) =>
  a.length === b.length && a.every((key, index) => b[index] === key);

type GoBack = (eventDetails: NavigationBackEventDetails) => void;

/** A swipe back's handlers (see `SwipeArea`), while one can start or goes on. */
type SwipeHandlers = Pick<
  ComponentProps<'div'>,
  | 'onLostPointerCapture'
  | 'onPointerCancel'
  | 'onPointerDown'
  | 'onPointerMove'
  | 'onPointerUp'
>;

/**
 * Its stack's transitions (see `Stack`): its keys reported, a transition
 * set, animated, and done (at rest).
 */
type StackContext = {
  /**
   * Animates its progress (see `Root`); `isReleased`, as a swipe's release
   * (see `released`), animated with motion reduced too.
   */
  animate: (
    from: number,
    to: number,
    done: () => void,
    isReleased?: boolean,
  ) => void;
  /** Whether a swipe is going on (its finger down, see `Root`). */
  isSwiping: boolean;
  /** The progress now (also mid-transition), 0 at rest. */
  progress: () => number;
  /** Whether a swipe's release is moving it (see `Root`), until at rest. */
  released: () => boolean;
  rest: () => void;
  setKeys: (keys: string[]) => void;
  /** Whether its top page is instant (see `Page`): not swiped back. */
  setTopInstant: (isInstant: boolean) => void;
  setTransition: (transition: Transition) => void;
  transition: Transition | null;
  /** Tells its root of pages unmounted (see `onUnmountComplete`). */
  unmounted: (keys: readonly string[]) => void;
};

/**
 * Its root, for its `Back`s (going back: the app's `onBack`, if it can),
 * its `SwipeArea`s (swiping back, if it can), and its `Stack`.
 */
const NavigationContext = createContext<{
  back?: GoBack;
  stack?: StackContext;
  swipe?: SwipeHandlers;
}>({});

/**
 * Where focus goes in a page shown (see `useFocusFollowing`): its title (a
 * large title, its bar's, or a heading), focusable by script if it isn't
 * otherwise; none, its frame itself.
 */
const titleOf = (frame: HTMLElement): HTMLElement => {
  const title =
    frame.querySelector<HTMLElement>(
      '.uikit-header-large-title, .uikit-toolbar-title, h1, h2, [role=heading]',
    ) ?? frame;
  if (!title.hasAttribute('tabindex') && title.tabIndex < 0) {
    title.tabIndex = -1;
  }
  return title;
};

/**
 * Focus following its pages, at rest (only while it's in the navigation,
 * or nowhere: not taken from elsewhere, e.g. a sidebar's field): pushed,
 * to the new page's title (see `titleOf`), so a keyboard or a screen
 * reader goes on from there; popped, back to what opened the page gone
 * (the element focused or pressed in it as it was pushed), else to the
 * page's title.
 */
const useFocusFollowing = (root: RefObject<HTMLDivElement | null>) => {
  // What opened each page (by its key), and what was pressed last.
  const openers = useRef(new Map<string, Element>());
  const pressed = useRef<Element | null>(null);
  useEffect(() => {
    const { current: element } = root;
    if (!element) return undefined;
    const press = (event: Event) => {
      pressed.current =
        event.target instanceof Element
          ? (event.target.closest('button, a, [tabindex]') ?? event.target)
          : null;
    };
    element.addEventListener('click', press, { capture: true });
    return () => element.removeEventListener('click', press, true);
  }, [root]);

  return useCallback(
    (
      last: readonly string[],
      keys: readonly string[],
      reason: NavigationTransitionCompleteDetails['reason'],
    ) => {
      const { current: element } = root;
      if (!element || reason === 'cancel') return;
      if (reason === 'push') {
        const opener =
          document.activeElement !== document.body &&
          element.contains(document.activeElement)
            ? document.activeElement
            : pressed.current;
        for (const key of keys.slice(last.length)) {
          if (opener) openers.current.set(key, opener);
        }
      }
      const active = document.activeElement;
      if (active && active !== document.body && !element.contains(active)) {
        return;
      }
      const top = keys.at(-1);
      const frame = [
        ...element.querySelectorAll<HTMLElement>(
          ':scope [data-navigation-part=page]',
        ),
      ].find(
        (each) =>
          each.dataset.navigationKey === top &&
          each.closest('[data-navigation-part=root]') === element,
      );
      if (!frame) return;
      let target: HTMLElement = titleOf(frame);
      if (reason === 'pop') {
        const gone = last.slice(keys.length);
        const opener = gone[0] ? openers.current.get(gone[0]) : undefined;
        if (opener instanceof HTMLElement && frame.contains(opener)) {
          target = opener;
        }
      }
      for (const key of last) {
        if (!keys.includes(key)) openers.current.delete(key);
      }
      target.focus({ preventScroll: true });
    },
    [root],
  );
};

/**
 * A navigation: its stack's state (see above), its parts in it (its
 * `Stack`, a `SwipeArea`, a bar that stays).
 */
const Root = forwardRef<HTMLDivElement, NavigationRootProps>(
  (
    { className, onBack, onTransitionComplete, onUnmountComplete, ...props },
    forwardedRef,
  ) => {
    const ref = useForwardedRef(forwardedRef);
    // Its stack's keys (reported by its `Stack`), its top page instant.
    const [keys, setKeys] = useState<string[]>([]);
    const [isTopInstant, setTopInstant] = useState(false);
    const [transition, setTransition] = useState<Transition | null>(null);
    // (The latest, for a swipe's pop not taken up by the app.)
    const keysRef = useRef(keys);
    useLayoutEffect(() => {
      keysRef.current = keys;
    });
    const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
      undefined,
    );
    const frameRef = useRef<number | undefined>(undefined);
    const swipeRef = useRef<
      | {
          /** The latest moves (time, progress), for the release's speed. */
          moves: [number, number][];
          pointerId: number;
          progress: number;
          width: number;
          x: number;
        }
      | undefined
    >(undefined);
    // A swipe going on (its handlers kept, see `swipeHandlers`).
    const [isSwiping, setIsSwiping] = useState(false);
    // A swipe's release moving it (on, or back), until at rest: the
    // finger's motion finished as usual, motion reduced or not (see
    // `animate`); a back button's, an app's, at once.
    const releasedRef = useRef(false);

    // The progress (and its transition), on the root. Animated, over
    // motion reduced's `transition: none` (see styles.css): only ever asked
    // for as it should move (see `animate`: motion reduced, a swipe's
    // release alone).
    const setProgress = (progress: number, isAnimated: boolean) => {
      const { current: root } = ref;
      if (!root) return;
      root.style.setProperty(
        'transition',
        isAnimated
          ? `--uikit-navigation-progress ${String(duration)}ms ${easing}`
          : 'none',
        isAnimated ? 'important' : '',
      );
      root.style.setProperty('--uikit-navigation-progress', String(progress));
      // (Its width as a length: moved by it, persistent items stay put, see
      // `Persistent`.)
      root.style.setProperty(
        '--uikit-navigation-width',
        `${String(root.clientWidth)}px`,
      );
    };

    // An animation's next steps (see `animate`) dropped: another taking
    // over, or a swipe.
    const stop = () => {
      clearTimeout(timerRef.current);
      if (frameRef.current !== undefined) {
        cancelAnimationFrame(frameRef.current);
      }
      frameRef.current = undefined;
    };

    // Animates the progress, then calls `done` (once it's there). Motion
    // reduced (see Settings): there at once, done; but as a swipe's release
    // (`isReleased`), what the finger moved finishing as usual.
    const animate = (
      from: number,
      to: number,
      done: () => void,
      isReleased = false,
    ) => {
      stop();
      releasedRef.current = isReleased;
      if (!isReleased && ref.current && reducedMotionOf(ref.current).matches) {
        setProgress(to, false);
        done();
        return;
      }
      setProgress(from, false);
      ref.current?.getBoundingClientRect();
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = undefined;
        setProgress(to, true);
        timerRef.current = setTimeout(done, duration + 50);
      });
    };

    const currentProgress = () => {
      const { current: root } = ref;
      if (!root) return 0;
      return (
        Number.parseFloat(
          getComputedStyle(root).getPropertyValue(
            '--uikit-navigation-progress',
          ),
        ) || 0
      );
    };

    // (Counted, for its `onTransitionComplete`, see below.)
    const [rests, setRests] = useState(0);
    const rest = () => {
      setRests((count) => count + 1);
      releasedRef.current = false;
      const { current: root } = ref;
      root?.style.removeProperty('transition');
      root?.style.removeProperty('--uikit-navigation-progress');
      root?.style.removeProperty('--uikit-navigation-width');
      setTransition(null);
    };

    useLayoutEffect(() => stop, []);

    // At rest after a change (its rests counted): told, with how, against
    // the keys it was last at rest with (the same: a swipe back settled
    // back). Its stack's pages unmounted: told too (see `Stack`).
    const latestCallbacks = useRef({ onTransitionComplete, onUnmountComplete });
    useLayoutEffect(() => {
      latestCallbacks.current = { onTransitionComplete, onUnmountComplete };
    });
    const restedKeys = useRef(keys);
    const toldRests = useRef(rests);
    const followFocus = useFocusFollowing(ref);
    useEffect(() => {
      if (rests === toldRests.current || transition) return;
      toldRests.current = rests;
      const last = restedKeys.current;
      restedKeys.current = keys;
      let reason: NavigationTransitionCompleteDetails['reason'] = 'replace';
      if (sameKeys(last, keys)) reason = 'cancel';
      else if (isPrefix(last, keys)) reason = 'push';
      else if (isPrefix(keys, last)) reason = 'pop';
      latestCallbacks.current.onTransitionComplete?.(keys, { reason });
      followFocus(last, keys, reason);
      // (On its rests alone; its keys, its transition as they are then.)
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rests, transition]);
    const unmounted = useCallback((gone: readonly string[]) => {
      latestCallbacks.current.onUnmountComplete?.(gone);
    }, []);

    // At rest, or popping (the page on top leaving: swiped back further, a
    // cascade, see `startSwipe`); not while pushing, nor swiping.
    const canSwipe =
      Boolean(onBack) &&
      keys.length > 1 &&
      !isTopInstant &&
      (!transition || !keys.includes(transition.top));

    // A swipe's transition (see `canSwipe`): the top page over the one under
    // it; while popping, the page leaving on its own (on from where it is,
    // as `Departing`), the top page from where it was revealed to (`from`).
    const startSwipe = (top: string, under: string): Transition => {
      const { current: root } = ref;
      if (!transition?.leaving || !root) return { top, under };
      const progress = currentProgress();
      const direction = getComputedStyle(root).direction === 'rtl' ? -1 : 1;
      return {
        departing: [
          ...(transition.departing ?? []),
          { key: transition.top, page: transition.leaving, progress },
        ],
        from: (1 - progress) * -0.3 * root.clientWidth * direction,
        top,
        under,
      };
    };

    // Where it's back where it started (0; started elsewhere, `from`: where
    // the top page is shown again).
    const shownAt = (from: number | undefined) => {
      const { current: root } = ref;
      if (!from || !root) return 0;
      const direction = getComputedStyle(root).direction === 'rtl' ? -1 : 1;
      return from / (from - root.clientWidth * direction);
    };

    const endSwipe = (event: PointerEvent<HTMLDivElement>) => {
      const { current: swipe } = swipeRef;
      if (swipe?.pointerId !== event.pointerId) return;
      swipeRef.current = undefined;
      setIsSwiping(false);

      // Its speed as released: over the last moves (held still: none).
      const now = performance.now();
      const recent = swipe.moves.find(([time]) => now - time < flingWindow);
      const first = recent;
      const velocity = first
        ? ((swipe.progress - first[1]) * swipe.width) /
          Math.max(now - first[0], 1)
        : 0;
      const top = keys.at(-1);
      const from = transition?.from;
      if (
        event.type !== 'pointercancel' &&
        (swipe.progress > 0.5 || velocity > flingVelocity)
      ) {
        // Popped: on, the app's pop taking over (see `changeKeys`, from
        // where it is); not popped by the app after all, back.
        animate(
          swipe.progress,
          1,
          () => {
            if (top === undefined || !keysRef.current.includes(top)) return;
            animate(1, shownAt(from), rest, true);
          },
          true,
        );
        onBack?.({ event, reason: 'swipe' });
        return;
      }
      animate(swipe.progress, shownAt(from), rest, true);
    };

    const back =
      onBack && keys.length > 1
        ? (eventDetails: NavigationBackEventDetails) => onBack(eventDetails)
        : undefined;

    // Where a swipe back starts (see `SwipeArea`): while one can, or goes on.
    const swipeHandlers: SwipeHandlers | undefined =
      canSwipe || isSwiping
        ? {
            onLostPointerCapture: endSwipe,
            onPointerCancel: endSwipe,
            onPointerUp: endSwipe,
            onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
              const { current: root } = ref;
              const top = keys.at(-1);
              const under = keys.at(-2);
              if (!root || !top || !under || event.button !== 0) return;
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              const next = startSwipe(top, under);
              // (The pop it interrupts: its pages on as `next` has them.)
              stop();
              swipeRef.current = {
                pointerId: event.pointerId,
                moves: [[performance.now(), 0]],
                progress: 0,
                width: root.clientWidth,
                x: event.clientX,
              };
              setIsSwiping(true);
              setProgress(0, false);
              setTransition(next);
            },
            onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
              const { current: swipe } = swipeRef;
              const { current: root } = ref;
              if (swipe?.pointerId !== event.pointerId || !root) return;
              const direction =
                getComputedStyle(root).direction === 'rtl' ? -1 : 1;
              const moved = (event.clientX - swipe.x) * direction;
              swipe.progress = Math.min(Math.max(moved / swipe.width, 0), 1);
              swipe.moves = [
                ...swipe.moves.slice(-8),
                [performance.now(), swipe.progress],
              ];
              setProgress(swipe.progress, false);
            },
          }
        : undefined;

    return (
      <NavigationContext.Provider
        value={{
          back,
          stack: {
            animate,
            isSwiping,
            progress: currentProgress,
            released: () => releasedRef.current,
            rest,
            setKeys,
            setTopInstant,
            setTransition,
            transition,
            unmounted,
          },
          swipe: swipeHandlers,
        }}
      >
        <div
          ref={ref}
          data-navigation-moving={transition ? '' : undefined}
          data-navigation-part="root"
          {...props}
          className={cn('uikit-navigation-root', className)}
        />
      </NavigationContext.Provider>
    );
  },
);

/**
 * A stack's keys changed (`previous` to `keys`, its tops differing): pushed,
 * popped (also mid-transition, see `Stack`), or anything else (at rest).
 */
const changeKeys = (
  stack: StackContext,
  previous: { keys: string[]; pages: ReactElement[] },
  keys: string[],
  element: HTMLElement | null,
) => {
  const oldTop = previous.keys.at(-1) ?? '';
  const newTop = keys.at(-1) ?? '';
  // Mid-transition (e.g. a back button pressed again): on from where it
  // is, the page on top still leaving (popped further: the new top under
  // it, those between gone) or coming back (pushed again).
  const running = stack.transition;

  if (isPrefix(keys, previous.keys)) {
    if (running?.top === oldTop) {
      // Its push reversed (or its swipe popped), from where it is (a
      // swipe's release going on, as one, see `Root`).
      stack.setTransition({
        departing: running.departing,
        from: running.from,
        leaving: previous.pages.at(-1),
        top: oldTop,
        under: newTop,
      });
      stack.animate(stack.progress(), 1, stack.rest, stack.released());
      return;
    }
    if (running && !keys.includes(running.top)) {
      // Popped further while popping: the page on top leaving on its own
      // (on from where it is, see `Departing`), the one it revealed
      // leaving too, from where it was revealed to, the new top under
      // it (a cascade, each press its own).
      const progress = stack.progress();
      const width = element?.clientWidth ?? 0;
      const direction =
        element && getComputedStyle(element).direction === 'rtl' ? -1 : 1;
      const leavingPage =
        running.leaving ??
        previous.pages.find((page) => String(page.key) === running.top);
      stack.setTransition({
        departing: [
          ...(running.departing ?? []),
          ...(leavingPage
            ? [{ key: running.top, page: leavingPage, progress }]
            : []),
        ],
        from: (1 - progress) * -0.3 * width * direction,
        leaving: previous.pages.at(-1),
        top: oldTop,
        under: newTop,
      });
      stack.animate(0, 1, stack.rest);
      return;
    }
    stack.setTransition({
      leaving: previous.pages.at(-1),
      top: oldTop,
      under: newTop,
    });
    stack.animate(0, 1, stack.rest);
    return;
  }

  if (isPrefix(previous.keys, keys)) {
    const isBack = running?.top === newTop;
    stack.setTransition({ top: newTop, under: oldTop });
    stack.animate(isBack ? stack.progress() : 1, 0, stack.rest);
    return;
  }

  stack.rest();
};

/**
 * A page of a `Stack` (its keyed child; optional, around a page): how it
 * comes and goes. Instant (`instant`), pushed and popped at once, not
 * swiped back while on top. Renders its page alone.
 */
const Page: FunctionComponent<NavigationPageProps> = ({ children }) => (
  <>{children}</>
);

/**
 * A frame's element: its scope's anchors' sizes at its block edges (as the
 * content layer's, see `Viewport.Content`), for what's in it (e.g. a map's
 * controls, kept clear of its island).
 */
const FrameElement: FunctionComponent<ComponentProps<'div'>> = ({
  style,
  ...props
}) => {
  const start = useAnchorSize('block-start');
  const end = useAnchorSize('block-end');

  return (
    <div
      {...props}
      style={withStyle(
        {
          '--uikit-viewport-anchor-block-end': `${String(end)}px`,
          '--uikit-viewport-anchor-block-start': `${String(start)}px`,
        },
        style,
      )}
    />
  );
};

/**
 * A page's frame (its element, see `Stack`), its page in a scope of its
 * own (its anchors, e.g. its bar: its edge effect and its paddings' room
 * its own, not its stack's other pages' while they're hidden; the outer
 * scope's anchors counting too).
 */
const Frame: FunctionComponent<ComponentProps<'div'>> = (props) => (
  <ViewportScopeContext.Provider value={useChildViewportScope()}>
    <FrameElement {...props} />
  </ViewportScopeContext.Provider>
);

/** Whether a stack's child is an instant page (see `Page`). */
const isInstant = (page: ReactElement | undefined) =>
  page?.type === Page && (page.props as NavigationPageProps).instant === true;

/**
 * Its stack of pages (keyed children, see above), filling its root: pushed,
 * popped, or replaced as the app's keys change.
 */
const Stack = forwardRef<HTMLDivElement, NavigationStackProps>(
  ({ className, children, ...props }, forwardedRef) => {
    const ref = useForwardedRef(forwardedRef);
    const { stack } = useContext(NavigationContext);
    const pages = Children.toArray(children).filter(
      (child): child is ReactElement => isValidElement(child),
    );
    const keys = pages.map((page) => String(page.key));
    const previousRef = useRef({ keys, pages });
    const transition = stack?.transition ?? null;

    // Pushed, popped, or replaced (see above); an instant page (see
    // `Page`) pushed or popped: shown at once.
    useLayoutEffect(() => {
      stack?.setKeys(keys);
      stack?.setTopInstant(isInstant(pages.at(-1)));
      const { current: previous } = previousRef;
      previousRef.current = { keys, pages };
      if (!stack || sameKeys(previous.keys, keys)) return;

      const oldTop = previous.keys.at(-1);
      const newTop = keys.at(-1);
      if (oldTop === undefined || newTop === undefined || oldTop === newTop) {
        stack.rest();
        return;
      }
      const isPushed = isPrefix(previous.keys, keys);
      const isPopped = isPrefix(keys, previous.keys);
      if (
        (isPushed && isInstant(pages.at(-1))) ||
        (isPopped && isInstant(previous.pages.at(-1)))
      ) {
        stack.rest();
        return;
      }

      changeKeys(stack, previous, keys, ref.current);
      // (On a change of the stack's keys only, compared above.)
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [keys.join('\n')]);

    const departing = transition?.departing ?? [];

    // Pages still leaving on their own (see above): each on from its
    // progress as it was handed over, to gone (its own progress, over the
    // root's).
    const departedRef = useRef(new Set<string>());
    useLayoutEffect(() => {
      const { current: element } = ref;
      const { current: departed } = departedRef;
      if (!transition) departed.clear();
      if (!element) return;
      for (const { key, progress } of departing) {
        if (departed.has(key)) continue;
        const frame = element.querySelector<HTMLElement>(
          `:scope > [data-navigation-key="${CSS.escape(key)}"]`,
        );
        if (!frame) continue;
        departed.add(key);
        frame.animate(
          [
            { '--uikit-navigation-progress': String(progress) },
            { '--uikit-navigation-progress': '1' },
          ],
          { duration, easing, fill: 'forwards' },
        );
      }
    });

    // In a transition, the persistent items several moving pages have (by
    // their ids, see `Persistent`): shared, staying put (see style.css); the
    // uppermost page's shown, still pressable (e.g. its back button pressed
    // again: further back, see above), its page not inert.
    const [pressable, setPressable] = useState<string | undefined>(undefined);
    useLayoutEffect(() => {
      const { current: element } = ref;
      if (!element || !transition) {
        setPressable(undefined);
        return undefined;
      }
      // The moving pages, uppermost first: those leaving on their own (the
      // earliest above), the top, the one under it.
      const frames = [
        ...(transition.departing ?? []).map(({ key }) => key),
        transition.top,
        transition.under,
      ]
        .map((key) =>
          element.querySelector<HTMLElement>(
            `:scope > [data-navigation-key="${CSS.escape(key)}"]`,
          ),
        )
        .filter((frame) => frame !== null);
      const itemsOf = (frame: HTMLElement) => [
        ...frame.querySelectorAll<HTMLElement>('[data-navigation-persistent]'),
      ];
      const counts = new Map<string | undefined, number>();
      for (const frame of frames) {
        for (const id of new Set(
          itemsOf(frame).map((item) => item.dataset.navigationPersistent),
        )) {
          counts.set(id, (counts.get(id) ?? 0) + 1);
        }
      }
      const shown = new Set<string | undefined>();
      const marked: HTMLElement[] = [];
      const paths = new Set<HTMLElement>();
      let uppermost: string | undefined;
      for (const frame of frames) {
        for (const item of itemsOf(frame)) {
          const id = item.dataset.navigationPersistent;
          if ((counts.get(id) ?? 0) < 2) continue;
          item.dataset.navigationShared = '';
          // Its way from its frame, the moving values let through (see
          // style.css: kept off the rest of the page).
          for (
            let node = item.parentElement;
            node && node !== frame;
            node = node.parentElement
          ) {
            paths.add(node);
          }
          if (shown.has(id)) {
            item.dataset.navigationSharedHidden = '';
          } else {
            shown.add(id);
            uppermost ??= frame.dataset.navigationKey;
          }
          marked.push(item);
        }
      }
      for (const node of paths) node.dataset.navigationPath = '';
      setPressable(uppermost);
      return () => {
        for (const item of marked) {
          delete item.dataset.navigationShared;
          delete item.dataset.navigationSharedHidden;
        }
        for (const node of paths) delete node.dataset.navigationPath;
      };
    }, [ref, transition]);

    const roleOf = (key: string, index: number, count: number): Role => {
      if (transition) {
        const isLeaving = departing.some((entry) => entry.key === key);
        if (isLeaving || key === transition.top) return 'top';
        if (key === transition.under) return 'under';
        return 'hidden';
      }
      return index === count - 1 ? 'current' : 'hidden';
    };

    const leaving =
      transition?.leaving && !keys.includes(transition.top)
        ? [transition.leaving]
        : [];
    const shown = [
      ...pages,
      ...leaving,
      ...departing
        .filter(({ key }) => !keys.includes(key) && key !== transition?.top)
        .map(({ page }) => page),
    ];

    // Gone (popped, or replaced): lingering, hidden (not painted at all,
    // see style.css) and inert, until the browser is idle and the stack at
    // rest, unmounted then (a large page's unmounting costly: not as the
    // stack comes to rest, nor mid-slide).
    // Pushed again meanwhile, a page anew (its frame's key's generation
    // the next: mounted afresh, not shown as it was left).
    const shownKeys = shown.map((page) => String(page.key));
    const [lastShown, setLastShown] = useState(shown);
    const [lingering, setLingering] = useState<readonly ReactElement[]>([]);
    // (Its pages unmounted last, to tell (see below).)
    const unmountedRef = useRef<string[] | undefined>(undefined);
    const [generations, setGenerations] = useState<ReadonlyMap<string, number>>(
      () => new Map(),
    );
    if (
      !sameKeys(
        lastShown.map((page) => String(page.key)),
        shownKeys,
      )
    ) {
      const isShown = (page: ReactElement) =>
        shownKeys.includes(String(page.key));
      const returning = lingering.filter((page) => isShown(page));
      const kept = lingering.filter((page) => !isShown(page));
      const dropped = lastShown.filter(
        (page) =>
          !isShown(page) && kept.every((other) => other.key !== page.key),
      );
      setLastShown(shown);
      setLingering([...kept, ...dropped]);
      // (Anew only if pushed again (in the stack's keys): not one back only
      // to leave (popped: gone for a render before its transition starts,
      // see `changeKeys`), which is the page it was, kept.)
      const pushedAgain = returning.filter((page) =>
        keys.includes(String(page.key)),
      );
      if (pushedAgain.length > 0) {
        const next = new Map(generations);
        for (const page of pushedAgain) {
          const key = String(page.key);
          next.set(key, (next.get(key) ?? 0) + 1);
        }
        setGenerations(next);
      }
    }

    useEffect(() => {
      if (lingering.length === 0 || transition) return undefined;
      const unmount = () => {
        unmountedRef.current = lingering.map((page) => String(page.key));
        setLingering([]);
      };
      if (typeof requestIdleCallback === 'function') {
        const id = requestIdleCallback(unmount, { timeout: 2000 });
        return () => cancelIdleCallback(id);
      }
      // (Safari: no idle callbacks; shortly after.)
      const id = setTimeout(unmount, 500);
      return () => clearTimeout(id);
    }, [lingering, transition]);
    // (Unmounted (see above): told, with their keys.)
    useEffect(() => {
      const { current: unmounted } = unmountedRef;
      if (!unmounted || lingering.length > 0) return;
      unmountedRef.current = undefined;
      stack?.unmounted(unmounted);
    }, [lingering, stack]);

    const frameKey = (key: string) =>
      `${key}\0${String(generations.get(key) ?? 0)}`;

    // In a transition, the page it goes to (the stack's top by its keys:
    // pushed, or popped back to; not while a swipe goes on, its keys still
    // the same) taking the pointer at once, as it moves on (e.g. scrolled
    // right after a swipe back's release, not only once at rest). The pages
    // leaving above it (`top`, not it) catching it instead, their content
    // inert (see below; with shared items pressable, those still: see
    // `pressable`), so a touch on them doesn't reach it beneath.
    const destination =
      transition && !stack?.isSwiping ? keys.at(-1) : undefined;
    // (Their content inert: on the frame's children, the frame itself
    // catching the pointer (see style.css: `data-navigation-blocking`).)
    useLayoutEffect(() => {
      const { current: element } = ref;
      if (!element || !transition) return undefined;
      const made: HTMLElement[] = [];
      for (const frame of element.querySelectorAll<HTMLElement>(
        ':scope > [data-navigation-blocking]',
      )) {
        if (frame.dataset.navigationKey === pressable) continue;
        for (const child of frame.children) {
          if (!(child instanceof HTMLElement) || child.inert) {
            continue;
          }

          child.inert = true;
          made.push(child);
        }
      }
      return () => {
        for (const child of made) child.inert = false;
      };
    }, [destination, pressable, ref, transition]);

    return (
      <div
        ref={ref}
        data-navigation-part="stack"
        {...props}
        className={cn('uikit-navigation-stack', className)}
      >
        {[...shown, ...lingering].map((page, index) => {
          const key = String(page.key);
          const isLingering = index >= shown.length;
          const role = isLingering
            ? 'hidden'
            : roleOf(key, index, shown.length);
          const isDestination = !isLingering && key === destination;
          const isBlocking = role === 'top' && !isDestination;
          const isInert =
            isLingering ||
            (role !== 'current' &&
              !isDestination &&
              !isBlocking &&
              key !== pressable);
          const departingIndex = departing.findIndex(
            (entry) => entry.key === key,
          );
          return (
            // A page's frame. In a transition (see `Root`), the upper page
            // (`top`) and the one under it (`under`) move by the progress (0:
            // the upper shown), their headers with them. At rest, none of it
            // applies (no transforms, which would isolate glass' blending).
            <Frame
              key={frameKey(key)}
              className="uikit-navigation-frame"
              data-navigation-blocking={isBlocking ? '' : undefined}
              data-navigation-departing={departingIndex === -1 ? undefined : ''}
              data-navigation-destination={isDestination ? '' : undefined}
              data-navigation-key={key}
              data-navigation-lingering={isLingering ? '' : undefined}
              data-navigation-part="page"
              data-navigation-role={role}
              // (Hidden from assistive technology by it, too: not also
              // `aria-hidden`, which, set as a press on it moves on (its
              // button still focused), browsers refuse and warn about.)
              inert={isInert}
              style={
                {
                  // Leaving on their own: above the top page, the earliest
                  // uppermost; the top page from where it was (see `from`).
                  zIndex:
                    departingIndex === -1
                      ? undefined
                      : 2 + departing.length - departingIndex,
                  '--uikit-navigation-from':
                    key === transition?.top && transition.from !== undefined
                      ? `${String(transition.from)}px`
                      : undefined,
                } as CSSProperties
              }
            >
              {page}
            </Frame>
          );
        })}
      </div>
    );
  },
);

/**
 * Where a swipe back starts (touch, or a mouse): a strip at the leading
 * edge (`width`, 20px), over the pages, while there's a page to go back to
 * (and an `onBack`); in its `Root`. Without one, pages aren't swiped back.
 * Beside a floating column (a `Layout`'s, e.g. a floating sidebar), next
 * to it; `edge` `screen`, at the screen's edge, over that column (in its
 * layout, above its columns; shown only while one floats open there).
 * Its swipes are its own: nothing scrolls meanwhile (`touch-action`), and
 * a sheet around it isn't swiped along (Base UI's swipe ignore).
 */
const SwipeArea = forwardRef<HTMLDivElement, NavigationSwipeAreaProps>(
  (
    { className, edge = 'column', style, width = 20, ...props },
    forwardedRef,
  ) => {
    const ref = useForwardedRef(forwardedRef);
    const { swipe } = useContext(NavigationContext);
    // (At the screen's edge: in its layout; outside one, beside the column
    // as any.)
    const layoutElement = useLayoutElement();
    const layout = edge === 'screen' ? layoutElement : null;
    // (Its touch its own, held or slow too: see `useHeldTouch`.)
    useHeldTouch(ref, swipe !== undefined);
    if (!swipe) return null;

    const strip = (
      <div
        ref={ref}
        data-base-ui-swipe-ignore=""
        data-edge={layout ? 'screen' : 'column'}
        data-navigation-part="swipe-area"
        style={withStyle(
          { '--uikit-navigation-swipe-area-width': `${String(width)}px` },
          style,
        )}
        {...props}
        {...swipe}
        className={cn('uikit-navigation-swipe-area', className)}
      />
    );

    return layout ? createPortal(strip, layout) : strip;
  },
);

/**
 * A button taking its navigation back (its `onBack`, the app popping its
 * stack), e.g. a bar's back button (`render`: a `Toolbar.Button`); on the
 * root page (nothing to go back to), disabled.
 */
const Back = forwardRef<HTMLButtonElement, NavigationBackProps>(
  ({ disabled, onClick, persistentId = 'back', render, ...props }, ref) => {
    const { back } = useContext(NavigationContext);

    return useRender({
      defaultTagName: 'button',
      props: {
        'data-navigation-part': 'back',
        'data-navigation-persistent': persistentId || undefined,
        disabled: disabled ?? !back,
        type: 'button',
        ...props,
        onClick: (event: MouseEvent<HTMLButtonElement>) => {
          onClick?.(event);
          if (event.defaultPrevented) return;
          back?.({ event, reason: 'back-press' });
        },
      },
      ref,
      render,
    });
  },
);

/**
 * An item of a page's bar (e.g. a toolbar button, `render`) that stays put
 * through a transition while both pages moving have one of its id
 * (`persistentId`), the upper page's shown; otherwise moving with its page.
 * E.g. a back button (`Back` is one, by default): sliding in with the first
 * page to have one, staying put on to deeper pages and back, sliding out
 * with the first again.
 */
const Persistent = forwardRef<HTMLDivElement, NavigationPersistentProps>(
  ({ persistentId, render, ...props }, ref) =>
    useRender({
      defaultTagName: 'div',
      props: {
        'data-navigation-part': 'persistent',
        'data-navigation-persistent': persistentId,
        ...props,
      },
      ref,
      render,
    }),
);

export const Navigation = {
  Root,
  Stack,
  Page,
  SwipeArea,
  Back,
  Persistent,
};
