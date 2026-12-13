import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../assets/js/project-media.js', import.meta.url), 'utf8');

function setup({ reduce = false, blocked = false, supportsObserver = true } = {}) {
  const pendingEvents = [];
  class Video extends EventTarget {
    paused = true;
    attempts = 0;
    play() {
      this.attempts++;
      if (blocked) return Promise.reject(new Error('Autoplay blocked'));
      this.start();
      return Promise.resolve();
    }
    start() {
      if (!this.paused) return;
      this.paused = false;
      pendingEvents.push(() => this.dispatchEvent(new Event('play')));
    }
    pause() {
      if (this.paused) return;
      this.paused = true;
      pendingEvents.push(() => this.dispatchEvent(new Event('pause')));
    }
  }

  const videos = [new Video(), new Video()];
  const document = Object.assign(new EventTarget(), { hidden: false, querySelectorAll: () => videos });
  const preference = Object.assign(new EventTarget(), { matches: reduce });
  const observed = [];
  let intersection;
  class Observer {
    constructor(callback, options) {
      assert.equal(options.threshold, 0.12);
      intersection = callback;
    }
    observe(video) { observed.push(video); }
  }
  const window = { matchMedia: () => preference };
  if (supportsObserver) window.IntersectionObserver = Observer;
  runInNewContext(script, { window, document, IntersectionObserver: Observer });

  const flush = () => { while (pendingEvents.length) pendingEvents.shift()(); };
  const view = (target, intersectionRatio) => {
    assert(observed.includes(target));
    intersection([{ target, intersectionRatio, isIntersecting: intersectionRatio > 0 }]);
    flush();
  };
  const hide = (hidden) => {
    document.hidden = hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    flush();
  };
  const changeMotion = (matches) => {
    preference.matches = matches;
    preference.dispatchEvent(new Event('change'));
    flush();
  };
  return { videos, view, hide, changeMotion, flush };
}

test('visible demos autoplay, pause outside the viewport or hidden tab, and resume on return', () => {
  const { videos: [first, second], view, hide } = setup();
  assert.equal(first.attempts, 0);
  view(first, 0.05);
  assert.equal(first.attempts, 0);
  view(first, 0.8);
  assert.equal(first.paused, false);
  assert.equal(second.attempts, 0);
  hide(true);
  assert.equal(first.paused, true);
  hide(false);
  assert.equal(first.paused, false);
  view(first, 0);
  assert.equal(first.paused, true);
  view(first, 0.8);
  assert.equal(first.paused, false);
});

test('reduced motion prevents autoplay but does not prevent intentional playback', () => {
  const { videos: [video], view, changeMotion, flush } = setup({ reduce: true });
  view(video, 0.8);
  assert.equal(video.attempts, 0);
  video.start();
  flush();
  view(video, 0.5);
  assert.equal(video.paused, false);
  view(video, 0);
  assert.equal(video.paused, true);
  view(video, 0.8);
  assert.equal(video.attempts, 0);
  changeMotion(false);
  assert.equal(video.paused, false);
  changeMotion(true);
  assert.equal(video.paused, true);
});

test('manual pause is not undone by scrolling or switching tabs', () => {
  const { videos: [video], view, hide, flush } = setup();
  view(video, 0.8);
  video.pause();
  flush();
  view(video, 0);
  view(video, 0.8);
  hide(true);
  hide(false);
  assert.equal(video.attempts, 1);
  assert.equal(video.paused, true);
  video.start();
  flush();
  view(video, 0);
  view(video, 0.8);
  assert.equal(video.paused, false);
});

test('a rejected autoplay request does not prevent later manual playback', async () => {
  const { videos: [video], view, flush } = setup({ blocked: true });
  view(video, 0.8);
  await Promise.resolve();
  assert.equal(video.paused, true);
  assert.equal(video.attempts, 1);
  video.start();
  flush();
  assert.equal(video.paused, false);
});

test('no observer leaves all videos available for manual playback', () => {
  const { videos: [video], flush } = setup({ supportsObserver: false });
  assert.equal(video.attempts, 0);
  video.start();
  flush();
  assert.equal(video.paused, false);
});
