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
      // Held: the card tinted, as a pressable one.
      const tint = JSON.stringify('::after');
      const tintOf = () =>
        page.evaluate(
          `getComputedStyle(document.querySelector('.uikit-card-root > .uikit-card-frame'), ${tint}).backgroundColor`,
        );
      const resting = await tintOf();
      await page.mouse('mousePressed', card.left + 20, card.bottom - 20);
      await sleep(80);
      const held = await tintOf();
      await page.mouse('mouseReleased', card.left + 20, card.bottom - 20);
      assert.notEqual(held, resting, 'the card shows the press');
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
        // (Six times as long: more than its popover, at its widest, has room
        // for.)
        element.textContent = element.textContent.repeat(6);
        const style = getComputedStyle(element);
        return { height: element.getBoundingClientRect().height, line: Number.parseFloat(style.lineHeight), select: style.userSelect };
      })()`);
      assert.ok(detail.height > detail.line * 1.5, 'wrapped');
      assert.equal(detail.select, 'text', 'selectable');

      // (Its label as wide as its text, its value the rest of the row.)
      const row = await page.evaluate(`(() => {
        const element = document.querySelector('.uikit-list-detail[data-wrap]');
        const item = element.parentElement.parentElement;
        const content = item.querySelector(':scope > [data-list-part=content]');
        const range = document.createRange();
        range.selectNodeContents(content);
        return { content: content.getBoundingClientRect().width, text: range.getBoundingClientRect().width, trailing: element.parentElement.getBoundingClientRect().width };
      })()`);
      assert.ok(row.content - row.text < 2, 'its label as wide as its text');
      assert.ok(row.trailing > row.content, 'its value the rest');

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
  {
    name: 'card: a 1x1 card’s title one line (no room for a second above its value), a larger one’s two',
    /**
     * @param {Page} page
     */
    run: async (page) => {
      await page.open('card-overview');
      await sleep(800);
      /** @type {[number, number, string][]} */
      const cards =
        await page.evaluate(`[...document.querySelectorAll('.uikit-card-root')].flatMap((card) => {
        const title = card.querySelector('.uikit-card-title');
        if (!title) return [];
        const { height, width } = card.querySelector(':scope > .uikit-card-frame').getBoundingClientRect();
        return [[width, height, getComputedStyle(title).webkitLineClamp]];
      })`);
      const small = cards.filter(
        ([width, height]) => width < 180 && height < 180,
      );
      const large = cards.filter(
        ([width, height]) => width >= 180 || height >= 180,
      );
      assert.ok(small.length > 0 && large.length > 0, 'both sizes there');
      assert.deepEqual(
        small.map((card) => card[2]),
        small.map(() => '1'),
        '1x1: one line',
      );
      assert.deepEqual(
        large.map((card) => card[2]),
        large.map(() => '2'),
        'larger: two',
      );
    },
  },
];
