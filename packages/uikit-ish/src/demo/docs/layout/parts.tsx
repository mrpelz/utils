import { FunctionComponent, useMemo, useState } from 'react';

import {
  Header,
  Layout,
  List,
  Page,
  Toolbar,
  Viewport,
} from '../../../components/index.js';
import { Component } from '../../tooling/frame/component.js';
import { useLog } from '../../tooling/frame/log.js';
import {
  usePartControls,
  usePropControl,
} from '../../tooling/frame/prop-control.js';
import { useProvidedState } from '../../tooling/frame/state.js';
import { PropsTable } from '../../tooling/guide/props-table.js';
import { Heading, PartLink } from '../../tooling/guide/sections.js';
import { publicUrl } from '../../tooling/public-url.js';
import { partPropMaps } from '../part-options.js';
import { names } from '../viewport/content.js';
import {
  layoutColumnRows,
  layoutInsetRows,
  layoutRootRows,
  layoutSwipeAreaRows,
} from './docs.js';
import {
  LayoutColumn,
  propOptionsGuideInset,
  propOptionsGuideSwipeArea,
  useLayoutControls,
} from './props.js';

// Each part's view: a tablet, its columns' pages, every part's props, the
// part's own open and outlined.

/** The views' columns: a list (resizable), its detail (flexible). */
const columns: readonly [LayoutColumn, LayoutColumn] = [
  ['contacts', 320, true],
  ['contact', undefined, false],
];

/**
 * The inset's view's columns: a floating sidebar, its detail clear of it
 * (its bars and pages; a scroller of its own not, its content in an inset).
 */
const insetColumns: readonly [LayoutColumn, LayoutColumn] = [
  ['sidebar', 320, false, { isFloating: true }],
  ['detail', undefined, false, { isClearFloating: true }],
];

/** `Layout.Root`, outlined: two columns. */
const RootPart: FunctionComponent = () => {
  const id = 'layout-parts-root';
  const [log, addLog] = useLog();
  const {
    controls,
    keyFirst,
    keySecond,
    propsFirst,
    propsRoot,
    propsSecond,
    state,
  } = useLayoutControls(id, addLog, { columns, featured: 'Root' });

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            'List.Content': [],
            'List.Group': [],
            'List.Item': [],
            'List.Root': [],
            'List.Section': [],
            'List.Title': [],
            'Page.Root': ['background'],
            'Toolbar.Root': ['placement'],
            'Toolbar.Title': [],
            'Viewport.BlockStart': [],
            'Viewport.Content': [],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState(id) },
  );

  return (
    <Component
      isExpanded
      isInline
      controls={[controls, partControls]}
      id={id}
      log={log}
      stage="tablet"
      state={[...state, partState]}
      title="Layout.Root"
    >
      <Viewport.Content {...partProps['Viewport.Content']}>
        <Layout.Root {...propsRoot}>
          <Layout.Column
            key={keyFirst}
            {...propsFirst}
          >
            <Header.Root>
              <Viewport.BlockStart {...partProps['Viewport.BlockStart']}>
                <Toolbar.Root
                  {...partProps['Toolbar.Root']}
                  placement="block-start"
                >
                  <Toolbar.Title {...partProps['Toolbar.Title']}>
                    <span>Contacts</span>
                  </Toolbar.Title>
                </Toolbar.Root>
              </Viewport.BlockStart>
              <Page.Root {...partProps['Page.Root']}>
                <Viewport.Padding
                  {...partProps['Viewport.Padding']}
                  edge="block-start"
                />
                <List.Root {...partProps['List.Root']}>
                  <List.Section {...partProps['List.Section']}>
                    <List.Group {...partProps['List.Group']}>
                      {names.map((name) => (
                        <List.Item
                          key={name}
                          {...partProps['List.Item']}
                        >
                          <List.Content {...partProps['List.Content']}>
                            <List.Title {...partProps['List.Title']}>
                              {name}
                            </List.Title>
                          </List.Content>
                        </List.Item>
                      ))}
                    </List.Group>
                  </List.Section>
                </List.Root>
                <Viewport.Padding
                  {...partProps['Viewport.Padding']}
                  edge="block-end"
                />
              </Page.Root>
            </Header.Root>
          </Layout.Column>
          <Layout.Column
            key={keySecond}
            {...propsSecond}
          >
            <Page.Root
              {...partProps['Page.Root']}
              background="plain"
            />
          </Layout.Column>
        </Layout.Root>
      </Viewport.Content>
    </Component>
  );
};

