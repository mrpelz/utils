/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- JavaScript, typed via JSDoc */
/* eslint-disable no-await-in-loop -- browser steps are sequential by design */

import assert from 'node:assert/strict';

import { sleep } from '../lib.js';

/** @type {import('../lib.js').Test[]} */
export const tests = [
  {
    name: 'segmented: on wide items, the lens grows sideways by at most twice its vertical growth, a capsule',
    run: async (page) => {
      await page.open('list-segmented');
      const item = await page.evaluate(`(() => {
        const item = ${page.section}.querySelector('[role=radio]');
        const { height, width, x, y } = item.getBoundingClientRect();
        return { height, width, x, y };
      })()`);
      await page.mouse(
        'mousePressed',
        item.x + item.width / 2,
        item.y + item.height / 2,
      );
      await sleep(600);
      const lens = await page.evaluate(`(() => {
        const root = ${page.section}.querySelector('[role=radiogroup]');
        const lens = [...root.querySelectorAll(':scope > span')].find((span) => getComputedStyle(span).zIndex === '2');
        const box = lens.getBoundingClientRect();
        const style = getComputedStyle(root);
        return {
          base: [parseFloat(style.getPropertyValue('--uikit-segmented-lens-width')), parseFloat(style.getPropertyValue('--uikit-segmented-lens-height'))],
          height: box.height,
          radius: getComputedStyle(lens).borderRadius,
          scale: getComputedStyle(lens).scale,
          width: box.width,
        };
      })()`);
      await page.mouse(
        'mouseReleased',
        item.x + item.width / 2,
        item.y + item.height / 2,
      );

      const [width, height] = lens.base;
      const grownX = lens.width - width;
      const grownY = lens.height - height;
      assert.ok(grownY > 0, 'grows');
      assert.ok(
        grownX <= 2 * grownY + 0.5,
        `sideways ${grownX}, vertically ${grownY}`,
      );
      // Sized, not scaled: round ends.
      assert.deepEqual([lens.radius, lens.scale], ['100px', 'none']);
    },
  },
  {
    name: 'segmented: released, the lens settles on the center of the chosen item',
    run: async (page) => {
      await page.open('segmented');
      /** @type {[number, number][]} */
      const items = await page.evaluate(
        `[...${page.section}.querySelectorAll('[role=radio]')].map((item) => { const { height, width, x, y } = item.getBoundingClientRect(); return [x + width / 2, y + height / 2]; })`,
      );
      const [first, second] = items;
      if (!first || !second) throw new Error('missing items');
      await page.mouse('mousePressed', ...first);
      await sleep(300);
      await page.mouse('mouseMoved', ...second);
      await sleep(400);
      const sampling = page.sample(
        `(() => {
          const lens = [...${page.section}.querySelectorAll('[role=radiogroup] > span')].find((span) => getComputedStyle(span).zIndex === '2');
          const box = lens.getBoundingClientRect();
          return Math.round(box.left + box.width / 2);
        })()`,
        500,
      );
      await page.mouse('mouseReleased', ...second);
      /** @type {number[]} */
      const centers = await sampling;
      const drift = Math.max(
        ...centers.map((center) => Math.abs(center - second[0])),
      );
      assert.ok(drift <= 1, `drifts ${drift}px`);
    },
  },
  {
    name: 'segmented: labels fit when sized to content',
    run: async (page) => {
      await page.open('segmented');

      const labels = await page.evaluate(
        `[...${page.section}.querySelectorAll('[role=radio] > span')].map((label) => ({ client: label.clientWidth, scroll: label.scrollWidth }))`,
      );
      assert.ok(
        labels.every(
          (
            /** @type {{ client: number, scroll: number }} */ {
              client,
              scroll,
            },
          ) => scroll <= client,
        ),
        `truncated labels: ${JSON.stringify(labels)}`,
      );
    },
  },
  {
    name: 'segmented: separators are hidden next to the selection only',
    run: async (page) => {
      await page.open('segmented', 'light', {
        state: [{ $rest: true, count: 4 }],
      });

      const second = await page.rect('[role=radio]', 1);
      await page.click([
        second.x + second.width / 2,
        second.y + second.height / 2,
      ]);
      await sleep(400);
      await page.screenshot('segmented-second-selected');

      // Separators are drawn at the start of every item but the first.
      const visible = await page.evaluate(
        `[...${page.section}.querySelectorAll('[role=radio]')].slice(1).map((item) => { const style = getComputedStyle(item, '::before'); return style.visibility === 'visible' && Number(style.opacity) > 0; })`,
      );
      assert.deepEqual(visible, [false, false, true]);
    },
  },
  {
    name: 'segmented: separators off hides all separators',
    run: async (page) => {
      await page.open('segmented', 'light', {
        state: [
          { $rest: true, count: 4 },
          { $rest: true, separators: false },
        ],
      });

      const shown = await page.evaluate(
        `[...${page.section}.querySelectorAll('[role=radio]')].slice(1).map((item) => getComputedStyle(item, '::before').display !== 'none')`,
      );
      assert.deepEqual(shown, [false, false, false]);
    },
  },
  {
    name: 'segmented: geometry matches the spec',
    run: async (page) => {
      await page.open('segmented', 'light', {
        state: [{ $rest: true, count: 5 }],
      });
      await sleep(400);

      const geometry = await page.evaluate(`(() => {
        const root = ${page.section}.querySelector('[role=radiogroup]');
        const checked = root.querySelector('[role=radio][data-checked]').getBoundingClientRect();
        const highlight = root.querySelector('[data-segmented-part=highlight]').getBoundingClientRect();
        return {
          item: checked.height,
          outsetEnd: Math.round((highlight.right - checked.right) * 100) / 100,
          outsetStart: Math.round((checked.left - highlight.left) * 100) / 100,
          pill: highlight.height,
          track: root.getBoundingClientRect().height,
        };
      })()`);
      assert.deepEqual(geometry, {
        item: 28,
        outsetEnd: 4,
        outsetStart: 4,
        pill: 28,
        track: 36,
      });
    },
  },
  {
    name: 'segmented: width does not change with the selection',
    run: async (page) => {
      await page.open('segmented', 'light', {
        state: [{ $rest: true, count: 5 }],
      });

      /** @type {number[]} */
      const widths = [];
      for (let index = 0; index < 5; index += 1) {
        const item = await page.rect('[role=radio]', index);
        await page.click([item.x + item.width / 2, item.y + item.height / 2]);
        await sleep(300);
        const root = await page.rect('[role=radiogroup]');
        widths.push(root.width);
      }
      assert.ok(
        widths.every((width) => width === widths[0]),
        `widths per selected item: ${widths.join(', ')}`,
      );
    },
  },
  {
    name: 'segmented: dragging the lens checks the item under the pointer',
    run: async (page) => {
      await page.open('segmented', 'light', {
        state: [{ $rest: true, count: 5 }],
      });

      const first = await page.rect('[role=radio]', 0);
      const fourth = await page.rect('[role=radio]', 3);
      const y = first.y + first.height / 2;

      /** @type {{ highlight: string, lens: string }[]} */
      const opacities = [];
      await page.drag(
        [first.x + first.width / 2, y],
        [fourth.x + fourth.width / 2, y],
        {
          duration: 600,
          onStep: async (_x, _y, step) => {
            if (step !== 10) return;
            await sleep(350);
            opacities.push(
              await page.evaluate(`(() => {
                const root = ${page.section}.querySelector('[role=radiogroup]');
                return {
                  highlight: getComputedStyle(root.querySelector('[data-segmented-part=highlight]')).opacity,
                  lens: getComputedStyle(root.lastElementChild).opacity,
                };
              })()`),
            );
          },
        },
      );
      await sleep(400);
      await page.screenshot('segmented-dragged');

      assert.deepEqual(opacities, [{ highlight: '0', lens: '1' }]);

      const checked = await page.evaluate(
        `[...${page.section}.querySelectorAll('[role=radio]')].findIndex((item) => item.hasAttribute('data-checked'))`,
      );
      assert.equal(checked, 3);
    },
  },
  {
    name: 'segmented: arrow keys still move the selection',
    run: async (page) => {
      await page.open('segmented', 'light', {
        state: [{ $rest: true, count: 3 }],
      });

      await page.evaluate(
        `${page.section}.querySelector('[role=radio][data-checked]').focus()`,
      );
      await page.key('ArrowRight');

      const checked = await page.evaluate(
        `[...${page.section}.querySelectorAll('[role=radio]')].findIndex((item) => item.hasAttribute('data-checked'))`,
      );
      assert.equal(checked, 1);
    },
  },
  {
    name: 'segmented: in a bar at the screen’s top or bottom edge, clear of the safe area insets, over the list it filters',
    run: async (page) => {
      /** The control's box relative to its screen's, raw: the window's (top, bottom gap). */
      const placed = () =>
        page.evaluate(`(() => {
          const control = ${page.section}.querySelector('[role=radiogroup]').getBoundingClientRect();
          return [Math.round(control.top), Math.round(innerHeight - control.bottom)];
        })()`);
      const rows = () =>
        page.evaluate(
          `${page.section}.querySelectorAll('[data-list-part=row]').length`,
        );

      // In the navigation bar (Recents: All, Missed).
      await page.open('segmented-composition-header');
      const [top] = await placed();
      // At the window's top (raw: no safe area inset, the bar 8px from the
      // edge then, see Toolbar), 4px into its bar's 44px row.
      assert.equal(top, 12);
      const all = await rows();
      const missed = await page.rect('[role=radio]', 1);
      await page.click([
        missed.x + missed.width / 2,
        missed.y + missed.height / 2,
      ]);
      await sleep(300);
      assert.ok((await rows()) < all, 'filtered');

      // In the bottom toolbar.
      await page.open('segmented-composition-toolbar');
      const [, bottom] = await placed();
      // At the window's bottom (raw: no safe area inset, the bar 8px from
      // the edge then, see Toolbar), centered on its bar's 48px buttons.
      assert.equal(bottom, 14);
    },
  },
];
