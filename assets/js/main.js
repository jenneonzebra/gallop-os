/* ==========================================================================
   Gallop OS™ — Launch Switch, Interactive Engine, Early Access Form & Controls
   Zero-dependency vanilla ES6+
   ========================================================================== */

/* 0. Launch-Day Config Switch
   Flip `isLive` from `false` to `true` on 4 January to switch every primary
   CTA across the website straight to Stripe checkout.
   ========================================================================== */
const SITE_MODE = {
  isLive: false,
  stripeCheckoutUrl: 'https://app.gallop-os.com/signup',
  preLaunchHref: '/contact/',
  preLaunchLabel: 'Request early access, get 25% off for 12 months',
  liveLabel: 'Start 7-Day Free Trial →'
};

(function () {
  'use strict';

  /* 1. Site-Wide Primary CTA Mode Sync ([data-primary-cta])
     ======================================================================== */
  const primaryCtas = document.querySelectorAll('[data-primary-cta]');
  const baseCtaHref = SITE_MODE.isLive ? SITE_MODE.stripeCheckoutUrl : SITE_MODE.preLaunchHref;
  const activeCtaLabel = SITE_MODE.isLive ? SITE_MODE.liveLabel : SITE_MODE.preLaunchLabel;

  primaryCtas.forEach((cta) => {
    const plan = cta.getAttribute('data-plan');
    const targetHref = plan
      ? `${baseCtaHref}?plan=${encodeURIComponent(plan)}`
      : baseCtaHref;

    cta.setAttribute('href', targetHref);
    cta.textContent = activeCtaLabel;
  });

  if (SITE_MODE.isLive) {
    document.querySelectorAll('[data-cta-microcopy]').forEach((el) => {
      const liveText = el.getAttribute('data-live-text');
      if (liveText) {
        el.textContent = liveText;
      }
    });

    document.querySelectorAll('[data-prelaunch-only]').forEach((el) => {
      el.hidden = true;
    });
  }

  /* 2. Mobile Navigation Drawer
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

  /* 2b. Desktop Resources Dropdown ([data-nav-dropdown])
     ======================================================================== */
  const navDropdowns = document.querySelectorAll('[data-nav-dropdown]');

  navDropdowns.forEach((dropdown) => {
    const trigger = dropdown.querySelector('[data-dropdown-trigger]');
    const menu = dropdown.querySelector('[data-dropdown-menu]');
    if (!trigger || !menu) return;

    const setOpen = (open) => {
      dropdown.classList.toggle('is-open', open);
      trigger.setAttribute('aria-expanded', String(open));
    };

    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      const isOpen = dropdown.classList.contains('is-open');
      setOpen(!isOpen);
    });

    document.addEventListener('click', (event) => {
      if (!dropdown.contains(event.target) && dropdown.classList.contains('is-open')) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && dropdown.classList.contains('is-open')) {
        setOpen(false);
        trigger.focus();
      }
    });
  });

  /* 2c. Comparison Hub Category Filter ([data-compare-filter])
     ======================================================================== */
  const filterBar = document.querySelector('[data-compare-filter]');

  if (filterBar) {
    const filterButtons = Array.from(filterBar.querySelectorAll('[data-category-target]'));
    const categorySections = Array.from(document.querySelectorAll('[data-compare-category]'));

    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-category-target');
        filterButtons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });

        categorySections.forEach((section) => {
          const matches = target === 'all' || section.getAttribute('data-compare-category') === target;
          section.hidden = !matches;
        });
      });
    });
  }

  /* 2d. Interactive Demo Theatre ([data-demo-theatre])
     ======================================================================== */
  const demoTheatre = document.querySelector('[data-demo-theatre]');

  if (demoTheatre) {
    const demoTabs = Array.from(demoTheatre.querySelectorAll('[role="tab"]'));
    const demoPanels = demoTabs
      .map((tab) => document.getElementById(tab.getAttribute('aria-controls')))
      .filter(Boolean);

    // Detect missing MP4 walkthrough clips gracefully and reveal crisp poster preview overlay
    demoPanels.forEach((panel) => {
      const stage = panel.querySelector('.demo-stage');
      const video = panel.querySelector('video');
      if (!stage || !video) return;

      const source = video.querySelector('source');
      const enableFallback = () => {
        stage.classList.add('is-fallback');
      };
      const disableFallback = () => {
        stage.classList.remove('is-fallback');
      };

      video.addEventListener('loadedmetadata', disableFallback);
      video.addEventListener('canplay', disableFallback);
      video.addEventListener('error', enableFallback);
      if (source) {
        source.addEventListener('error', enableFallback);
      }

      // If network error already fired before listener bound
      if (video.networkState === 3) {
        enableFallback();
      }
    });

    const activateDemo = (targetTab, shouldFocus, updateHash) => {
      demoTabs.forEach((tab) => {
        const isSelected = tab === targetTab;
        tab.setAttribute('aria-selected', String(isSelected));
        tab.setAttribute('tabindex', isSelected ? '0' : '-1');
      });

      demoPanels.forEach((panel) => {
        const matches = panel.id === targetTab.getAttribute('aria-controls');
        panel.hidden = !matches;
        panel.classList.toggle('is-active', matches);
        const video = panel.querySelector('video');
        if (video && !matches && !video.paused) {
          video.pause();
        }
      });

      if (updateHash && window.history && window.history.replaceState) {
        const slug = targetTab.getAttribute('data-chapter-hash');
        if (slug) {
          window.history.replaceState(null, '', `#${slug}`);
        }
      }

      if (shouldFocus) {
        targetTab.focus();
      }
    };

    demoTabs.forEach((tab, index) => {
      tab.addEventListener('click', () => activateDemo(tab, false, true));

      tab.addEventListener('keydown', (event) => {
        let nextIndex = null;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % demoTabs.length;
        if (event.key === 'ArrowLeft') nextIndex = (index - 1 + demoTabs.length) % demoTabs.length;
        if (event.key === 'Home') nextIndex = 0;
        if (event.key === 'End') nextIndex = demoTabs.length - 1;

        if (nextIndex !== null) {
          event.preventDefault();
          activateDemo(demoTabs[nextIndex], true, true);
        }
      });
    });

    const initialHash = window.location.hash.replace('#', '');
    if (initialHash) {
      const matchedTab = demoTabs.find((tab) => tab.getAttribute('data-chapter-hash') === initialHash);
      if (matchedTab) {
        activateDemo(matchedTab, false, false);
      }
    }
  }

  /* 3. Hero Live Engine 4-Tab UI Switcher (ARIA Tabs + Keyboard Support)
     ======================================================================== */
  const tablist = document.querySelector('[data-engine-tabs]');

  if (tablist) {
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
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
  }

  /* 4. Creative Studio 9:16 Video Reel Play/Pause Toggle + Reduced Motion
     ======================================================================== */
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
        video.play().catch(() => {});
      } else {
        video.pause();
      }
      syncButton();
    });

    video.addEventListener('play', syncButton);
    video.addEventListener('pause', syncButton);
  });

  /* 5. Early Access Form (?plan= Auto-Selection + Web3Forms AJAX Submit)
     ======================================================================== */
  const earlyAccessForm = document.getElementById('early-access-form');

  if (earlyAccessForm) {
    const planSelect = earlyAccessForm.querySelector('select[name="plan"]');
    const submitBtn = earlyAccessForm.querySelector('[data-submit-btn]');
    const errorBox = earlyAccessForm.querySelector('[data-form-error]');
    const card = earlyAccessForm.closest('.contact-card');
    const formBody = card ? card.querySelector('[data-form-body]') : null;
    const successState = card ? card.querySelector('[data-form-success]') : null;
    const successHeading = card ? card.querySelector('[data-success-heading]') : null;
    const successPlan = card ? card.querySelector('[data-success-plan]') : null;

    // Auto-select plan dropdown when arriving via /contact/?plan=...
    if (planSelect) {
      const params = new URLSearchParams(window.location.search);
      const rawPlan = (params.get('plan') || '').toLowerCase().trim();
      const planAliases = {
        pulse: 'pulse',
        stride: 'stride',
        momentum: 'momentum',
        unstoppable: 'unstoppable'
      };
      const matchedKey = planAliases[rawPlan];

      if (matchedKey) {
        const targetOption = Array.from(planSelect.options).find(
          (option) => option.getAttribute('data-plan-key') === matchedKey
        );
        if (targetOption) {
          planSelect.value = targetOption.value;
        }
      }
    }

    const showError = (message) => {
      if (!errorBox) return;
      errorBox.textContent = message;
      errorBox.hidden = false;
    };

    const clearError = () => {
      if (!errorBox) return;
      errorBox.textContent = '';
      errorBox.hidden = true;
    };

    let isSubmitting = false;

    earlyAccessForm.addEventListener('submit', async (event) => {
      event.preventDefault();

      if (isSubmitting) return;

      if (!earlyAccessForm.checkValidity()) {
        earlyAccessForm.reportValidity();
        return;
      }

      clearError();
      isSubmitting = true;

      const defaultBtnLabel = submitBtn
        ? submitBtn.textContent.trim()
        : 'Request Early Access + 25% Off →';

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Reserving Your Spot...';
      }
      earlyAccessForm.setAttribute('aria-busy', 'true');

      try {
        const endpoint =
          earlyAccessForm.getAttribute('action') || 'https://api.web3forms.com/submit';
        const formData = new FormData(earlyAccessForm);

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Accept: 'application/json'
          },
          body: formData
        });

        let data = {};
        try {
          data = await response.json();
        } catch (_) {
          data = {};
        }

        if (response.ok && data.success !== false) {
          const selectedOption = planSelect ? planSelect.options[planSelect.selectedIndex] : null;
          const planKey = selectedOption ? selectedOption.getAttribute('data-plan-key') : '';

          if (typeof window.gtag === 'function') {
            window.gtag('event', 'early_access_signup', {
              plan_key: planKey || 'unsure',
              plan_label: selectedOption ? selectedOption.value : ''
            });
          } else {
            window.dataLayer = window.dataLayer || [];
            window.dataLayer.push({
              event: 'early_access_signup',
              plan_key: planKey || 'unsure',
              plan_label: selectedOption ? selectedOption.value : ''
            });
          }

          if (successPlan && planSelect) {
            if (selectedOption && planKey && planKey !== 'unsure') {
              successPlan.textContent = `Earmarked plan: ${selectedOption.value}`;
              successPlan.hidden = false;
            } else {
              successPlan.hidden = true;
            }
          }

          if (formBody) formBody.hidden = true;
          if (successState) successState.hidden = false;
          if (successHeading) {
            successHeading.focus({ preventScroll: false });
          }
        } else {
          const fallbackMessage =
            'Something tripped on our waitlist endpoint. Please try again in a second—your 25% spot is still open.';
          showError(
            data && typeof data.message === 'string' && data.message.trim()
              ? `${data.message.trim()} Please try again.`
              : fallbackMessage
          );
        }
      } catch (_) {
        showError(
          'Couldn’t reach the waitlist server right now. Check your connection and hit submit again—your details are still right here.'
        );
      } finally {
        isSubmitting = false;
        earlyAccessForm.removeAttribute('aria-busy');
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = defaultBtnLabel;
        }
      }
    });
  }

  /* 6. Gallop OS™ Cookie Consent Banner + Google Consent Mode v2 (GA4)
     ======================================================================== */
  const CONSENT_STORAGE_KEY = 'gallop_os_cookie_consent_v1';

  const readSavedConsent = () => {
    try {
      const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          essential: true,
          analytics: Boolean(parsed.analytics),
          marketing: Boolean(parsed.marketing)
        };
      }
    } catch (_) {}
    return null;
  };

  const applyConsentMode = (consent) => {
    if (typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {
        analytics_storage: consent.analytics ? 'granted' : 'denied',
        ad_storage: consent.marketing ? 'granted' : 'denied',
        ad_user_data: consent.marketing ? 'granted' : 'denied',
        ad_personalization: consent.marketing ? 'granted' : 'denied'
      });
    }
  };

  const saveConsent = (analytics, marketing) => {
    const record = {
      essential: true,
      analytics: Boolean(analytics),
      marketing: Boolean(marketing),
      updatedAt: new Date().toISOString()
    };
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
    } catch (_) {}
    applyConsentMode(record);
    return record;
  };

  const banner = document.createElement('aside');
  banner.id = 'gallop-cookie-banner';
  banner.className = 'cookie-banner';
  banner.setAttribute('role', 'region');
  banner.setAttribute('aria-label', 'Cookie preferences');
  banner.innerHTML = `
    <div class="cookie-banner-top">
      <div class="cookie-banner-copy">
        <span class="pill">No B.S. Cookies</span>
        <h2>We use cookies. (The digital kind, sadly.)</h2>
        <p>
          Gallop OS™ uses essential cookies to keep the site running smoothly, plus optional analytics and marketing cookies to see what’s actually working. No sneaky tracking—you’re in charge.
          <a class="subtle-inline-link" href="/privacy/">Read our Privacy Policy</a>.
        </p>
      </div>
      <div class="cookie-banner-actions">
        <button type="button" class="btn btn-primary btn--sm" data-cookie-accept>Accept All</button>
        <button type="button" class="btn btn-secondary btn--sm" data-cookie-reject>Reject Non-Essential</button>
        <button type="button" class="cookie-prefs-toggle" data-cookie-toggle-prefs aria-expanded="false" aria-controls="gallop-cookie-prefs">Manage Preferences</button>
      </div>
    </div>

    <div class="cookie-prefs" id="gallop-cookie-prefs" hidden>
      <div class="cookie-pref-row">
        <div>
          <h3>Essential Cookies (Always On)</h3>
          <p>Keeps navigation, early access forms, and your Gallop OS™ cookie choices working properly.</p>
        </div>
        <label class="cookie-switch cookie-switch--locked">
          <input type="checkbox" checked disabled aria-disabled="true" aria-label="Essential cookies are always enabled">
          <span class="cookie-switch__track" aria-hidden="true"></span>
        </label>
      </div>

      <div class="cookie-pref-row">
        <div>
          <h3>Analytics Cookies</h3>
          <p>Helps Gallop OS™ measure site performance and see which pages are genuinely useful.</p>
        </div>
        <label class="cookie-switch">
          <input type="checkbox" id="gallop-consent-analytics" role="switch" aria-label="Toggle analytics cookies">
          <span class="cookie-switch__track" aria-hidden="true"></span>
        </label>
      </div>

      <div class="cookie-pref-row">
        <div>
          <h3>Marketing Cookies</h3>
          <p>Supports ad attribution and smarter campaigns across Google, Meta, TikTok, and LinkedIn.</p>
        </div>
        <label class="cookie-switch">
          <input type="checkbox" id="gallop-consent-marketing" role="switch" aria-label="Toggle marketing cookies">
          <span class="cookie-switch__track" aria-hidden="true"></span>
        </label>
      </div>

      <div class="cookie-prefs-footer">
        <button type="button" class="btn btn-primary btn--sm" data-cookie-save>Save Preferences</button>
      </div>
    </div>
  `;

  document.body.appendChild(banner);

  const prefsPanel = banner.querySelector('#gallop-cookie-prefs');
  const prefsToggleBtn = banner.querySelector('[data-cookie-toggle-prefs]');
  const analyticsToggle = banner.querySelector('#gallop-consent-analytics');
  const marketingToggle = banner.querySelector('#gallop-consent-marketing');
  const acceptBtn = banner.querySelector('[data-cookie-accept]');
  const rejectBtn = banner.querySelector('[data-cookie-reject]');
  const saveBtn = banner.querySelector('[data-cookie-save]');

  const setPrefsOpen = (open) => {
    if (!prefsPanel || !prefsToggleBtn) return;
    prefsPanel.hidden = !open;
    prefsToggleBtn.setAttribute('aria-expanded', String(open));
  };

  const openCookieBanner = (expandPrefs) => {
    const saved = readSavedConsent();
    if (analyticsToggle) analyticsToggle.checked = saved ? saved.analytics : false;
    if (marketingToggle) marketingToggle.checked = saved ? saved.marketing : false;
    setPrefsOpen(Boolean(expandPrefs));
    banner.classList.add('is-visible');
  };

  const closeCookieBanner = () => {
    banner.classList.remove('is-visible');
    setPrefsOpen(false);
  };

  if (prefsToggleBtn) {
    prefsToggleBtn.addEventListener('click', () => {
      const isOpen = prefsToggleBtn.getAttribute('aria-expanded') === 'true';
      setPrefsOpen(!isOpen);
    });
  }

  if (acceptBtn) {
    acceptBtn.addEventListener('click', () => {
      saveConsent(true, true);
      closeCookieBanner();
    });
  }

  if (rejectBtn) {
    rejectBtn.addEventListener('click', () => {
      saveConsent(false, false);
      closeCookieBanner();
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      saveConsent(
        analyticsToggle ? analyticsToggle.checked : false,
        marketingToggle ? marketingToggle.checked : false
      );
      closeCookieBanner();
    });
  }

  document.querySelectorAll('[data-open-cookie-prefs]').forEach((trigger) => {
    trigger.addEventListener('click', () => openCookieBanner(true));
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && banner.classList.contains('is-visible') && readSavedConsent()) {
      closeCookieBanner();
    }
  });

  const existingConsent = readSavedConsent();
  if (!existingConsent) {
    window.requestAnimationFrame(() => openCookieBanner(false));
  }
})();
