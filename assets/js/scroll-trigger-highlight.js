// Keep the marker effect tied to the paragraph rather than scroll position polling.
(() => {
  let observer;
  let resizeId;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const selector = '.main-container strong, .linkedin-more-container strong, .highlight, .tech-highlight';

  function observeHighlights() {
    observer?.disconnect();
    const groups = new Map();
    for (const element of document.querySelectorAll(selector)) {
      if (element.closest('.navbar, .mobile-sidebar, .language-switcher, .social-nav')) continue;
      const block = element.closest('p, li, h3, h4, .linkedin-badge-custom');
      if (!block) continue;
      if (!groups.has(block)) groups.set(block, []);
      groups.get(block).push(element);
    }

    if (reduced.matches || !('IntersectionObserver' in window)) {
      groups.forEach((elements) => elements.forEach((element) => element.classList.add('active')));
      return;
    }

    const cutoff = Math.round(window.innerHeight * 0.78);
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const active = entry.isIntersecting || entry.boundingClientRect.top < (entry.rootBounds?.bottom ?? cutoff);
        groups.get(entry.target).forEach((element) => element.classList.toggle('active', active));
      }
    }, { rootMargin: '0px 0px -' + (window.innerHeight - cutoff) + 'px 0px', threshold: 0 });

    groups.forEach((_, block) => observer.observe(block));
  }

  observeHighlights();
  document.addEventListener('languageChanged', observeHighlights);
  reduced.addEventListener('change', observeHighlights);
  window.addEventListener('resize', () => {
    clearTimeout(resizeId);
    resizeId = setTimeout(observeHighlights, 120);
  }, { passive: true });
})();
