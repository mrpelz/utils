import {
  createContext,
  forwardRef,
  RefObject,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import {
  cn,
  PortalContainerContext,
  useForwardedRef,
  withStyle,
} from '../utils/main.js';
import type {
  ViewportAnchorProps,
  ViewportEdge,
  ViewportEdgeEffect,
  ViewportPaddingProps,
} from './props.js';

// Padding for the anchors (see `Padding`): the content layer (or a page in
// it) scrolls under the anchors floating over it, so its content needs room
// at its ends to scroll out from under them, and the content margin beyond
// (the gap between content and its container's edge: the library's, not
// the content's own, so components never space themselves). Anchors measure their size
// (their content's: without the safe area insets they keep clear, which
// scrollers keep clear themselves) and register it in their scope: where
// they're fixed to, the screen (the window, or a device's frame: the
// provided portal container), or an element containing fixed layers (a
// `Layout.Column`, a sheet's or drawer's popup: see `ViewportScopeContext`).
// A `Padding` in the same scope is as high as the tallest anchor at its
// edge, or the tallest of the anchors linked to it by their handles (one or
// more), live (e.g. a tab bar collapsing); and, beyond them, the open
// overscroll areas at its edge (`Viewport.Overscroll`'s `open`, kept shown
// past the content's end, e.g. refreshing).

/**
 * An anchor, by a handle (`Viewport.createAnchorHandle`, in a component
 * `useCreateViewportAnchorHandle`): given to it (`handle`), and to the
 * paddings (`anchor`, alone or among others) following it.
 */
export class ViewportAnchorHandle {}

/** A handle to link paddings to an anchor, made once (see above). */
export const createAnchorHandle = (): ViewportAnchorHandle =>
  new ViewportAnchorHandle();

/** `Viewport.createAnchorHandle`, in a component: made once, for its lifetime. */
export const useCreateViewportAnchorHandle = (): ViewportAnchorHandle => {
  const [handle] = useState(createAnchorHandle);

  return handle;
};

/**
 * Where anchors are fixed to (their containing block's element, or a key
 * standing for it), for what's within: e.g. a `Layout.Column`, a sheet's
 * popup. Unset: the provided portal container (a device's frame), or the
 * window.
 */
export const ViewportScopeContext = createContext<object | undefined>(
  undefined,
);

type Entry = {
  edge: ViewportEdge;
  /** An anchor's edge effect, and its tint (see `EdgeEffects`). */
  effect?: ViewportEdgeEffect;
  handle: ViewportAnchorHandle | undefined;
  keyboard?: ViewportAnchorProps['keyboard'];
  /**
   * An anchor, or an open overscroll area (adding to them, see above); or
   * a background (`Viewport.Background`, its edge and size unused: shown
   * in its scope, see `useBackgroundRegistration`).
   */
  kind: 'anchor' | 'background' | 'overscroll';
  /** Its border box's (the safe area inset it keeps clear too), for its effect. */
  outer?: number;
  size: number;
  tint?: string;
};

/** An edge's effect, from its anchors (see `useEdgeEffectOf`). */
export type EdgeEffect = {
  effect: Exclude<ViewportEdgeEffect, 'none'>;
  keyboard: ViewportAnchorProps['keyboard'];
  /** The tallest anchor's border box (px). */
  size: number;
  tint: string | undefined;
};

/** An edge effect's strength, stacked anchors' strongest shown. */
const effectRank: Record<ViewportEdgeEffect, number> = {
  none: 0,
  soft: 1,
  veiled: 2,
  hard: 3,
};

/**
 * A scope's anchors, and who's told of their changes. Their sizes measured
 * by one observer, all at once (told once): one anchor shown as another's
 * hidden (e.g. a tab's panel's bar), never none in between. Within another
 * (`parent`, see `useChildViewportScope`): its anchors too (e.g. a
 * navigation's page's: its own, and a tab bar's around the navigation),
 * told of their changes.
 */
const createStore = (parent?: Store): Store => {
  const ownEntries = new Set<Entry>();
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  // Its own entries, and its parent's (theirs, on up).
  const allEntries = (): Entry[] =>
    parent ? [...ownEntries, ...parent.entries()] : [...ownEntries];

  const measured = new Map<Element, Entry>();
  let observer: ResizeObserver | undefined;
  const onResize = (records: ResizeObserverEntry[]) => {
    let isChanged = false;
    for (const record of records) {
      const entry = measured.get(record.target);
      if (!entry) continue;
      const isBlock =
        entry.edge === 'block-start' || entry.edge === 'block-end';
      const box = record.contentBoxSize[0];
      const border = record.borderBoxSize[0];
      const size = Math.round(
        (isBlock ? box?.blockSize : box?.inlineSize) ?? 0,
      );
      const outer = Math.round(
        (isBlock ? border?.blockSize : border?.inlineSize) ?? 0,
      );
      if (size === entry.size && outer === entry.outer) continue;
      entry.size = size;
      entry.outer = outer;
      isChanged = true;
    }
    if (isChanged) notify();
  };

  return {
    add: (entry: Entry) => {
      ownEntries.add(entry);
      notify();
      return () => {
        ownEntries.delete(entry);
        notify();
      };
    },
    /** Its entries, its parent's too (see above). */
    entries: allEntries,
    /**
     * An anchor's element, its size measured into its entry (see above):
     * at once too (before it's added, see `useAnchorRegistration`), not
     * only by the observer, whose first report comes after the first paint
     * on iOS (its paddings a frame at 0: e.g. a new page's large title
     * drawn under its bar, then moved down).
     */
    measure: (element: Element, entry: Entry) => {
      observer ??= new ResizeObserver(onResize);
      const isBlock =
        entry.edge === 'block-start' || entry.edge === 'block-end';
      const style = getComputedStyle(element);
      // (Its layout box, as the observer's: not transformed, e.g. on a
      // sliding page.)
      const rect =
        element instanceof HTMLElement
          ? { height: element.offsetHeight, width: element.offsetWidth }
          : element.getBoundingClientRect();
      const outer = isBlock ? rect.height : rect.width;
      const inset = (sides: readonly string[]) =>
        sides.reduce(
          (sum, side) =>
            sum + (Number.parseFloat(style.getPropertyValue(side)) || 0),
          0,
        );
      const box = inset(
        isBlock
          ? [
              'padding-top',
              'padding-bottom',
              'border-top-width',
              'border-bottom-width',
            ]
          : [
              'padding-left',
              'padding-right',
              'border-left-width',
              'border-right-width',
            ],
      );
      entry.size = Math.round(Math.max(0, outer - box));
      entry.outer = Math.round(outer);
      measured.set(element, entry);
      observer.observe(element);
      return () => {
        measured.delete(element);
        observer?.unobserve(element);
      };
    },
    notify,
    /**
     * The tallest bottom anchor pushed up by the keyboard (`keyboard`
     * `push`, e.g. a message field's bar): its size (its content box's,
     * its safe area inset aside), sitting on the keyboard while it shows.
     */
    pushed: (): number => {
      let size = 0;
      for (const entry of allEntries()) {
        if (
          entry.kind === 'anchor' &&
          entry.edge === 'block-end' &&
          (entry.keyboard ?? 'push') === 'push'
        ) {
          size = Math.max(size, entry.size);
        }
      }
      return size;
    },
    /** The open overscroll areas' sizes at an edge, added up. */
    room: (edge: ViewportEdge): number => {
      let room = 0;
      for (const entry of allEntries()) {
        if (entry.kind === 'overscroll' && entry.edge === edge) {
          room += entry.size;
        }
      }
      return room;
    },
    /** The tallest anchor's size: at an edge, or linked by the handles. */
    size: (
      edge: ViewportEdge,
      handles: readonly ViewportAnchorHandle[] | undefined,
    ): number => {
      let size = 0;
      for (const entry of allEntries()) {
        if (entry.kind !== 'anchor') continue;
        const isMatch = handles
          ? entry.handle !== undefined && handles.includes(entry.handle)
          : entry.edge === edge;
        if (isMatch) size = Math.max(size, entry.size);
      }
      return size;
    },
    /**
     * An edge's effect (see `useEdgeEffectOf`), as a snapshot (a string,
     * stable while unchanged): as tall as its tallest anchor having one;
     * hard if any is, else soft; tinted by the first tinted one.
     */
    effect: (edge: ViewportEdge): string => {
      let size = -1;
      let effect: ViewportEdgeEffect = 'none';
      let tint: string | undefined;
      let keyboard: ViewportAnchorProps['keyboard'];
      for (const entry of allEntries()) {
        const { effect: entryEffect = 'none' } = entry;
        const hasEffect =
          entry.kind === 'anchor' &&
          entry.edge === edge &&
          entryEffect !== 'none';
        if (!hasEffect) continue;
        // (Stacked: the strongest, see `effectRank`.)
        if (effectRank[entryEffect] > effectRank[effect]) effect = entryEffect;
        tint ??= entry.tint;
        const outer = entry.outer ?? 0;
        if (!(outer > size)) {
          continue;
        }

        size = outer;
        keyboard = entry.keyboard;
      }
      return effect === 'none'
        ? ''
        : JSON.stringify({ effect, keyboard, size, tint });
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      const unsubscribe = parent?.subscribe(listener);
      return () => {
        listeners.delete(listener);
        unsubscribe?.();
      };
    },
  };
};

type Store = {
  add: (entry: Entry) => () => void;
  effect: (edge: ViewportEdge) => string;
  entries: () => Entry[];
  measure: (element: Element, entry: Entry) => () => void;
  notify: () => void;
  pushed: () => number;
  room: (edge: ViewportEdge) => number;
  size: (
    edge: ViewportEdge,
    handles: readonly ViewportAnchorHandle[] | undefined,
  ) => number;
  subscribe: (listener: () => void) => () => void;
};

const stores = new WeakMap<object, Store>();
const windowScope = {};
// A scope within another (see `useChildViewportScope`): its parent's key.
const parents = new WeakMap<object, object>();

/** A scope's store (by its key), made as it's first needed. */
const storeOf = (key: object): Store => {
  let store = stores.get(key);
  if (!store) {
    const parent = parents.get(key);
    store = createStore(parent ? storeOf(parent) : undefined);
    stores.set(key, store);
  }
  return store;
};

/** The key of the scope it's in (see `ViewportScopeContext`). */
const useScopeKey = (): object => {
  const scope = useContext(ViewportScopeContext);
  const portalContainer = useContext(PortalContainerContext);
  return scope ?? portalContainer ?? windowScope;
};

/** The store of the scope it's in (see `ViewportScopeContext`). */
const useStore = (): Store => storeOf(useScopeKey());

/**
 * A scope within the one it's in (for `ViewportScopeContext`), made once:
 * its anchors its own (e.g. a navigation's page's, not its other pages'
 * while they're hidden), the outer scope's counting too (e.g. a tab bar's
 * around the navigation). Internal (see `Navigation.Stack`).
 */
export const useChildViewportScope = (): object => {
  const parent = useScopeKey();
  const [scope] = useState(() => {
    const key = {};
    parents.set(key, parent);
    return key;
  });
  return scope;
};

/**
 * An anchor's size (its content box's, along its edge's axis), and its
 * edge effect (its style, tint, and how it meets the keyboard), registered
 * in its scope while it's mounted (see above).
 */
export const useAnchorRegistration = (
  ref: RefObject<HTMLElement | null>,
  edge: ViewportEdge,
  handle: ViewportAnchorHandle | undefined,
  { effect, keyboard, tint }: Pick<Entry, 'effect' | 'keyboard' | 'tint'> = {},
): void => {
  const store = useStore();
  // Its entry while registered: its effect updated in place (not
  // registered again, its size measured anew).
  const entryRef = useRef<Entry | undefined>(undefined);

  useLayoutEffect(() => {
    const { current: entry } = entryRef;
    if (!entry) return;
    if (
      entry.effect === effect &&
      entry.keyboard === keyboard &&
      entry.tint === tint
    ) {
      return;
    }
    Object.assign(entry, { effect, keyboard, tint });
    store.notify();
  }, [effect, keyboard, store, tint]);

  useLayoutEffect(() => {
    const { current: element } = ref;
    if (!element) return undefined;
    const entry: Entry = {
      edge,
      effect,
      handle,
      keyboard,
      kind: 'anchor',
      size: 0,
      tint,
    };
    entryRef.current = entry;
    // (Measured first: added with its size, see `measure`.)
    const unmeasure = store.measure(element, entry);
    const remove = store.add(entry);

    return () => {
      unmeasure();
      entryRef.current = undefined;
      remove();
    };
    // (Its effect updated in place, above.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edge, handle, ref, store]);
};

/**
 * An edge's scroll edge effect in its scope, from its anchors (see
 * `Store.effect`): none without one having it.
 */
export const useEdgeEffectOf = (edge: ViewportEdge): EdgeEffect | undefined => {
  const store = useStore();
  const snapshot = useSyncExternalStore(
    store.subscribe,
    () => store.effect(edge),
    () => '',
  );

  return useMemo(
    () => (snapshot ? (JSON.parse(snapshot) as EdgeEffect) : undefined),
    [snapshot],
  );
};

/**
 * The size (px) of the tallest anchor at an edge in its scope, or of the
 * tallest of those linked by the handles (one, or several); 0 without one,
 * and for none (`null`: no anchors followed, e.g. a padding's margin alone).
 */
export const useAnchorSize = (
  edge: ViewportEdge,
  handle?: ViewportAnchorHandle | readonly ViewportAnchorHandle[] | null,
): number => {
  const store = useStore();
  const handles: readonly ViewportAnchorHandle[] | undefined =
    handle === undefined
      ? undefined
      : ([] as readonly ViewportAnchorHandle[]).concat(handle ?? []);

  return useSyncExternalStore(
    store.subscribe,
    () => store.size(edge, handles),
    () => 0,
  );
};

/**
 * The tallest bottom anchor of its scope the keyboard pushes up (see the
 * store's `pushed`): what sits on the keyboard while it shows.
 */
export const usePushedAnchorSize = (): number => {
  const store = useStore();

  return useSyncExternalStore(store.subscribe, store.pushed, () => 0);
};

/**
 * The room (px) something floating takes at an inline edge of its scope,
 * from that edge (e.g. an island at a side, see Island): registered there
 * as an anchor of that size (`useAnchorSize` for the edge, a padding there
 * making room); none (`undefined`, or 0): not.
 */
export const useInlineRoom = (
  ref: RefObject<HTMLElement | null>,
  edge: 'inline-end' | 'inline-start' | undefined,
): void => {
  const store = useStore();

  useLayoutEffect(() => {
    const { current: element } = ref;
    const parent = element?.parentElement;
    if (!element || !parent || !edge) return undefined;
    const entry: Entry = {
      edge,
      handle: undefined,
      kind: 'anchor',
      size: 0,
    };
    // From that edge of its parent's content (its room, its padding left
    // out: e.g. what clears a floating sidebar, as a top or bottom anchor's)
    // to its far side (both moved alike, e.g. on a page sliding in: their
    // difference).
    const measure = () => {
      const isRtl = getComputedStyle(element).direction === 'rtl';
      const own = element.getBoundingClientRect();
      const room = parent.getBoundingClientRect();
      const isLeft = (edge === 'inline-start') !== isRtl;
      const parentStyle = getComputedStyle(parent);
      const padding =
        Number.parseFloat(
          isLeft ? parentStyle.paddingLeft : parentStyle.paddingRight,
        ) || 0;
      const size = Math.max(
        0,
        Math.round(
          isLeft
            ? own.right - room.left - padding
            : room.right - padding - own.left,
        ),
      );
      if (size === entry.size) return;
      entry.size = size;
      store.notify();
    };
    measure();
    const remove = store.add(entry);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(parent);
    return () => {
      observer.disconnect();
      remove();
    };
  }, [edge, ref, store]);
};

/**
 * An open overscroll area's size (`size`, px; 0: closed), registered in its
 * scope at its edge (see above): the paddings there make room for it.
 */
export const useOverscrollRoom = (edge: ViewportEdge, size: number): void => {
  const store = useStore();

  useLayoutEffect(
    () =>
      size <= 0
        ? undefined
        : store.add({ edge, handle: undefined, kind: 'overscroll', size }),
    [edge, size, store],
  );
};

/** The room made for the open overscroll areas at an edge (see above). */
const useRoom = (edge: ViewportEdge): number => {
  const store = useStore();

  return useSyncExternalStore(
    store.subscribe,
    () => store.room(edge),
    () => 0,
  );
};

/**
 * The scroll container a padding is in: its nearest ancestor scrolling
 * along its edge's axis (or the document's).
 */
const scrollerOf = (element: HTMLElement, edge: ViewportEdge): HTMLElement => {
  const isBlock = edge === 'block-start' || edge === 'block-end';
  for (
    let parent = element.parentElement;
    parent && parent !== document.body;
    parent = parent.parentElement
  ) {
    const { overflowX, overflowY } = getComputedStyle(parent);
    const overflow = isBlock ? overflowY : overflowX;
    if (overflow === 'auto' || overflow === 'scroll') return parent;
  }
  return document.documentElement;
};

/**
 * Its scroll container's scroll padding at its edge: its own padding there
 * (the safe area inset it keeps clear) and the padding's height, so focus moving
 * and `scrollIntoView` stop clear of the anchors, not behind them; while
 * mounted. The same as `--uikit-viewport-padding-<edge>` (e.g. for a mask
 * fading the content under them, see Sheet).
 */
const useScrollPadding = (
  ref: RefObject<HTMLElement | null>,
  edge: ViewportEdge,
): void => {
  useLayoutEffect(() => {
    const { current: element } = ref;
    if (!element) return undefined;
    const scroller = scrollerOf(element, edge);
    const property = `scroll-padding-${edge}`;
    const variable = `--uikit-viewport-padding-${edge}`;
    const paddingProperty = `padding-${edge}`;
    let value = '';

    const update = () => {
      const inset =
        Number.parseFloat(
          getComputedStyle(scroller).getPropertyValue(paddingProperty),
        ) || 0;
      value = `${String(Math.round(inset + element.offsetHeight))}px`;
      scroller.style.setProperty(property, value);
      scroller.style.setProperty(variable, value);
    };
    // (Its height changing, or the scroller's padding: e.g. the keyboard.)
    const observer = new ResizeObserver(update);
    observer.observe(element);
    observer.observe(scroller);

    return () => {
      observer.disconnect();
      if (scroller.style.getPropertyValue(property) === value) {
        scroller.style.removeProperty(property);
        scroller.style.removeProperty(variable);
      }
    };
  }, [edge, ref]);
};

/**
 * A scroll container's content edge (e.g. at a page's start, below its bar;
 * at its end, above a tab bar): room for the anchors there, as high as the
 * tallest of them in its scope (`edge`), or of the anchors linked to it
 * (`anchor`: their handles, one or several), live; and the content margin
 * beyond them (the library's gap, see style.css; `margin` overrides it).
 * Following none (`anchor={null}`), it's the margin alone: a gap of the
 * app's, whatever anchors are in its scope.
 * Its scroll container's scroll padding follows it (see `useScrollPadding`).
 */
export const Padding = forwardRef<HTMLDivElement, ViewportPaddingProps>(
  (
    { anchor, className, edge = 'block-start', margin, style, ...props },
    forwardedRef,
  ) => {
    const ref = useForwardedRef(forwardedRef);
    const size = useAnchorSize(edge, anchor);
    const room = useRoom(edge);
    useScrollPadding(ref, edge);

    return (
      <div
        ref={ref}
        data-edge={edge}
        style={withStyle(
          {
            '--uikit-viewport-padding-margin':
              typeof margin === 'number' ? `${String(margin)}px` : margin,
            '--uikit-viewport-padding-size': `${String(size)}px`,
            '--uikit-viewport-overscroll-room': `${String(room)}px`,
          },
          style,
        )}
        {...props}
        className={cn('uikit-viewport-padding', className)}
        data-viewport-part="padding"
      />
    );
  },
);

/**
 * A background (`Viewport.Background`) registered in its scope while it's
 * mounted: e.g. a navigation's page's, its own (not its stack's other
 * pages', also while it's leaving, or hidden under another), or the
 * window's, every page's within it (see `useIsBackgroundShown`).
 */
export const useBackgroundRegistration = (): void => {
  const store = useStore();
  useLayoutEffect(
    () =>
      store.add({
        edge: 'block-start',
        handle: undefined,
        kind: 'background',
        size: 0,
      }),
    [store],
  );
};

/**
 * Whether a background's registered in its scope, or in one it's within
 * (see `useBackgroundRegistration`): not a sheet's, a scope of its own.
 */
export const useIsBackgroundShown = (): boolean => {
  const store = useStore();
  return useSyncExternalStore(
    store.subscribe,
    () => store.entries().some(({ kind }) => kind === 'background'),
    () => false,
  );
};
