/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- prop control options, typed by inference */

import { useMemo } from 'react';

import {
  type NavigationBackEventDetails,
  type NavigationTransitionCompleteDetails,
  Toolbar,
} from '../../../components/index.js';
import { AddLog } from '../../tooling/frame/log.js';
import {
  commonPropOptions,
  MappedProp,
  usePropControl,
} from '../../tooling/frame/prop-control.js';
import { useProvidedState } from '../../tooling/frame/state.js';

/** Popping the shown stack (logging why). */
type Pop = (eventDetails: NavigationBackEventDetails) => void;

// The guide pages' views (see overview.tsx, parts.tsx).

/**
 * The root's options in the guide's views; `pop` pops the stack, its
 * coming to rest and its popped pages' unmounting logged.
 */
export const getPropOptionsGuideRoot = (pop: Pop, addLog: AddLog) => ({
  className: commonPropOptions.className,
  style: commonPropOptions.style,
  onBack: [new MappedProp(pop, '[pop the stack]'), undefined] as const,
  onTransitionComplete: [
    new MappedProp(
      (
        keys: readonly string[],
        { reason }: NavigationTransitionCompleteDetails,
      ) => addLog(`transition complete: ${reason}, ${keys.join(' / ')}`),
      '[log rest]',
    ),
    undefined,
  ] as const,
  onUnmountComplete: [
    new MappedProp(
      (keys: readonly string[]) =>
        addLog(`unmount complete: ${keys.join(' / ')}`),
      '[log unmount]',
    ),
    undefined,
  ] as const,
});

/** A back button's options in the guide's views (its presses logged). */
export const getPropOptionsGuideBack = (addLog: AddLog) => ({
  className: commonPropOptions.className,
  style: commonPropOptions.style,
  render: [
    new MappedProp(<Toolbar.Button shape="circle" />, '[<Toolbar.Button />]'),
    new MappedProp(<button type="button" />, '[<button />]'),
  ] as const,
  disabled: [undefined, true] as const,
  onClick: [
    undefined,
    new MappedProp(() => addLog('back clicked'), '[log click]'),
  ] as const,
  persistentId: [undefined, false, 'back-button'] as const,
});

/** A persistent item's id per page: each page's own (never shared). */
export const perPage = (key: string): string => key;

/** A persistent item's options in the guide's views. */
export const propOptionsGuidePersistent = {
  className: commonPropOptions.className,
  style: commonPropOptions.style,
  render: [
    new MappedProp(<Toolbar.Button />, '[<Toolbar.Button />]'),
    undefined,
  ] as const,
  persistentId: [
    'select',
    new MappedProp(perPage, '[each page’s own]'),
  ] as const,
};

/**
 * The compact-or-regular view's content: a phone's or a tablet's layout, or
 * (unset) by the window's width.
 */
export const propOptionsAdaptiveContent = {
  layout: [undefined, 'phone', 'tablet'] as const,
};

export const propOptionsGuideStack = {
  className: commonPropOptions.className,
  style: commonPropOptions.style,
};

/** A page's options in the guide's views (the pushed pages'). */
export const propOptionsGuidePage = {
  instant: [true, false] as const,
};

export const propOptionsGuideSwipeArea = {
  className: commonPropOptions.className,
  style: commonPropOptions.style,
  width: [undefined, 44] as const,
  edge: [undefined, 'column', 'screen'] as const,
};

/** A view's parts: the one it's about, open and emphasized. */
export type NavigationPart =
  'Back' | 'Page' | 'Persistent' | 'Root' | 'Stack' | 'SwipeArea';

/**
 * A view's prop controls, one per part (each with all its props), the
 * featured part's open and emphasized (the swipe area, showing nothing of
 * its own, overlaid; the page, no element of its own, neither; the others
 * outlined); without one (an overview), the
 * root's open, unless all are closed (a composition's). `pop` pops the
 * view's stack (the root's `onBack`).
 */
export const useNavigationControls = (
  id: string,
  addLog: AddLog,
  pop: Pop,
  {
    featured,
    isClosed = false,
    offset = 0,
  }: { featured?: NavigationPart; isClosed?: boolean; offset?: number } = {},
) => {
  const [
    externalRoot,
    externalStack,
    externalSwipeArea,
    externalBack,
    externalPersistent,
    externalPage,
  ] = useProvidedState(id).slice(offset);
  // (The swipe area, showing nothing of its own, overlaid; the page, no
  // element of its own, not emphasized.)
  const emphasis =
    featured === 'SwipeArea' ? ('overlay' as const) : ('outline' as const);
  const options = (part: NavigationPart) => ({
    emphasize: featured === part && part !== 'Page' ? emphasis : undefined,
    isOpen:
      featured === undefined ? !isClosed && part === 'Root' : featured === part,
    title: `Navigation.${part}`,
  });

  const [controlRoot, propsRoot, stateRoot] = usePropControl(
    useMemo(() => getPropOptionsGuideRoot(pop, addLog), [addLog, pop]),
    { external: externalRoot, ...options('Root') },
  );
  const [controlStack, propsStack, stateStack] = usePropControl(
    propOptionsGuideStack,
    { external: externalStack, ...options('Stack') },
  );
  const [controlSwipeArea, propsSwipeArea, stateSwipeArea] = usePropControl(
    propOptionsGuideSwipeArea,
    { external: externalSwipeArea, ...options('SwipeArea') },
  );
  const [controlBack, propsBack, stateBack] = usePropControl(
    useMemo(() => getPropOptionsGuideBack(addLog), [addLog]),
    { external: externalBack, ...options('Back') },
  );

  // (Only in the persistent item's own view: the others have none.)
  const isPersistent = featured === 'Persistent';
  const [controlPersistent, propsPersistent, statePersistent] = usePropControl(
    propOptionsGuidePersistent,
    { external: externalPersistent, ...options('Persistent') },
  );

  // (Only in the page's own view, likewise.)
  const isPage = featured === 'Page';
  const [controlPage, propsPage, statePage] = usePropControl(
    propOptionsGuidePage,
    { external: externalPage, ...options('Page') },
  );

  return {
    controls: [
      controlRoot,
      controlStack,
      controlSwipeArea,
      controlBack,
      ...(isPersistent ? [controlPersistent] : []),
      ...(isPage ? [controlPage] : []),
    ],
    propsBack,
    propsPage,
    propsPersistent,
    propsRoot,
    propsStack,
    propsSwipeArea,
    state: [
      stateRoot,
      stateStack,
      stateSwipeArea,
      stateBack,
      ...(isPersistent ? [statePersistent] : []),
      ...(isPage ? [statePage] : []),
    ],
  };
};