/** `Layout.Column`, outlined: the first of two (resizable). */
const ColumnPart: FunctionComponent = () => {
  const id = 'layout-parts-column';
  const [log, addLog] = useLog();
  const {
    controls,
    keyFirst,
    keySecond,
    propsFirst,
    propsRoot,
    propsSecond,
    state,
  } = useLayoutControls(id, addLog, { columns, featured: 'Column' });

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            'List.Content': [],
            'List.Group': [],
            'List.Item': [],
            'List.Root': [],
            'List.Section': [],
            'List.Title': [],
            'Page.Root': ['background'],
            'Toolbar.Root': ['placement'],
            'Toolbar.Title': [],
            'Viewport.BlockStart': [],
            'Viewport.Content': [],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState(id) },
  );

  return (
    <Component
      isExpanded
      isInline
      controls={[controls, partControls]}
      id={id}
      log={log}
      stage="tablet"
      state={[...state, partState]}
      title="Layout.Column"
    >
      <Viewport.Content {...partProps['Viewport.Content']}>
        <Layout.Root {...propsRoot}>
          <Layout.Column
            key={keyFirst}
            {...propsFirst}
          >
            <Header.Root>
              <Viewport.BlockStart {...partProps['Viewport.BlockStart']}>
                <Toolbar.Root
                  {...partProps['Toolbar.Root']}
                  placement="block-start"
                >
                  <Toolbar.Title {...partProps['Toolbar.Title']}>
                    <span>Contacts</span>
                  </Toolbar.Title>
                </Toolbar.Root>
              </Viewport.BlockStart>
              <Page.Root {...partProps['Page.Root']}>
                <Viewport.Padding
                  {...partProps['Viewport.Padding']}
                  edge="block-start"
                />
                <List.Root {...partProps['List.Root']}>
                  <List.Section {...partProps['List.Section']}>
                    <List.Group {...partProps['List.Group']}>
                      {names.map((name) => (
                        <List.Item
                          key={name}
                          {...partProps['List.Item']}
                        >
                          <List.Content {...partProps['List.Content']}>
                            <List.Title {...partProps['List.Title']}>
                              {name}
                            </List.Title>
                          </List.Content>
                        </List.Item>
                      ))}
                    </List.Group>
                  </List.Section>
                </List.Root>
                <Viewport.Padding
                  {...partProps['Viewport.Padding']}
                  edge="block-end"
                />
              </Page.Root>
            </Header.Root>
          </Layout.Column>
          <Layout.Column
            key={keySecond}
            {...propsSecond}
          >
            <Page.Root
              {...partProps['Page.Root']}
              background="plain"
            />
          </Layout.Column>
        </Layout.Root>
      </Viewport.Content>
    </Component>
  );
};

/**
 * `Layout.SwipeArea`, outlined: in the first of two columns, closed at
 * first (dragged closed by its divider again), swiped back in from the
 * edge.
 */
const SwipeAreaPart: FunctionComponent = () => {
  const id = 'layout-parts-swipearea';
  const [log, addLog] = useLog();
  const [isOpen, setIsOpen] = useState(false);
  const { controls, keySecond, propsFirst, propsRoot, propsSecond, state } =
    useLayoutControls(id, addLog, {
      columns: [
        [
          'contacts',
          320,
          true,
          { isClosingOnDrag: true, maxSize: 480, minSize: 240 },
        ],
        ['contact', undefined, false],
      ],
      isClosed: true,
    });
  const provided = useProvidedState(id);
  const [controlSwipeArea, propsSwipeArea, stateSwipeArea] = usePropControl(
    propOptionsGuideSwipeArea,
    {
      emphasize: 'overlay',
      external: provided[5],
      isOpen: true,
      title: 'Layout.SwipeArea',
    },
  );

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            'List.Content': [],
            'List.Group': [],
            'List.Item': [],
            'List.Root': [],
            'List.Section': [],
            'List.Title': [],
            'Page.Root': ['background'],
            'Viewport.Content': [],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided },
  );

  return (
    <Component
      isExpanded
      isInline
      controls={[controlSwipeArea, controls, partControls]}
      diagnostics={`Contacts: ${isOpen ? 'open' : 'closed'}`}
      id={id}
      log={log}
      stage="tablet"
      state={[...state, stateSwipeArea, partState]}
      title="Layout.SwipeArea"
    >
      <Viewport.Content {...partProps['Viewport.Content']}>
        <Layout.Root {...propsRoot}>
          <Layout.Column
            {...propsFirst}
            open={isOpen}
            onOpenChange={(next: boolean, { reason }) => {
              addLog(`contacts open: ${String(next)}/${reason}`);
              setIsOpen(next);
            }}
          >
            <Page.Root {...partProps['Page.Root']}>
              <Viewport.Padding
                {...partProps['Viewport.Padding']}
                edge="block-start"
              />
              <List.Root {...partProps['List.Root']}>
                <List.Section {...partProps['List.Section']}>
                  <List.Group {...partProps['List.Group']}>
                    {names.map((name) => (
                      <List.Item
                        key={name}
                        {...partProps['List.Item']}
                      >
                        <List.Content {...partProps['List.Content']}>
                          <List.Title {...partProps['List.Title']}>
                            {name}
                          </List.Title>
                        </List.Content>
                      </List.Item>
                    ))}
                  </List.Group>
                </List.Section>
              </List.Root>
              <Viewport.Padding
                {...partProps['Viewport.Padding']}
                edge="block-end"
              />
            </Page.Root>
            <Layout.SwipeArea {...propsSwipeArea} />
          </Layout.Column>
          <Layout.Column
            key={keySecond}
            {...propsSecond}
          >
            <Page.Root
              {...partProps['Page.Root']}
              background="plain"
            />
          </Layout.Column>
        </Layout.Root>
      </Viewport.Content>
    </Component>
  );
};

