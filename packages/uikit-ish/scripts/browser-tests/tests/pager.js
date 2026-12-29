/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- JavaScript, typed via JSDoc */
/* eslint-disable no-await-in-loop -- browser steps are sequential by design */

import assert from 'node:assert/strict';

import { sleep } from '../lib.js';

/** @typedef {import('../lib.js').Page} Page */

/** @type {import('../lib.js').Test[]} */
export const tests = [
  {
    name: 'pager: bleeding under a floating column beside it (its layout inset), to the screen’s edge; not, without bleed',
    /**
     * @param {Page} page
     */
    run: async (page) => {
      for (const [bleed, shift] of /** @type {const} */ ([
        [true, 100],
        [false, 0],
      ])) {
        await page.open('pager-parts-root', 'light', {
          state: [{ $rest: true, bleed: bleed || undefined }],
        });
        await sleep(400);
        const [before, after] = await page.evaluate(`(() => {
          const root = document.querySelector('.uikit-pager-root');
          const box = () => { const { left, width } = root.getBoundingClientRect(); return [Math.round(left), Math.round(width)]; };
          const before = box();
          root.parentElement.style.setProperty('--uikit-layout-inset-start', '100px');
          return [before, box()];
        })()`);
        assert.deepEqual(
          after,
          [before[0] - shift, before[1] + shift],
          `bleed ${String(bleed)}`,
        );
      }
    },
  },
];
