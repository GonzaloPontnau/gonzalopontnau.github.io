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

  initNavbarGlass();
})();
