/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- JavaScript, typed via JSDoc */
/* eslint-disable no-await-in-loop -- browser steps are sequential by design */

import assert from 'node:assert/strict';

import { sleep, withTouch } from '../lib.js';

/** @typedef {import('../lib.js').Page} Page */

/**
 * The demo's metrics, by their terms.
 *
 * @param {Page} page
 * @returns {Promise<Record<string, string>>}
 */
const metrics = (page) =>
  page.evaluate(
    `Object.fromEntries([...${page.section}.querySelectorAll('dt')].map((term) => [term.textContent, term.nextElementSibling.textContent]))`,
  );

/**
 * One of the demo's metrics.
 *
 * @param {Page} page
 * @param {string} term
 */
const metric = async (page, term) => {
  const all = await metrics(page);
  return all[term];
};

/** @type {import('../lib.js').Test[]} */
/**
 * A safe area inset's custom property on the root, read (an expression).
 *
 * @param {string} side
 */
const inset = (side) =>
  `getComputedStyle(document.documentElement).getPropertyValue(${JSON.stringify(`--uikit-safe-area-inset-${side}`)}).trim()`;

/**
 * An overscroll area on a tab (in its page, or `isBeside` it, as in its
 * header) pulled, then another tab's page that doesn't scroll.
 *
 * @param {boolean} isBeside
 * @returns {import('../lib.js').Test}
 */
const refreshTabs = (isBeside) => ({
  name: `viewport: an overscroll area ${isBeside ? 'beside its page (e.g. in its header)' : 'on a page'} holds only while its page is shown: pulled on another tab’s page that doesn’t scroll, nothing moves`,
  /** @param {Page} page */
  run: async (page) => {
    const bounce = JSON.stringify('--uikit-viewport-bounce');
    const refresh = JSON.stringify(
      isBeside
        ? '.uikit-viewport-content > div:not(.uikit-page-root) [data-kitchen-sink-refresh]'
        : '.uikit-page-root [data-kitchen-sink-refresh]',
    );
    const both = JSON.stringify(
      '[data-kitchen-sink-still], [data-kitchen-sink-refresh]',
    );
    /**
     * The elements moved along as pulled (their class names; none: none
     * set).
     *
     * @returns {Promise<string[]>}
     */
    const moved = () =>
      page.evaluate(
        `[...document.querySelectorAll('*')].filter((element) => element instanceof HTMLElement && element.style.getPropertyValue(${bounce})).map((element) => element.className)`,
      );
    /**
     * Pulled down by a finger from a third of the way down, its moved
     * elements while held.
     */
    const pull = async () => {
      const { height, width } = await page.evaluate(
        '({ height: innerHeight, width: innerWidth })',
      );
      /** @type {string[]} */
      let seen = [];
      await withTouch(page, async (touch) => {
        const x = Math.round(width / 2);
        const y = Math.round(height / 3);
        await touch('touchStart', x, y);
        for (let step = 1; step <= 10; step += 1) {
          await touch('touchMove', x, y + step * 20);
          await sleep(30);
        }
        seen = await moved();
        await touch('touchEnd');
      });
      await sleep(800);
      return seen;
    };
    /** @param {string} pages */
    const openSink = async (pages) => {
      await page.browser.send('Page.navigate', { url: 'about:blank' });
      await page.browser.send('Page.navigate', {
        url: `${page.url}kitchen-sink#${pages}`,
      });
      await sleep(3000);
    };

    await openSink(
      `viewport,viewport/refresh-tabs${isBeside ? '-beside' : ''}`,
    );
    assert.ok(
      await page.evaluate(`!!document.querySelector(${refresh})`),
      isBeside
        ? 'its overscroll area beside its page'
        : 'its overscroll area in its page',
    );
    const onItsPage = await pull();
    assert.ok(
      onItsPage.some((name) => name.includes('uikit-page-root')),
      `its page moved along as pulled (${JSON.stringify(onItsPage)})`,
    );

    // (Its other tab: the list's page hidden, kept.)
    await page.evaluate(
      `document.querySelector(${JSON.stringify('[data-kitchen-sink-tab]')}).click()`,
    );
    await sleep(800);
    assert.equal(
      await page.evaluate(`document.querySelectorAll(${both}).length`),
      2,
      'the other tab shown, the area still mounted',
    );
    assert.deepEqual(await pull(), [], 'nothing moved on the other tab');
  },
});

