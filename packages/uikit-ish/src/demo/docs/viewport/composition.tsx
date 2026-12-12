import { Tabs as BaseTabs } from '@base-ui/react/tabs';
import { FunctionComponent, RefObject, useMemo, useRef, useState } from 'react';

import {
  ActivityIndicator,
  Button,
  CheckboxGroup,
  collapsedSelection,
  forwardClick,
  List,
  Symbol,
  TabBar,
  TextField,
  Toolbar,
  useScrollDirection,
  useViewportScroll,
  Viewport,
} from '../../../components/index.js';
import { CodeView } from '../../tooling/frame/code-view.js';
import { CodeAroundContext, Component } from '../../tooling/frame/component.js';
import { useLog } from '../../tooling/frame/log.js';
import { usePartControls } from '../../tooling/frame/prop-control.js';
import { useLabelledRef } from '../../tooling/frame/render-code.js';
import { useProvidedState } from '../../tooling/frame/state.js';
import {
  Contents,
  Heading,
  PartLink,
  type Section,
} from '../../tooling/guide/sections.js';
import { sfArrowDown, sfArrowUp, sfHeartFill } from '../../tooling/icons.js';
import { publicUrl } from '../../tooling/public-url.js';
import { messages } from '../list/content.js';
import { partPropMaps } from '../part-options.js';
import { phoneTabs, phoneTabValues } from '../tab-bar/tabs.js';
import { names, planets } from './content.js';

/* eslint-disable unicorn/no-incorrect-template-string-interpolation -- JSX braces in code samples, not interpolations */
const shellCode = `<Viewport.Provider>
  <TabBar.Root defaultValue="favorites">
    {/* The pages, scrolling. */}
    <Viewport.Content>
      <Viewport.Padding edge="block-start" />
      <TabBar.Panel value="favorites">…</TabBar.Panel>
      <TabBar.Panel value="recents">…</TabBar.Panel>
      …
      {/* Its end scrolling out from under the tab bar. */}
      <Viewport.Padding edge="block-end" />
    </Viewport.Content>
    {/* The bar, at the bottom; the keyboard covers it. */}
    <Viewport.BlockEnd keyboard="cover">
      <TabBar.List>…</TabBar.List>
    </Viewport.BlockEnd>
  </TabBar.Root>
</Viewport.Provider>`;

const messageCode = `<Viewport.Provider>
  {/* Its end kept clear of the keyboard: the last message stays in view. */}
  <Viewport.Content>
    <Viewport.Padding edge="block-start" />
    <List.Root>…</List.Root>
    <Viewport.Padding edge="block-end" />
  </Viewport.Content>
  {/* Pushed up by the keyboard (keyboard="push", the default); a toolbar
      in it spacing the field. */}
  <Viewport.BlockEnd>
    <Toolbar.Root>
      <TextField.Root>
        <TextField.Frame>
          <TextField.Control
            aria-label="Message"
            enterKeyHint="send"
            placeholder="Message"
          />
          <TextField.Clear />
        </TextField.Frame>
      </TextField.Root>
    </Toolbar.Root>
  </Viewport.BlockEnd>
</Viewport.Provider>`;

const collapseCode = `const contentRef = useRef<HTMLDivElement>(null);

// Tracking the content layer's scrolling, not the document's.
<Viewport.Provider scroller={contentRef}>
  <App contentRef={contentRef} />
</Viewport.Provider>

// In App (inside the provider):
const tabs = [
  ['favorites', 'Favorites', sfStarFill],
  ['recents', 'Recents', sfClockFill],
  ['contacts', 'Contacts', sfPersonCropCircleFill],
];
const tabValues = tabs.map(([tab]) => tab);
const { atTop, direction } = useScrollDirection();
const [value, setValue] = useState('contacts');
// Collapsed, its selected tab remains.
const [sections] = collapsedSelection([tabValues], value);

<TabBar.Root value={value} onValueChange={setValue}>
  <Viewport.Content ref={contentRef}>…</Viewport.Content>
  <Viewport.BlockEnd keyboard="cover">
    <TabBar.List expanded={atTop || direction !== 'down'}>
      <TabBar.Group visibleWhenCollapsed>
        <TabBar.Indicator />
        {tabs.map(([tab, label, icon], index) => (
          <TabBar.Tab
            key={tab}
            value={tab}
            visibleWhenCollapsed={sections?.tab === index}
          >
            …
          </TabBar.Tab>
        ))}
      </TabBar.Group>
    </TabBar.List>
  </Viewport.BlockEnd>
</TabBar.Root>`;

const toolbarCode = `const [selected, setSelected] = useState<string[]>([]);

<Viewport.Content>
  <Viewport.Padding edge="block-start" />
  <List.Root editing="leading">
    <List.Section>
      <CheckboxGroup
        value={selected}
        render={<List.Group />}
        onValueChange={setSelected}
      >
        <List.Item onClick={forwardClick('[role=checkbox]')}>
          <List.Leading>
            <List.Checkbox
              aria-label="Aaron"
              value="Aaron"
            />
          </List.Leading>
          <List.Content>
            <List.Title>Aaron</List.Title>
          </List.Content>
        </List.Item>
        …
      </CheckboxGroup>
    </List.Section>
  </List.Root>
  <Viewport.Padding edge="block-end" />
</Viewport.Content>
<Viewport.BlockEnd>
  <Toolbar.Root>
    <Toolbar.Leading />
    <Toolbar.Title>
      <span>{selected.length} Selected</span>
    </Toolbar.Title>
    <Toolbar.Trailing>
      <Toolbar.Button
        destructive
        disabled={selected.length === 0}
        onClick={…}
      >
        <Button.Label>Delete</Button.Label>
      </Toolbar.Button>
    </Toolbar.Trailing>
  </Toolbar.Root>
</Viewport.BlockEnd>`;

const tintCode = `const [isRecording, setIsRecording] = useState(false);

<Viewport.Content>
  <Viewport.Padding edge="block-start" />
  <List.Root>…</List.Root>
  <Viewport.Padding edge="block-end" />
</Viewport.Content>
{/* Recording: the bottom edge tinted red (at rest too). */}
<Viewport.BlockEnd
  edgeTint={isRecording ? 'rgb(255 59 48 / 35%)' : undefined}
>
  <Toolbar.Root>
    <Toolbar.Leading />
    <Toolbar.Title>
      <span>{isRecording ? 'Recording…' : '12 Recordings'}</span>
    </Toolbar.Title>
    <Toolbar.Trailing>
      <Toolbar.Button
        destructive={isRecording}
        onClick={() => setIsRecording((current) => !current)}
      >
        <Button.Label>{isRecording ? 'Stop' : 'Record'}</Button.Label>
      </Toolbar.Button>
    </Toolbar.Trailing>
  </Toolbar.Root>
</Viewport.BlockEnd>`;

