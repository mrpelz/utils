/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- JavaScript, typed via JSDoc */

import assert from 'node:assert/strict';

import { sleep } from '../lib.js';

/** @typedef {import('../lib.js').Page} Page */

export const tests = [
  {
    name: 'page: background none, something behind it: no color of its own, flat glass on it see-through, its lists without a box around their groups, the groups keeping their own',
    /**
     * @param {Page} page
     */
    run: async (page) => {
      /**
       * Its page's and its list's backgrounds, its first group's, and its
       * flat glass's backdrop.
       *
       * @returns {Promise<{ backdrop: string, group: string, list: string, page: string }>}
       */
      const colors = () =>
        page.evaluate(`(() => {
          const root = document.querySelector('[data-page-part=root]');
          const list = root.querySelector('.uikit-list-root');
          const group = root.querySelector('.uikit-list-group');
          return {
            backdrop: getComputedStyle(root).getPropertyValue('--uikit-glass-backdrop').trim(),
            group: getComputedStyle(group).backgroundColor,
            list: getComputedStyle(list).backgroundColor,
            page: getComputedStyle(root).backgroundColor,
          };
        })()`);
      const transparent = 'rgba(0, 0, 0, 0)';

      await page.open('page');
      await sleep(800);
      const grouped = await colors();
      assert.notEqual(grouped.page, transparent, 'grouped: its own color');
      assert.notEqual(grouped.group, transparent, 'grouped: its groups’');

      await page.open('page', 'light', {
        state: [null, { background: 'none' }],
      });
      await sleep(800);
      const none = await colors();
      assert.equal(none.backdrop, 'transparent', 'flat glass see-through');
      assert.equal(none.page, transparent, 'no color of its own');
      assert.equal(none.list, transparent, 'no box around the groups');
      assert.equal(none.group, grouped.group, 'its groups keeping theirs');
    },
  },
];
