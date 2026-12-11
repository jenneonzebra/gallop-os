/* ==========================================================================
   Gallop OS™ — Interactive Tabs, Audience Toggle, Mobile Menu & Video Controls
   Zero-dependency vanilla ES6+
   ========================================================================== */

(function () {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1. Mobile Navigation Drawer
     ======================================================================== */
  const navToggle = document.querySelector('[data-nav-toggle]');
  const mobileMenu = document.querySelector('[data-mobile-menu]');

  if (navToggle && mobileMenu) {
    const closeMenu = () => {
      navToggle.setAttribute('aria-expanded', 'false');
      mobileMenu.classList.remove('is-open');
    };

    navToggle.addEventListener('click', () => {
      const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
      navToggle.setAttribute('aria-expanded', String(!isOpen));
      mobileMenu.classList.toggle('is-open', !isOpen);
    });

    mobileMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', closeMenu);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && mobileMenu.classList.contains('is-open')) {
        closeMenu();
        navToggle.focus();
      }
    });
  }

  /* 2. Accessible ARIA Tablists
     Supports:
     - [data-engine-tabs]    (Hero 4-tab Live Engine Preview)
     - [data-os-tabs]        (6-Pillar Feature Explorer)
     - [data-audience-tabs]  (For Founders & Teams vs. For Agencies)
     ======================================================================== */
  const initTablist = (tablist) => {
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return;

    const panels = tabs
      .map((tab) => document.getElementById(tab.getAttribute('aria-controls')))
      .filter(Boolean);

    const activateTab = (targetTab, shouldFocus) => {
      tabs.forEach((tab) => {
        const isSelected = tab === targetTab;
        tab.setAttribute('aria-selected', String(isSelected));
        tab.setAttribute('tabindex', isSelected ? '0' : '-1');
      });

      panels.forEach((panel) => {
        const matches = panel.id === targetTab.getAttribute('aria-controls');
        panel.hidden = !matches;
        panel.classList.toggle('is-active', matches);

        // Manage muted autoplay reels when switching tabs
        const videos = panel.querySelectorAll('video');
        videos.forEach((video) => {
          if (matches) {
            if (!prefersReducedMotion && video.dataset.userPaused !== 'true') {
              video.play().catch(() => {});
            }
          } else if (!video.paused) {
            video.pause();
          }
        });
      });

      if (shouldFocus) {
        targetTab.focus();
      }
    };

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activateTab(tab, false));

      tab.addEventListener('keydown', (event) => {
        let nextIndex = null;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
        if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
        if (event.key === 'Home') nextIndex = 0;
        if (event.key === 'End') nextIndex = tabs.length - 1;

        if (nextIndex !== null) {
          event.preventDefault();
          activateTab(tabs[nextIndex], true);
        }
      });
    });
  };

  document
    .querySelectorAll('[data-engine-tabs], [data-os-tabs], [data-audience-tabs]')
    .forEach(initTablist);

  /* 3. Creative Studio 9:16 Video Reel Play/Pause Toggle + Reduced Motion
     ======================================================================== */
  const reelButtons = document.querySelectorAll('[data-reel-toggle]');

  reelButtons.forEach((button) => {
    const container = button.closest('.reel-slot');
    const video = container ? container.querySelector('video') : null;
    if (!video) return;

    const syncButton = () => {
      const paused = video.paused;
      button.setAttribute('aria-pressed', String(!paused));
      button.setAttribute('aria-label', paused ? 'Play Reel preview' : 'Pause Reel preview');
      button.textContent = paused ? '▶' : '❚❚';
    };

    const markReady = () => {
      button.classList.add('is-ready');
      syncButton();
    };

    if (video.readyState >= 2) {
      markReady();
    } else {
      video.addEventListener('loadeddata', markReady, { once: true });
    }

    if (prefersReducedMotion) {
      video.pause();
      syncButton();
    }

    button.addEventListener('click', () => {
      if (video.paused) {
        video.dataset.userPaused = 'false';
        video.play().catch(() => {});
      } else {
        video.dataset.userPaused = 'true';
        video.pause();
      }
      syncButton();
    });

    video.addEventListener('play', syncButton);
    video.addEventListener('pause', syncButton);
  });
})();
