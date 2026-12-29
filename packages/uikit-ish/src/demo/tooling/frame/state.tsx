/* eslint-disable @typescript-eslint/no-explicit-any */
import { useLocation } from 'preact-iso';
import {
  createContext,
  FunctionComponent,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import type { SettingsValues } from '../../../components/index.js';
import { ColorScheme } from '../../../components/utils/main.js';
import { publicUrl } from '../public-url.js';

/**
 * A demo's stage: a device's screen (its frame drawn by the stage, see
 * shared/style.css), or none (`undefined`: a simple demo, on the stage).
 */
export type StageType = 'phone' | 'tablet';

/**
 * A demo's frame settings (see `Component`): its defaults the demo's own,
 * changed in its config column, carried by its URL (see
 * `useCreateStateUrl`); not kept otherwise.
 */
export type Settings = {
  /**
   * The library's settings, overridden on its stage (its provider's, see
   * component.tsx's `stageOverrides`; left out, the system's), as
   * `colorScheme`; also `contrast` … `textSize` below.
   */
  boldText?: boolean;
  /** Forced on its stage (see `colorSchemeAttribute`). */
  colorScheme?: ColorScheme;
  /**
   * The library's settings, overridden on its stage (its provider's, see
   * component.tsx's `stageOverrides`; left out, the system's), as
   * `colorScheme`; also `locale` … `textSize` below.
   */
  contrast?: SettingsValues['contrast'];
  differentiateWithoutColor?: boolean;
  /** An app's background behind it (simple demos). */
  hasBackdrop: boolean;
  /** Its device's safe area insets, hatched (see shared/style.css). */
  hasSafeAreas: boolean;
  hasStageBackground: boolean;
  /** Centered on the stage (simple demos). */
  isCentered: boolean;
  /** Inline: as wide as the viewport (not the page's column). */
  isExpanded: boolean;
  /** As wide as the stage (simple demos). */
  isStretched: boolean;
  languages?: readonly string[];
  locale?: string;
  reducedMotion?: boolean;
  reducedTransparency?: SettingsValues['reducedTransparency'];
  region?: string;
  textSize?: SettingsValues['textSize'];
};

type TOptionsContext = {
  /**
   * Opened in a tab of its own from a guide page (its Fullscreen link, see
   * Component), for closing it again.
   */
  back?: boolean;
  id?: string;
  raw: boolean;
  /** Its settings changed from its defaults (see `Settings`). */
  settings?: Partial<Settings>;
  state?: unknown[];
};

const optionsDefaults: TOptionsContext = {
  raw: false,
};

// (Without a `hash`, the current location's options are kept.)
const createFragment = (
  options: Partial<TOptionsContext>,
  hash = location.hash,
) => {
  const fragment = new URLSearchParams(hash.slice(1));

  for (const [key, value] of Object.entries(options)) {
    fragment.delete(key);

    if (value === undefined) continue;

    fragment.set(key, JSON.stringify(value));
  }

  return fragment.size > 0 ? fragment.toString() : undefined;
};

const readOptions = (hash: string) => {
  const fragment = new URLSearchParams(hash.slice(1));
  const result = {} as any;

  for (const key of fragment.keys()) {
    const value = fragment.get(key);
    if (value === null) continue;

    const parsed = (() => {
      try {
        return JSON.parse(value);
      } catch {
        return undefined;
      }
    })();

    result[key] = parsed;
  }

  return { ...optionsDefaults, ...result } as TOptionsContext;
};

/**
 * The URL's options, read as its fragment changes (`get`: the same object
 * while it doesn't), its readers told (`subscribe`). Each reads only what
 * it needs (see `useOption`): a page of all demos (each mounted, hidden
 * but one) doesn't render them all again as one demo's state changes.
 */
type OptionsStore = {
  get: () => TOptionsContext;
  notify: () => void;
  subscribe: (listener: () => void) => () => void;
};

const createOptionsStore = (): OptionsStore => {
  let hash: string | undefined;
  let options: TOptionsContext | undefined;
  const listeners = new Set<() => void>();
  return {
    get: () => {
      if (options === undefined || location.hash !== hash) {
        ({ hash } = location);
        options = readOptions(hash);
      }
      return options;
    },
    notify: () => {
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};

const OptionsContext = createContext<OptionsStore>(
  undefined as unknown as OptionsStore,
);

export const OptionsProvider: FunctionComponent = ({ children }) => {
  const [store] = useState(createOptionsStore);
  // Its readers told as the router navigates (a link's fragment, pushed
  // without a `hashchange`: rendered again by it), and as the fragment
  // changes otherwise.
  useLocation();
  useEffect(() => store.notify());

  useEffect(() => {
    const abort = new AbortController();

    addEventListener('hashchange', store.notify, { signal: abort.signal });
    addEventListener('popstate', store.notify, { signal: abort.signal });

    return () => abort.abort();
  }, [store]);

  return (
    <OptionsContext.Provider value={store}>{children}</OptionsContext.Provider>
  );
};

/**
 * What `select` takes of the URL's options: rendered again only as that
 * changes (by `Object.is`: a value, or an object of the options' own).
 */
export const useOption = <T,>(select: (options: TOptionsContext) => T): T => {
  const store = useContext(OptionsContext);
  const snapshot = () => select(store.get());
  return useSyncExternalStore(store.subscribe, snapshot, snapshot);
};

/** The URL's options, all (rendered again as any changes). */
export const useOptions = (): TOptionsContext =>
  useOption((options) => options);

/** No state (the same, so a demo without its own isn't rendered again). */
const noState: unknown[] = [];

export const useProvidedState = (demoId: string): unknown[] =>
  useOption(({ id, state }) => (id === demoId && state ? state : noState));

/** A demo's settings from the URL (those changed from its defaults). */
export const useProvidedSettings = (
  demoId: string,
): Partial<Settings> | undefined =>
  useOption(({ id, settings }) => (id === demoId ? settings : undefined));

/**
 * A demo's URL with its state (its prop controls') and its settings
 * changed: on the current page, or on `path`'s (e.g. `viewport/all`, under
 * the site's public path), then with `back`.
 */
export const useCreateStateUrl = (
  id: string,
  {
    back,
    path,
    settings,
    state,
  }: {
    back?: boolean;
    path?: string;
    settings?: Partial<Settings>;
    state?: unknown[];
  },
): string | undefined =>
  useMemo(() => {
    if (path !== undefined) {
      return `${publicUrl(path)}#${createFragment({ back, id, settings, state }, '') ?? ''}`;
    }

    // (Server-side, none: preact-iso's prerendering stubs `location` as
    // `http://localhost/…`.)
    if (typeof window === 'undefined') return undefined;
    const url = new URL(location.href);

    const fragment = createFragment({ id, settings, state });
    if (!fragment) return undefined;

    url.hash = fragment;

    return url.href;
  }, [back, id, path, settings, state]);
