import './style.css';

import {
  FunctionComponent,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  Button,
  Collapsible,
  Header,
  Layout,
  List,
  Navigation,
  Page,
  refreshSettings,
  Settings,
  type SettingsValues,
  Sidebar,
  Symbol,
  Toolbar,
  useCurrentScroller,
  useFocusShiftPrevention,
  useInputZoomPrevention,
  useSettings,
  useSizeClass,
  Viewport,
} from '../../components/index.js';
import { smoothScrollOf } from '../../components/utils/main.js';
import { catalog, categories, type Category } from '../docs/catalog.js';
import {
  sfArrowBackward,
  sfChevronBackward,
  sfInsetFilledLeadinghalfArrowLeadingRectangle,
} from '../tooling/icons.js';
import { publicUrl } from '../tooling/public-url.js';
import { ClientOnly } from '../tooling/shared/client-only.js';
import { useRawDocument } from '../tooling/shared/raw-document.js';
import { actionsPages } from './actions.js';
import { cardsPages } from './cards.js';
import { choicesPages } from './choices.js';
import { contentPages } from './content.js';
import { foundationsPages } from './foundations.js';
import { gridPages } from './grid.js';
import { gridPlaygroundPages } from './grid-playground.js';
import { presentationPages } from './presentation.js';
import {
  BackContext,
  LayoutRootContext,
  PopContext,
  PushContext,
  ShowSidebarButton,
  SidebarOpenContext,
  type SinkPages,
  SinkSettingsContext,
  SinkSwipeAreas,
} from './shared.js';
import { statusPages } from './status.js';
import { structurePages } from './structure.js';
import { viewportPages } from './viewport.js';

// The kitchen sink: every component, each on a page of its own showing
// all it looks like (no frame, controls or prose: as a raw demo is shown).
// Compact (a phone): its index (the components by category) the stack's
// root, drilled into; regular (a tablet), in a sidebar beside the stack.
// A component's page may push pages of its own (see `usePush`).

/** Every page, by key (see `SinkPages`). */
const pages: SinkPages = {
  ...actionsPages,
  ...choicesPages,
  ...contentPages,
  ...foundationsPages,
  ...presentationPages,
  ...structurePages,
  ...gridPages,
  ...gridPlaygroundPages,
  ...cardsPages,
  ...viewportPages,
  ...statusPages,
};

const title = 'Kitchen Sink';

/** The components with a page, by category (the catalog's order). */
const sections = (Object.keys(categories) as Category[])
  .map(
    (category) =>
      [
        category,
        catalog.filter(
          (entry) => entry.category === category && entry.id in pages,
        ),
      ] as const,
  )
  .filter(([, entries]) => entries.length > 0);

//  set first route in hash to ease testing
const hashIds =
  typeof window === 'undefined' || location.hash.length <= 1
    ? undefined
    : location.hash.slice(1).split(',');

const firstSection = sections[0]?.[1][0]?.id;

const initialStack = hashIds ?? (firstSection ? [firstSection] : []);

/**
 * Whether it runs as an app of its own (added to the Home Screen, or
 * installed): no documentation around it to go back to.
 */
const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true;

/**
 * Back to the documentation's start page: the whole window's (the kitchen
 * sink may be shown in a frame, e.g. a device's on the docs' pages). Not
 * as an app of its own (see `isStandalone`).
 */
const DocsSection: FunctionComponent = () =>
  isStandalone() ? null : (
    <List.Section>
      <List.Group>
        <List.Item>
          <List.Leading>
            <List.Image variant="symbol">
              <Symbol icon={sfArrowBackward} />
            </List.Image>
          </List.Leading>
          <List.Content>
            <List.Title
              render={
                <a
                  href={publicUrl('')}
                  target="_top"
                />
              }
            >
              Back to Documentation
            </List.Title>
          </List.Content>
        </List.Item>
      </List.Group>
    </List.Section>
  );

/** The index (compact: the stack's root page), drilling into a component. */
const Index: FunctionComponent<{ onOpen: (id: string) => void }> = ({
  onOpen,
}) => (
  <List.Root>
    <DocsSection />
    {sections.map(([category, entries]) => (
      <List.Section key={category}>
        <List.Header>
          <List.Title>{categories[category].title}</List.Title>
        </List.Header>
        <List.Group>
          {entries.map((entry) => (
            <List.Item key={entry.id}>
              <List.Content>
                <List.Title
                  render={<button type="button" />}
                  onClick={() => onOpen(entry.id)}
                >
                  {entry.title}
                </List.Title>
              </List.Content>
              <List.Trailing>
                <List.DrillIn />
              </List.Trailing>
            </List.Item>
          ))}
        </List.Group>
      </List.Section>
    ))}
  </List.Root>
);

/**
 * The sidebar (regular): its toolbar (in its bar, staying at its top) with
 * the button hiding it (see `SidebarOpenContext`), the index (in its page,
 * scrolling), its categories collapsible.
 */
