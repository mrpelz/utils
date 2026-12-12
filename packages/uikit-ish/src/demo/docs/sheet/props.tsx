/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- prop control options, typed by inference */

import { AddLog } from '../../tooling/frame/log.js';
import {
  commonPropOptions,
  glassSurfacePropOptions,
  MappedProp,
} from '../../tooling/frame/prop-control.js';
import { propOptionsFloatingPanel } from '../floating-panel.js';

export const getPropOptionsRoot = (addLog: AddLog) => ({
  defaultOpen: [undefined, false, true] as const,
  disablePointerDismissal: [undefined, false, true] as const,
  onOpenChange: [
    new MappedProp(
      (isOpen: boolean) => addLog(`open change: ${String(isOpen)}`),
      '[log change]',
    ),
    undefined,
  ] as const,
});

export const propOptionsPopup = {
  ...glassSurfacePropOptions,
  ...commonPropOptions,
  detent: [undefined, 'large', 'medium'] as const,
  // Its lists are grouped: on the grouped background.
  background: ['grouped', 'plain', undefined] as const,
};

/**
 * The overview's device (a phone's: compact; a tablet's: not), and where
 * its sheet is
 * portaled: into the screen (the demo frame), or the page's body (`global`:
 * compact by the window).
 */
export const propOptionsOverviewContent = {
  // Its device (as other demos' `[content]`, see `usePresentation`).
  presentation: ['phone', 'tablet'] as const,
  portal: ['frame', 'global'] as const,
  // The grabber is optional (the header's toolbar where it'd be).
  grabber: [true, false] as const,
};

/** The overview's root: its modality, its dismissal. */
export const propOptionsOverviewRoot = {
  modal: [undefined, false, 'trap-focus'] as const,
  disablePointerDismissal: [undefined, false, true] as const,
};

/** The overview's few: its detent, its dismissal. */
export const propOptionsOverviewPopup = {
  detent: [undefined, 'large', 'medium'] as const,
  // Its lists are grouped: on the grouped background.
  background: ['grouped', 'plain', undefined] as const,
};

/** The root's options in the guide's view (its changes logged). */
export const getPropOptionsGuideRoot = (addLog: AddLog) => ({
  defaultOpen: [undefined, false, true] as const,
  open: [undefined, false, true] as const,
  modal: [undefined, false, 'trap-focus'] as const,
  disablePointerDismissal: [undefined, false, true] as const,
  swipeDirection: [undefined, 'down', 'up', 'left', 'right', 'none'] as const,
  snapPoints: [undefined, [0.5, 1] as number[]] as const,
  defaultSnapPoint: [undefined, 0.5, 1] as const,
  snapPoint: [undefined, 0.5, 1] as const,
  snapToSequentialPoints: [undefined, false, true] as const,
  onOpenChange: [
    new MappedProp(
      (isOpen: boolean, { reason }: { reason: string }) =>
        addLog(`open: ${String(isOpen)} (${reason})`),
      '[log change]',
    ),
    undefined,
  ] as const,
  onOpenChangeComplete: [
    undefined,
    new MappedProp(
      (isOpen: boolean) => addLog(`open complete: ${String(isOpen)}`),
      '[log change]',
    ),
  ] as const,
  onSnapPointChange: [
    undefined,
    new MappedProp(
      (snapPoint: number | string | null) =>
        addLog(`snap point: ${String(snapPoint)}`),
      '[log change]',
    ),
  ] as const,
});

export const propOptionsGuidePopup = {
  ...glassSurfacePropOptions,
  ...commonPropOptions,
  detent: [undefined, 'large', 'medium'] as const,
  // Its lists are grouped: on the grouped background.
  background: ['grouped', 'plain', undefined] as const,
  // (Left out: by its device, see `usePresentation`.)
  compact: [undefined, true, false] as const,
  regular: [undefined, 'form', 'card'] as const,
  ...propOptionsFloatingPanel,
  initialFocus: [undefined, false, true] as const,
  finalFocus: [undefined, false, true] as const,
};

export const propOptionsPart = {
  ...commonPropOptions,
};

/** Its scrolling content's (a part's, see `propOptionsPart`): its glass too. */
export const propOptionsScrollContent = {
  ...propOptionsPart,
  glass: [undefined, 'auto', 'flat', 'live'] as const,
};

/** `Sheet.Header`: its own element (no `render`), its edge effect. */
export const propOptionsHeader = {
  className: commonPropOptions.className,
  style: commonPropOptions.style,
  edgeEffect: [undefined, 'soft', 'veiled', 'hard', 'none'] as const,
  edgeTint: [undefined, 'rgb(255 59 48 / 30%)'] as const,
};

/** `Sheet.SnapGroup`'s root: its snap point, by its groups' names. */
export const getPropOptionsSnapGroupRoot = (addLog: AddLog) => ({
  defaultSnapPoint: [undefined, 'peek', 'details', 'all'] as const,
  snapPoint: [undefined, 'peek', 'details', 'all'] as const,
  onSnapPointChange: [
    new MappedProp(
      (snapPoint: number | string | null) =>
        addLog(`snap point: ${String(snapPoint)}`),
      '[log change]',
    ),
    undefined,
  ] as const,
});

/**
 * A sheet opening at a stop (composition): where (its groups' names), and
 * whether it's open at first, apart.
 */
export const getPropOptionsOpeningAtAStop = (addLog: AddLog) => ({
  defaultSnapPoint: ['header', 'peek', 'details', 'all', undefined] as const,
  defaultOpen: [undefined, false, true] as const,
  onSnapPointChange: [
    new MappedProp(
      (snapPoint: number | string | null) =>
        addLog(`snap point: ${String(snapPoint)}`),
      '[log change]',
    ),
    undefined,
  ] as const,
});

/** `Sheet.SnapGroup`: its own element (no `render`), its name. */
export const propOptionsSnapGroup = {
  className: commonPropOptions.className,
  style: commonPropOptions.style,
  value: ['peek', 'summary'] as const,
};

/** `Sheet.Grabber`: its own element (no `render`), its cursor. */
export const propOptionsGrabber = {
  className: commonPropOptions.className,
  style: commonPropOptions.style,
  cursor: [undefined, 'grab', 'ns-resize', 'pointer'] as const,
};
