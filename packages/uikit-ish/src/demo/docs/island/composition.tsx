import './style.css';

import { FunctionComponent, useMemo, useState } from 'react';

import {
  Button,
  type FloatingPanelProps,
  Island,
  List,
  Segmented,
  Stack,
  Symbol,
  Toolbar,
  Viewport,
} from '../../../components/index.js';
import { CodeView } from '../../tooling/frame/code-view.js';
import { Component } from '../../tooling/frame/component.js';
import { useLog } from '../../tooling/frame/log.js';
import { usePresentation } from '../../tooling/frame/presentation.js';
import {
  usePartControls,
  usePropControl,
} from '../../tooling/frame/prop-control.js';
import { useProvidedState } from '../../tooling/frame/state.js';
import {
  Contents,
  Heading,
  PartLink,
  type Section,
} from '../../tooling/guide/sections.js';
import {
  sfBackwardFill,
  sfEllipsis,
  sfForwardFill,
  sfLocationFill,
  sfPauseFill,
  sfPlayFill,
  sfSquareAndArrowUp,
} from '../../tooling/icons.js';
import { publicUrl } from '../../tooling/public-url.js';
import { partPropMaps } from '../part-options.js';
import { names } from '../viewport/content.js';
import { type Cover, MapView } from './map.js';
import {
  getPropOptionsOverviewRoot,
  getPropOptionsSliverRoot,
} from './props.js';

const overAMapCode = `<Viewport.Content safeArea="none">
  {/* The map (MapLibre's), filling the content layer. */}
  <MapView />
</Viewport.Content>
<Viewport.BlockEnd edgeEffect="none">
  <Island.Root defaultSnapPoint="peek">
    <Island.Header>
      <Island.Grabber />
      <Toolbar.Root placement="block-start">…</Toolbar.Root>
    </Island.Header>
    {/* Above it as it moves: the map's own button. */}
    <Island.Accessory>
      <Button.Root aria-label="Show My Location" shape="circle" variant="glass">
        <Button.Icon><Symbol icon={…} /></Button.Icon>
      </Button.Root>
    </Island.Accessory>
    <Island.Content>
      <Viewport.Padding edge="block-start" />
      <Island.SnapGroup value="header" />
      <Island.SnapGroup value="peek">…</Island.SnapGroup>
      <Island.SnapGroup value="details">…</Island.SnapGroup>
      <Island.SnapGroup value="all">…</Island.SnapGroup>
      <Viewport.Padding edge="block-end" />
    </Island.Content>
  </Island.Root>
</Viewport.BlockEnd>`;

const asASliverCode = `// In MapView (isFollowing): its camera clear of the island, as it settles.
const bottom = useAnchorSize('block-end');
useEffect(() => {
  map.easeTo({ padding: { bottom } });
}, [bottom]);

<Viewport.Content safeArea="none">
  <MapView isFollowing />
</Viewport.Content>
<Viewport.BlockEnd edgeEffect="none">
  <Island.Root defaultSnapPoint="sliver">
    <Island.Header>
      <Island.Grabber />
      {/* Its lowest stop: a sliver, its grabber alone. */}
      <Island.SnapGroup value="sliver" />
      <Toolbar.Root placement="block-start">…</Toolbar.Root>
    </Island.Header>
    <Island.Content>…</Island.Content>
  </Island.Root>
</Viewport.BlockEnd>`;

const withoutAHeaderStopCode = `<Island.Root defaultSnapPoint="peek">
  <Island.Header>
    <Island.Grabber />
    <Toolbar.Root placement="block-start">…</Toolbar.Root>
  </Island.Header>
  <Island.Content>
    <Viewport.Padding edge="block-start" />
    {/* No empty group first: no stop of its header alone. */}
    <Island.SnapGroup value="peek">…</Island.SnapGroup>
    <Island.SnapGroup value="details">…</Island.SnapGroup>
    <Island.SnapGroup value="all">…</Island.SnapGroup>
    <Viewport.Padding edge="block-end" />
  </Island.Content>
</Island.Root>`;

const withoutStopsCode = `<Viewport.Content safeArea="none">
  <MapView />
</Viewport.Content>
<Viewport.BlockEnd edgeEffect="none">
  <Island.Root>
    {/* Not swiped: no grabber. */}
    <Island.Header>
      <Toolbar.Root placement="block-start">…</Toolbar.Root>
    </Island.Header>
    <Island.Content>
      <Viewport.Padding edge="block-start" />
      <List.Root>…</List.Root>
      <Viewport.Padding edge="block-end" />
    </Island.Content>
  </Island.Root>
</Viewport.BlockEnd>`;

