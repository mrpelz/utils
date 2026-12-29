/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- JavaScript, typed via JSDoc */

import assert from 'node:assert/strict';

import { sleep } from '../lib.js';

/** @typedef {import('../lib.js').Page} Page */

/** @type {import('../lib.js').Test[]} */
export const tests = [
  {
    name: 'card: a filling corner button pressed anywhere on its card, its popover beside the card (useCardAnchor); an outdated value dimmer; a long detail wrapping, selectable',
    /**
     * @param {Page} page
     */
    run: async (page) => {
      await page.open('card-composition-details');
      await sleep(600);
      const card = await page.evaluate(`(() => {
        const { bottom, left, right, top, width } = document.querySelector('.uikit-card-root').getBoundingClientRect();
        return { bottom, left, right, top, width };
      })()`);
      // (Far from its corner button, top trailing: its bottom leading part.)
      await page.click([card.left + 20, card.bottom - 20]);
      await sleep(800);
      const popup = await page.evaluate(`(() => {
        const element = document.querySelector('.uikit-popover-popup');
        if (!element) return null;
        const { left, right, top } = element.getBoundingClientRect();
        return { left, right, top };
      })()`);
      assert.ok(popup, 'opened by a press away from its corner button');
      assert.match(await page.log(), /details: true/);
      // (Anchored to the card, its width, not its corner button's 44px.)
      const popupSelector = JSON.stringify('.uikit-popover-popup');
      const anchorWidth = await page.evaluate(
        `Number.parseFloat(getComputedStyle(document.querySelector(${popupSelector}).parentElement).getPropertyValue('--anchor-width'))`,
      );
      assert.equal(
        Math.round(anchorWidth),
        Math.round(card.width),
        'its anchor the card',
      );
      assert.ok(popup.top >= card.bottom - 1, 'below the card');

      const detail = await page.evaluate(`(() => {
        const element = document.querySelector('.uikit-list-detail[data-wrap]');
        const style = getComputedStyle(element);
        return { height: element.getBoundingClientRect().height, line: Number.parseFloat(style.lineHeight), select: style.userSelect };
      })()`);
      assert.ok(detail.height > detail.line * 1.5, 'wrapped');
      assert.equal(detail.select, 'text', 'selectable');

      const colors = await page.evaluate(`(() => {
        const value = document.querySelector('.uikit-card-value');
        const outdated = getComputedStyle(value).color;
        value.removeAttribute('data-outdated');
        const current = getComputedStyle(value).color;
        return [outdated, current];
      })()`);
      assert.notEqual(colors[0], colors[1], 'outdated: another color');
      assert.match(colors[0], /\/ 0\.\d+\)|rgba/, 'translucent, not opacity');
    },
  },
];