/** `/layout/parts`: its root, background and columns. */
/**
 * `Layout.Inset`, outlined: a scroller of the app's own (not a page) in
 * the column next to a floating sidebar, its text clear of the sidebar.
 */
const InsetPart: FunctionComponent = () => {
  const id = 'layout-parts-inset';
  const [log, addLog] = useLog();
  const {
    controls,
    keyFirst,
    keySecond,
    propsFirst,
    propsRoot,
    propsSecond,
    state,
  } = useLayoutControls(id, addLog, {
    columns: insetColumns,
    isClosed: true,
  });
  // (After the layout's five, see `useLayoutControls`.)
  const external = useProvidedState(id)[5];
  const [control, props, insetState, insetKey] = usePropControl(
    propOptionsGuideInset,
    { external, isOpen: true, emphasize: 'outline', title: 'Layout.Inset' },
  );

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            'List.Content': [],
            'List.Group': [],
            'List.Item': [],
            'List.Root': [],
            'List.Section': [],
            'List.Title': [],
            'Page.Root': ['background'],
            'Toolbar.Root': ['placement'],
            'Toolbar.Title': [],
            'Viewport.BlockStart': [],
            'Viewport.Content': [],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState(id) },
  );

  return (
    <Component
      isExpanded
      isInline
      controls={[control, controls, partControls]}
      id={id}
      log={log}
      stage="tablet"
      state={[...state, insetState, partState]}
      title="Layout.Inset"
    >
      <Viewport.Content {...partProps['Viewport.Content']}>
        <Layout.Root {...propsRoot}>
          <Layout.Column
            key={keyFirst}
            {...propsFirst}
          >
            <Header.Root>
              <Viewport.BlockStart {...partProps['Viewport.BlockStart']}>
                <Toolbar.Root
                  {...partProps['Toolbar.Root']}
                  placement="block-start"
                >
                  <Toolbar.Title {...partProps['Toolbar.Title']}>
                    <span>Notes</span>
                  </Toolbar.Title>
                </Toolbar.Root>
              </Viewport.BlockStart>
              <Page.Root {...partProps['Page.Root']}>
                <Viewport.Padding
                  {...partProps['Viewport.Padding']}
                  edge="block-start"
                />
                <List.Root {...partProps['List.Root']}>
                  <List.Section {...partProps['List.Section']}>
                    <List.Group {...partProps['List.Group']}>
                      {names.slice(0, 6).map((name) => (
                        <List.Item
                          key={name}
                          {...partProps['List.Item']}
                        >
                          <List.Content {...partProps['List.Content']}>
                            <List.Title {...partProps['List.Title']}>
                              {name}
                            </List.Title>
                          </List.Content>
                        </List.Item>
                      ))}
                    </List.Group>
                  </List.Section>
                </List.Root>
                <Viewport.Padding
                  {...partProps['Viewport.Padding']}
                  edge="block-end"
                />
              </Page.Root>
            </Header.Root>
          </Layout.Column>
          <Layout.Column
            key={keySecond}
            {...propsSecond}
          >
            {/* (A scroller of the app's own, not a page: running under the
              sidebar, its text in the inset, clear of it.) */}
            <div className="layout-demo-scroller">
              <Layout.Inset
                key={insetKey}
                {...props}
              >
                <h3>Meeting Notes</h3>
                {names.map((name) => (
                  <p key={name}>
                    {name} shared an update, and the next steps were agreed.
                  </p>
                ))}
              </Layout.Inset>
            </div>
          </Layout.Column>
        </Layout.Root>
      </Viewport.Content>
    </Component>
  );
};

