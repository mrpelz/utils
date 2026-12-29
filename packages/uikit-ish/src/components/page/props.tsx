import type { ComponentProps } from 'react';

import type { GlassModeProps } from '../glass/props.js';

export type PageRootProps = ComponentProps<'div'> &
  GlassModeProps & {
    /**
     * Bouncing even when its content fits:
     * at least 1px to scroll, so a drag on it is its own (rubber-banding
     * here, the bars staying), not the document's (on iOS, moving the whole
     * app). Off: only content taller than it scrolls.
     * @default true
     */
    alwaysBounce?: boolean;
    /**
     * The page background: `grouped` for grouped lists; `plain` for plain lists,
     * and other content; `none` for something behind it (e.g. a background
     * shared by the pages): flat glass on it see-through, lists on it
     * without a box around their groups.
     * @default 'grouped'
     */
    background?: 'grouped' | 'none' | 'plain';
    /**
     * Its content filling it, not scrolled (e.g. a map under its bars): not a
     * scroller (its provider tracks none here, no edge effects), its content
     * running under the bars and the safe area insets (their sizes its own, to
     * keep clear of where it needs to), on the page background all the same.
     * @default false
     */
    fill?: boolean;
    /**
     * Moved along while it's pulled past an end where it doesn't bounce by
     * itself (its provider's tracked scroller, an overscroll area holding
     * it, e.g. a refresh indicator), as the content layer is.
     * @default false
     */
    followsBounce?: boolean;
  };
