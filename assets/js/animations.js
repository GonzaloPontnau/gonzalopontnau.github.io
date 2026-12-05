// Animate only elements entering after the initial viewport; no script is needed to read them.
if ('IntersectionObserver' in window) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const candidates = document.querySelectorAll('.fade-in, .slide-in-right, .slide-in-left, .zoom-in, .stagger-item');
  let sectionTravel = false;
  document.addEventListener('portfolio:section-travel', ({ detail }) => { sectionTravel = detail; });
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const element = entry.target;
      observer.unobserve(element);
      if (!reduced.matches && !sectionTravel) element.classList.add('reveal-in-view');
    }
  }, { rootMargin: '0px 0px -26px 0px', threshold: 0 });

  const cutoff = window.innerHeight;
  for (const element of candidates) {
    if (element.getBoundingClientRect().top > cutoff) observer.observe(element);
  }
}