/** Over a map: a place's island, its stops (a peek at first). */
const placedAndSizedCode = `<Viewport.BlockEnd edgeEffect="none">
  {/* On a tablet: placed and sized (on a phone, the screen's width). */}
  <Island.Root side="center" size={480}>
    <Island.Header>
      <Toolbar.Root placement="block-start">…</Toolbar.Root>
    </Island.Header>
    <Island.Content>…</Island.Content>
  </Island.Root>
</Viewport.BlockEnd>

<Island.Root side="inline-end" size={420}>…</Island.Root>
<Island.Root size="fill" />
<Island.Root maxSize={560} side="center" size="fill">…</Island.Root>

// Beneath it: what it covers, at a side or at the bottom.
const left = useAnchorSize('inline-start');
const right = useAnchorSize('inline-end');
const height = useAnchorSize('block-end');
const bottom = left || right ? 0 : height;`;

/** The player's places and widths, chosen in it (see `PlacedAndSized`). */
const placements = {
  leading: { side: 'inline-start', size: 375 },
  center: { side: 'center', size: 480 },
  trailing: { side: 'inline-end', size: 420 },
  fill: { side: 'center', size: 'fill' },
} as const satisfies Record<string, FloatingPanelProps>;

/** A placement's key (see `placements`). */
type Placement = keyof typeof placements;

/**
 * A player over the map (no stops), placed and sized on a tablet by a
 * choice in it (`side`, `size`; its controls' first); a phone's compact,
 * the screen's width.
 */
