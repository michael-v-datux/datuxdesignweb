import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../public/scripts/theme.js', import.meta.url), 'utf8');
function visit(saved, dark = false, blocked = false) {
  const events = {}, windowEvents = {}, mediaEvents = {};
  const buttons = Array.from({ length: 4 }, () => ['light', 'system', 'dark'].map(themeChoice => ({
    dataset: { themeChoice }, pressed: 'false',
    setAttribute(name, value) { if (name === 'aria-pressed') this.pressed = value; }
  }))).flat();
  const active = () => buttons.filter(button => button.pressed === 'true').map(button => button.dataset.themeChoice);
  const root = { dataset: {}, style: {}, classList: { toggle(name, on) { root.dark = on; } } };
  const storage = new Map(saved == null ? [] : [['datux-appearance', saved]]);
  const media = { matches: dark, addEventListener(name, fn) { mediaEvents[name] = fn; } };
  const document = { documentElement: root, querySelectorAll: () => buttons, addEventListener(name, fn) { events[name] = fn; } };
  const window = { matchMedia: () => media, addEventListener(name, fn) { windowEvents[name] = fn; } };
  vm.runInNewContext(source, { window, document, localStorage: {
    getItem(key) { if (blocked) throw Error('unavailable'); return storage.get(key); },
    setItem(key, value) { if (blocked) throw Error('unavailable'); storage.set(key, value); }
  } });
  const choose = value => events.click({ target: { closest: () => ({ dataset: { themeChoice: value } }) } });
  return { root, active, storage, media, mediaEvents, windowEvents, choose };
}
test('theme restores before paint and keeps all navigation controls in sync', () => {
  const page = visit('dark');
  assert.equal(page.root.dataset.theme, 'dark');
  assert.equal(page.root.style.colorScheme, 'dark');
  assert.equal(page.root.dark, true);
  assert.ok(page.active().length === 4 && page.active().every(value => value === 'dark'));
  page.choose('light');
  assert.equal(page.root.dataset.theme, 'light');
  assert.equal(page.storage.get('datux-appearance'), 'light');
  assert.ok(page.active().length === 4 && page.active().every(value => value === 'light'));
  page.media.matches = true; page.mediaEvents.change();
  assert.equal(page.root.dataset.theme, 'light');
});
test('system appearance follows OS changes and recovers from invalid stored preferences', () => {
  const page = visit('invalid', true);
  assert.equal(page.root.dataset.theme, 'dark');
  assert.equal(page.active()[0], 'system');
  page.media.matches = false; page.mediaEvents.change();
  assert.equal(page.root.dataset.theme, 'light');
  page.choose('dark'); page.choose('system');
  assert.equal(page.root.dataset.theme, 'light');
});
test('theme works without storage and receives changes from another tab', () => {
  const page = visit(null, true, true);
  page.choose('light');
  assert.equal(page.root.dataset.theme, 'light');
  page.windowEvents.storage({ key: 'datux-appearance', newValue: 'dark' });
  assert.equal(page.root.dataset.theme, 'dark');
  page.windowEvents.storage({ key: null, newValue: null });
  assert.equal(page.active()[0], 'system');
});