export const tests = [
  {
    name: 'viewport: a least safe area inset, the larger of it and the system’s, in px; none set, the system’s alone',
    /**
     * @param {Page} page
     */
    run: async (page) => {
      const insets = () =>
        page.evaluate(`[${inset('top')}, ${inset('bottom')}]`);

      // (The docs' provider sets none.)
      await page.open('viewport');
      assert.deepEqual(await insets(), ['0px', '0px'], 'none set');

      // (The kitchen sink's: `{ top: 8 }`.)
      await page.browser.send('Page.navigate', { url: 'about:blank' });
      await page.browser.send('Page.navigate', {
        url: `${page.url}kitchen-sink#viewport`,
      });
      await sleep(3000);
      assert.deepEqual(await insets(), ['8px', '0px'], 'no system inset');

      await page.browser.send('Emulation.setSafeAreaInsetsOverride', {
        insets: { bottom: 34, left: 0, right: 0, top: 47 },
      });
      const { height, width } = await page.evaluate(
        '({ height: innerHeight, width: innerWidth })',
      );
      await page.browser.send('Emulation.setDeviceMetricsOverride', {
        deviceScaleFactor: 1,
        height,
        mobile: false,
        width: width - 1,
      });
      await sleep(500);
      assert.deepEqual(
        await insets(),
        ['47px', '34px'],
        'a larger system inset, not added to',
      );
      await page.browser.send('Emulation.setSafeAreaInsetsOverride', {
        insets: {},
      });
      await page.browser.send('Emulation.clearDeviceMetricsOverride');
    },
  },
  {
    name: 'viewport: a veiled edge, its blur under the scroller’s own background (light: lightening; dark: darkening); a soft one, the blur alone',
    /**
     * @param {Page} page
     */
    run: async (page) => {
      /**
       * A kitchen sink edge page's top edge effect, content scrolled under
       * it: its kind, its veil's color, its blur.
       *
       * @param {string} key
       * @param {'dark' | 'light'} scheme
       */
      const edgeOf = async (key, scheme) => {
        await page.browser.send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: scheme }],
        });
        await page.browser.send('Page.navigate', { url: 'about:blank' });
        await page.browser.send('Page.navigate', {
          url: `${page.url}kitchen-sink#viewport,${key}`,
        });
        await sleep(3000);
        await page.evaluate(`(() => {
          const scroller = [...document.querySelectorAll('.uikit-viewport-content')].findLast((element) => element.scrollHeight > element.clientHeight + 20);
          scroller.scrollTop = 120;
        })()`);
        await sleep(500);
        return page.evaluate(`(() => {
          const effect = [...document.querySelectorAll('.uikit-viewport-edge-effect[data-edge=block-start]')].at(-1);
          const before = getComputedStyle(effect, '::before');
          return { background: before.backgroundColor, blur: before.backdropFilter, kind: effect.dataset.edgeEffect };
        })()`);
      };

      for (const [scheme, color] of /** @type {const} */ ([
        ['light', 'rgb(255, 255, 255)'],
        ['dark', 'rgb(0, 0, 0)'],
      ])) {
        const veiled = await edgeOf('viewport/veiled', scheme);
        assert.equal(veiled.kind, 'veiled');
        // (Its scroller paints none here: the system background, as seen.)
        assert.equal(
          veiled.background,
          color,
          `${scheme}: lightening/darkening`,
        );
        assert.match(veiled.blur, /blur/u, `${scheme}: blurred`);

        const soft = await edgeOf('viewport/soft', scheme);
        assert.equal(soft.kind, 'soft');
        assert.equal(soft.background, 'rgba(0, 0, 0, 0)', `${scheme}: no veil`);
      }
    },
  },
  {
    name: 'viewport: the visual viewport, as custom properties',
    /**
     * @param {Page} page
     */
    run: async (page) => {
      await page.open('viewport');
      const [properties, size] = await page.evaluate(`(() => {
        const style = document.documentElement.style;
        return [['height', 'width', 'top', 'keyboard-inset'].map((name) => style.getPropertyValue('--uikit-viewport-' + name)), [innerWidth, innerHeight]];
      })()`);
      assert.deepEqual(properties, [
        `${size[1]}px`,
        `${size[0]}px`,
        '0px',
        '0px',
      ]);
      assert.equal(await metric(page, 'Keyboard'), '0px');
    },
  },
  {
    name: 'viewport: scroll tracking turns past a threshold',
    /**
     * @param {Page} page
     */
    run: async (page) => {
      await page.open('viewport');
      // Something to scroll (raw, the page is as high as the demo).
      await page.evaluate(
        `document.body.style.minHeight = ${JSON.stringify('300vh')}`,
      );
      const scrollBy = async (/** @type {number} */ distance) => {
        await page.evaluate(`window.scrollBy(0, ${distance})`);
        await sleep(150);
      };

      await scrollBy(200);
      assert.equal(await metric(page, 'Scrolling'), 'down');
      // Jitter (under 8px) doesn't turn it.
      await scrollBy(-5);
      assert.equal(await metric(page, 'Scrolling'), 'down');
      await scrollBy(-20);
      assert.equal(await metric(page, 'Scrolling'), 'up');
      assert.match(
        await page.log(),
        /scrolling down at \d+px.*scrolling up at \d+px/su,
      );
    },
  },
  {
    name: 'viewport: bars at the visual viewport',
    /**
     * @param {Page} page
     */
    run: async (page) => {
      await page.open('viewport-bar');
      const bar = await page.evaluate(`(() => {
        const field = document.querySelector('[aria-label=Message]');
        let bar = field;
        while (getComputedStyle(bar).position !== 'fixed') bar = bar.parentElement;
        return Math.round(innerHeight - bar.getBoundingClientRect().bottom);
      })()`);
      assert.equal(bar, 0);
    },
  },
  {
    name: 'viewport: anchors at each edge, the content layer; the keyboard pushes (or covers) them',
    /**
     * @param {Page} page
     */
    run: async (page) => {
      const shown = { $rest: true, shown: true };
      await page.open('viewport-anchors', 'light', {
        state: [shown, shown, shown, shown, shown],
      });
      /** @returns {Promise<{ bottom: number[], layer: number[], leading: number[], top: number[], trailing: number[] }>} */
      const boxes = () =>
        page.evaluate(`(() => {
          const box = (element) => { const { bottom, left, right, top } = element.getBoundingClientRect(); return [left, top, innerWidth - right, innerHeight - bottom].map(Math.round); };
          const sample = (text) => box([...document.querySelectorAll('div')].find((element) => element.textContent === text && getComputedStyle(element.parentElement).position === 'fixed').parentElement);
          const layer = [...document.querySelectorAll('div')].find((element) => getComputedStyle(element).position === 'fixed' && getComputedStyle(element).overflowY === 'auto');
          return { bottom: sample('Bottom'), layer: box(layer), leading: sample('Leading'), top: sample('Top'), trailing: sample('Trailing') };
        })()`);

      // [left, top, right, bottom] distances to the viewport's edges.
      const at = await boxes();
      assert.deepEqual(at.top.slice(0, 3), [0, 0, 0], 'top');
      assert.deepEqual([at.bottom[0], at.bottom[2], at.bottom[3]], [0, 0, 0]);
      assert.deepEqual(
        [at.leading[0], at.leading[1], at.leading[3]],
        [0, 0, 0],
      );
      assert.deepEqual(
        [at.trailing[1], at.trailing[2], at.trailing[3]],
        [0, 0, 0],
      );
      assert.deepEqual(at.layer, [0, 0, 0, 0], 'layer');

      // A keyboard (as the provider sets it): above it, the bottom bar, the
      // sides and the (resized) layer.
      await page.evaluate(
        `document.documentElement.style.setProperty(${JSON.stringify('--uikit-viewport-keyboard-inset')}, '300px')`,
      );
      // (Once they've followed it: 250ms.)
      await sleep(400);
      const keyboard = await boxes();
      assert.equal(keyboard.bottom[3], 300, 'pushed');
      assert.equal(keyboard.leading[3], 300, 'sides');
      // The layer on behind the keyboard (what's over it, e.g. a form bar,
      // a keyboard of glass, showing its content), its end clear of it: its
      // end padding the keyboard's.
      /** The content layer's end padding. */
      const endPadding = () =>
        page.evaluate(
          `getComputedStyle([...document.querySelectorAll(${JSON.stringify('div')})].find((element) => getComputedStyle(element).position === 'fixed' && getComputedStyle(element).overflowY === 'auto')).paddingBottom`,
        );
      assert.equal(keyboard.layer[3], 0, 'resized: on behind it');
      assert.equal(await endPadding(), '300px', 'resized: its end clear');

      await page.setState(1, { keyboard: 'cover' });
      await page.setState(4, { keyboard: 'overlay' });
      await sleep(400);
      const covered = await boxes();
      assert.equal(covered.bottom[3], 0, 'covered');
      assert.equal(covered.layer[3], 0, 'overlaid');
      assert.equal(await endPadding(), '0px', 'overlaid: its end too');

      // Right to left: leading is the right.
      await page.evaluate(
        `document.documentElement.dir = ${JSON.stringify('rtl')}`,
      );
      await sleep(100);
      const rtl = await boxes();
      assert.equal(rtl.leading[2], 0, 'leading at the right');
      assert.equal(rtl.trailing[0], 0, 'trailing at the left');
    },
  },
  {
    name: 'viewport: with the keyboard, a content layer holding a page leaves its end to it: both on behind the keyboard, the page’s end clear of it',
    /**
     * @param {Page} page
     */
    run: async (page) => {
      await page.open('navigation', 'light', { isFramed: false });
      /** The content layer's and its shown page's bottoms and end paddings. */
      const read = () =>
        page.evaluate(`(() => {
          const content = document.querySelector('[data-viewport-part=content]');
          const shown = [...document.querySelectorAll('.uikit-page-root')].find((element) => element.getBoundingClientRect().width > 0);
          const end = (element) => [Math.round(innerHeight - element.getBoundingClientRect().bottom), getComputedStyle(element).paddingBottom];
          return [end(content), end(shown)];
        })()`);
      assert.deepEqual(await read(), [
        [0, '0px'],
        [0, '0px'],
      ]);

      // A keyboard (as the provider sets it).
      await page.evaluate(
        `document.documentElement.style.setProperty(${JSON.stringify('--uikit-viewport-keyboard-inset')}, '300px')`,
      );
      await sleep(400);
      assert.deepEqual(await read(), [
        [0, '0px'],
        [0, '300px'],
      ]);
    },
  },
  refreshTabs(false),
  refreshTabs(true),
];
