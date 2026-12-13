// Native controls always work; only automatic playback follows viewport and motion settings.
(() => {
  const videos = [...document.querySelectorAll('video[data-project-demo]')];
  if (!('IntersectionObserver' in window)) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const visible = new Set();
  const userPaused = new WeakSet();
  const autoPausing = new WeakSet();

  function pauseForPage(video) {
    if (video.paused) return;
    autoPausing.add(video);
    video.pause();
  }

  function sync(video) {
    if (document.hidden || !visible.has(video)) {
      pauseForPage(video);
    } else if (!reduced.matches && video.paused && !userPaused.has(video)) {
      // If autoplay is blocked, the same video can still be played with its controls.
      video.play().catch(() => {});
    }
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      if (isIntersecting && intersectionRatio >= 0.12) visible.add(target);
      else visible.delete(target);
      sync(target);
    }
  }, { threshold: 0.12 });

  for (const video of videos) {
    video.addEventListener('play', () => userPaused.delete(video));
    video.addEventListener('pause', () => {
      if (!autoPausing.delete(video)) userPaused.add(video);
    });
    observer.observe(video);
  }

  const syncAll = () => videos.forEach(sync);
  document.addEventListener('visibilitychange', syncAll);
  const onMotionChange = () => videos.forEach(reduced.matches ? pauseForPage : sync);
  if (reduced.addEventListener) reduced.addEventListener('change', onMotionChange);
  else reduced.addListener(onMotionChange);
})();
