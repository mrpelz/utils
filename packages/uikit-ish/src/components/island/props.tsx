import type { ComponentProps } from 'react';

import type { GlassSurfaceProps } from '../glass/main.js';
import type { GlassModeProps } from '../glass/props.js';
import type { SnapGroupProps } from '../sheet/props.js';
import type { FloatingPanelProps } from '../utils/main.js';
import type { ViewportEdgeEffect } from '../viewport/main.js';

/** A stop chosen by the user (cancelable: then not the root's own). */
export type IslandSnapPointChangeDetails = {
  cancel: () => void;
  event: Event;
  readonly isCanceled: boolean;
};

export type IslandRootProps = ComponentProps<'div'> &
  GlassSurfaceProps &
  // (Its place and width on a regular width, within its anchor: beside a
  // sidebar, clear of a floating one.)
  FloatingPanelProps & {
    /**
     * Spanning the screen less 8px a side (as on a phone), or (not compact)
     * a floating panel, placed by `side`, as wide as `size`.
     * @default by its anchor's width (its column's, beside a sidebar; compact below 768px)
     */
    compact?: boolean;
    /**
     * The stop it shows at first (a snap group's `value`, see
     * `Island.SnapGroup`), uncontrolled; left out, its lowest.
     */
    defaultSnapPoint?: string;
    /** A stop chosen by the user (swiped to it), by its group's `value`. */
    onSnapPointChange?: (
      snapPoint: string,
      details: IslandSnapPointChangeDetails,
    ) => void;
    /**
     * The stop it shows (a snap group's `value`), controlled: set by the app,
     * scrolled to.
     */
    snapPoint?: string;
  };

export type IslandHeaderProps = ComponentProps<'div'> & {
  /**
   * Its scroll edge effect, as the content scrolls under it (see
   * `Viewport.Anchor`): `soft`, the content fading out under it (no blur
   * on the island's glass), `veiled` the same; `hard`, a solid backing
   * with a dividing line; `none`. Only a grabber: none.
   * @default 'soft'
   */
  edgeEffect?: ViewportEdgeEffect;
  /**
   * A color for its edge effect, shown at rest too (see `Viewport.Anchor`).
   */
  edgeTint?: string;
};

export type IslandGrabberProps = ComponentProps<'div'> & {
  /**
   * The cursor over it, as a pointer hovers it (where one does).
   * @default 'grab'
   */
  cursor?: string;
};

export type IslandContentProps = ComponentProps<'div'> & GlassModeProps;

/**
 * What floats above its island (e.g. a map's buttons): as wide as it, above
 * its top as it moves (its stops, a swipe), clear of the room above it its
 * touches take; touched on its own content only (between, what's beneath).
 */
export type IslandAccessoryProps = ComponentProps<'div'>;

/** `Island.SnapGroup` (the same part as `Sheet.SnapGroup`). */
export type IslandSnapGroupProps = SnapGroupProps;
