// Track one trigger per text block, even when a navigation jump skips the viewport.
(() => {
  const selector = '.main-container strong, .linkedin-more-container strong, .highlight, .tech-highlight';
  const ignored = '.navbar, .mobile-sidebar, .language-switcher, .social-nav';
  let groups = [];
  let needsRegistration = false;
  let scheduled = false;

  function update() {
    scheduled = false;
    if (needsRegistration) {
      groups = collect();
      needsRegistration = false;
    }
    const line = window.innerHeight * 0.78;

    // Measure all positions before writing styles to avoid alternating reads and writes.
    const changed = groups.filter((group) => {
      const next = group.block.getBoundingClientRect().top <= line ? 'active' : 'pending';
      if (next === group.state) return false;
      group.state = next;
      return true;
    });
    for (const { elements, state } of changed) {
      for (const element of elements) element.setAttribute('data-scroll-highlight', state);
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }

  function collect() {
    const byBlock = new Map();
    for (const element of document.querySelectorAll(selector)) {
      if (element.closest(ignored)) continue;
      const block = element.closest('p, li, h3, h4, .linkedin-badge-custom') || element;
      if (!byBlock.has(block)) byBlock.set(block, { block, elements: [], state: null });
      byBlock.get(block).elements.push(element);
    }
    return [...byBlock.values()];
  }

  function register() {
    needsRegistration = true;
    schedule();
  }

  // The first language render can replace labels during DOMContentLoaded.
  // Collect in the next frame so registration sees the final nodes.
  if (document.readyState === 'complete') register();
  else document.addEventListener('DOMContentLoaded', register, { once: true });
  document.addEventListener('languageChanged', register);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('pageshow', schedule);
  if (window.ResizeObserver) new window.ResizeObserver(schedule).observe(document.body);
})();