const refreshCode = `const contentRef = useRef<HTMLDivElement>(null);

// Tracking the content layer's scrolling, not the document's.
<Viewport.Provider scroller={contentRef}>
  <App contentRef={contentRef} />
</Viewport.Provider>

// In App (inside the provider):
// Pulled this far past the top (px), released, it refreshes.
const refreshDistance = 60;
const [rows, setRows] = useState(names);
const [isRefreshing, setIsRefreshing] = useState(false);
// How far it's pulled (px; past the top: negative), for the spinner.
const [pull, setPull] = useState(0);
// Released past the distance: refreshing.
const isArmed = useRef(false);

useViewportScroll(({ isHeld, overscroll }) => {
  setPull(overscroll);
  // (Refreshing: not again, pulled meanwhile, e.g. by a wheel's inertia.)
  if (isHeld) {
    isArmed.current = !isRefreshing && -overscroll >= refreshDistance;
    return;
  }
  if (!isArmed.current || isRefreshing) return;
  isArmed.current = false;
  setIsRefreshing(true);
  setTimeout(() => {
    setRows((current) => [\`New Contact \${current.length + 1}\`, ...current]);
    setIsRefreshing(false);
  }, 1500);
});

{/* Beneath the content layer (before it), coming out past its start;
    kept shown while refreshing, the content making room for it. */}
<Viewport.Overscroll
  className="pull"
  open={isRefreshing}
  safeArea="inline"
>
  {/* Pulled, turning along (a turn to the refresh distance);
      refreshing, spinning on from there. */}
  <ActivityIndicator
    display={isRefreshing ? 'animate' : 'reset'}
    progress={-pull / refreshDistance}
  />
</Viewport.Overscroll>
<Viewport.Content ref={contentRef}>
  <Viewport.Padding edge="block-start" />
  <List.Root>…{/* rows */}</List.Root>
  <Viewport.Padding edge="block-end" />
</Viewport.Content>

/* Its pull's progress (0 to 1 of its size; open, 1): fading in. */
.pull {
  display: flex;
  justify-content: center;
  padding: 12px 16px;
  opacity: var(--uikit-viewport-overscroll-progress);
}`;

const pagesCode = `const contentRef = useRef<HTMLDivElement>(null);

<Viewport.Provider scroller={contentRef}>
  <App contentRef={contentRef} />
</Viewport.Provider>

// In App (inside the provider):
// Pulled this far past an end (px), released, it turns the page.
const turnDistance = 80;
const [index, setIndex] = useState(0);
// The way it was turned: the page coming in from below (next) or above.
const [turned, setTurned] = useState();
const [overscroll, setOverscroll] = useState(0);
// Released past the distance: the page turned to (-1, 1), or none.
const turn = useRef(0);
const [isHeld, setIsHeld] = useState(false);
const [name, facts] = planets[index];
const previous = planets[index - 1]?.[0];
const next = planets[index + 1]?.[0];

useViewportScroll(({ isHeld: isHeldNow, overscroll: by }) => {
  setOverscroll(by);
  setIsHeld(isHeldNow);
  if (isHeldNow) {
    turn.current = 0;
    if (previous && by <= -turnDistance) turn.current = -1;
    if (next && by >= turnDistance) turn.current = 1;
    return;
  }
  // Released past the distance: turned at once, at its top (ending the old
  // page's bounce back), the new page sliding in on from the pull.
  if (turn.current === 0) return;
  setIndex(index + turn.current);
  setTurned(turn.current < 0 ? 'previous' : 'next');
  turn.current = 0;
  contentRef.current?.scrollTo({ top: 0 });
});

{/* Beneath the content layer (before it), coming out past its ends. */}
{previous && (
  <Viewport.Overscroll
    className="pull"
    data-armed={overscroll <= -turnDistance ? '' : undefined}
    data-released={isHeld ? undefined : ''}
    safeArea="inline"
  >
    <Symbol className="pull-arrow" icon={sfArrowDown} />
    {previous}
  </Viewport.Overscroll>
)}
{next && (
  <Viewport.Overscroll
    className="pull"
    data-armed={overscroll >= turnDistance ? '' : undefined}
    data-released={isHeld ? undefined : ''}
    edge="block-end"
    safeArea="inline"
  >
    <Symbol className="pull-arrow" icon={sfArrowUp} />
    {next}
  </Viewport.Overscroll>
)}
<Viewport.Content ref={contentRef}>
  <Viewport.Padding edge="block-start" />
  {/* A page each (its key): sliding in the way it was turned. Pluto's, not
      one of the eight: a night sky, and its heart. */}
  <List.Root
    key={name}
    className="page"
    data-color-scheme={name === 'Pluto' ? 'dark' : undefined}
    data-turned={turned}
  >
    <List.Section>
      <List.Header prominence="extraProminent">
        <List.Title render={<h2 />}>
          {name}
          {name === 'Pluto' ? <Symbol icon={sfHeartFill} /> : null}
        </List.Title>
      </List.Header>
      <List.Group>…{/* facts */}</List.Group>
    </List.Section>
  </List.Root>
  <Viewport.Padding edge="block-end" />
</Viewport.Content>

/* Its pull's progress (0 to 1 of its size): fading in; armed, its arrow
   turned. */
.pull {
  display: flex;
  justify-content: center;
  padding: 12px 16px;
  gap: 6px;
  opacity: var(--uikit-viewport-overscroll-progress);
}

.pull-arrow {
  transition: rotate 200ms;
}

.pull[data-armed] > .pull-arrow {
  rotate: 180deg;
}

/* Released: gone at once (the page may have turned, its name changing
   while it snaps back). */
.pull[data-released] {
  opacity: 0;
}

/* Turned: the page sliding in from below (next) or above (previous). */
.page[data-turned='next'] {
  animation: page-in 400ms ease-out;
}

.page[data-turned='previous'] {
  animation: page-in 400ms ease-out;
  --page-from: -1;
}

@keyframes page-in {
  from {
    opacity: 0;
    translate: 0 calc(var(--page-from, 1) * 100px);
  }
}

/* Pluto's: a night sky (its rows dark: data-color-scheme). */
.page[data-color-scheme='dark'] {
  border-radius: 26px;
  margin: 0 8px;
  background:
    radial-gradient(circle at 20% 30%, #fff 1px, transparent 2px),
    radial-gradient(circle at 70% 12%, #fff 1px, transparent 2px),
    radial-gradient(circle at 85% 60%, #fff 1px, transparent 2px),
    radial-gradient(circle at 40% 80%, #fff 1px, transparent 2px),
    radial-gradient(circle at 95% 82%, #fff 1px, transparent 2px),
    #0b0b1e;
  color: #fff;
  padding-block: 8px;
}

/* Its rows: the sky showing through. */
.page[data-color-scheme='dark'] {
  --uikit-list-group-background: rgb(255 255 255 / 8%);
}

/* Its heart: Tombaugh Regio's pale ice. */
.page[data-color-scheme='dark'] h2 > .uikit-symbol {
  margin-inline-start: 0.25em;
  color: #f2d9c8;
}`;
/* eslint-enable unicorn/no-incorrect-template-string-interpolation */