const Sections: FunctionComponent<{
  onHide: () => void;
  onSelect: (id: string) => void;
  selected: string | undefined;
}> = ({ onHide, onSelect, selected }) => (
  <Sidebar.Root>
    <Header.Root>
      <Viewport.BlockStart>
        <Sidebar.Toolbar>
          <Button.Root
            aria-label="Hide Sidebar"
            shape="circle"
            tint="var(--uikit-glass-content)"
            variant="borderless"
            onClick={onHide}
          >
            <Button.Icon>
              <Symbol icon={sfInsetFilledLeadinghalfArrowLeadingRectangle} />
            </Button.Icon>
          </Button.Root>
        </Sidebar.Toolbar>
      </Viewport.BlockStart>
      <Page.Root>
        <Viewport.Padding edge="block-start" />
        <List.Root listStyle="sidebar">
          <DocsSection />
          {sections.map(([category, entries]) => (
            <Collapsible.Root
              key={category}
              defaultOpen
              render={<List.Section />}
            >
              <Collapsible.Trigger
                nativeButton={false}
                render={<List.Header prominence="nested" />}
              >
                <List.Title>{categories[category].title}</List.Title>
                <List.Disclosure />
              </Collapsible.Trigger>
              <Collapsible.Panel render={<List.Group />}>
                {entries.map((entry) => (
                  <List.Item
                    key={entry.id}
                    selected={selected === entry.id}
                  >
                    <List.Content>
                      <List.Title
                        render={<button type="button" />}
                        onClick={() => onSelect(entry.id)}
                      >
                        {entry.title}
                      </List.Title>
                    </List.Content>
                  </List.Item>
                ))}
              </Collapsible.Panel>
            </Collapsible.Root>
          ))}
        </List.Root>
        <Viewport.Padding edge="block-end" />
      </Page.Root>
    </Header.Root>
  </Sidebar.Root>
);

/**
 * A page bar's leading items: the sidebar hidden, a button showing it
 * (staying put across the stack's pages, see `SidebarOpenContext`); its
 * back button, unless it's the root.
 */
const BarLeading: FunctionComponent<{ back: string | undefined }> = ({
  back,
}) => {
  const sidebar = useContext(SidebarOpenContext);
  const isSidebarHidden = sidebar !== undefined && !sidebar[0];
  if (back === undefined && !isSidebarHidden) return null;

  return (
    <Toolbar.Leading>
      <ShowSidebarButton />
      {back === undefined ? null : (
        <Navigation.Back
          aria-label={back}
          render={<Toolbar.Button shape="circle" />}
        >
          <Button.Icon>
            <Symbol icon={sfChevronBackward} />
          </Button.Icon>
        </Navigation.Back>
      )}
    </Toolbar.Leading>
  );
};

/**
 * A page of the stack: its bar (its back button, unless it's the root; its
 * own items), its large title, its content.
 */
const StackPage: FunctionComponent<{
  back: string | undefined;
  children?: ReactNode;
  pageKey: string;
}> = ({ back, children, pageKey }) => {
  const page = pages[pageKey];
  const pageTitle = page?.title ?? title;
  const Trailing = page?.Trailing;
  const Anchors = page?.Anchors;

  // (Bare: its content its own app, see `isBare`.)
  if (page?.isBare) {
    return (
      <BackContext.Provider value={back}>
        <page.Content />
      </BackContext.Provider>
    );
  }

  return (
    <Header.Root>
      <Viewport.BlockStart
        edgeEffect={page?.edgeEffect}
        edgeTint={page?.edgeTint}
      >
        <Toolbar.Root placement="block-start">
          <BarLeading back={back} />
          <Toolbar.Title>
            <span>{pageTitle}</span>
          </Toolbar.Title>
          {Trailing ? <Trailing /> : null}
        </Toolbar.Root>
      </Viewport.BlockStart>
      {Anchors ? <Anchors /> : null}
      {/* (Full bleed: its content filling the screen, under its bar.) */}
      {page?.isFullBleed ? (
        <Page.Root
          fill
          background={page.background}
        >
          <page.Content />
        </Page.Root>
      ) : (
        <Page.Root background={page?.background}>
          <Viewport.Padding
            edge="block-start"
            margin={page?.contentMargin}
          />
          {page?.isLargeTitleHidden ? null : (
            <Header.LargeTitle>
              <span>{pageTitle}</span>
            </Header.LargeTitle>
          )}
          {children ?? (page ? <page.Content /> : null)}
          <Viewport.Padding edge="block-end" />
        </Page.Root>
      )}
    </Header.Root>
  );
};

/** The pages' keys of a stack, and their titles (a page's back label). */
const titleOf = (key: string | undefined) =>
  key === undefined ? undefined : (pages[key]?.title ?? title);

