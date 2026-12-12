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
];