/** An app's shell: pages in the content layer, a tab bar at the bottom. */
const Shell: FunctionComponent = () => {
  const [log, addLog] = useLog();

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            Symbol: ['icon'],
            'List.Content': [],
            'List.Detail': [],
            'List.Group': [],
            'List.Item': [],
            'List.Root': [],
            'List.Section': [],
            'List.Title': [],
            'List.Trailing': [],
            'TabBar.Group': [],
            'TabBar.Icon': [],
            'TabBar.Indicator': [],
            'TabBar.Label': [],
            'TabBar.List': [],
            'TabBar.Panel': ['value'],
            'TabBar.Root': ['defaultValue', 'onValueChange'],
            'TabBar.Tab': ['value'],
            'Viewport.BlockEnd': ['keyboard'],
            'Viewport.Content': [],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState('viewport-composition-shell') },
  );

  return (
    <Component
      isInline
      controls={[partControls]}
      id="viewport-composition-shell"
      log={log}
      stage="phone"
      state={[partState]}
      title="Viewport with a tab bar"
    >
      <TabBar.Root
        {...partProps['TabBar.Root']}
        defaultValue="favorites"
        onValueChange={(
          value: unknown,
          { reason }: BaseTabs.Root.ChangeEventDetails,
        ) => addLog(`value change: ${String(value)}/${reason}`)}
      >
        <Viewport.Content {...partProps['Viewport.Content']}>
          <Viewport.Padding
            {...partProps['Viewport.Padding']}
            edge="block-start"
          />
          {phoneTabs.map(([tab, label]) => (
            <TabBar.Panel
              key={tab}
              {...partProps['TabBar.Panel']}
              value={tab}
            >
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
                        <List.Trailing {...partProps['List.Trailing']}>
                          <List.Detail {...partProps['List.Detail']}>
                            {label}
                          </List.Detail>
                        </List.Trailing>
                      </List.Item>
                    ))}
                  </List.Group>
                </List.Section>
              </List.Root>
            </TabBar.Panel>
          ))}
          <Viewport.Padding
            {...partProps['Viewport.Padding']}
            edge="block-end"
          />
        </Viewport.Content>
        <Viewport.BlockEnd
          {...partProps['Viewport.BlockEnd']}
          keyboard="cover"
        >
          <TabBar.List {...partProps['TabBar.List']}>
            <TabBar.Group {...partProps['TabBar.Group']}>
              <TabBar.Indicator {...partProps['TabBar.Indicator']} />
              {phoneTabs.map(([tab, label, icon]) => (
                <TabBar.Tab
                  key={tab}
                  {...partProps['TabBar.Tab']}
                  value={tab}
                >
                  <TabBar.Icon {...partProps['TabBar.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={icon}
                    />
                  </TabBar.Icon>
                  <TabBar.Label {...partProps['TabBar.Label']}>
                    {label}
                  </TabBar.Label>
                </TabBar.Tab>
              ))}
            </TabBar.Group>
          </TabBar.List>
        </Viewport.BlockEnd>
      </TabBar.Root>
    </Component>
  );
};

/** A conversation: messages, a message field above the keyboard. */
const Message: FunctionComponent = () => {
  const [log, addLog] = useLog();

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
            'List.Text': ['lines'],
            'List.Title': [],
            'TextField.Clear': [],
            'TextField.Control': [
              'aria-label',
              'enterKeyHint',
              'onKeyDown',
              'placeholder',
            ],
            'TextField.Frame': [],
            'TextField.Root': [],
            'Toolbar.Root': [],
            'Viewport.BlockEnd': [],
            'Viewport.Content': [],
            'Viewport.Padding': ['edge'],
            'Viewport.Provider': [],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState('viewport-composition-message') },
  );

  return (
    <Component
      hasInputGuards
      isInline
      controls={[partControls]}
      id="viewport-composition-message"
      log={log}
      stage="phone"
      state={[partState]}
      title="Viewport with a message field"
    >
      {/* Tracking the keyboard over its screen (see Viewport.Provider). */}
      <Viewport.Provider {...partProps['Viewport.Provider']}>
        <Viewport.Content {...partProps['Viewport.Content']}>
          <Viewport.Padding
            {...partProps['Viewport.Padding']}
            edge="block-start"
          />
          <List.Root {...partProps['List.Root']}>
            <List.Section {...partProps['List.Section']}>
              <List.Group {...partProps['List.Group']}>
                {messages.map(({ from, preview }) => (
                  <List.Item
                    key={from}
                    {...partProps['List.Item']}
                  >
                    <List.Content {...partProps['List.Content']}>
                      <List.Title {...partProps['List.Title']}>
                        {from}
                      </List.Title>
                      <List.Text
                        {...partProps['List.Text']}
                        lines={3}
                      >
                        {preview}
                      </List.Text>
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
        </Viewport.Content>
        <Viewport.BlockEnd {...partProps['Viewport.BlockEnd']}>
          <Toolbar.Root {...partProps['Toolbar.Root']}>
            <TextField.Root {...partProps['TextField.Root']}>
              <TextField.Frame {...partProps['TextField.Frame']}>
                <TextField.Control
                  {...partProps['TextField.Control']}
                  aria-label="Message"
                  enterKeyHint="send"
                  placeholder="Message"
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    addLog(`send: ${event.currentTarget.value}`);
                    event.currentTarget.value = '';
                  }}
                />
                <TextField.Clear {...partProps['TextField.Clear']} />
              </TextField.Frame>
            </TextField.Root>
          </Toolbar.Root>
        </Viewport.BlockEnd>
      </Viewport.Provider>
    </Component>
  );
};

