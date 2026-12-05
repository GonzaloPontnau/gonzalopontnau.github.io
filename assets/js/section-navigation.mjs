const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const veil = document.getElementById('section-transition-veil');
const motionToggle = document.getElementById('section-motion-toggle');
const modeKey = 'portfolio:section-motion';
const navLinks = document.querySelectorAll('.nav-links a[href^="#"], .sidebar-nav a[href^="#"]');
const scrollKeys = new Set([' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Tab', 'Escape']);
let travel;
let chosenMode;
try {
  chosenMode = localStorage.getItem(modeKey);
} catch {
  // The switch still works for the current page if storage is unavailable.
}

function usesSmoothScroll() {
  return chosenMode === 'smooth' || (chosenMode !== 'fade' && !reducedMotion.matches);
}

function updateMotionToggle() {
  if (!motionToggle) return;
  motionToggle.setAttribute('aria-pressed', String(usesSmoothScroll()));
  motionToggle.title = document.getElementById('section-motion-label').textContent.trim();
}

function markCurrentSection() {
  for (const link of navLinks) {
    if (link.hash === location.hash) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}

function startTravel(next) {
  travel = next;
  document.dispatchEvent(new CustomEvent('portfolio:section-travel', { detail: true }));
}

function cancelTravel() {
  if (!travel) return;
  const { stop } = travel;
  travel = undefined;
  stop();
  document.dispatchEvent(new CustomEvent('portfolio:section-travel', { detail: false }));
}

function fadeToSection(arrive) {
  if (typeof veil?.animate !== 'function') {
    arrive();
    return;
  }

  // A short fade through the page's background color. Nothing changes position
  // in the animation; the anchor is applied once, at the darkest point.
  const cover = veil.animate([{ opacity: 0 }, { opacity: 0.86 }], {
    duration: 100, easing: 'ease-in', fill: 'forwards'
  });
  let animation = cover;
  const next = { stop: () => animation.cancel() };
  startTravel(next);
  cover.onfinish = () => {
    if (travel !== next) return;
    arrive();
    if (travel !== next) return;
    animation = veil.animate([{ opacity: 0.86 }, { opacity: 0 }], {
      duration: 230, easing: 'ease-out'
    });
    cover.cancel();
    animation.onfinish = () => {
      if (travel === next) cancelTravel();
    };
  };
}

export function navigateToSection(section) {
  if (!section?.matches('[data-gonzai-section][id]')) return;
  cancelTravel();

  const hash = '#' + section.id;
  if (location.hash !== hash) history.pushState(history.state, '', hash);
  markCurrentSection();

  const heading = section.querySelector('h1, h2, h3') || section;
  const root = document.scrollingElement || document.documentElement;
  const padding = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
  const origin = window.scrollY;
  const top = section.id === 'portfolio-top' ? 0 : heading.getBoundingClientRect().top + origin - padding;
  const destination = Math.max(0, Math.min(top, root.scrollHeight - root.clientHeight));
  const distance = destination - origin;
  const scroll = (y) => window.scrollTo({ top: y, behavior: 'instant' });
  const arrive = () => {
    scroll(destination);
    if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  };
  if (Math.abs(distance) < 2) {
    arrive();
    return;
  }
  if (!usesSmoothScroll()) {
    fadeToSection(arrive);
    return;
  }

  // Ease in and out from the current viewport. Only the position changes per frame.
  const duration = Math.min(460, 300 + 42 * Math.sqrt(Math.abs(distance) / 360));
  let startedAt;
  let frame;
  const step = (now) => {
    startedAt ??= now;
    const progress = Math.min(1, (now - startedAt) / duration);
    if (progress === 1) {
      cancelTravel();
      arrive();
    } else {
      scroll(origin + distance * progress * progress * (3 - 2 * progress));
      frame = requestAnimationFrame(step);
    }
  };
  frame = requestAnimationFrame(step);
  startTravel({ stop: () => cancelAnimationFrame(frame), scrollArrival: arrive });
}

document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest?.('a[href^="#"]');
  if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
  const target = document.getElementById(link.hash.slice(1));
  if (!target?.hasAttribute('data-gonzai-section')) return;
  event.preventDefault();
  navigateToSection(target);
});

// A new gesture or browser history always wins over an in-flight scroll.
for (const type of ['wheel', 'pointerdown']) {
  window.addEventListener(type, cancelTravel, { capture: true, passive: true });
}
window.addEventListener('keydown', (event) => {
  if (scrollKeys.has(event.key)) cancelTravel();
}, { capture: true });
for (const type of ['popstate', 'hashchange']) {
  window.addEventListener(type, () => {
    cancelTravel();
    markCurrentSection();
  });
}
function syncMotion() {
  updateMotionToggle();
  if (!usesSmoothScroll() && travel?.scrollArrival) {
    const { scrollArrival } = travel;
    cancelTravel();
    fadeToSection(scrollArrival);
  }
}
reducedMotion.addEventListener('change', syncMotion);
document.addEventListener('languageChanged', updateMotionToggle);
if (motionToggle) {
  motionToggle.addEventListener('click', () => {
    const smooth = !usesSmoothScroll();
    chosenMode = smooth === !reducedMotion.matches ? null : smooth ? 'smooth' : 'fade';
    try {
      if (chosenMode) localStorage.setItem(modeKey, chosenMode);
      else localStorage.removeItem(modeKey);
    } catch {
      // Keep the in-memory choice without doing anything to browser settings.
    }
    syncMotion();
  });
  syncMotion();
  motionToggle.hidden = false;
}
markCurrentSection();