const AppInner: FunctionComponent = () => {
  const isCompact = useSizeClass() === 'compact';

  // current page scroller
  const scroller = useCurrentScroller();
  const scrollToTop = () =>
    scroller?.scrollTo({ behavior: smoothScrollOf(scroller), top: 0 });

  // The open component's stack, bottom to top (compact, empty: the index).
  const [stack, setStack] = useState<readonly string[]>(
    hashIds ? initialStack : [],
  );

  // (Regular: its layout's root, for the swipe area at the screen's edge.)
  const [layoutRoot, setLayoutRoot] = useState<HTMLDivElement | null>(null);

  // (Regular: the sidebar shown, see `SidebarOpenContext`.)
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const sidebarState = useMemo(
    () => [isSidebarOpen, setIsSidebarOpen] as const,
    [isSidebarOpen],
  );

  // (Regular: a component always open, the first at first.)
  const shown = useMemo(
    () => (isCompact || stack.length > 0 ? stack : initialStack),
    [isCompact, stack],
  );

  useEffect(() => {
    const url = new URL(location.href);
    url.hash = shown.join(',');

    history.replaceState(undefined, '', url);
  }, [shown]);

  const open = (id: string) => setStack([id]);
  const push = (key: string) => setStack([...shown, key]);
  const pop = () => setStack(shown.slice(0, -1));

  const openOrScrollToTop = (id: string) =>
    stack.length === 1 && stack.at(0) === id ? scrollToTop() : open(id);

  // In a browser (not an app of its own), its columns' top inset (see
  // style.css).
  const browserInset = isStandalone()
    ? undefined
    : 'kitchen-sink-browser-inset';

  // (Compact: the index the stack's root.)
  const keys = isCompact ? ['index', ...shown] : shown;

  const stackView = (
    <LayoutRootContext.Provider value={isCompact ? null : layoutRoot}>
      <SidebarOpenContext.Provider value={isCompact ? undefined : sidebarState}>
        <PushContext.Provider value={push}>
          <PopContext.Provider value={pop}>
            <Navigation.Root onBack={pop}>
              {/* (Not while a page with a stack of its own is on top: its own
            swipe areas, beneath these, take the swipes.) */}
              {pages[keys.at(-1) ?? '']?.hasOwnStack ? null : (
                <SinkSwipeAreas />
              )}
              <Navigation.Stack>
                {/* Each page a navigation page: instant ones (see `isInstant`)
              shown at once, not slid in or out. */}
                {keys.map((key, index) => (
                  <Navigation.Page
                    key={key}
                    instant={pages[key]?.isInstant}
                  >
                    {key === 'index' ? (
                      <StackPage
                        back={undefined}
                        pageKey={key}
                      >
                        <Index onOpen={open} />
                      </StackPage>
                    ) : (
                      <StackPage
                        back={titleOf(keys[index - 1])}
                        pageKey={key}
                      />
                    )}
                  </Navigation.Page>
                ))}
              </Navigation.Stack>
            </Navigation.Root>
          </PopContext.Provider>
        </PushContext.Provider>
      </SidebarOpenContext.Provider>
    </LayoutRootContext.Provider>
  );

  return (
    <Viewport.Content>
      {isCompact ? (
        stackView
      ) : (
        <Layout.Root ref={setLayoutRoot}>
          <Layout.Column
            closeOnDrag
            floating
            aria-label="Components"
            className={browserInset}
            defaultSize={300}
            open={isSidebarOpen}
            onOpenChange={setIsSidebarOpen}
          >
            <Sections
              selected={shown[0]}
              onHide={() => setIsSidebarOpen(false)}
              onSelect={openOrScrollToTop}
            />
            {/* (Hidden: swiped in from the edge too, unless there's a page
            to go back to, or the page on top has a stack of its own: the
            edge's swipe goes back then, its navigation's swipe area
            beneath this one.) */}
            {shown.length > 1 ||
            pages[shown.at(-1) ?? '']?.hasOwnStack ? null : (
              <Layout.SwipeArea />
            )}
          </Layout.Column>
          <Layout.Column
            clearFloating
            className={browserInset}
          >
            {stackView}
          </Layout.Column>
        </Layout.Root>
      )}
    </Viewport.Content>
  );
};

const App: FunctionComponent = () => {
  // iOS: its fields neither zooming the page in, nor shifting it as they're
  // focused (an app's guards, document-wide; see Viewport).
  useInputZoomPrevention();
  useFocusShiftPrevention();

  // Its settings, overriding the system's (set on its Settings page).
  const [settings, setSettings] = useState<Partial<SettingsValues>>({});
  // The system's (outside its provider: the guide's, overriding nothing),
  // shown on its Settings page.
  const system = useSettings();

  // Back in the foreground: the time zone and the text size read again
  // (they send no event; see Settings' `refreshSettings`).
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshSettings();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const settingsState = useMemo(
    () => [settings, setSettings, system] as const,
    [settings, system],
  );

  return (
    <SinkSettingsContext.Provider value={settingsState}>
      <Settings.Provider {...settings}>
        <Viewport.Provider>
          <AppInner />
        </Viewport.Provider>
      </Settings.Provider>
    </SinkSettingsContext.Provider>
  );
};

/** `/kitchen-sink`: the app, the page's own (see `useRawDocument`). */
export const KitchenSinkPage: FunctionComponent = () => {
  useRawDocument(true, title);

  return (
    <ClientOnly>
      <App />
    </ClientOnly>
  );
};
