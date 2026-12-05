// Preserve every autoplay demo, but only fetch and play it while it is in view.
(() => {
  const videos = [...document.querySelectorAll('video[data-project-demo]')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const visible = new Set();
  function sync(video) {
    if (document.hidden || reduced.matches || !visible.has(video)) {
      video.pause();
      return;
    }
    if (!video.hasAttribute('src')) video.src = video.dataset.src;
    if (video.paused) video.play().catch(() => {}); // Keep the poster if a browser blocks autoplay.
  }

  function syncAll() {
    videos.forEach(sync);
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting, intersectionRatio } of entries) {
        if (isIntersecting && intersectionRatio >= 0.12) visible.add(target);
        else visible.delete(target);
        sync(target);
      }
    }, { threshold: 0.12 });
    videos.forEach((video) => observer.observe(video));
  } else {
    videos.forEach((video) => visible.add(video));
    syncAll();
  }
  document.addEventListener('visibilitychange', syncAll);
  reduced.addEventListener('change', syncAll);
})();
