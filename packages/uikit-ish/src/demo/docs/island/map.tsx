import 'maplibre-gl/dist/maplibre-gl.css';

import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import { FunctionComponent, useEffect, useMemo, useRef } from 'react';

import {
  useAnchorSize,
  useSettings,
  useSizeClass,
  useVisualViewport,
} from '../../../components/index.js';
import { hideFromCode } from '../../tooling/frame/render-code.js';

// A map filling the content layer (MapLibre, OpenStreetMap's tiles; dark,
// by the color scheme: filtered, see style.css): the page an island floats
// over. Following the island (`isFollowing`), its camera
// kept clear of it (its padding: at a side, the room it takes there, see
// `useAnchorSize` for the inline edges; else the bottom anchor's size, as
// the island settles; told by `onCover`, the demo's diagnostics); its controls kept clear of it and of the safe area insets always (by
// the content layer's `--uikit-viewport-anchor-block-end`, see style.css;
// regular, only those at its inline start: the island a panel there).
// Loaded as it's shown (client only); its worker the file it ships, as an
// asset (its own lookup, by its module's URL, finds none in a bundle).

/** OpenStreetMap's standard tiles, credited (dark: by a filter, see style.css). */
const style: StyleSpecification = {
  layers: [{ id: 'osm', source: 'osm', type: 'raster' }],
  sources: {
    osm: {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxzoom: 19,
      tileSize: 256,
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      type: 'raster',
    },
  },
  version: 8,
};

/** What an island covers of the map (px), at its sides and its bottom. */
export type Cover = { bottom: number; left: number; right: number };

/**
 * What an island covers (see `Cover`): at a side (a panel there), the room
 * it takes at that side, its full height beside it free; else its height,
 * at the bottom.
 */
const useCover = (): Cover => {
  const start = useAnchorSize('inline-start');
  const end = useAnchorSize('inline-end');
  const height = useAnchorSize('block-end');

  return useMemo(() => {
    // (No document when prerendered: left to right there.)
    const isRtl =
      typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    const [left, right] = isRtl ? [end, start] : [start, end];
    return { bottom: left || right ? 0 : height, left, right };
  }, [end, height, start]);
};

/** Where it shows: a harbor (Hamburg's). */
const center: [number, number] = [9.9666, 53.5442];

export const MapView: FunctionComponent<{
  /** Its camera kept clear of the island, as it settles. */
  isFollowing?: boolean;
  /** What the island covers (px), as it changes. */
  onCover?: (cover: Cover) => void;
}> = ({ isFollowing = false, onCover }) => {
  const ref = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | undefined>(undefined);
  const cover = useCover();
  const { keyboardInset } = useVisualViewport();
  const { colorScheme } = useSettings();
  // (Regular: the island a panel at the inline start, as the island's own
  // size class; the controls at the other end not under it, see style.css.)
  const isRegular = useSizeClass() === 'regular';

  useEffect(() => {
    let isGone = false;
    import('maplibre-gl')
      .then(({ Map, setWorkerUrl }) => {
        const { current: container } = ref;
        if (isGone || !container) return;
        setWorkerUrl(
          new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url)
            .href,
        );
        map.current = new Map({
          attributionControl: { compact: true },
          center,
          container,
          style,
          zoom: 15,
        });
        // (Its credits collapsed at first, as a drag of the map collapses
        // them: MapLibre's own class for shown.)
        map.current.once('load', () => {
          container
            .querySelector('.maplibregl-compact-show')
            ?.classList.remove('maplibregl-compact-show');
        });
      })
      .catch(() => undefined);

    return () => {
      isGone = true;
      map.current?.remove();
      map.current = undefined;
    };
  }, []);

  // (Its camera's center above the island, as it settles.)
  useEffect(() => {
    const { current: container } = ref;
    if (!isFollowing || !container) return;
    // (The anchor's size its content's: its safe area inset padding besides.)
    const inset =
      Number.parseFloat(
        getComputedStyle(container).getPropertyValue(
          '--uikit-safe-area-inset-bottom',
        ),
      ) || 0;
    // (Less what the keyboard covers, as the anchor's padding.)
    const padding = Math.max(0, inset - keyboardInset);
    map.current?.easeTo({
      duration: 300,
      padding: {
        bottom: cover.bottom ? cover.bottom + padding : 0,
        left: cover.left,
        right: cover.right,
      },
    });
  }, [cover, isFollowing, keyboardInset]);

  useEffect(() => onCover?.(cover), [cover, onCover]);

  // (Its own element MapLibre's: its stylesheet positions that.)
  return (
    <div
      className="island-demo-map"
      data-color-scheme={colorScheme}
      data-regular={isRegular ? '' : undefined}
    >
      <div ref={ref} />
    </div>
  );
};

// (A stand-in for the app's map: shown in the code without its demo-only
// props.)
hideFromCode(MapView, ['isFollowing', 'onCover']);
