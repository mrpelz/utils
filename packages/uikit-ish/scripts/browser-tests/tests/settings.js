/* eslint-disable @typescript-eslint/explicit-module-boundary-types -- JavaScript, typed via JSDoc */

import assert from 'node:assert/strict';

import { sleep } from '../lib.js';

// Settings that switch something on or off, followed by the stylesheets
// (styles.css and the components', see Settings): the nearest provider's,
// by `@scope`, else the system's within a provider only. The providers'
// elements are written here as `Settings.Provider` writes them: a nested
// one with its outer one's overrides and its own on top (so the nearest
// one's attribute is the one that counts), a reset with none, a portal as
// a provider of its own (`useSettingsPortalProps`).

/** @typedef {{ name: string, value: string }} Media */

/**
 * A setting followed by the stylesheets: its attribute, its values on and
 * off, the probes' markup, how a probe's case reads (an expression,
 * given the probe's: on or not) and the system's media query, if one has it.
 *
 * @typedef {{ attribute: string, media?: Media, off?: string, on?: string, probes: string, read: (probe: string) => string }} Setting
 */

/**
 * Nested providers, each case's probes in its own innermost one, at the
 * end of the body (outside the demos' own provider): the setting on, off,
 * or reset (none) along the way.
 *
 * @param {Setting} setting
 */
const tree = ({ attribute, off = 'false', on = 'true', probes }) => {
  const provider = (/** @type {boolean | null} */ isOn, inner = '') =>
    `<div data-uikit-settings${isOn === null ? '' : ` ${attribute}="${isOn ? on : off}"`}>${inner}</div>`;
  const leaf = (/** @type {string} */ name) =>
    `<div data-case="${name}">${probes}</div>`;
  return [
    // Outside any provider: neither a provider's nor the system's.
    leaf('outside'),
    // A provider setting none: the system's.
    provider(null, leaf('none')),
    provider(
      true,
      [
        leaf('true'),
        provider(
          false,
          [leaf('false in true'), provider(true, leaf('true in false'))].join(
            '',
          ),
        ),
        // Reset: the system's again (no attribute, as outside its outer).
        provider(null, leaf('reset in true')),
      ].join(''),
    ),
    // A portal opened in a `true` provider (outside its element).
    provider(true, leaf('portal of true')),
  ].join('');
};

/**
 * Each case's value (on or not), the system's setting emulated or not.
 *
 * @param {import('../lib.js').Page} page
 * @param {Setting} setting
 * @param {Media | undefined} media
 */
const casesOf = async (page, setting, media) => {
  await page.browser.send('Emulation.setEmulatedMedia', {
    features: [
      { name: 'prefers-color-scheme', value: 'light' },
      ...(media ? [media] : []),
    ],
  });
  await sleep(100);
  const values = await page.evaluate(`(() => {
    const host = document.createElement('div');
    host.innerHTML = ${JSON.stringify(tree(setting))};
    document.body.append(host);
    const values = Object.fromEntries([...host.querySelectorAll('[data-case]')].map((probe) => [probe.dataset.case, ${setting.read('probe.firstElementChild')}]));
    host.remove();
    return values;
  })()`);
  await page.browser.send('Emulation.setEmulatedMedia', { features: [] });
  return values;
};

/**
 * A setting's cases: on where the nearest provider turns it on; with the
 * system's on, also within a provider setting none (or reset), never
 * outside one; off where the nearest provider turns it off.
 *
 * @param {boolean} isSystemOn
 */
const expectedOf = (isSystemOn) => ({
  'false in true': false,
  none: isSystemOn,
  outside: false,
  'portal of true': true,
  'reset in true': isSystemOn,
  true: true,
  'true in false': true,
});

/**
 * Runs a setting's cases, the system's off and (if a media query has it)
 * on.
 *
 * @param {import('../lib.js').Page} page
 * @param {Setting} setting
 */
const assertSetting = async (page, setting) => {
  await page.open('settings-parts-provider');
  assert.deepEqual(
    await casesOf(page, setting, undefined),
    expectedOf(false),
    'the system’s off',
  );
  if (!setting.media) return;
  assert.deepEqual(
    await casesOf(page, setting, setting.media),
    expectedOf(true),
    'the system’s on',
  );
};

/** @type {import('../lib.js').Test[]} */
export const tests = [
  {
    name: 'settings: reduced motion, the nearest provider’s (a true within a false too, a reset the system’s), else the system’s within a provider only',
    run: (page) =>
      assertSetting(page, {
        attribute: 'data-uikit-reduced-motion',
        media: { name: 'prefers-reduced-motion', value: 'reduce' },
        // (A transition of its own: none, with motion reduced.)
        probes: '<span style="display: block; transition: opacity 1s"></span>',
        read: (probe) =>
          `getComputedStyle(${probe}).transitionDuration === '0s'`,
      }),
  },
  {
    name: 'settings: reduced transparency, the nearest provider’s, else the system’s within a provider only (glass opaque)',
    run: (page) =>
      assertSetting(page, {
        attribute: 'data-uikit-reduced-transparency',
        media: { name: 'prefers-reduced-transparency', value: 'reduce' },
        probes: '<div data-glass-context="bright"></div>',
        read: (probe) =>
          `getComputedStyle(${probe}).getPropertyValue('--glass-ui-bright-blur').trim() === 'transparent'`,
      }),
  },
  {
    name: 'settings: differentiate without color, the nearest provider’s (a field’s error marked by a symbol)',
    run: (page) =>
      assertSetting(page, {
        attribute: 'data-uikit-differentiate-without-color',
        // (No media query has it: a provider's only.)
        probes: '<p class="uikit-text-field-error">Required</p>',
        read: (probe) =>
          `getComputedStyle(${probe}, '::before').content !== 'none'`,
      }),
  },
  {
    name: 'settings: more contrast on cards, the nearest provider’s, else the system’s within a provider only',
    run: (page) =>
      assertSetting(page, {
        attribute: 'data-uikit-contrast',
        media: { name: 'prefers-contrast', value: 'more' },
        off: 'standard',
        on: 'more',
        probes: '<div class="uikit-card-root"></div>',
        read: (probe) =>
          `getComputedStyle(${probe}).getPropertyValue('--uikit-card-well-fill').trim() === '14%'`,
      }),
  },
];
