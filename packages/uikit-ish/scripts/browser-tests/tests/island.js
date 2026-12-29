/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- JavaScript, typed via JSDoc */
/* eslint-disable no-await-in-loop -- browser steps are sequential by design */

import assert from 'node:assert/strict';

import { sleep, withTouch } from '../lib.js';

/** @typedef {import('../lib.js').Page} Page */

/**
 * A floating panel's distances from the window's sides and its width (all
 * rounded), or null.
 *
 * @param {Page} page
 * @param {string} selector
 */
export const floatingBox = (page, selector) =>
  page.evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) return null;
    const { left, right, width } = element.getBoundingClientRect();
    return [left, innerWidth - right, width].map(Math.round);
  })()`);

/**
 * Its sides and widths (`side`, `size`, `maxSize`), each with what's
 * expected in a window `width` wide: [start, end, width].
 *
 * @param {number} width
 * @returns {[Record<string, unknown>, [number, number, number]][]}
 */
export const floatingCases = (width) => [
  [{}, [10, width - 385, 375]],
  [{ side: 'inline-end' }, [width - 385, 10, 375]],
  [{ side: 'center', size: 480 }, [(width - 480) / 2, (width - 480) / 2, 480]],
  [{ size: 'fill' }, [10, 10, width - 20]],
  [
    { maxSize: 560, side: 'center', size: 'fill' },
    [(width - 560) / 2, (width - 560) / 2, 560],
  ],
  // (Too wide: clamped to the window, less 10px on each side.)
  [{ size: 5000 }, [10, 10, width - 20]],
];

/**
 * A header's height and its panel's, its content taken away (its header
 * alone: as tall as its header, not none), or null.
 *
 * @param {Page} page
 * @param {string} part the component's (`island`, `sheet`)
 * @param {string} box its box's selector
 */
export const headerAlone = (page, part, box) =>
  page.evaluate(`(() => {
    const content = document.querySelector(${JSON.stringify(`.uikit-${part}-content`)});
    const header = document.querySelector(${JSON.stringify(`.uikit-${part}-header`)});
    if (!content || !header) return null;
    content.remove();
    const height = (element) => Math.round(element.getBoundingClientRect().height);
    return [height(header), height(document.querySelector(${JSON.stringify(box)}))];
  })()`);

/** @type {import('../lib.js').Test[]} */
export const tests = [
  {
    name: 'island: its header alone (no content), as tall as its header',
    run: async (page) => {
      await page.open('island-composition-without-stops', 'light', {
        isFramed: true,
      });
      await sleep(800);
      const heights = await headerAlone(page, 'island', '.uikit-island-panel');
      if (!heights) throw new Error('no island');
      const [header, panel] = heights;
      assert.ok(header > 0, 'its header shown');
      assert.equal(panel, header, 'as tall as its header');
    },
  },
  {
    name: 'island: regular, placed by its side and as wide as its size (fill: up to its maxSize), within its room',
    run: async (page) => {
      for (const [props, expected] of floatingCases(
        await page.evaluate('innerWidth'),
      )) {
        await page.open('island-parts-root', 'light', {
          state: [{ $rest: true, compact: false, ...props }],
        });
        await sleep(400);
        assert.deepEqual(
          await floatingBox(page, '.uikit-island[data-regular]'),
          expected,
          JSON.stringify(props),
        );
      }
    },
  },
  {
    name: 'island: compact by its anchor’s width (its column’s, beside a floating sidebar), not the window’s',
    run: async (page) => {
      for (const [width, isRegular] of /** @type {const} */ ([
        [1000, false],
        [1400, true],
      ])) {
        await page.browser.send('Emulation.setDeviceMetricsOverride', {
          deviceScaleFactor: 1,
          height: 900,
          mobile: false,
          width,
        });
        await page.browser.send('Page.navigate', { url: 'about:blank' });
        await page.browser.send('Page.navigate', {
          url: `${page.url}kitchen-sink#island,island/plain`,
        });
        await sleep(3000);
        const state = await page.evaluate(`({
          regular: Boolean(document.querySelector('.uikit-island[data-regular]')),
          sidebar: Boolean(document.querySelector('[data-layout-part=column][data-floating]:not([data-closed])')),
        })`);
        assert.ok(state.sidebar, `${String(width)}: its sidebar open`);
        assert.equal(state.regular, isRegular, `${String(width)}px wide`);
      }
      await page.browser.send('Emulation.clearDeviceMetricsOverride');
    },
  },
  {
    name: 'island: at a side, the room it takes there (useAnchorSize for that inline edge); centered or filling, none',
    run: async (page) => {
      const cover = () =>
        page.evaluate(`(() => {
          const values = [...document.querySelectorAll('.island-demo-cover dd')].map((each) => Number.parseFloat(each.textContent));
          const island = document.querySelector('.uikit-island[data-regular]');
          if (!island || values.length !== 3) return null;
          const { left, right } = island.getBoundingClientRect();
          const room = island.parentElement.getBoundingClientRect();
          return { island: [Math.round(left - room.left), Math.round(room.right - right), Math.round(right - left)], values };
        })()`);
      /** @type {[Record<string, unknown>, string][]} */
      const cases = [
        [{ side: 'inline-start', size: 375 }, 'left'],
        [{ side: 'inline-end', size: 420 }, 'right'],
        [{ side: 'center', size: 480 }, 'bottom'],
        [{ size: 'fill' }, 'bottom'],
      ];
      for (const [props, expected] of cases) {
        await page.open('island-composition-placed-and-sized', 'light', {
          isFramed: true,
          state: [
            {
              $parts: {
                'Island.Root': { $rest: true, compact: false, ...props },
              },
            },
          ],
        });
        await sleep(800);
        const measured = await cover();
        if (!measured) throw new Error('no regular island');
        const {
          island: [start, end, width],
          values: [left, right, bottom],
        } = measured;
        const label = JSON.stringify(props);
        if (expected === 'left') {
          assert.deepEqual([left, right, bottom], [start + width, 0, 0], label);
        } else if (expected === 'right') {
          assert.deepEqual([left, right, bottom], [0, end + width, 0], label);
        } else {
          assert.equal(left + right, 0, label);
          assert.ok(bottom > 0, `${label}: its height at the bottom`);
        }
      }

      // Beside a floating sidebar: its anchor padded to clear it, that
      // padding not part of the room it takes.
      await page.open('island-composition-placed-and-sized', 'light', {
        isFramed: true,
        state: [
          {
            $parts: {
              'Island.Root': {
                $rest: true,
                compact: false,
                side: 'inline-start',
                size: 375,
              },
            },
          },
        ],
      });
      await sleep(800);
      const alone = await cover();
      await page.evaluate(
        `document.querySelector(${JSON.stringify('.uikit-island[data-regular]')}).parentElement.style.paddingInlineStart = ${JSON.stringify('300px')}`,
      );
      await sleep(800);
      const padded = await cover();
      if (!alone || !padded) throw new Error('no regular island');
      assert.equal(
        padded.island[0] - alone.island[0],
        300,
        'the island beside the padding',
      );
      assert.equal(padded.values[0], alone.values[0], 'the same room');
    },
  },
  {
    name: 'island: its header tapped by a finger (not moved), to its next stop, as pressed by a mouse',
    run: async (page) => {
      await page.open('island-composition-over-a-map');
      await sleep(1000);
      const header = await page.evaluate(`(() => {
        const element = document.querySelector('[data-island-part=header]');
        if (!element) return null;
        const { left, top, width } = element.getBoundingClientRect();
        return [left + width / 2, top + 12];
      })()`);
      if (!header) throw new Error('no header');
      const before = await page.log();
      await withTouch(page, async (touch) => {
        await touch('touchStart', header[0], header[1]);
        await sleep(60);
        await touch('touchEnd');
      });
      await sleep(900);
      const after = await page.log();
      assert.match(
        after.slice(before.length),
        /snap point:/u,
        'to another stop',
      );
    },
  },
  {
    name: 'island: less in it than it has room for, no taller than its highest stop (not dragged past it)',
    run: async (page) => {
      await page.open('island-composition-over-a-map');
      await sleep(1000);
      /** @returns {Promise<{ height: number, range: number, top: number } | null>} */
      const measure = () =>
        page.evaluate(`(() => {
          const scroller = document.querySelector('.uikit-island[data-snap] > .uikit-island-scroller');
          if (!scroller) return null;
          const stops = [...scroller.querySelectorAll('[data-island-part=stop]')];
          const top = stops.at(-1)?.offsetTop ?? 0;
          return { height: scroller.clientHeight, range: scroller.scrollHeight - scroller.clientHeight, top };
        })()`);
      const full = await measure();
      if (!full) throw new Error('no snapping island');
      // (Its content filling its room: its highest stop at the room's top.)
      assert.ok(
        Math.abs(full.range - full.top) <= 1,
        'filled: its range its highest stop',
      );
      // Most of its rows taken away: its highest stop lower.
      await page.evaluate(`(() => {
        const rows = document.querySelectorAll('[data-island-part=content] .uikit-list-item');
        [...rows].slice(2).forEach((row) => row.remove());
      })()`);
      await sleep(800);
      const short = await measure();
      if (!short) throw new Error('no snapping island');
      assert.ok(short.top < full.top - 100, 'its highest stop lower');
      assert.ok(
        short.height < full.height - 100,
        'its box lower, not as tall as its room',
      );
      assert.ok(
        Math.abs(short.range - short.top) <= 1,
        'scrolled no further than its highest stop',
      );
    },
  },
  {
    name: 'island: its accessory above it (clear of the room its touches take), following it to another stop; its button pressed',
    run: async (page) => {
      await page.open('island-composition-over-a-map');
      await sleep(1000);
      const place = () =>
        page.evaluate(`(() => {
          const accessory = document.querySelector('[data-island-part=accessory]');
          const panel = accessory?.parentElement.querySelector(':scope > [data-island-part=root] [data-island-part=panel]');
          if (!accessory || !panel) return null;
          const own = accessory.getBoundingClientRect();
          const { top } = panel.getBoundingClientRect();
          return { gap: Math.round(top - own.bottom), height: Math.round(own.height), top: Math.round(top) };
        })()`);
      const first = await place();
      if (!first) throw new Error('no accessory');
      assert.equal(first.gap, 32, 'above its panel, clear of its reach');
      assert.ok(first.height > 0, 'its button in it');

      const header = await page.evaluate(`(() => {
        const { left, top, width } = document.querySelector('[data-island-part=header]').getBoundingClientRect();
        return [left + width / 2, top + 12];
      })()`);
      await withTouch(page, async (touch) => {
        await touch('touchStart', header[0], header[1]);
        await sleep(60);
        await touch('touchEnd');
      });
      await sleep(1000);
      const moved = await place();
      if (!moved) throw new Error('no accessory');
      assert.notEqual(moved.top, first.top, 'the island at another stop');
      assert.equal(moved.gap, 32, 'still above it');

      const button = await page.evaluate(`(() => {
        const { height, left, top, width } = document.querySelector('[data-island-part=accessory] button').getBoundingClientRect();
        return [left + width / 2, top + height / 2];
      })()`);
      await page.click(button);
      await sleep(300);
      assert.match(await page.log(), /Show My Location clicked/u);

      // Its room off the island's height (both no taller than it alone):
      // hidden, its island as tall as it may be again.
      const heights = await page.evaluate(`(async () => {
        const accessory = document.querySelector('[data-island-part=accessory]');
        // (Its island: beside it, in its parent; others on the page hidden.)
        const root = accessory.parentElement.querySelector(':scope > [data-island-part=root]');
        const read = () => Number.parseFloat(root.style.getPropertyValue('--uikit-island-max-height'));
        const frame = () => new Promise((resolve) => setTimeout(resolve, 300));
        const shared = read();
        const room = Math.ceil(accessory.getBoundingClientRect().height) + 32;
        accessory.style.display = 'none';
        await frame();
        return { alone: read(), room, shared };
      })()`);
      assert.equal(
        heights.alone - heights.shared,
        heights.room,
        'its room taken off',
      );
    },
  },
];
