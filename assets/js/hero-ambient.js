(() => {
  'use strict';

  function initNavbarGlass() {
    const navbar = document.querySelector('.navbar');
    if (!navbar) return;

    const syncNavbar = () => navbar.classList.toggle('navbar-scrolled', window.scrollY > 50);
    let pending = false;
    window.addEventListener('scroll', () => {
      if (pending) return;
      pending = true;
      setTimeout(() => {
        pending = false;
        syncNavbar();
      }, 100);
    }, { passive: true });
    syncNavbar();
  }

  function initHeroAmbient() {
    const stage = document.querySelector('.hero-stage');
    const ambient = stage?.querySelector('.hero-ambient');
    if (!ambient) return;

    const threshold = .06;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let inView = !window.IntersectionObserver;
    let pageActive = true;
    let sectionTravel = false;
    let playing = false;
    let frame = null;
    let mouseX = 0;
    let mouseY = 0;

    function resetMouseShift() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      ambient.style.removeProperty('--mouse-shift');
    }

    function syncMotion() {
      playing = inView && pageActive && !document.hidden && !reduced.matches && !sectionTravel;
      ambient.toggleAttribute('data-playing', playing);
      if (!playing) resetMouseShift();
    }

    function axisShift(point, start, size, limit) {
      const fraction = Math.max(-1, Math.min(1, 2 * (point - start) / size - 1));
      return Math.round(fraction * Math.min(limit, size * .12));
    }

    stage.addEventListener('pointermove', (event) => {
      if (!playing || event.pointerType !== 'mouse') return;
      mouseX = event.clientX;
      mouseY = event.clientY;
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        if (!playing) return;
        const { left, top, width, height } = stage.getBoundingClientRect();
        if (!width || !height) return;
        const shift = axisShift(mouseX, left, width, 112) + 'px ' +
          axisShift(mouseY, top, height, 80) + 'px';
        if (shift !== ambient.style.getPropertyValue('--mouse-shift')) {
          ambient.style.setProperty('--mouse-shift', shift);
        }
      });
    }, { passive: true });

    const endPointer = (event) => {
      if (event.pointerType === 'mouse') resetMouseShift();
    };
    stage.addEventListener('pointerleave', endPointer, { passive: true });
    stage.addEventListener('pointercancel', endPointer, { passive: true });
    window.addEventListener('blur', resetMouseShift);
    window.addEventListener('pagehide', () => {
      pageActive = false;
      syncMotion();
    });
    window.addEventListener('pageshow', () => {
      pageActive = true;
      syncMotion();
    });
    document.addEventListener('visibilitychange', syncMotion);
    document.addEventListener('portfolio:section-travel', ({ detail }) => {
      sectionTravel = detail === true;
      syncMotion();
    });
    reduced.addEventListener('change', syncMotion);

    if (window.IntersectionObserver) {
      new window.IntersectionObserver(([entry]) => {
        inView = entry.intersectionRatio >= threshold;
        syncMotion();
      }, { threshold }).observe(stage);
    }
    syncMotion();
  }

  initNavbarGlass();
  initHeroAmbient();
})();
