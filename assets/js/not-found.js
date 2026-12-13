/* ==========================================================================
   Gallop OS™ — 404 "Lost the Herd" Auth-Aware & Workspace Context Controller
   Zero-dependency ES6+ | Safe session/workspace resolution & smart Go Back
   ========================================================================== */
(function () {
  'use strict';

  const APP_ORIGIN = 'https://app.gallop-os.com';
  const SAFE_SLUG_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;

  function readCookie(name) {
    try {
      const pairs = document.cookie ? document.cookie.split('; ') : [];
      for (let i = 0; i < pairs.length; i += 1) {
        const idx = pairs[i].indexOf('=');
        if (idx === -1) continue;
        const key = pairs[i].slice(0, idx).trim();
        if (key === name) {
          return decodeURIComponent(pairs[i].slice(idx + 1));
        }
      }
    } catch (_) {}
    return null;
  }

  function hasMatchingCookie(matcher) {
    try {
      const pairs = document.cookie ? document.cookie.split('; ') : [];
      return pairs.some((pair) => {
        const idx = pair.indexOf('=');
        if (idx === -1) return false;
        const key = pair.slice(0, idx).trim();
        const val = pair.slice(idx + 1).trim();
        return Boolean(val) && matcher(key);
      });
    } catch (_) {
      return false;
    }
  }

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key) || window.sessionStorage.getItem(key) || null;
    } catch (_) {
      return null;
    }
  }

  function hasMatchingStorage(matcher) {
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && matcher(key) && window.localStorage.getItem(key)) {
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  function sanitizeSlug(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    return SAFE_SLUG_RE.test(trimmed) ? trimmed : null;
  }

  function formatWorkspaceName(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const cleaned = raw.trim().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');
    if (!cleaned || cleaned.length > 42) return null;
    return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  function detectAuthSession() {
    const authCookiePresent = hasMatchingCookie(
      (key) =>
        /^sb-[a-z0-9-]+-auth-token(\.\d+)?$/i.test(key) ||
        key === 'gallop_session' ||
        key === 'gallop_os_session' ||
        key === 'gallop_auth' ||
        key === '__session' ||
        key === 'next-auth.session-token' ||
        key === '__Secure-next-auth.session-token'
    );

    if (authCookiePresent) return true;

    const authStoragePresent = hasMatchingStorage(
      (key) =>
        /^sb-[a-z0-9-]+-auth-token$/i.test(key) ||
        key === 'gallop_session' ||
        key === 'gallop_os_session' ||
        key === 'gallop_auth_token'
    );

    return authStoragePresent;
  }

  function detectWorkspaceContext() {
    const params = new URLSearchParams(window.location.search);
    const paramSlug = sanitizeSlug(
      params.get('workspace') || params.get('team') || params.get('org') || ''
    );

    // Inspect attempted path (e.g. /w/acme/missing or /workspace/acme/...)
    let pathSlug = null;
    const pathMatch = window.location.pathname.match(
      /^\/(?:w|workspace|workspaces|team|teams|org)\/([^/]+)/i
    );
    if (pathMatch && pathMatch[1]) {
      pathSlug = sanitizeSlug(pathMatch[1]);
    }

    const storedSlug = sanitizeSlug(
      readStorage('gallop_workspace_slug') ||
        readStorage('gallop_active_workspace') ||
        readCookie('gallop_workspace') ||
        ''
    );

    const slug = paramSlug || pathSlug || storedSlug || null;
    const explicitName =
      readStorage('gallop_workspace_name') || readCookie('gallop_workspace_name') || null;
    const displayName =
      (explicitName && explicitName.trim().slice(0, 36)) ||
      (slug ? formatWorkspaceName(slug) : null);

    return { slug, displayName };
  }

  function detectUserInitials() {
    const raw =
      readStorage('gallop_user_name') ||
      readCookie('gallop_user_name') ||
      readStorage('gallop_user_initials') ||
      null;
    if (!raw || typeof raw !== 'string') return null;

    const parts = raw.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return null;
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function buildAppUrl(path, workspaceSlug, extraParams) {
    const url = new URL(path, APP_ORIGIN);
    if (workspaceSlug) {
      url.searchParams.set('workspace', workspaceSlug);
    }
    if (extraParams) {
      Object.keys(extraParams).forEach((key) => {
        if (extraParams[key]) {
          url.searchParams.set(key, extraParams[key]);
        }
      });
    }
    return url.toString();
  }

  const isAuthenticated = detectAuthSession();
  const workspace = detectWorkspaceContext();
  const initials = isAuthenticated ? detectUserInitials() : null;

  // 1. Primary CTA ("Return to Dashboard ->")
  //    Authenticated -> active workspace /dashboard
  //    Unauthenticated -> /login (preserving redirect & workspace context)
  const dashboardCta = document.querySelector('[data-dashboard-cta]');
  if (dashboardCta) {
    if (isAuthenticated) {
      const targetPath = workspace.slug
        ? `/w/${encodeURIComponent(workspace.slug)}/dashboard`
        : '/dashboard';
      dashboardCta.setAttribute('href', buildAppUrl(targetPath, null));
    } else {
      dashboardCta.setAttribute(
        'href',
        buildAppUrl('/login', workspace.slug, { redirect: '/dashboard' })
      );
    }
  }

  // 2. Header Workspace Context Indicator
  const workspacePill = document.querySelector('[data-workspace-pill]');
  const workspaceLabel = document.querySelector('[data-workspace-label]');
  if (workspacePill) {
    if (workspace.displayName && workspaceLabel) {
      workspaceLabel.textContent = workspace.displayName;
      workspacePill.setAttribute('title', `Active workspace: ${workspace.displayName}`);
    }
    if (isAuthenticated) {
      const wsPath = workspace.slug
        ? `/w/${encodeURIComponent(workspace.slug)}/dashboard`
        : '/dashboard';
      workspacePill.setAttribute('href', buildAppUrl(wsPath, null));
    } else {
      workspacePill.setAttribute(
        'href',
        buildAppUrl('/login', workspace.slug, { redirect: '/dashboard' })
      );
    }
  }

  // 3. Header Profile Avatar Circle
  const avatarLink = document.querySelector('[data-avatar-link]');
  if (avatarLink) {
    avatarLink.setAttribute(
      'href',
      isAuthenticated
        ? buildAppUrl('/dashboard', workspace.slug)
        : buildAppUrl('/login', workspace.slug)
    );
    avatarLink.setAttribute(
      'aria-label',
      isAuthenticated ? 'Open Gallop OS™ Workspace Profile' : 'Log in to Gallop OS™'
    );

    if (initials) {
      const badge = document.createElement('span');
      badge.className = 'nf-avatar__initials';
      badge.textContent = initials;
      avatarLink.replaceChildren(badge);
    }
  }

  // 4. Bento Feature Cards — Deep-link into active workspace when authenticated,
  //    otherwise keep curated live destinations on gallop-os-web.
  if (isAuthenticated) {
    const authCardRoutes = {
      campaigns: workspace.slug
        ? `/w/${encodeURIComponent(workspace.slug)}/campaigns`
        : '/dashboard/campaigns',
      content: workspace.slug
        ? `/w/${encodeURIComponent(workspace.slug)}/content`
        : '/dashboard/content',
      video: workspace.slug
        ? `/w/${encodeURIComponent(workspace.slug)}/video-studio`
        : '/dashboard/video-studio'
    };

    document.querySelectorAll('[data-bento-module]').forEach((card) => {
      const mod = card.getAttribute('data-bento-module');
      if (mod && authCardRoutes[mod]) {
        card.setAttribute('href', buildAppUrl(authCardRoutes[mod], null));
      }
    });
  }

  // 5. Secondary CTA ("Go Back") — Safely navigate history on same-origin / Gallop OS™,
  //    otherwise fall back gracefully to site home.
  const backBtn = document.querySelector('[data-go-back]');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      let canGoBackSafely = false;
      if (window.history.length > 1 && document.referrer) {
        try {
          const refHost = new URL(document.referrer).hostname;
          const curHost = window.location.hostname;
          canGoBackSafely =
            refHost === curHost ||
            refHost === 'gallop-os.com' ||
            refHost.endsWith('.gallop-os.com');
        } catch (_) {
          canGoBackSafely = false;
        }
      }

      if (canGoBackSafely) {
        window.history.back();
      } else {
        window.location.assign('/');
      }
    });
  }
})();
