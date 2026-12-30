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
    name: 'card: a title’s two lines where they fit above its value, one where they’d push past its card (measured), two again as it grows',
    /**
     * @param {Page} page
     */
    run: async (page) => {
      await page.open('card-overview');
      await sleep(800);
      /**
       * Its first titled card sized (px), its title long: its title's line
       * clamp, its lines and whether its layout overflows.
       *
       * @param {number} height
       * @returns {Promise<{ clamp: string, lines: number, overflows: boolean }>}
       */
      const sized = async (height) => {
        await page.evaluate(`(() => {
          const card = [...document.querySelectorAll('.uikit-card-root')].find((element) => element.querySelector(':scope > .uikit-card-frame > .uikit-card-layout > .uikit-card-title'));
          card.setAttribute('data-test-card', '');
          card.style.width = '110px';
          card.style.height = '${String(height)}px';
          card.querySelector('.uikit-card-title').textContent = 'All Windows Upstairs';
        })()`);
        await sleep(300);
        return page.evaluate(`(() => {
          const card = document.querySelector('[data-test-card]');
          const layout = card.querySelector('.uikit-card-layout');
          const title = layout.querySelector(':scope > .uikit-card-title');
          const lineHeight = Number.parseFloat(getComputedStyle(title).lineHeight);
          return {
            clamp: getComputedStyle(title).webkitLineClamp,
            lines: Math.round(title.clientHeight / lineHeight),
            overflows: layout.scrollHeight > layout.clientHeight,
          };
        })()`);
      };

      assert.deepEqual(
        await sized(130),
        { clamp: '2', lines: 2, overflows: false },
        'room for two: two',
      );
      assert.deepEqual(
        await sized(110),
        { clamp: '2', lines: 2, overflows: false },
        'a phone’s 1x1 (110px high): two',
      );
      // (Short only by the empty space below its last line's text, half its
      // line's leading: 38 of its 40px, two still.)
      const short = await sized(107);
      assert.equal(short.clamp, '2', 'short by its leading only (107px): two');
      assert.equal(short.overflows, false, 'its layout not overflowing');
      const shorter = await sized(106);
      assert.equal(shorter.clamp, '1', 'short by more (106px): one');
      const low = await sized(90);
      assert.equal(low.clamp, '1', 'too low for two: one');
      assert.equal(low.lines, 1, 'one line shown');
      assert.deepEqual(
        await sized(130),
        { clamp: '2', lines: 2, overflows: false },
        'grown again: two',
      );
    },
  },
];
