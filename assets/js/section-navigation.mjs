const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const navLinks = document.querySelectorAll('.nav-links a[href^="#"], .sidebar-nav a[href^="#"]');
const scrollKeys = new Set([' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Tab', 'Escape']);
let travel;

function markCurrentSection() {
  for (const link of navLinks) {
    if (link.hash === location.hash) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}

function cancelTravel() {
  if (!travel) return;
  cancelAnimationFrame(travel.frame);
  travel = undefined;
  document.dispatchEvent(new CustomEvent('portfolio:section-travel', { detail: false }));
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
  const finish = () => {
    cancelTravel();
    scroll(destination);
    if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  };
  if (reducedMotion.matches || Math.abs(distance) < 2) {
    finish();
    return;
  }

  // Ease in and out from the current viewport. Only the position changes per frame.
  const duration = Math.min(460, 300 + 42 * Math.sqrt(Math.abs(distance) / 360));
  let startedAt;
  const step = (now) => {
    startedAt ??= now;
    const progress = Math.min(1, (now - startedAt) / duration);
    if (progress === 1) {
      finish();
    } else {
      scroll(origin + distance * progress * progress * (3 - 2 * progress));
      travel.frame = requestAnimationFrame(step);
    }
  };
  travel = { frame: requestAnimationFrame(step), finish };
  document.dispatchEvent(new CustomEvent('portfolio:section-travel', { detail: true }));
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
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) travel?.finish();
});
markCurrentSection();