/**
 * A tab bar collapsing while the content layer scrolls down: the scroll
 * direction inside a provider tracking it (see `Collapse`).
 */
const CollapseView: FunctionComponent<{
  contentRef: RefObject<HTMLDivElement | null>;
  screenRef: RefObject<HTMLDivElement | null>;
}> = ({ screenRef, contentRef }) => {
  const { atTop, direction } = useScrollDirection();
  const [value, setValue] = useState('contacts');
  // Collapsed, its selected tab remains.
  const [sections] = collapsedSelection([phoneTabValues], value);

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps({
          Symbol: ['icon'],
          'List.Content': [],
          'List.Group': [],
          'List.Item': [],
          'List.Root': [],
          'List.Section': [],
          'List.Title': [],
          'TabBar.Group': [],
          'TabBar.Icon': [],
          'TabBar.Indicator': [],
          'TabBar.Label': [],
          'TabBar.List': ['collapsed'],
          'TabBar.Panel': ['value'],
          'TabBar.Root': ['onValueChange', 'value'],
          'TabBar.Tab': ['value', 'visibleWhenCollapsed'],
          'Viewport.BlockEnd': ['keyboard'],
          'Viewport.Content': ['ref'],
          'Viewport.Padding': ['edge'],
        }),
      [],
    ),
    { provided: useProvidedState('viewport-composition-collapse') },
  );

  return (
    <Component
      isInline
      controls={[partControls]}
      id="viewport-composition-collapse"
      screenRef={screenRef}
      stage="phone"
      state={[partState]}
      title="Viewport collapsing a tab bar"
    >
      <TabBar.Root
        {...partProps['TabBar.Root']}
        value={value}
        onValueChange={setValue}
      >
        <Viewport.Content
          {...partProps['Viewport.Content']}
          ref={contentRef}
        >
          <Viewport.Padding
            {...partProps['Viewport.Padding']}
            edge="block-start"
          />
          <TabBar.Panel
            {...partProps['TabBar.Panel']}
            value="contacts"
          >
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
          </TabBar.Panel>
          {/* (Following the bar as it collapses.) */}
          <Viewport.Padding
            {...partProps['Viewport.Padding']}
            edge="block-end"
          />
        </Viewport.Content>
        <Viewport.BlockEnd
          {...partProps['Viewport.BlockEnd']}
          keyboard="cover"
        >
          <TabBar.List
            {...partProps['TabBar.List']}
            expanded={atTop || direction !== 'down'}
          >
            <TabBar.Group
              {...partProps['TabBar.Group']}
              visibleWhenCollapsed
            >
              <TabBar.Indicator {...partProps['TabBar.Indicator']} />
              {phoneTabs.map(([tab, label, icon], index) => (
                <TabBar.Tab
                  key={tab}
                  {...partProps['TabBar.Tab']}
                  value={tab}
                  visibleWhenCollapsed={sections?.tab === index}
                >
                  <TabBar.Icon {...partProps['TabBar.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={icon}
                    />
                  </TabBar.Icon>
                  <TabBar.Label {...partProps['TabBar.Label']}>
                    {label}
                  </TabBar.Label>
                </TabBar.Tab>
              ))}
            </TabBar.Group>
          </TabBar.List>
        </Viewport.BlockEnd>
      </TabBar.Root>
    </Component>
  );
};

/** `CollapseView`, in a provider tracking its screen's content layer. */
const Collapse: FunctionComponent = () => {
  const contentRef = useLabelledRef<HTMLDivElement>(
    'contentRef',
    'HTMLDivElement',
  );
  const screenRef = useRef<HTMLDivElement>(null);

  // (In the code: the provider as the app writes it, around the stage's.)
  const around = useMemo(
    () => <Viewport.Provider scroller={contentRef} />,
    [contentRef],
  );

  return (
    <Viewport.Provider
      screen={screenRef}
      scroller={contentRef}
    >
      <CodeAroundContext.Provider value={around}>
        <CollapseView
          contentRef={contentRef}
          screenRef={screenRef}
        />
      </CodeAroundContext.Provider>
    </Viewport.Provider>
  );
};

// Pulled this far past the top (px), released, it refreshes.
const refreshDistance = 60;

/**
 * Contacts refreshed by pulling past the top (and releasing): an activity
 * indicator over the content coming in with the pull, spinning while
 * refreshing (inside a provider tracking the content layer, see `Refresh`).
 */
const RefreshView: FunctionComponent<{
  contentRef: RefObject<HTMLDivElement | null>;
  screenRef: RefObject<HTMLDivElement | null>;
}> = ({ screenRef, contentRef }) => {
  const [log, addLog] = useLog();
  const [rows, setRows] = useState<readonly string[]>(names);
  const [scroll, setScroll] = useState({ isHeld: false, overscroll: 0 });
  const [isRefreshing, setIsRefreshing] = useState(false);
  // Released past the distance: refreshing.
  const isArmed = useRef(false);

  useViewportScroll(({ isHeld, overscroll }) => {
    setScroll({ isHeld, overscroll });
    // (Refreshing: not again, pulled meanwhile, e.g. by a wheel's inertia.)
    if (isHeld) {
      isArmed.current = !isRefreshing && -overscroll >= refreshDistance;
      return;
    }
    if (!isArmed.current || isRefreshing) return;
    isArmed.current = false;
    setIsRefreshing(true);
    addLog('refreshing');
    setTimeout(() => {
      setRows((current) => [
        `New Contact ${String(current.length - names.length + 1)}`,
        ...current,
      ]);
      setIsRefreshing(false);
      addLog('refreshed');
    }, 1500);
  });

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            ActivityIndicator: ['display', 'progress'],
            'List.Content': [],
            'List.Group': [],
            'List.Item': [],
            'List.Root': [],
            'List.Section': [],
            'List.Title': [],
            'Viewport.Content': ['ref'],
            'Viewport.Overscroll': ['className', 'open', 'safeArea'],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState('viewport-composition-refresh') },
  );

  return (
    <Component
      containsOverscroll
      isInline
      controls={[partControls]}
      id="viewport-composition-refresh"
      log={log}
      screenRef={screenRef}
      stage="phone"
      state={[partState]}
      title="Viewport pulled to refresh"
      diagnostics={
        <dl className="viewport-demo-metrics">
          <dt>overscroll</dt>
          <dd>{Math.round(scroll.overscroll)}px</dd>
          <dt>isHeld</dt>
          <dd>{String(scroll.isHeld)}</dd>
          <dt>armed</dt>
          <dd>
            {String(scroll.isHeld && -scroll.overscroll >= refreshDistance)}
          </dd>
        </dl>
      }
    >
      <>
        {/* Beneath the content layer (before it), coming out past its
            start; kept shown while refreshing, the content making room for
            it. */}
        <Viewport.Overscroll
          {...partProps['Viewport.Overscroll']}
          className="viewport-demo-pull"
          open={isRefreshing}
          safeArea="inline"
        >
          {/* Pulled, turning along (a turn to the refresh distance);
              refreshing, spinning on from there. */}
          <ActivityIndicator
            {...partProps.ActivityIndicator}
            display={isRefreshing ? 'animate' : 'reset'}
            progress={-scroll.overscroll / refreshDistance}
          />
        </Viewport.Overscroll>
        <Viewport.Content
          {...partProps['Viewport.Content']}
          ref={contentRef}
        >
          <Viewport.Padding
            {...partProps['Viewport.Padding']}
            edge="block-start"
          />
          <List.Root {...partProps['List.Root']}>
            <List.Section {...partProps['List.Section']}>
              <List.Group {...partProps['List.Group']}>
                {rows.map((name) => (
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
        </Viewport.Content>
      </>
    </Component>
  );
};

/** `RefreshView`, in a provider tracking its screen's content layer. */
const Refresh: FunctionComponent = () => {
  const contentRef = useLabelledRef<HTMLDivElement>(
    'contentRef',
    'HTMLDivElement',
  );
  const screenRef = useRef<HTMLDivElement>(null);

  // (In the code: the provider as the app writes it, around the stage's.)
  const around = useMemo(
    () => <Viewport.Provider scroller={contentRef} />,
    [contentRef],
  );

  return (
    <Viewport.Provider
      screen={screenRef}
      scroller={contentRef}
    >
      <CodeAroundContext.Provider value={around}>
        <RefreshView
          contentRef={contentRef}
          screenRef={screenRef}
        />
      </CodeAroundContext.Provider>
    </Viewport.Provider>
  );
};

// Pulled this far past an end (px), released, it turns the page.
const turnDistance = 80;

/**
 * The planets, a page each, turned by pulling past an end (and releasing):
 * on past the end, the next; back past the start, the previous; a hint at
 * the edge coming in with the pull (inside a provider tracking the content
 * layer, see `Pages`).
 */
const PagesView: FunctionComponent<{
  contentRef: RefObject<HTMLDivElement | null>;
  screenRef: RefObject<HTMLDivElement | null>;
}> = ({ screenRef, contentRef }) => {
  const [log, addLog] = useLog();
  const [index, setIndex] = useState(0);
  // The way it was turned: the page coming in from below (next) or above.
  const [turned, setTurned] = useState<'next' | 'previous'>();
  const [scroll, setScroll] = useState({ isHeld: false, overscroll: 0 });
  // Released past the distance: the page turned to (-1, 1), or none.
  const turn = useRef(0);
  const [name, facts] = planets[index] ?? ['', []];
  const previous = planets[index - 1]?.[0];
  const next = planets[index + 1]?.[0];
  const { overscroll } = scroll;

  useViewportScroll(({ isHeld, overscroll: by }) => {
    setScroll({ isHeld, overscroll: by });
    if (isHeld) {
      turn.current = 0;
      if (previous && by <= -turnDistance) turn.current = -1;
      if (next && by >= turnDistance) turn.current = 1;
      return;
    }
    // Released past the distance: turned at once, at its top (ending the
    // old page's bounce back), the new page sliding in on from the pull.
    if (turn.current === 0) return;
    addLog(`turned to: ${String(turn.current < 0 ? previous : next)}`);
    setIndex(index + turn.current);
    setTurned(turn.current < 0 ? 'previous' : 'next');
    turn.current = 0;
    contentRef.current?.scrollTo({ top: 0 });
  });

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            Symbol: ['className', 'icon'],
            'List.Content': [],
            'List.Group': [],
            'List.Header': ['prominence'],
            'List.Item': [],
            'List.Root': ['className', 'data-color-scheme', 'data-turned'],
            'List.Section': [],
            'List.Title': ['render'],
            'Viewport.Content': ['ref'],
            'Viewport.Overscroll': [
              'className',
              'data-armed',
              'data-released',
              'edge',
              'safeArea',
            ],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState('viewport-composition-pages') },
  );

  return (
    <Component
      containsOverscroll
      isInline
      controls={[partControls]}
      id="viewport-composition-pages"
      log={log}
      screenRef={screenRef}
      stage="phone"
      state={[partState]}
      title="Viewport pulled to turn pages"
      diagnostics={
        <dl className="viewport-demo-metrics">
          <dt>overscroll</dt>
          <dd>{Math.round(overscroll)}px</dd>
          <dt>isHeld</dt>
          <dd>{String(scroll.isHeld)}</dd>
          <dt>page</dt>
          <dd>{name}</dd>
        </dl>
      }
    >
      <>
        {/* Beneath the content layer (before it), coming out past its
            ends. */}
        {previous && (
          <Viewport.Overscroll
            {...partProps['Viewport.Overscroll']}
            className="viewport-demo-pull"
            data-armed={overscroll <= -turnDistance ? '' : undefined}
            data-released={scroll.isHeld ? undefined : ''}
            safeArea="inline"
          >
            <Symbol
              {...partProps.Symbol}
              className="viewport-demo-pull-arrow"
              icon={sfArrowDown}
            />
            {previous}
          </Viewport.Overscroll>
        )}
        {next && (
          <Viewport.Overscroll
            {...partProps['Viewport.Overscroll']}
            className="viewport-demo-pull"
            data-armed={overscroll >= turnDistance ? '' : undefined}
            data-released={scroll.isHeld ? undefined : ''}
            edge="block-end"
            safeArea="inline"
          >
            <Symbol
              {...partProps.Symbol}
              className="viewport-demo-pull-arrow"
              icon={sfArrowUp}
            />
            {next}
          </Viewport.Overscroll>
        )}
        <Viewport.Content
          {...partProps['Viewport.Content']}
          ref={contentRef}
        >
          <Viewport.Padding
            {...partProps['Viewport.Padding']}
            edge="block-start"
          />
          {/* A page each (its key): sliding in the way it was turned.
              Pluto's, not one of the eight: a night sky, and its heart. */}
          <List.Root
            key={name}
            {...partProps['List.Root']}
            className="viewport-demo-page"
            data-color-scheme={name === 'Pluto' ? 'dark' : undefined}
            data-turned={turned}
          >
            <List.Section {...partProps['List.Section']}>
              <List.Header
                {...partProps['List.Header']}
                prominence="extraProminent"
              >
                <List.Title
                  {...partProps['List.Title']}
                  render={<h2 />}
                >
                  {name}
                  {name === 'Pluto' ? (
                    <Symbol
                      {...partProps.Symbol}
                      icon={sfHeartFill}
                    />
                  ) : null}
                </List.Title>
              </List.Header>
              <List.Group {...partProps['List.Group']}>
                {facts.map((fact) => (
                  <List.Item
                    key={fact}
                    {...partProps['List.Item']}
                  >
                    <List.Content {...partProps['List.Content']}>
                      <List.Title {...partProps['List.Title']}>
                        {fact}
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
        </Viewport.Content>
      </>
    </Component>
  );
};

/** `PagesView`, in a provider tracking its screen's content layer. */
const Pages: FunctionComponent = () => {
  const contentRef = useLabelledRef<HTMLDivElement>(
    'contentRef',
    'HTMLDivElement',
  );
  const screenRef = useRef<HTMLDivElement>(null);

  // (In the code: the provider as the app writes it, around the stage's.)
  const around = useMemo(
    () => <Viewport.Provider scroller={contentRef} />,
    [contentRef],
  );

  return (
    <Viewport.Provider
      screen={screenRef}
      scroller={contentRef}
    >
      <CodeAroundContext.Provider value={around}>
        <PagesView
          contentRef={contentRef}
          screenRef={screenRef}
        />
      </CodeAroundContext.Provider>
    </Viewport.Provider>
  );
};

/** A list's selection, acted on by a toolbar at the bottom. */
const Selection: FunctionComponent = () => {
  const [log, addLog] = useLog();
  const [rows, setRows] = useState<readonly string[]>(names);
  const [selected, setSelected] = useState<string[]>([]);

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            CheckboxGroup: ['onValueChange', 'render', 'value'],
            'Button.Label': [],
            'List.Checkbox': ['aria-label', 'value'],
            'List.Content': [],
            'List.Group': [],
            'List.Item': ['onClick'],
            'List.Leading': [],
            'List.Root': ['editing'],
            'List.Section': [],
            'List.Title': [],
            'Toolbar.Button': ['destructive', 'disabled', 'onClick'],
            'Toolbar.Leading': [],
            'Toolbar.Root': [],
            'Toolbar.Title': [],
            'Toolbar.Trailing': [],
            'Viewport.BlockEnd': [],
            'Viewport.Content': [],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState('viewport-composition-toolbar') },
  );

  return (
    <Component
      isInline
      controls={[partControls]}
      id="viewport-composition-toolbar"
      log={log}
      stage="phone"
      state={[partState]}
      title="Viewport with a toolbar"
    >
      <>
        <Viewport.Content {...partProps['Viewport.Content']}>
          <Viewport.Padding
            {...partProps['Viewport.Padding']}
            edge="block-start"
          />
          <List.Root
            {...partProps['List.Root']}
            editing="leading"
          >
            <List.Section {...partProps['List.Section']}>
              <CheckboxGroup
                {...partProps.CheckboxGroup}
                render={<List.Group {...partProps['List.Group']} />}
                value={selected}
                onValueChange={(value: string[]) => setSelected(value)}
              >
                {rows.map((name) => (
                  <List.Item
                    key={name}
                    {...partProps['List.Item']}
                    onClick={forwardClick('[role=checkbox]')}
                  >
                    <List.Leading {...partProps['List.Leading']}>
                      <List.Checkbox
                        {...partProps['List.Checkbox']}
                        aria-label={name}
                        value={name}
                      />
                    </List.Leading>
                    <List.Content {...partProps['List.Content']}>
                      <List.Title {...partProps['List.Title']}>
                        {name}
                      </List.Title>
                    </List.Content>
                  </List.Item>
                ))}
              </CheckboxGroup>
            </List.Section>
          </List.Root>
          <Viewport.Padding
            {...partProps['Viewport.Padding']}
            edge="block-end"
          />
        </Viewport.Content>
        <Viewport.BlockEnd {...partProps['Viewport.BlockEnd']}>
          <Toolbar.Root {...partProps['Toolbar.Root']}>
            <Toolbar.Leading {...partProps['Toolbar.Leading']} />
            <Toolbar.Title {...partProps['Toolbar.Title']}>
              <span>{selected.length} Selected</span>
            </Toolbar.Title>
            <Toolbar.Trailing {...partProps['Toolbar.Trailing']}>
              <Toolbar.Button
                {...partProps['Toolbar.Button']}
                destructive
                disabled={selected.length === 0}
                onClick={() => {
                  addLog(`delete: ${selected.join(', ')}`);
                  setRows((current) =>
                    current.filter((name) => !selected.includes(name)),
                  );
                  setSelected([]);
                }}
              >
                <Button.Label {...partProps['Button.Label']}>
                  Delete
                </Button.Label>
              </Toolbar.Button>
            </Toolbar.Trailing>
          </Toolbar.Root>
        </Viewport.BlockEnd>
      </>
    </Component>
  );
};

/** Recording: the bottom edge tinted while it goes on (see `edgeTint`). */
const Tint: FunctionComponent = () => {
  const [log, addLog] = useLog();
  const [isRecording, setIsRecording] = useState(false);

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            'Button.Label': [],
            'List.Content': [],
            'List.Group': [],
            'List.Item': [],
            'List.Root': [],
            'List.Section': [],
            'List.Title': [],
            'Toolbar.Button': ['destructive', 'onClick'],
            'Toolbar.Leading': [],
            'Toolbar.Root': [],
            'Toolbar.Title': [],
            'Toolbar.Trailing': [],
            'Viewport.BlockEnd': ['edgeTint'],
            'Viewport.Content': [],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState('viewport-composition-tint') },
  );

  return (
    <Component
      isInline
      controls={[partControls]}
      id="viewport-composition-tint"
      log={log}
      stage="phone"
      state={[partState]}
      title="Viewport with a tinted edge"
    >
      <>
        <Viewport.Content {...partProps['Viewport.Content']}>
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
        </Viewport.Content>
        <Viewport.BlockEnd
          {...partProps['Viewport.BlockEnd']}
          edgeTint={isRecording ? 'rgb(255 59 48 / 35%)' : undefined}
        >
          <Toolbar.Root {...partProps['Toolbar.Root']}>
            <Toolbar.Leading {...partProps['Toolbar.Leading']} />
            <Toolbar.Title {...partProps['Toolbar.Title']}>
              <span>
                {isRecording
                  ? 'Recording…'
                  : `${String(names.length)} Recordings`}
              </span>
            </Toolbar.Title>
            <Toolbar.Trailing {...partProps['Toolbar.Trailing']}>
              <Toolbar.Button
                {...partProps['Toolbar.Button']}
                destructive={isRecording}
                onClick={() => {
                  addLog(isRecording ? 'stop' : 'record');
                  setIsRecording((current) => !current);
                }}
              >
                <Button.Label {...partProps['Button.Label']}>
                  {isRecording ? 'Stop' : 'Record'}
                </Button.Label>
              </Toolbar.Button>
            </Toolbar.Trailing>
          </Toolbar.Root>
        </Viewport.BlockEnd>
      </>
    </Component>
  );
};