const PlacedAndSized: FunctionComponent = () => {
  const id = 'island-composition-placed-and-sized';
  const [log, addLog] = useLog();
  const [isPlaying, setPlaying] = useState(false);
  const [placement, setPlacement] = useState<Placement>('center');

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            Symbol: ['icon'],
            'Button.Icon': [],
            'Island.Content': [],
            'Island.Header': [],
            'Island.Root': ['compact', 'maxSize', 'side', 'size'],
            'Segmented.Highlight': [],
            'Segmented.Item': [],
            'Segmented.Root': [],
            'Toolbar.Button': ['aria-label', 'onClick', 'shape'],
            'Toolbar.Leading': [],
            'Toolbar.Root': ['placement'],
            'Toolbar.Title': [],
            'Toolbar.Trailing': [],
            'Viewport.BlockEnd': ['edgeEffect'],
            'Viewport.Content': ['safeArea'],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState(id) },
  );

  const [presentationControl, presentation, presentationState] =
    usePresentation(id, false, 'tablet');
  const island = partProps['Island.Root'];
  const chosen: FloatingPanelProps = placements[placement];
  const [cover, setCover] = useState<Cover>({ bottom: 0, left: 0, right: 0 });

  return (
    <Component
      isExpanded
      isInline
      controls={[presentationControl, partControls]}
      id={id}
      log={log}
      screen="centered"
      stage={presentation}
      state={[partState, presentationState]}
      title="Placed and sized"
      diagnostics={
        <dl className="island-demo-cover">
          <dt>cover left</dt>
          <dd>{cover.left}px</dd>
          <dt>cover right</dt>
          <dd>{cover.right}px</dd>
          <dt>cover bottom</dt>
          <dd>{cover.bottom}px</dd>
        </dl>
      }
    >
      <Viewport.Content
        {...partProps['Viewport.Content']}
        safeArea="none"
      >
        <MapView
          isFollowing
          onCover={setCover}
        />
      </Viewport.Content>
      <Viewport.BlockEnd
        {...partProps['Viewport.BlockEnd']}
        edgeEffect="none"
      >
        <Island.Root
          {...island}
          compact={island?.compact ?? presentation === 'phone'}
          maxSize={island?.maxSize ?? chosen.maxSize}
          side={island?.side ?? chosen.side}
          size={island?.size ?? chosen.size}
        >
          <Island.Header {...partProps['Island.Header']}>
            <Toolbar.Root
              {...partProps['Toolbar.Root']}
              placement="block-start"
            >
              <Toolbar.Leading {...partProps['Toolbar.Leading']}>
                <Toolbar.Button
                  {...partProps['Toolbar.Button']}
                  aria-label="Previous"
                  shape="circle"
                  onClick={() => addLog('Previous clicked')}
                >
                  <Button.Icon {...partProps['Button.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={sfBackwardFill}
                    />
                  </Button.Icon>
                </Toolbar.Button>
              </Toolbar.Leading>
              <Toolbar.Title {...partProps['Toolbar.Title']}>
                Evening Walk
              </Toolbar.Title>
              <Toolbar.Trailing {...partProps['Toolbar.Trailing']}>
                <Toolbar.Button
                  {...partProps['Toolbar.Button']}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  shape="circle"
                  onClick={() => {
                    addLog(isPlaying ? 'Pause clicked' : 'Play clicked');
                    setPlaying(!isPlaying);
                  }}
                >
                  <Button.Icon {...partProps['Button.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={isPlaying ? sfPauseFill : sfPlayFill}
                    />
                  </Button.Icon>
                </Toolbar.Button>
                <Toolbar.Button
                  {...partProps['Toolbar.Button']}
                  aria-label="Next"
                  shape="circle"
                  onClick={() => addLog('Next clicked')}
                >
                  <Button.Icon {...partProps['Button.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={sfForwardFill}
                    />
                  </Button.Icon>
                </Toolbar.Button>
              </Toolbar.Trailing>
            </Toolbar.Root>
          </Island.Header>
          <Island.Content {...partProps['Island.Content']}>
            <Viewport.Padding
              {...partProps['Viewport.Padding']}
              edge="block-start"
            />
            <Stack inset>
              <Segmented.Root
                {...partProps['Segmented.Root']}
                aria-label="Placement"
                value={placement}
                onValueChange={(value: unknown) => {
                  addLog(`placement: ${String(value)}`);
                  setPlacement(value as Placement);
                }}
              >
                {(
                  [
                    ['leading', 'Leading'],
                    ['center', 'Center'],
                    ['trailing', 'Trailing'],
                    ['fill', 'Fill'],
                  ] as const
                ).map(([value, label]) => (
                  <Segmented.Item
                    key={value}
                    {...partProps['Segmented.Item']}
                    value={value}
                  >
                    {label}
                  </Segmented.Item>
                ))}
                <Segmented.Highlight {...partProps['Segmented.Highlight']} />
              </Segmented.Root>
            </Stack>
            <Viewport.Padding
              {...partProps['Viewport.Padding']}
              edge="block-end"
            />
          </Island.Content>
        </Island.Root>
      </Viewport.BlockEnd>
    </Component>
  );
};

const OverAMap: FunctionComponent = () => {
  const id = 'island-composition-over-a-map';
  const [log, addLog] = useLog();
  const [external] = useProvidedState(id);
  const [control, props, state, key] = usePropControl(
    useMemo(() => getPropOptionsOverviewRoot(addLog), [addLog]),
    { external, isOpen: true, title: 'Island.Root' },
  );

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            Symbol: ['icon'],
            'Button.Icon': [],
            'Button.Root': ['aria-label', 'onClick', 'shape', 'variant'],
            'Island.Accessory': [],
            'Island.Content': [],
            'Island.Grabber': [],
            'Island.Header': [],
            'Island.SnapGroup': ['value'],
            'List.Content': [],
            'List.Group': [],
            'List.Item': [],
            'List.Root': [],
            'List.Section': [],
            'List.Subtitle': [],
            'List.Title': [],
            'Toolbar.Button': ['aria-label', 'onClick', 'shape'],
            'Toolbar.Leading': [],
            'Toolbar.Root': ['placement'],
            'Toolbar.Title': [],
            'Toolbar.Trailing': [],
            'Viewport.BlockEnd': ['edgeEffect'],
            'Viewport.Content': ['safeArea'],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState(id) },
  );

  const [presentationControl, presentation, presentationState] =
    usePresentation(id, false, 'phone');

  return (
    <Component
      isInline
      controls={[presentationControl, control, partControls]}
      id={id}
      log={log}
      screen="centered"
      stage={presentation}
      state={[state, partState, presentationState]}
      title="Over a map"
    >
      <Viewport.Content
        {...partProps['Viewport.Content']}
        safeArea="none"
      >
        <MapView />
      </Viewport.Content>
      <Viewport.BlockEnd
        {...partProps['Viewport.BlockEnd']}
        edgeEffect="none"
      >
        <Island.Root
          key={`${key}`}
          compact={presentation === 'phone'}
          {...props}
        >
          <Island.Header {...partProps['Island.Header']}>
            <Island.Grabber {...partProps['Island.Grabber']} />
            <Toolbar.Root
              {...partProps['Toolbar.Root']}
              placement="block-start"
            >
              <Toolbar.Leading {...partProps['Toolbar.Leading']}>
                <Toolbar.Button
                  {...partProps['Toolbar.Button']}
                  aria-label="Share"
                  shape="circle"
                  onClick={() => addLog('Share clicked')}
                >
                  <Button.Icon {...partProps['Button.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={sfSquareAndArrowUp}
                    />
                  </Button.Icon>
                </Toolbar.Button>
              </Toolbar.Leading>
              <Toolbar.Title {...partProps['Toolbar.Title']}>
                Harbor Café
              </Toolbar.Title>
              <Toolbar.Trailing {...partProps['Toolbar.Trailing']}>
                <Toolbar.Button
                  {...partProps['Toolbar.Button']}
                  aria-label="More"
                  shape="circle"
                  onClick={() => addLog('More clicked')}
                >
                  <Button.Icon {...partProps['Button.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={sfEllipsis}
                    />
                  </Button.Icon>
                </Toolbar.Button>
              </Toolbar.Trailing>
            </Toolbar.Root>
          </Island.Header>
          <Island.Accessory {...partProps['Island.Accessory']}>
            <Button.Root
              {...partProps['Button.Root']}
              aria-label="Show My Location"
              shape="circle"
              variant="glass"
              onClick={() => addLog('Show My Location clicked')}
            >
              <Button.Icon {...partProps['Button.Icon']}>
                <Symbol
                  {...partProps.Symbol}
                  icon={sfLocationFill}
                />
              </Button.Icon>
            </Button.Root>
          </Island.Accessory>
          <Island.Content {...partProps['Island.Content']}>
            <Viewport.Padding
              {...partProps['Viewport.Padding']}
              edge="block-start"
            />
            {/* Its header alone: an empty group first. */}
            <Island.SnapGroup
              {...partProps['Island.SnapGroup']}
              value="header"
            />
            <Island.SnapGroup
              {...partProps['Island.SnapGroup']}
              value="peek"
            >
              <List.Root {...partProps['List.Root']}>
                <List.Section {...partProps['List.Section']}>
                  <List.Group {...partProps['List.Group']}>
                    <List.Item {...partProps['List.Item']}>
                      <List.Content {...partProps['List.Content']}>
                        <List.Title {...partProps['List.Title']}>
                          Open until 6 PM
                        </List.Title>
                        <List.Subtitle {...partProps['List.Subtitle']}>
                          Café · 300 m
                        </List.Subtitle>
                      </List.Content>
                    </List.Item>
                  </List.Group>
                </List.Section>
              </List.Root>
            </Island.SnapGroup>
            <Island.SnapGroup
              {...partProps['Island.SnapGroup']}
              value="details"
            >
              <List.Root {...partProps['List.Root']}>
                <List.Section {...partProps['List.Section']}>
                  <List.Group {...partProps['List.Group']}>
                    {['Call', 'Website', 'Directions'].map((name) => (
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
            </Island.SnapGroup>
            <Island.SnapGroup
              {...partProps['Island.SnapGroup']}
              value="all"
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
                          <List.Subtitle {...partProps['List.Subtitle']}>
                            Review
                          </List.Subtitle>
                        </List.Content>
                      </List.Item>
                    ))}
                  </List.Group>
                </List.Section>
              </List.Root>
            </Island.SnapGroup>
            <Viewport.Padding
              {...partProps['Viewport.Padding']}
              edge="block-end"
            />
          </Island.Content>
        </Island.Root>
      </Viewport.BlockEnd>
    </Component>
  );
};

/** As a sliver: its grabber alone at first (the most map), then its stops. */
const AsASliver: FunctionComponent = () => {
  const id = 'island-composition-as-a-sliver';
  const [log, addLog] = useLog();
  const [external] = useProvidedState(id);
  const [control, props, state, key] = usePropControl(
    useMemo(() => getPropOptionsSliverRoot(addLog), [addLog]),
    { external, isOpen: true, title: 'Island.Root' },
  );

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            Symbol: ['icon'],
            'Button.Icon': [],
            'Island.Content': [],
            'Island.Grabber': [],
            'Island.Header': [],
            'Island.SnapGroup': ['value'],
            'List.Content': [],
            'List.Group': [],
            'List.Item': [],
            'List.Root': [],
            'List.Section': [],
            'List.Subtitle': [],
            'List.Title': [],
            'Toolbar.Button': ['aria-label', 'onClick', 'shape'],
            'Toolbar.Leading': [],
            'Toolbar.Root': ['placement'],
            'Toolbar.Title': [],
            'Toolbar.Trailing': [],
            'Viewport.BlockEnd': ['edgeEffect'],
            'Viewport.Content': ['safeArea'],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState(id) },
  );

  const [presentationControl, presentation, presentationState] =
    usePresentation(id, false, 'phone');

  return (
    <Component
      isInline
      controls={[presentationControl, control, partControls]}
      id={id}
      log={log}
      screen="centered"
      stage={presentation}
      state={[state, partState, presentationState]}
      title="As a sliver"
    >
      <Viewport.Content
        {...partProps['Viewport.Content']}
        safeArea="none"
      >
        <MapView isFollowing />
      </Viewport.Content>
      <Viewport.BlockEnd
        {...partProps['Viewport.BlockEnd']}
        edgeEffect="none"
      >
        <Island.Root
          key={`${key}`}
          compact={presentation === 'phone'}
          {...props}
        >
          <Island.Header {...partProps['Island.Header']}>
            <Island.Grabber {...partProps['Island.Grabber']} />
            {/* Its lowest stop: a sliver, its grabber alone. */}
            <Island.SnapGroup
              {...partProps['Island.SnapGroup']}
              value="sliver"
            />
            <Toolbar.Root
              {...partProps['Toolbar.Root']}
              placement="block-start"
            >
              <Toolbar.Leading {...partProps['Toolbar.Leading']}>
                <Toolbar.Button
                  {...partProps['Toolbar.Button']}
                  aria-label="Share"
                  shape="circle"
                  onClick={() => addLog('Share clicked')}
                >
                  <Button.Icon {...partProps['Button.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={sfSquareAndArrowUp}
                    />
                  </Button.Icon>
                </Toolbar.Button>
              </Toolbar.Leading>
              <Toolbar.Title {...partProps['Toolbar.Title']}>
                Harbor Café
              </Toolbar.Title>
              <Toolbar.Trailing {...partProps['Toolbar.Trailing']}>
                <Toolbar.Button
                  {...partProps['Toolbar.Button']}
                  aria-label="More"
                  shape="circle"
                  onClick={() => addLog('More clicked')}
                >
                  <Button.Icon {...partProps['Button.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={sfEllipsis}
                    />
                  </Button.Icon>
                </Toolbar.Button>
              </Toolbar.Trailing>
            </Toolbar.Root>
          </Island.Header>
          <Island.Content {...partProps['Island.Content']}>
            <Viewport.Padding
              {...partProps['Viewport.Padding']}
              edge="block-start"
            />
            {/* Its header alone: an empty group first. */}
            <Island.SnapGroup
              {...partProps['Island.SnapGroup']}
              value="header"
            />
            <Island.SnapGroup
              {...partProps['Island.SnapGroup']}
              value="peek"
            >
              <List.Root {...partProps['List.Root']}>
                <List.Section {...partProps['List.Section']}>
                  <List.Group {...partProps['List.Group']}>
                    <List.Item {...partProps['List.Item']}>
                      <List.Content {...partProps['List.Content']}>
                        <List.Title {...partProps['List.Title']}>
                          Open until 6 PM
                        </List.Title>
                        <List.Subtitle {...partProps['List.Subtitle']}>
                          Café · 300 m
                        </List.Subtitle>
                      </List.Content>
                    </List.Item>
                  </List.Group>
                </List.Section>
              </List.Root>
            </Island.SnapGroup>
            <Island.SnapGroup
              {...partProps['Island.SnapGroup']}
              value="details"
            >
              <List.Root {...partProps['List.Root']}>
                <List.Section {...partProps['List.Section']}>
                  <List.Group {...partProps['List.Group']}>
                    {['Call', 'Website', 'Directions'].map((name) => (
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
            </Island.SnapGroup>
            <Island.SnapGroup
              {...partProps['Island.SnapGroup']}
              value="all"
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
                          <List.Subtitle {...partProps['List.Subtitle']}>
                            Review
                          </List.Subtitle>
                        </List.Content>
                      </List.Item>
                    ))}
                  </List.Group>
                </List.Section>
              </List.Root>
            </Island.SnapGroup>
            <Viewport.Padding
              {...partProps['Viewport.Padding']}
              edge="block-end"
            />
          </Island.Content>
        </Island.Root>
      </Viewport.BlockEnd>
    </Component>
  );
};

/**
 * Without a header stop: its groups alone (scrolled away, none below its
 * top stop: it stays put).
 */
const WithoutAHeaderStop: FunctionComponent = () => {
  const id = 'island-composition-without-a-header-stop';
  const [log, addLog] = useLog();

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            Symbol: ['icon'],
            'Button.Icon': [],
            'Island.Content': [],
            'Island.Grabber': [],
            'Island.Header': [],
            'Island.Root': ['defaultSnapPoint'],
            'Island.SnapGroup': ['value'],
            'List.Content': [],
            'List.Group': [],
            'List.Item': [],
            'List.Root': [],
            'List.Section': [],
            'List.Subtitle': [],
            'List.Title': [],
            'Toolbar.Button': ['aria-label', 'onClick', 'shape'],
            'Toolbar.Leading': [],
            'Toolbar.Root': ['placement'],
            'Toolbar.Title': [],
            'Toolbar.Trailing': [],
            'Viewport.BlockEnd': ['edgeEffect'],
            'Viewport.Content': ['safeArea'],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState(id) },
  );

  const [presentationControl, presentation, presentationState] =
    usePresentation(id, false, 'phone');

  return (
    <Component
      isInline
      controls={[presentationControl, partControls]}
      id={id}
      log={log}
      screen="centered"
      stage={presentation}
      state={[partState, presentationState]}
      title="Without a header stop"
    >
      <Viewport.Content
        {...partProps['Viewport.Content']}
        safeArea="none"
      >
        <MapView />
      </Viewport.Content>
      <Viewport.BlockEnd
        {...partProps['Viewport.BlockEnd']}
        edgeEffect="none"
      >
        <Island.Root
          {...partProps['Island.Root']}
          defaultSnapPoint="peek"
          compact={
            partProps['Island.Root']?.compact ?? presentation === 'phone'
          }
        >
          <Island.Header {...partProps['Island.Header']}>
            <Island.Grabber {...partProps['Island.Grabber']} />
            <Toolbar.Root
              {...partProps['Toolbar.Root']}
              placement="block-start"
            >
              <Toolbar.Leading {...partProps['Toolbar.Leading']}>
                <Toolbar.Button
                  {...partProps['Toolbar.Button']}
                  aria-label="Share"
                  shape="circle"
                  onClick={() => addLog('Share clicked')}
                >
                  <Button.Icon {...partProps['Button.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={sfSquareAndArrowUp}
                    />
                  </Button.Icon>
                </Toolbar.Button>
              </Toolbar.Leading>
              <Toolbar.Title {...partProps['Toolbar.Title']}>
                Harbor Café
              </Toolbar.Title>
              <Toolbar.Trailing {...partProps['Toolbar.Trailing']}>
                <Toolbar.Button
                  {...partProps['Toolbar.Button']}
                  aria-label="More"
                  shape="circle"
                  onClick={() => addLog('More clicked')}
                >
                  <Button.Icon {...partProps['Button.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={sfEllipsis}
                    />
                  </Button.Icon>
                </Toolbar.Button>
              </Toolbar.Trailing>
            </Toolbar.Root>
          </Island.Header>
          <Island.Content {...partProps['Island.Content']}>
            <Viewport.Padding
              {...partProps['Viewport.Padding']}
              edge="block-start"
            />
            <Island.SnapGroup
              {...partProps['Island.SnapGroup']}
              value="peek"
            >
              <List.Root {...partProps['List.Root']}>
                <List.Section {...partProps['List.Section']}>
                  <List.Group {...partProps['List.Group']}>
                    <List.Item {...partProps['List.Item']}>
                      <List.Content {...partProps['List.Content']}>
                        <List.Title {...partProps['List.Title']}>
                          Open until 6 PM
                        </List.Title>
                        <List.Subtitle {...partProps['List.Subtitle']}>
                          Café · 300 m
                        </List.Subtitle>
                      </List.Content>
                    </List.Item>
                  </List.Group>
                </List.Section>
              </List.Root>
            </Island.SnapGroup>
            <Island.SnapGroup
              {...partProps['Island.SnapGroup']}
              value="details"
            >
              <List.Root {...partProps['List.Root']}>
                <List.Section {...partProps['List.Section']}>
                  <List.Group {...partProps['List.Group']}>
                    {['Call', 'Website', 'Directions'].map((name) => (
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
            </Island.SnapGroup>
            <Island.SnapGroup
              {...partProps['Island.SnapGroup']}
              value="all"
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
                          <List.Subtitle {...partProps['List.Subtitle']}>
                            Review
                          </List.Subtitle>
                        </List.Content>
                      </List.Item>
                    ))}
                  </List.Group>
                </List.Section>
              </List.Root>
            </Island.SnapGroup>
            <Viewport.Padding
              {...partProps['Viewport.Padding']}
              edge="block-end"
            />
          </Island.Content>
        </Island.Root>
      </Viewport.BlockEnd>
    </Component>
  );
};

/** Without stops: a plain capsule, as tall as its content. */
const WithoutStops: FunctionComponent = () => {
  const id = 'island-composition-without-stops';
  const [log, addLog] = useLog();

  const [partControls, partProps, partState] = usePartControls(
    useMemo(
      () =>
        partPropMaps(
          {
            Symbol: ['icon'],
            'Button.Icon': [],
            'Island.Content': [],
            'Island.Header': [],
            'Island.Root': [],
            'List.Content': [],
            'List.Group': [],
            'List.Item': [],
            'List.Root': [],
            'List.Section': [],
            'List.Subtitle': [],
            'List.Title': [],
            'Toolbar.Button': ['aria-label', 'onClick', 'shape'],
            'Toolbar.Leading': [],
            'Toolbar.Root': ['placement'],
            'Toolbar.Title': [],
            'Toolbar.Trailing': [],
            'Viewport.BlockEnd': ['edgeEffect'],
            'Viewport.Content': ['safeArea'],
            'Viewport.Padding': ['edge'],
          },
          addLog,
        ),
      [addLog],
    ),
    { provided: useProvidedState(id) },
  );

  const [presentationControl, presentation, presentationState] =
    usePresentation(id, false, 'phone');

  return (
    <Component
      isInline
      controls={[presentationControl, partControls]}
      id={id}
      log={log}
      screen="centered"
      stage={presentation}
      state={[partState, presentationState]}
      title="Without stops"
    >
      <Viewport.Content
        {...partProps['Viewport.Content']}
        safeArea="none"
      >
        <MapView />
      </Viewport.Content>
      <Viewport.BlockEnd
        {...partProps['Viewport.BlockEnd']}
        edgeEffect="none"
      >
        <Island.Root
          {...partProps['Island.Root']}
          compact={
            partProps['Island.Root']?.compact ?? presentation === 'phone'
          }
        >
          <Island.Header {...partProps['Island.Header']}>
            <Toolbar.Root
              {...partProps['Toolbar.Root']}
              placement="block-start"
            >
              <Toolbar.Leading {...partProps['Toolbar.Leading']}>
                <Toolbar.Button
                  {...partProps['Toolbar.Button']}
                  aria-label="Share"
                  shape="circle"
                  onClick={() => addLog('Share clicked')}
                >
                  <Button.Icon {...partProps['Button.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={sfSquareAndArrowUp}
                    />
                  </Button.Icon>
                </Toolbar.Button>
              </Toolbar.Leading>
              <Toolbar.Title {...partProps['Toolbar.Title']}>
                Harbor Café
              </Toolbar.Title>
              <Toolbar.Trailing {...partProps['Toolbar.Trailing']}>
                <Toolbar.Button
                  {...partProps['Toolbar.Button']}
                  aria-label="More"
                  shape="circle"
                  onClick={() => addLog('More clicked')}
                >
                  <Button.Icon {...partProps['Button.Icon']}>
                    <Symbol
                      {...partProps.Symbol}
                      icon={sfEllipsis}
                    />
                  </Button.Icon>
                </Toolbar.Button>
              </Toolbar.Trailing>
            </Toolbar.Root>
          </Island.Header>
          <Island.Content {...partProps['Island.Content']}>
            <Viewport.Padding
              {...partProps['Viewport.Padding']}
              edge="block-start"
            />
            <List.Root {...partProps['List.Root']}>
              <List.Section {...partProps['List.Section']}>
                <List.Group {...partProps['List.Group']}>
                  <List.Item {...partProps['List.Item']}>
                    <List.Content {...partProps['List.Content']}>
                      <List.Title {...partProps['List.Title']}>
                        Open until 6 PM
                      </List.Title>
                      <List.Subtitle {...partProps['List.Subtitle']}>
                        Café · 300 m
                      </List.Subtitle>
                    </List.Content>
                  </List.Item>
                </List.Group>
              </List.Section>
            </List.Root>
            <Viewport.Padding
              {...partProps['Viewport.Padding']}
              edge="block-end"
            />
          </Island.Content>
        </Island.Root>
      </Viewport.BlockEnd>
    </Component>
  );
};

/** The page's sections (its headings' ids), listed at its top. */
const sections: readonly Section[] = [
  ['over-a-map', 'Over a map'],
  ['as-a-sliver', 'As a sliver'],
  ['without-a-header-stop', 'Without a header stop'],
  ['without-stops', 'Without stops'],
  ['placed-and-sized', 'Placed and sized'],
];

/** `/island/composition`: an island over a map. */
export const IslandComposition: FunctionComponent = () => (
  <>
    <Contents sections={sections} />

    <Heading
      id="over-a-map"
      level={2}
    >
      Over a map
    </Heading>
    <ul>
      <li>
        The map is the page. It fills the{' '}
        <PartLink
          component="viewport"
          part="Viewport.Content"
        />{' '}
        (<code>safeArea=&quot;none&quot;</code>, so it runs under the bars and
        the safe area insets) and fits, so nothing scrolls. It has no anchor of
        its own.
      </li>
      <li>
        The island floats above it in a{' '}
        <PartLink
          component="viewport"
          part="Viewport.BlockEnd"
        />{' '}
        (<code>edgeEffect=&quot;none&quot;</code>, since nothing scrolls under
        it). Touches next to it and above it reach the map.
      </li>
      <li>
        The map stays put as the island moves, and its camera doesn’t move. A
        camera moving unexpectedly would irritate (the sliver below shows the
        opposite). The map’s credits stay above the island and clear of the safe
        areas (using the content layer’s{' '}
        <code>--uikit-viewport-anchor-block-end</code>).
      </li>
      <li>
        The location button is in an <PartLink part="Island.Accessory" />, so it
        rides on top of the island at every stop and while it’s swiped. The
        island’s highest stop leaves room for it, so the button stays on screen
        there too.
      </li>
      <li>
        The map is MapLibre with OpenStreetMap’s tiles (credited), loaded when
        it’s shown.
      </li>
    </ul>
    <CodeView code={overAMapCode} />
    <OverAMap />

    <Heading
      id="as-a-sliver"
      level={2}
    >
      As a sliver
    </Heading>
    <ul>
      <li>
        Its lowest stop shows only its grabber. That leaves the most room for
        the map, while still clearly being something to grab and swipe up.
      </li>
      <li>
        It takes an empty{' '}
        <PartLink
          component="island"
          part="Island.SnapGroup"
        />{' '}
        in its header, right after its{' '}
        <PartLink
          component="island"
          part="Island.Grabber"
        />
        . Its other stops stay as before.
      </li>
      <li>
        Here, the map follows the island. As the island settles at a stop, the
        map’s camera eases so its center stays in view above it (with padding
        from{' '}
        <PartLink
          component="viewport"
          part="useAnchorSize"
        />
        ). That helps with a sliver, since the island covers more of the map as
        it’s swiped up. Do it only where people expect it.
      </li>
    </ul>
    <CodeView code={asASliverCode} />
    <AsASliver />

    <Heading
      id="without-a-header-stop"
      level={2}
    >
      Without a header stop
    </Heading>
    <ul>
      <li>
        Only its groups, without an empty{' '}
        <PartLink
          component="island"
          part="Island.SnapGroup"
        />{' '}
        first, so its lowest stop is its peek.
      </li>
      <li>
        Once it’s fully extended with its reviews scrolled, no stop below the
        top one counts, because the groups scrolled away aren’t stops. Dragging
        its header down then leaves it where it is, like an island without
        stops. Scrolled back to the start, its stops count again.
      </li>
    </ul>
    <CodeView code={withoutAHeaderStopCode} />
    <WithoutAHeaderStop />

    <Heading
      id="without-stops"
      level={2}
    >
      Without stops
    </Heading>
    <ul>
      <li>
        Without snap groups, it’s a plain capsule as tall as its content (up to
        the most it may be, with its content scrolling). It can’t be swiped, so
        it has no grabber. Without content too, it’s as tall as its header.
      </li>
    </ul>
    <CodeView code={withoutStopsCode} />
    <WithoutStops />

    <Heading
      id="placed-and-sized"
      level={2}
    >
      Placed and sized
    </Heading>
    <ul>
      <li>
        On a tablet, a player over the map, placed and sized by the choice in
        it: at the leading edge (375px, the default), in the center (480px), at
        the trailing edge (420px), or filling its room. That’s <code>side</code>{' '}
        and <code>size</code>. On a phone, it spans the screen like any island,
        and the choice changes nothing.
      </li>
      <li>
        <code>size=&quot;fill&quot;</code> grows with the screen. Add{' '}
        <code>maxSize</code> to stop it growing, for example at 560px, with{' '}
        <code>side</code> placing it in a wider room. Try it in the demo’s
        controls, which win over the choice.
      </li>
      <li>
        Its room is its anchor’s. In a <a href={publicUrl('layout')}>Layout</a>,
        that’s the column it’s in, so it stays beside a sidebar, not under it.
        The kitchen sink’s island pages show this.
      </li>
      <li>
        The map keeps its center clear of the island. At a side, it reads the
        room the island takes there with <code>useAnchorSize</code> for that
        inline edge, and the whole height beside it stays free. Centered or
        filling, the island takes none at a side, and the map keeps clear of its
        height at the bottom instead. The diagnostics show both.
      </li>
      <li>
        <strong>Library:</strong> the island’s place and width, and the room it
        takes at a side.
      </li>
      <li>
        <strong>Demo:</strong> the player’s buttons are logged, and so is the
        choice. Which of the island’s sizes the map keeps clear of is the demo’s
        choice.
      </li>
    </ul>
    <CodeView code={placedAndSizedCode} />
    <PlacedAndSized />
  </>
);

/** Its live views, also on the component's page of demos (and `/all`). */
export const islandCompositionDemos = [
  OverAMap,
  AsASliver,
  WithoutAHeaderStop,
  WithoutStops,
  PlacedAndSized,
];
