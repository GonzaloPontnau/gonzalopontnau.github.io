// Mobile Sidebar Menu JavaScript
document.addEventListener('DOMContentLoaded', function () {
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const mobileSidebar = document.getElementById('mobile-sidebar');
    const sidebarOverlay = document.getElementById('mobile-sidebar-overlay');
    const sidebarCloseBtn = document.getElementById('sidebar-close-btn');
    const sidebarLinks = document.querySelectorAll('.sidebar-link');
    const mobileLayout = window.matchMedia('(max-width: 767px)');

    // Función para abrir el sidebar
    function openSidebar() {
        mobileSidebar.classList.add('active');
        sidebarOverlay.classList.add('active');
        mobileMenuBtn.classList.add('active');
        mobileMenuBtn.setAttribute('aria-expanded', 'true');
        mobileSidebar.setAttribute('aria-hidden', 'false');
        mobileSidebar.inert = false;
        document.body.style.overflow = 'hidden'; // Prevenir scroll del body
        sidebarCloseBtn.focus({ preventScroll: true });
    }

    // Función para cerrar el sidebar
    function closeSidebar(restoreFocus = true) {
        mobileSidebar.classList.remove('active');
        sidebarOverlay.classList.remove('active');
        mobileMenuBtn.classList.remove('active');
        mobileMenuBtn.setAttribute('aria-expanded', 'false');
        mobileSidebar.setAttribute('aria-hidden', 'true');
        mobileSidebar.inert = true;
        document.body.style.overflow = ''; // Restaurar scroll del body
        if (restoreFocus) mobileMenuBtn.focus({ preventScroll: true });
    }

    // Toggle del sidebar al hacer click en el botón hamburguesa
    if (mobileMenuBtn) {
        mobileMenuBtn.addEventListener('click', function () {
            if (mobileSidebar.classList.contains('active')) {
                closeSidebar();
            } else {
                openSidebar();
            }
        });
    }

    // Cerrar sidebar al hacer click en el botón de cierre
    if (sidebarCloseBtn) {
        sidebarCloseBtn.addEventListener('click', () => closeSidebar());
    }

    // Cerrar sidebar al hacer click en el overlay
    if (sidebarOverlay) {
        sidebarOverlay.addEventListener('click', () => closeSidebar());
    }

    // Unlock the page before the shared section navigation handles the click.
    sidebarLinks.forEach(link => {
        link.addEventListener('click', function (e) {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            closeSidebar();
        });
    });

    mobileLayout.addEventListener('change', ({ matches }) => {
        if (!matches && mobileSidebar.classList.contains('active')) closeSidebar(false);
    });

    // Cerrar sidebar al presionar la tecla Escape
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && mobileSidebar.classList.contains('active')) {
            closeSidebar();
        }
    });

    // Prevenir scroll en el sidebar cuando se alcanza el final
    if (mobileSidebar) {
        mobileSidebar.addEventListener('touchmove', function (e) {
            e.stopPropagation();
        }, { passive: false });
    }
});
