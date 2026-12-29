/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- JavaScript, typed via JSDoc */
/* eslint-disable no-await-in-loop -- browser steps are sequential by design */

import assert from 'node:assert/strict';

import { sleep, withTouch } from '../lib.js';

/** @typedef {import('../lib.js').Page} Page */

/**
 * The navigation's pages: their roles and left edges (relative to it).
 *
 * @param {Page} page
 * @returns {Promise<[string, number][]>}
 */
const frames = (page) =>
  page.evaluate(`(() => {
    const root = document.querySelector('[data-navigation-part=root]').getBoundingClientRect();
    return [...document.querySelectorAll('[data-navigation-part=page]')].map((frame) => [frame.dataset.navigationRole, Math.round(frame.getBoundingClientRect().left - root.left)]);
  })()`);

/**
 * Clicks a row's title (by its text).
 *
 * @param {Page} page
 * @param {string} text
 */
// eslint-disable-next-line unicorn/no-unnecessary-parameters
const drillInto = async (page, text) => {
  /** @type {[number, number]} */
  const center = await page.evaluate(`(() => {
    const title = [...document.querySelectorAll('[data-navigation-role=current] [data-list-part=title]')].find((element) => element.textContent === ${JSON.stringify(text)});
    const { height, width, x, y } = title.getBoundingClientRect();
    return [x + width / 2, y + height / 2];
  })()`);
  await page.click(center);
};

