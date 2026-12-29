/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- JavaScript, typed via JSDoc */
/* eslint-disable no-await-in-loop -- browser steps are sequential by design */

import assert from 'node:assert/strict';

import { sleep } from '../lib.js';
import { floatingBox, floatingCases, headerAlone } from './island.js';

/** @typedef {import('../lib.js').Page} Page */

/**
 * The open sheet's box (left, top, right, bottom from its screen's edges:
 * the demo's phone or tablet, or the viewport's), corners and width, its
 * screen's width and top safe area inset (raw: none), or null.
 *
 * @param {Page} page
 */
const sheet = (page) =>
  page.evaluate(`(() => {
    const popup = document.querySelector('[data-detent]');
    if (!popup) return null;
    const screen = popup.closest('.demo-phone, .demo-tablet');
    const frame = screen ? screen.getBoundingClientRect() : { bottom: innerHeight, left: 0, right: innerWidth, top: 0 };
    const { bottom, left, right, top } = popup.getBoundingClientRect();
    const safeTop = parseFloat(getComputedStyle(screen ?? document.documentElement).getPropertyValue('--uikit-safe-area-inset-top')) || 0;
    return { box: [left - frame.left, top - frame.top, frame.right - right, frame.bottom - bottom].map(Math.round), radius: getComputedStyle(popup).borderRadius, safeTop: Math.round(safeTop), screenWidth: Math.round(frame.right - frame.left), width: Math.round(right - left) };
  })()`);

/** @type {import('../lib.js').Test[]} */
export const tests = [
  {
    name: 'sheet: large (compact: from 10px below the top), medium (8px in, its content’s height), a form sheet in a regular width',
    run: async (page) => {
      // (In the demo's phone: compact.)
      await page.open('sheet', 'light', {
        state: [{ $rest: true, defaultOpen: true }],
      });
      await sleep(600);
      const large = await sheet(page);
      if (!large) throw new Error('not open');
      assert.deepEqual(
        [large.box, large.radius, large.width],
        [[0, 10 + large.safeTop, 0, 0], '38px 38px 0px 0px', large.screenWidth],
        '10px below the top safe area inset, the screen’s width',
      );

      await page.open('sheet', 'light', {
        state: [{ defaultOpen: true }, { detent: 'medium' }],
      });
      await sleep(600);
      const medium = await sheet(page);
      if (!medium) throw new Error('not open');
      assert.deepEqual(
        [medium.box[0], medium.box[2], medium.box[3], medium.radius],
        [8, 8, 8, '42px'],
        '8px from the screen’s edges, over the home indicator',
      );
      // Its content's height: shorter than its maximum (64px short of the
      // screen, its top then 64px less its bottom's 8px down).
      assert.ok(medium.box[1] > 64 - 8, 'its content’s height');

      // A regular width (a tablet's screen): a form sheet, centered.
      await page.open('sheet-composition-form-sheet');
      await page.evaluate(`${page.section}.querySelector('button').click()`);
      await sleep(800);
      const form = await sheet(page);
      if (!form) throw new Error('not open');
      assert.equal(form.radius, '38px');
      assert.ok(Math.abs(form.box[0] - form.box[2]) <= 1, 'centered');
      assert.ok(Math.abs(form.box[1] - form.box[3]) <= 1, 'centered');
      assert.ok(form.width <= 936);
    },
  },
  {
    name: 'sheet: a card placed by its side and as wide as its size (fill: up to its maxSize), within the window; a form sheet not',
    run: async (page) => {
      for (const [props, expected] of floatingCases(
        await page.evaluate('innerWidth'),
      )) {
        await page.open('sheet-parts-popup', 'light', {
          state: [{ $rest: true, compact: false, regular: 'card', ...props }],
        });
        await sleep(800);
        assert.deepEqual(
          await floatingBox(page, '[data-sheet-part=popup][data-card]'),
          expected,
          JSON.stringify(props),
        );
      }

      // (A form sheet: centered, at its own size, whatever its side.)
      await page.open('sheet-parts-popup', 'light', {
        state: [{ $rest: true, compact: false, side: 'inline-end', size: 320 }],
      });
      await sleep(800);
      const form = await floatingBox(page, '[data-sheet-part=popup]');
      if (!form) throw new Error('not open');
      assert.ok(Math.abs(form[0] - form[1]) <= 1, 'centered');
      assert.notEqual(form[2], 320, 'its own width');
    },
  },
  {
    name: 'sheet: medium, its header alone (no content), as tall as its header',
    run: async (page) => {
      await page.open('sheet-parts-popup', 'light', {
        isFramed: true,
        state: [{ $rest: true, detent: 'medium' }],
      });
      await sleep(800);
      const heights = await headerAlone(
        page,
        'sheet',
        '[data-sheet-part=popup]',
      );
      if (!heights) throw new Error('not open');
      const [header, popup] = heights;
      assert.ok(header > 0, 'its header shown');
      assert.equal(popup, header, 'as tall as its header');
    },
  },
  {
    name: 'sheet: dragged down by its header, a little: it springs back; far enough: dismissed',
    run: async (page) => {
      await page.open('sheet', 'light', {
        state: [{ $rest: true, defaultOpen: true }],
      });
      await sleep(600);
      const header = await page.rect('[data-sheet-part=header]');
      const x = header.x + header.width / 2;
      const y = header.y + 6;
      /** @param {number} distance */
      const drag = async (distance) => {
        await page.mouse('mousePressed', x, y);
        for (let step = 1; step <= 10; step += 1) {
          await page.mouse('mouseMoved', x, y + (distance * step) / 10);
          await sleep(40);
        }
        await sleep(150);
        await page.mouse('mouseReleased', x, y + distance);
        await sleep(600);
      };

      const before = await sheet(page);
      await drag(60);
      assert.deepEqual(await sheet(page), before, 'sprung back');

      await drag(500);
      assert.equal(await sheet(page), null, 'dismissed');
      assert.match(await page.log(), /open change: false/u);
    },
  },
  {
    name: 'sheet: a stop’s room below its group whatever follows it (another group, or a list): the same',
    run: async (page) => {
      await page.open('sheet-parts-snap-group');
      await sleep(1200);
      const panel = JSON.stringify('.uikit-sheet-panel');
      const shown = () =>
        page.evaluate(
          `Math.round(innerHeight - document.querySelector(${panel}).getBoundingClientRect().top)`,
        );
      const before = await shown();
      // (A plain block after the first group, as a list, before the
      // next group.)
      await page.evaluate(`(() => {
        const block = document.createElement('div');
        block.style.height = '100px';
        document.querySelector('.uikit-sheet-snap-group').after(block);
      })()`);
      await sleep(1200);
      assert.ok(before > 0, 'at its first stop');
      assert.equal(await shown(), before, 'its room below it kept');
    },
  },
];