export const LayoutParts: FunctionComponent = () => (
  <>
    <ul className="demo-lead">
      <li>
        A root holding columns side by side, optionally with a background behind
        them.
      </li>
      <li>
        Each column is filled by its content: a{' '}
        <a href={publicUrl('page')}>Page</a>, a{' '}
        <a href={publicUrl('navigation')}>Navigation</a>, or a{' '}
        <a href={publicUrl('sidebar')}>Sidebar</a>.
      </li>
      <li>
        In the resizable column’s view, drag its divider, or focus it and use
        the arrow keys. On a phone, a column can be a{' '}
        <a href={publicUrl('drawer')}>Drawer</a> instead.
      </li>
    </ul>
    <ul className="demo-tree">
      <li className="demo-tree-context">
        <span>The app’s root, for example </span>
        <PartLink
          component="viewport"
          part="Viewport.Content"
        />
        <ul>
          <li>
            <PartLink part="Layout.Root" />
            <ul>
              <li>
                <PartLink part="Layout.Column" /> (several; a divider at a
                resizable one’s end)
                <ul>
                  <li>
                    <PartLink part="Layout.SwipeArea" /> (optional; shown at the
                    layout’s edge while the column is closed)
                  </li>
                  <li>
                    <PartLink part="Layout.Inset" /> (optional, anywhere in a
                    column; its content clear of a floating column)
                  </li>
                  <li className="demo-tree-context">
                    <span>Its content, for example </span>
                    <PartLink
                      component="header"
                      part="Header.Root"
                    />
                    <span>, a </span>
                    <PartLink
                      component="page"
                      part="Page.Root"
                    />
                  </li>
                </ul>
              </li>
            </ul>
          </li>
        </ul>
      </li>
    </ul>

    <Heading
      id="layout-root"
      level={2}
    >
      <code>Layout.Root</code>
    </Heading>
    <ul>
      <li>
        Lays its columns out in a row that fills its container (
        <code>height: 100%</code>). It clips them, which matters for a floating
        column.
      </li>
      <li>
        Draws a hairline between columns, except after a floating one. Setting{' '}
        <code>separators</code> to <code>false</code> removes it, for example
        over a picture behind them (a{' '}
        <PartLink
          component="viewport"
          part="Viewport.Background"
        />
        ).
      </li>
      <li>
        Renders a <code>div</code>.
      </li>
    </ul>
    <RootPart />
    <h3>Props</h3>
    <PropsTable rows={layoutRootRows} />

    <Heading
      id="layout-column"
      level={2}
    >
      <code>Layout.Column</code>
    </Heading>
    <ul>
      <li>
        Has a size (<code>defaultSize</code>, <code>size</code>), or is
        flexible. A divider at its end can make it resizable.
      </li>
      <li>
        Can float above the others (<code>floating</code>), or stay clear of a
        floating one (<code>clearFloating</code>).
      </li>
      <li>
        It’s the containing block for its fixed layers, so a header’s bar (in a{' '}
        <PartLink
          component="viewport"
          part="Viewport.BlockStart"
        />
        ) spans the column, not the screen.
      </li>
      <li>
        Renders a <code>div</code>.
      </li>
    </ul>
    <ColumnPart />
    <h3>Props</h3>
    <PropsTable rows={layoutColumnRows} />

    <Heading
      id="layout-swipearea"
      level={2}
    >
      <code>Layout.SwipeArea</code>
    </Heading>
    <ul>
      <li>
        Goes inside a column. While the column is closed, it’s a strip at the
        layout’s edge the column comes in from (<code>width</code>, 20px by
        default): its start, or its end for a last column.
      </li>
      <li>
        Dragging it pulls the column in under your finger. Let go past half its
        size, or with a fling, and the column opens (its{' '}
        <code>onOpenChange</code>, with <code>swipe</code>); otherwise it goes
        back. While the column is open, it renders nothing.
      </li>
      <li>
        Renders a <code>div</code>, in the layout.
      </li>
    </ul>
    <SwipeAreaPart />
    <h3>Props</h3>
    <PropsTable rows={layoutSwipeAreaRows} />

    <Heading
      id="layout-inset"
      level={2}
    >
      <code>Layout.Inset</code>
    </Heading>
    <ul>
      <li>
        Pads its start by the width of a floating column next to it, so what’s
        in it sits beside that column, not under it. Elsewhere, it adds nothing.
      </li>
      <li>
        A{' '}
        <PartLink
          component="page"
          part="Page.Root"
        />{' '}
        already does this for itself, and bars do too. Use an inset for content
        that isn’t in a page: a scroller of your own, as here, whose background
        still runs under the sidebar, or the pages of a{' '}
        <a href={publicUrl('pager')}>Pager</a> filling the screen.
      </li>
      <li>
        Renders a <code>div</code>, or another element with <code>render</code>.
      </li>
    </ul>
    <InsetPart />
    <h3>Props</h3>
    <PropsTable rows={layoutInsetRows} />
  </>
);

/** Its live views, also on the component's page of demos (and `/all`). */
export const layoutPartsDemos = [
  RootPart,
  ColumnPart,
  SwipeAreaPart,
  InsetPart,
];