/** @type {import('../lib.js').Test[]} */
export const tests = [
  {
    name: 'navigation: a pushed page slides in over the one under it, its header’s bar moving with it',
    run: async (page) => {
      await page.open('navigation');
      assert.deepEqual(await frames(page), [['current', 0]]);

      const sampled = page.sample(`(() => {
        const root = document.querySelector('[data-navigation-part=root]').getBoundingClientRect().left;
        const top = document.querySelector('[data-navigation-role=top]');
        const under = document.querySelector('[data-navigation-role=under]');
        if (!top || !under) return null;
        return {
          bar: Math.round(top.querySelector('[role=toolbar]').getBoundingClientRect().left - root),
          top: Math.round(top.getBoundingClientRect().left - root),
          under: Math.round(under.getBoundingClientRect().left - root),
        };
      })()`);
      await drillInto(page, 'General');
      /** @type {({ bar: number, top: number, under: number } | null)[]} */
      const samples = await sampled;
      const moving = samples.filter(
        /** @returns {sample is { bar: number, top: number, under: number }} */
        (sample) => sample !== null,
      );
      assert.ok(
        moving.some(({ top }) => top > 20),
        'sliding in, not jumping',
      );
      assert.ok(
        moving.some(({ under }) => under < -20),
        'the one under it moving back',
      );
      assert.ok(
        moving.every(({ bar, top }) => Math.abs(bar - top) <= 1),
        `the bar with its page: ${moving.map(({ bar, top }) => `${String(bar)}/${String(top)}`).join(', ')}`,
      );

      await sleep(500);
      assert.deepEqual(await frames(page), [
        ['hidden', 0],
        ['current', 0],
      ]);
      assert.match(await page.log(), /push: general/u);
    },
  },
  {
    name: 'navigation: the back button pops; swiped back far enough, it pops, otherwise not',
    run: async (page) => {
      await page.open('navigation');
      await drillInto(page, 'General');
      await sleep(500);

      // The back button.
      const back = await page.rect('[data-navigation-role=current] button');
      await page.click([back.x + back.width / 2, back.y + back.height / 2]);
      await sleep(600);
      assert.deepEqual(await frames(page), [['current', 0]]);

      await drillInto(page, 'General');
      await sleep(500);
      const root = await page.rect('[data-navigation-part=root]');
      const y = root.y + root.height / 2;
      /** @param {number} distance */
      const swipe = async (distance) => {
        await withTouch(page, async (touch) => {
          await touch('touchStart', root.x + 5, y);
          for (let step = 1; step <= 6; step += 1) {
            await touch('touchMove', root.x + 5 + (distance * step) / 6, y);
            await sleep(40);
          }
          await sleep(100);
          await touch('touchEnd');
        });
        await sleep(700);
      };

      // A little (and slowly): it settles back.
      await swipe(root.width * 0.2);
      assert.deepEqual(await frames(page), [
        ['hidden', 0],
        ['current', 0],
      ]);

      // Past half: popped (by the app, on `onBack`).
      await swipe(root.width * 0.7);
      assert.deepEqual(await frames(page), [['current', 0]]);
      // (The app's pops only (`pop (reason)`), not their completions
      // (`transition complete: pop, …`).)
      const log = await page.log();
      assert.equal(log.match(/^pop \(/gmu)?.length, 2, 'popped twice');
    },
  },
  {
    name: 'navigation: switching to another stack shows it at once',
    run: async (page) => {
      await page.open('navigation');
      await drillInto(page, 'General');
      await sleep(500);

      const sampled = page.sample(
        `document.querySelectorAll(${JSON.stringify('[data-navigation-role=top], [data-navigation-role=under]')}).length`,
        400,
      );
      const mail = await page.evaluate(`(() => {
        const { height, width, x, y } = [...document.querySelectorAll('[role=radio]')].find((item) => item.textContent.startsWith('Mail')).getBoundingClientRect();
        return [x + width / 2, y + height / 2];
      })()`);
      await page.click(mail);
      /** @type {number[]} */
      const moving = await sampled;
      assert.ok(
        moving.every((count) => count === 0),
        'no transition',
      );
      assert.deepEqual(await frames(page), [['current', 0]]);
    },
  },
  {
    name: 'navigation: its swipe area beside a floating sidebar; one at the screen’s edge over it while it floats open, swiped back from there',
    run: async (page) => {
      await page.browser.send('Page.navigate', { url: 'about:blank' });
      await page.browser.send('Page.navigate', {
        url: `${page.url}kitchen-sink#viewport,viewport/veiled`,
      });
      await sleep(3000);
      const open = JSON.stringify(
        '[data-layout-part=column][data-floating]:not([data-closed])',
      );
      const sidebar = await page.evaluate(
        `Math.round(document.querySelector(${open})?.getBoundingClientRect().right ?? 0)`,
      );
      assert.ok(sidebar > 0, 'its sidebar floating open');
      /** @type {{ edge: string, inLayout: boolean, left: number, shown: boolean }[]} */
      const areas =
        await page.evaluate(`[...document.querySelectorAll('.uikit-navigation-swipe-area')].map((element) => ({
        edge: element.dataset.edge,
        inLayout: element.parentElement?.dataset.layoutPart === 'root',
        left: Math.round(element.getBoundingClientRect().left),
        shown: getComputedStyle(element).display !== 'none',
      }))`);
      assert.deepEqual(
        areas.find(({ edge }) => edge === 'column'),
        { edge: 'column', inLayout: false, left: sidebar, shown: true },
        'beside the sidebar',
      );
      assert.deepEqual(
        areas.find(({ edge }) => edge === 'screen'),
        { edge: 'screen', inLayout: true, left: 0, shown: true },
        'at the screen’s edge, over the sidebar',
      );
      await page.drag([4, 400], [sidebar + 200, 400], {
        duration: 400,
        steps: 16,
      });
      await sleep(1500);
      assert.equal(
        await page.evaluate('decodeURIComponent(location.hash)'),
        '#viewport',
        'swiped back',
      );
    },
  },
  {
    name: 'navigation: a background in a page moving with it, over the pages beneath, its page see-through; another picture crossfaded, then the one',
    run: async (page) => {
      await page.open('navigation-composition-backgrounds');
      await sleep(600);
      /** @param {string} text */
      const press = (text) =>
        page.evaluate(
          `[...document.querySelectorAll('button')].find((button) => button.textContent.trim() === ${JSON.stringify(text)}).click()`,
        );
      const state = () =>
        page.evaluate(`(() => {
          const background = document.querySelector('.uikit-viewport-background');
          if (!background) return null;
          const frame = background.closest('.uikit-navigation-frame');
          const { left, width } = background.getBoundingClientRect();
          return {
            frameLeft: Math.round(frame.getBoundingClientRect().left),
            layers: [...background.children].map((layer) => layer.hasAttribute('data-shown')),
            left: Math.round(left),
            pageBackground: getComputedStyle(frame.querySelector('.uikit-page-root')).backgroundColor,
            pageGlassBackdrop: getComputedStyle(frame.querySelector('.uikit-page-root')).getPropertyValue('--uikit-glass-backdrop').trim(),
            rootPageBackground: getComputedStyle(document.querySelector('.uikit-navigation-frame:not(:has(.uikit-viewport-background)) .uikit-page-root')).backgroundColor,
            width: Math.round(width),
          };
        })()`);
      await press('Beach');
      await sleep(120);
      const moving = await state();
      assert.ok(moving, 'its background there');
      assert.equal(moving.left, moving.frameLeft, 'moving with its page');
      assert.ok(moving.left > 0, 'still sliding in');
      await sleep(900);
      const shown = await state();
      assert.equal(shown.left, 0, 'at rest');
      assert.equal(
        shown.pageBackground,
        'rgba(0, 0, 0, 0)',
        'its page see-through',
      );
      assert.notEqual(
        shown.rootPageBackground,
        'rgba(0, 0, 0, 0)',
        'the page beneath its own',
      );
      assert.equal(
        shown.pageGlassBackdrop,
        'transparent',
        'flat glass on it see-through too',
      );
      assert.deepEqual(shown.layers, [true], 'one picture');

      await press('Another Picture');
      await sleep(60);
      const fading = await state();
      assert.equal(fading.layers.length, 2, 'the new one over the old');
      await sleep(1000);
      const faded = await state();
      assert.deepEqual(faded.layers, [true], 'then the new one alone');

      // Back to the first one, then again before that fade is over (the
      // demo's two pictures): one picture once all are over, none piled up.
      await press('Another Picture');
      await sleep(60);
      await press('Another Picture');
      await sleep(60);
      const switching = await state();
      assert.equal(switching.layers.length, 3, 'each over the one before');
      await sleep(1200);
      const settled = await state();
      assert.deepEqual(settled.layers, [true], 'then the last one alone');
    },
  },
  {
    name: 'navigation: focus on the new page’s title after a push; back on what opened it after a pop',
    run: async (page) => {
      await page.open('navigation-composition-backgrounds');
      await sleep(600);
      /** @param {string} text */
      const press = (text) =>
        page.evaluate(
          `(() => { const button = [...document.querySelectorAll('button')].find((each) => (each.textContent.trim() || each.getAttribute('aria-label')) === ${JSON.stringify(text)}); button.focus(); button.click(); })()`,
        );
      const label = JSON.stringify('aria-label');
      const focused = () =>
        page.evaluate(
          `(document.activeElement?.textContent.trim() || document.activeElement?.getAttribute(${label})) ?? ''`,
        );
      await press('Beach');
      await sleep(1000);
      assert.equal(await focused(), 'Beach', 'its title');
      assert.equal(
        await page.evaluate('document.activeElement.className'),
        'uikit-toolbar-title',
      );
      await press('Places');
      await sleep(1000);
      assert.equal(await focused(), 'Beach', 'what opened it');
      assert.equal(
        await page.evaluate('document.activeElement.tagName'),
        'BUTTON',
      );
    },
  },
];
