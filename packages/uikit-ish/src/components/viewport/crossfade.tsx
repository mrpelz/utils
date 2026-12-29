import {
  Children,
  isValidElement,
  type Key,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useState,
} from 'react';

import { resampleBackdrops } from '../glass/main.js';
import { reducedMotionOf } from '../utils/main.js';

// A background's child crossfaded (see `Background`): a child with another
// `key` mounted over the shown one, see-through, and faded in once what's
// in it is loaded (an image's, a video's first frame; or failed);
// faded in, those under it gone, and the backdrops sampled again (their
// tone what's behind them now). Motion reduced (see Settings), at once.
// Without a key (or several children), shown as given.

/**
 * A layer: its own id (a key back again before its fade is over: a new
 * layer, not a sibling with the same key), its child's key, its child as
 * it was given (the newest shown as given now, see `useCrossfade`), and
 * whether it's shown.
 */
type Layer = { element: ReactElement; id: number; isShown: boolean; key: Key };

let lastLayerId = 0;
const newLayerId = () => {
  lastLayerId += 1;
  return lastLayerId;
};

/** Its single keyed child, or none. */
const keyedOf = (children: ReactNode): ReactElement | undefined => {
  const all = Children.toArray(children);
  const [only] = all;
  return all.length === 1 &&
    only !== undefined &&
    isValidElement(only) &&
    // (Unkeyed: `null` in React, `undefined` in Preact.)
    only.key !== null &&
    only.key !== undefined
    ? only
    : undefined;
};

/** What's in a layer still loading (an image, a video), if anything. */
const loadingOf = (
  layer: Element,
): HTMLImageElement | HTMLVideoElement | undefined => {
  for (const media of layer.querySelectorAll('img, video')) {
    if (media instanceof HTMLImageElement && !media.complete) return media;
    if (
      media instanceof HTMLVideoElement &&
      media.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
    ) {
      return media;
    }
  }

  return undefined;
};

/**
 * Its children as layers, the newest on top (see above), in the element
 * holding them (`holder`).
 */
export const useCrossfade = (
  children: ReactNode,
  holder: RefObject<HTMLDivElement | null>,
): ReactNode => {
  const keyed = keyedOf(children);
  const [layers, setLayers] = useState<readonly Layer[]>(() =>
    keyed
      ? [
          {
            element: keyed,
            id: newLayerId(),
            isShown: true,
            key: keyed.key ?? '',
          },
        ]
      : [],
  );

  // A new key: its layer added over the others (see-through). (Only then:
  // its child, new each render, not stored again.)
  const top = layers.at(-1);
  if (keyed && top?.key !== keyed.key) {
    setLayers([
      ...layers,
      {
        element: keyed,
        id: newLayerId(),
        isShown: false,
        key: keyed.key ?? '',
      },
    ]);
  }

  // The newest, once loaded: faded in; then the others gone, the backdrops
  // sampled again.
  // (Until it's settled: shown, alone.)
  const entering = layers.at(-1);
  const enteringId =
    entering && (layers.length > 1 || !entering.isShown)
      ? entering.id
      : undefined;
  useLayoutEffect(() => {
    const { current: element } = holder;
    // (The newest: the last.)
    const layer = element?.lastElementChild;
    if (enteringId === undefined || !element || !layer) return undefined;

    let isDone = false;
    const settle = (event?: Event) => {
      if (isDone || (event && event.target !== layer)) return;
      isDone = true;
      setLayers((current) => {
        // (All under it gone, also those faded in under it.)
        const index = current.findIndex(({ id }) => id === enteringId);
        if (index === -1) return current;
        return current
          .slice(index)
          .map((each) =>
            each.id === enteringId ? { ...each, isShown: true } : each,
          );
      });
      resampleBackdrops();
    };
    const show = () => {
      // (Its starting style read first, see-through, so it's faded from
      // there, even shown at once; none to fade by: at once.)
      const style = getComputedStyle(layer);
      if (
        reducedMotionOf(element).matches ||
        Number.parseFloat(style.transitionDuration) === 0
      ) {
        settle();
        return;
      }
      setLayers((current) =>
        current.map((each) =>
          each.id === enteringId ? { ...each, isShown: true } : each,
        ),
      );
    };
    // (Faded in: see style.css.)
    layer.addEventListener('transitionend', settle);
    layer.addEventListener('transitioncancel', settle);
    const loading = loadingOf(layer);
    const type = loading instanceof HTMLVideoElement ? 'loadeddata' : 'load';
    if (loading) {
      loading.addEventListener(type, show, { once: true });
      loading.addEventListener('error', show, { once: true });
    } else {
      show();
    }

    return () => {
      layer.removeEventListener('transitionend', settle);
      layer.removeEventListener('transitioncancel', settle);
      loading?.removeEventListener(type, show);
      loading?.removeEventListener('error', show);
    };
  }, [enteringId, holder]);

  if (!keyed) return children;

  return layers.map(({ element, id, isShown }, index) => (
    <div
      key={id}
      className="uikit-viewport-background-layer"
      data-shown={isShown ? '' : undefined}
    >
      {index === layers.length - 1 ? keyed : element}
    </div>
  ));
};
