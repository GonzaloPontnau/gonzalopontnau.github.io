import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../assets/js/scroll-trigger-highlight.js', import.meta.url), 'utf8');

function simulate() {
  class Events {
    listeners = new Map();
    addEventListener(name, handler) {
      const handlers = this.listeners.get(name) || [];
      handlers.push(handler);
      this.listeners.set(name, handlers);
    }
    emit(name) {
      for (const handler of this.listeners.get(name) || []) handler();
    }
  }
  const window = new Events();
  const document = new Events();
  const pending = [];
  const operations = [];
  let line = 0;
  window.innerHeight = 800;
  window.matchMedia = () => Object.assign(new Events(), { matches: false });
  let queried = [];
  document.readyState = 'interactive';
  document.querySelectorAll = () => queried;
  const create = (offset, excluded = false) => {
    const block = { getBoundingClientRect() { operations.push('read'); return { top: offset - line }; } };
    const element = {
      closest: (selector) => selector.includes('.navbar') ? (excluded ? block : null) : block,
      setAttribute(name, value) {
        assert.equal(name, 'data-scroll-highlight');
        operations.push('write');
        this.state = value;
      },
    };
    queried.push(element);
    return element;
  };
  const flush = () => {
    const frames = pending.splice(0);
    for (const callback of frames) callback();
  };
  runInNewContext(source, { window, document, requestAnimationFrame: (callback) => pending.push(callback) });
  return {
    create, flush, pending, operations, window, document,
    nextPage: () => { queried = []; },
    scroll: (next) => { line = next; window.emit('scroll'); },
  };
}

test('registers initial Spanish labels after the translation replaces the original nodes', () => {
  const app = simulate();
  const original = app.create(500);
  app.document.addEventListener('DOMContentLoaded', () => {
    app.nextPage();
    app.translated = app.create(500);
    app.excluded = app.create(500, true);
  });
  app.document.emit('DOMContentLoaded');
  app.flush();
  assert.equal(original.state, undefined);
  assert.equal(app.translated.state, 'active');
  assert.equal(app.excluded.state, undefined);
});

test('coalesces fast scroll events and handles both directions without rewriting unchanged labels', () => {
  const app = simulate();
  const abb = app.create(1000);
  const outlier = app.create(1400);
  app.document.emit('DOMContentLoaded');
  app.flush();
  assert.equal(abb.state, 'pending');
  app.operations.length = 0;
  app.scroll(500);
  app.scroll(601);
  assert.equal(app.pending.length, 1);
  app.flush();
  assert.deepEqual(app.operations, ['read', 'read', 'write']);
  assert.equal(abb.state, 'active');
  assert.equal(outlier.state, 'pending');
  app.scroll(2000);
  app.flush();
  assert.equal(outlier.state, 'active');
  app.scroll(0);
  app.flush();
  assert.equal(abb.state, 'pending');
  assert.equal(outlier.state, 'pending');
  assert.equal(app.pending.length, 0);
});

test('synchronizes newly translated labels and recalculates the reveal line after resize', () => {
  const app = simulate();
  const es = app.create(544);
  app.document.emit('DOMContentLoaded');
  app.flush();
  assert.equal(es.state, 'active');
  app.nextPage();
  const en = app.create(545);
  app.document.emit('languageChanged');
  app.flush();
  assert.equal(en.state, 'active');
  app.window.innerHeight = 630;
  app.window.emit('resize');
  app.flush();
  assert.equal(en.state, 'pending');
});
