import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

function simulate({ reduced = false, width = 1440, height = 900 } = {}) {
  const element = () => {
    const listeners = new Map();
    return {
      addEventListener: (type, callback) => listeners.set(type, callback),
      emit: (type, event) => listeners.get(type)?.(event),
    };
  };
  const window = element();
  const document = element();
  const stage = element();
  const preference = { ...element(), matches: reduced };
  const attributes = new Set();
  const styles = new Map();
  const classes = new Set();
  const frames = new Map();
  const timers = new Map();
  let nextFrame = 0;
  let nextTimer = 0;
  let observer;
  let boundsReads = 0;
  const ambient = {
    toggleAttribute: (name, active) => active ? attributes.add(name) : attributes.delete(name),
    style: {
      getPropertyValue: (name) => styles.get(name) || '',
      setProperty: (name, value) => styles.set(name, value),
      removeProperty: (name) => styles.delete(name),
    },
  };
  window.matchMedia = () => preference;
  window.scrollY = 0;
  window.IntersectionObserver = class {
    constructor(callback) { observer = (ratio) => callback([{ intersectionRatio: ratio }]); }
    observe(target) { assert.equal(target, stage); }
  };
  document.hidden = false;
  document.querySelector = (selector) => selector === '.hero-stage' ? stage : {
    classList: { toggle: (name, active) => active ? classes.add(name) : classes.delete(name) },
  };
  stage.querySelector = () => ambient;
  stage.getBoundingClientRect = () => {
    boundsReads++;
    return { left: 0, top: 0, width, height };
  };
  const flush = (tasks) => {
    const callbacks = [...tasks.values()];
    tasks.clear();
    for (const callback of callbacks) callback();
  };
  const file = new URL('../assets/js/hero-ambient.js', import.meta.url);
  runInNewContext(readFileSync(file, 'utf8'), {
    window, document,
    requestAnimationFrame(callback) { frames.set(nextFrame, callback); return nextFrame++; },
    cancelAnimationFrame: (id) => frames.delete(id),
    setTimeout(callback) { timers.set(nextTimer, callback); return nextTimer++; },
  });
  return {
    window, document, preference, stage, classes, frames, timers,
    visible: (ratio = 1) => observer(ratio),
    pointer: (x, y, pointerType = 'mouse') => stage.emit('pointermove', { clientX: x, clientY: y, pointerType }),
    playing: () => attributes.has('data-playing'),
    shift: () => styles.get('--mouse-shift'),
    readCount: () => boundsReads,
    flush: () => flush(frames),
    flushTimers: () => flush(timers),
  };
}

test('Sombra drifts without a mouse and deflects without stopping its motion', () => {
  const state = simulate();
  assert.equal(state.playing(), false);
  state.visible();
  assert.equal(state.playing(), true);
  assert.equal(state.frames.size, 0);
  assert.equal(state.shift(), undefined);
  for (let x = 0; x <= 1440; x += 4) state.pointer(x, 900);
  assert.equal(state.frames.size, 1);
  state.flush();
  assert.equal(state.readCount(), 1);
  assert.equal(state.shift(), '112px 80px');
  assert.equal(state.playing(), true);
  assert.equal(state.frames.size, 0, 'No permanent JS animation loop');
  state.pointer(720, 450);
  state.flush();
  assert.equal(state.shift(), '0px 0px');
  state.stage.emit('pointerleave', { pointerType: 'mouse' });
  assert.equal(state.shift(), undefined);
  assert.equal(state.playing(), true);
});

test('Sombra preserves touch scrolling, reduced motion, and visibility and section-travel pauses', () => {
  const state = simulate({ reduced: true, width: 390, height: 844 });
  state.visible();
  state.pointer(385, 820);
  assert.equal(state.frames.size, 0);
  assert.equal(state.playing(), false);
  state.preference.matches = false;
  state.preference.emit('change');
  assert.equal(state.playing(), true);
  state.pointer(385, 820, 'touch');
  assert.equal(state.frames.size, 0);
  state.pointer(390, 844);
  state.flush();
  assert.equal(state.shift(), '47px 80px');
  state.pointer(10, 10);
  state.document.emit('portfolio:section-travel', { detail: true });
  assert.equal(state.frames.size, 0);
  assert.equal(state.shift(), undefined);
  assert.equal(state.playing(), false);
  state.document.emit('portfolio:section-travel', { detail: false });
  assert.equal(state.playing(), true);
  state.visible(0);
  assert.equal(state.playing(), false);
  state.visible();
  state.document.hidden = true;
  state.document.emit('visibilitychange');
  assert.equal(state.playing(), false);
  state.document.hidden = false;
  state.document.emit('visibilitychange');
  assert.equal(state.playing(), true);
  state.window.emit('pagehide');
  assert.equal(state.playing(), false);
  state.window.emit('pageshow');
  assert.equal(state.playing(), true);
});

test('the navbar still updates its scrolled glass state as before', () => {
  const state = simulate();
  assert.equal(state.classes.has('navbar-scrolled'), false);
  state.window.scrollY = 51;
  state.window.emit('scroll');
  state.window.emit('scroll');
  assert.equal(state.timers.size, 1);
  state.flushTimers();
  assert.equal(state.classes.has('navbar-scrolled'), true);
  state.window.scrollY = 50;
  state.window.emit('scroll');
  state.flushTimers();
  assert.equal(state.classes.has('navbar-scrolled'), false);
});
