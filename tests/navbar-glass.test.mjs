import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../assets/js/navbar-glass.js', import.meta.url), 'utf8');

test('the navbar changes its glass style at the scroll threshold', () => {
  const classes = new Set();
  const timers = [];
  const handlers = new Map();
  const window = {
    scrollY: 0,
    addEventListener(name, handler) { handlers.set(name, handler); },
  };
  const document = {
    querySelector: () => ({
      classList: { toggle: (name, active) => active ? classes.add(name) : classes.delete(name) },
    }),
  };
  runInNewContext(script, { window, document, setTimeout: (callback) => timers.push(callback) });
  assert.deepEqual([...handlers.keys()], ['scroll']);
  assert.equal(classes.has('navbar-scrolled'), false);

  window.scrollY = 51;
  handlers.get('scroll')();
  handlers.get('scroll')();
  assert.equal(timers.length, 1);
  timers.shift()();
  assert.equal(classes.has('navbar-scrolled'), true);

  window.scrollY = 50;
  handlers.get('scroll')();
  timers.shift()();
  assert.equal(classes.has('navbar-scrolled'), false);
});
