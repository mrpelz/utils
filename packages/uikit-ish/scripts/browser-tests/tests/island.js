/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- JavaScript, typed via JSDoc */
/* eslint-disable no-await-in-loop -- browser steps are sequential by design */

import assert from 'node:assert/strict';

import { sleep } from '../lib.js';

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
    },
  },
];
