import {
  createContext,
  forwardRef,
  type ForwardRefExoticComponent,
  type RefAttributes,
  useContext,
} from 'react';

import { cn } from '../utils/main.js';
import type { SnapGroupProps } from './props.js';

/**
 * A host's own snap group (a sheet's, an island's): the nearest one's, so
 * a `SnapGroup` finds its host by itself; none (on a page, in a popover):
 * a group of no one's.
 */
export const SnapGroupHostContext = createContext<
  | ForwardRefExoticComponent<SnapGroupProps & RefAttributes<HTMLDivElement>>
  | undefined
>(undefined);

/**
 * Anything after a group with a box (another group, a list, not an end's
 * `Viewport.Padding`, which is its own room), a group itself not empty:
 * the content margin below it is in its stop.
 */
export const isFollowedOf = (element: HTMLElement): boolean => {
  if (element.offsetHeight === 0) return false;
  let next = element.nextElementSibling;
  while (next) {
    if (
      next instanceof HTMLElement &&
      next.dataset.viewportPart !== 'padding' &&
      next.offsetHeight > 0
    ) {
      return true;
    }
    next = next.nextElementSibling;
  }

  return false;
};

/**
 * A stop (`Sheet.SnapGroup`, `Island.SnapGroup`: the same part), for the
 * sheet or island it's in, whichever is nearest. In neither (on a page,
 * in a popover): only a box around its children, so the same content can
 * be shown anywhere.
 */
export const SnapGroup = forwardRef<HTMLDivElement, SnapGroupProps>(
  (props, ref) => {
    const Host = useContext(SnapGroupHostContext);
    if (Host) {
      return (
        <Host
          ref={ref}
          {...props}
        />
      );
    }

    const { className, value: _value, ...rest } = props;

    return (
      <div
        ref={ref}
        {...rest}
        className={cn('uikit-snap-group', className)}
      />
    );
  },
);