/** The page's sections (its headings' ids), listed at its top. */
const sections: readonly Section[] = [
  ['an-app-shell-with-a-tab-bar', 'An app shell with a tab bar'],
  ['a-message-field-over-the-keyboard', 'A message field over the keyboard'],
  ['a-bar-collapsing-on-scroll', 'A bar collapsing on scroll'],
  ['a-bottom-toolbar-over-a-list', 'A bottom toolbar over a list'],
  ['a-tinted-edge', 'A tinted edge'],
  ['pulling-to-refresh', 'Pulling to refresh'],
  ['pulling-to-turn-pages', 'Pulling to turn pages'],
];

/** `/viewport/composition`: the viewport around an app's pages and bars. */
export const ViewportComposition: FunctionComponent = () => (
  <>
    <Contents sections={sections} />
    <ul className="demo-lead">
      <li>
        On this page, each phone screen contains its fixed layers (it has a{' '}
        <code>transform</code>). In an app, they’re fixed to the window.
      </li>
      <li>
        The on-screen keyboard only shows on devices that have one. On a phone,
        the bars here move with it.
      </li>
    </ul>

    <Heading
      id="an-app-shell-with-a-tab-bar"
      level={2}
    >
      An app shell with a tab bar
    </Heading>
    <ul>
      <li>
        An app’s shell: its sections’ pages in the content layer, and the tab
        bar floating above them at the bottom.
      </li>
      <li>
        The keyboard covers the tab bar (<code>keyboard=&quot;cover&quot;</code>
        ).
      </li>
      <li>
        For panels as pages with headers, see the{' '}
        <a href={publicUrl('tab-bar/composition')}>Tab Bar’s composition</a>.
      </li>
      <li>
        <strong>Library:</strong> the content layer (
        <PartLink
          component="viewport"
          part="Viewport.Content"
        />
        ), the bottom anchor (
        <PartLink
          component="viewport"
          part="Viewport.BlockEnd"
        />
        ) holding the tab bar, and the keyboard covering it (
        <code>keyboard=&quot;cover&quot;</code>).
      </li>
      <li>
        <strong>Demo:</strong> the sections and their rows.
      </li>
    </ul>
    <CodeView code={shellCode} />
    <Shell />

    <Heading
      id="a-message-field-over-the-keyboard"
      level={2}
    >
      A message field over the keyboard
    </Heading>
    <ul>
      <li>
        A message field at the bottom that the keyboard pushes up (the default
        for{' '}
        <PartLink
          component="viewport"
          part="Viewport.BlockEnd"
        />
        ).
      </li>
      <li>
        The content layer keeps its end clear of the keyboard (its default), so
        the last message stays in view. The conversation still shows behind the
        keyboard where that’s see-through.
      </li>
      <li>
        The field sits in a{' '}
        <PartLink
          component="toolbar"
          part="Toolbar.Root"
        />{' '}
        inside the anchor. The toolbar spaces it, and the field fills the
        toolbar’s free space, as any text field in a toolbar does. The app adds
        no styles of its own.
      </li>
      <li>
        <strong>Library:</strong> pushing the bottom anchor up with the
        keyboard, shrinking the content layer above it, and the toolbar spacing
        the field.
      </li>
      <li>
        <strong>Demo:</strong> the messages and the field.
      </li>
    </ul>
    <CodeView code={messageCode} />
    <Message />

    <Heading
      id="a-bar-collapsing-on-scroll"
      level={2}
    >
      A bar collapsing on scroll
    </Heading>
    <ul>
      <li>
        The provider tracks the content layer (its ref as <code>scroller</code>
        ), not the document.
      </li>
      <li>
        <PartLink
          component="viewport"
          part="useScrollDirection"
        />{' '}
        collapses the tab bar while scrolling down, once past the top. The
        scroll position drives the bar’s behavior.
      </li>
      <li>
        To track the document’s scrolling instead, see the{' '}
        <a href={publicUrl('tab-bar/composition')}>Tab Bar’s composition</a>.
      </li>
      <li>
        <strong>Library:</strong> the provider tracking the content layer (
        <PartLink
          component="viewport"
          part="Viewport.Provider"
        />
        ’s <code>scroller</code>) and the scroll direction hook (
        <PartLink
          component="viewport"
          part="useScrollDirection"
        />
        ).
      </li>
      <li>
        <strong>Demo:</strong> collapsing the tab bar by the direction, and the
        selected tab.
      </li>
    </ul>
    <CodeView code={collapseCode} />
    <Collapse />

    <Heading
      id="a-bottom-toolbar-over-a-list"
      level={2}
    >
      A bottom toolbar over a list
    </Heading>
    <ul>
      <li>
        A toolbar at the bottom acts on the list’s selection, which the list
        owns.
      </li>
      <li>
        Rows scroll beneath it. A{' '}
        <PartLink
          component="viewport"
          part="Viewport.Padding"
        />{' '}
        at the content layer’s end keeps the last rows clear of it, and also a
        row scrolled to, for example by focus.
      </li>
      <li>
        For entering and leaving edit mode, see the{' '}
        <a href={publicUrl('list/composition')}>List’s composition</a>.
      </li>
      <li>
        <strong>Library:</strong> the bottom anchor (
        <PartLink
          component="viewport"
          part="Viewport.BlockEnd"
        />
        ) and the padding that keeps the last rows clear of it (
        <PartLink
          component="viewport"
          part="Viewport.Padding"
        />
        ).
      </li>
      <li>
        <strong>Demo:</strong> the rows, the selection (
        <PartLink
          component="checkbox"
          part="CheckboxGroup"
        />
        ) and deleting the selected rows.
      </li>
    </ul>
    <CodeView code={toolbarCode} />
    <Selection />

    <Heading
      id="a-tinted-edge"
      level={2}
    >
      A tinted edge
    </Heading>
    <ul>
      <li>
        A state signalled at the screen’s edge for a while, here recording. The
        bottom bar’s edge effect is tinted red, shown even at rest, and it
        crossfades as it comes and goes.
      </li>
      <li>
        It isn’t the only sign, because not everyone can see color. The bar’s
        title says so too, and its button changes.
      </li>
      <li>
        When scrolled, the rows blur beneath the bar as at any edge (its{' '}
        <code>edgeEffect</code> is <code>soft</code> by default).
      </li>
      <li>
        <strong>Library:</strong> the bottom anchor’s <code>edgeTint</code> (
        <PartLink
          component="viewport"
          part="Viewport.BlockEnd"
        />
        ), drawn by the content layer beneath it (
        <PartLink
          component="viewport"
          part="Viewport.Content"
        />
        ).
      </li>
      <li>
        <strong>Demo:</strong> the recording state, its tint, title and button.
      </li>
    </ul>
    <CodeView code={tintCode} />
    <Tint />

    <Heading
      id="pulling-to-refresh"
      level={2}
    >
      Pulling to refresh
    </Heading>
    <ul>
      <li>
        Pull the list past its top and let go, and it refreshes, as in many mail
        and contacts apps. An{' '}
        <PartLink
          component="progress"
          part="ActivityIndicator"
        />{' '}
        comes in with the pull and spins while it refreshes.
      </li>
      <li>
        It uses{' '}
        <PartLink
          component="viewport"
          part="useViewportScroll"
        />
        ’s <code>overscroll</code> (negative past the top) and{' '}
        <code>isHeld</code>. The pull is held by a touch, or by a wheel’s
        fingers until it goes quiet or its inertia starts; inertia never pulls.
        Released past the refresh distance, it refreshes.
      </li>
      <li>
        The indicator sits in a{' '}
        <PartLink
          component="viewport"
          part="Viewport.Overscroll"
        />
        , beneath the content, and comes out past its start with it. It fades in
        with the pull’s progress (from the custom properties) and turns along
        (its <code>progress</code>: one turn at the refresh distance), then
        keeps spinning from there. While refreshing, the area is{' '}
        <code>open</code>: it stays shown, the{' '}
        <PartLink
          component="viewport"
          part="Viewport.Padding"
        />{' '}
        makes room for it, and the content moves there and back.
      </li>
      <li>
        Safari bounces past the top by itself. Elsewhere, the pull comes from
        the touch or the wheel, rubber-banded, and the content moves along as in
        Safari. That happens only while an overscroll area is shown; without
        one, the browser’s own scrolling is left alone.
      </li>
      <li>
        The indicator comes in from the screen’s edge and shows behind the
        status bar (<code>safeArea=&quot;inline&quot;</code> keeps only the side
        insets clear). While refreshing, it rests clear of the status bar.
      </li>
      <li>
        <strong>Library:</strong> the scroll hook’s <code>overscroll</code> and{' '}
        <code>isHeld</code> (
        <PartLink
          component="viewport"
          part="useViewportScroll"
        />
        ), the overscroll area (
        <PartLink
          component="viewport"
          part="Viewport.Overscroll"
        />
        , with its <code>open</code>, <code>safeArea</code> and custom
        properties) and the{' '}
        <PartLink
          component="progress"
          part="ActivityIndicator"
        />{' '}
        (its <code>display</code> and <code>progress</code>).
      </li>
      <li>
        <strong>Demo:</strong> the pull distance, arming and refreshing
        (prepending a row after a while), the pull as the indicator’s progress,
        and the area’s styles.
      </li>
    </ul>
    <CodeView code={refreshCode} />
    <Refresh />

    <Heading
      id="pulling-to-turn-pages"
      level={2}
    >
      Pulling to turn pages
    </Heading>
    <ul>
      <li>
        One page at a time, such as a story or an article. Pull on past the end
        and let go for the next page, or back past the start for the previous
        one.
      </li>
      <li>
        A hint shows past each end (a{' '}
        <PartLink
          component="viewport"
          part="Viewport.Overscroll"
        />{' '}
        at either edge). It comes out with the pull, and its arrow turns once
        the pull is far enough. Letting go then turns the page.
      </li>
      <li>
        It uses{' '}
        <PartLink
          component="viewport"
          part="useViewportScroll"
        />
        ’s <code>overscroll</code> at either end (positive past the end) and{' '}
        <code>isHeld</code>. Its <code>direction</code> doesn’t change while
        bouncing back.
      </li>
      <li>
        Short pages work too, because the content layer bounces even when its
        content fits (
        <PartLink
          component="viewport"
          part="Viewport.Content"
        />
        ’s <code>alwaysBounce</code>).
      </li>
      <li>
        The hints come in from the screen’s edges and show behind the status bar
        and the home indicator (<code>safeArea=&quot;inline&quot;</code>).
      </li>
      <li>
        <strong>Library:</strong> the scroll hook’s <code>overscroll</code> and{' '}
        <code>isHeld</code>, the overscroll areas at both edges (
        <PartLink
          component="viewport"
          part="Viewport.Overscroll"
        />
        ) and the native bounce.
      </li>
      <li>
        <strong>Demo:</strong> the planets, turning the page (its index), the
        page sliding in (a keyed list’s animation), Pluto’s night sky and the
        hints’ styles.
      </li>
    </ul>
    <CodeView code={pagesCode} />
    <Pages />
  </>
);

/** Its live views, also on the component's page of demos (and `/all`). */
export const viewportCompositionDemos = [
  Shell,
  Message,
  Collapse,
  Selection,
  Tint,
  Refresh,
  Pages,
];
