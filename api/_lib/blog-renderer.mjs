/**
 * Gallop OS™ Live Blog Renderer & Hub Index / Sitemap / llms.txt Updaters
 * Zero-dependency ESM module matching the exact Gallop OS™ dark-mode design system.
 */

const VALID_CATEGORIES = {
  playbooks: {
    label: 'Playbooks',
    eyebrow: 'TACTICAL PLAYBOOK',
    kickerPrefix: 'PLAYBOOK // LIVE DISPATCH',
    ctaLabel: 'Open playbook →',
    kickerClass: 'hub-card__kicker',
    author: 'Gallop OS™ Editorial',
    llmsMarker: '<!-- GALLOP_AUTO_LLMS:playbooks -->',
    llmsSectionHeading: '## Tactical Playbooks',
  },
  teardowns: {
    label: 'Teardowns',
    eyebrow: 'CAMPAIGN TEARDOWN & TRENDS',
    kickerPrefix: 'TEARDOWN // LIVE DISPATCH',
    ctaLabel: 'Read teardown →',
    kickerClass: 'hub-card__kicker hub-card__kicker--pink',
    author: 'Gallop OS™ Teardown Desk',
    llmsMarker: '<!-- GALLOP_AUTO_LLMS:teardowns -->',
    llmsSectionHeading: '## Ad Teardowns & 2027 Trends',
  },
};

export function getCategoryConfig(category) {
  return VALID_CATEGORIES[category] || null;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj, null, 2).replace(/<\//g, '<\\/');
}

function slugifyHeading(text) {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 60) || 'section'
  );
}

function formatUkDate(isoString) {
  const parsed = new Date(isoString);
  const valid = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const isoDate = valid.toISOString().slice(0, 10);
  const display = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(valid)
    .toUpperCase();
  return { isoDate, display };
}

function estimateReadingMinutes(text) {
  const plain = String(text || '').replace(/<[^>]+>/g, ' ');
  const words = plain.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(3, Math.ceil(words / 220))} MIN READ`;
}

/**
 * Strip unsafe tags, event handler attributes, and javascript: URIs.
 */
export function sanitiseHtml(rawHtml) {
  let clean = String(rawHtml || '');
  clean = clean.replace(/<\s*(script|style|iframe|object|embed|form|input|button|meta|link|base)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
  clean = clean.replace(/<\s*(script|style|iframe|object|embed|form|input|button|meta|link|base)[^>]*\/?>/gi, '');
  clean = clean.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  clean = clean.replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi, '$1="#"');
  // Demote any stray <h1> inside article body to <h2> so the page keeps a single <h1>
  clean = clean.replace(/<\s*h1(\b[^>]*)>/gi, '<h2$1>').replace(/<\s*\/\s*h1\s*>/gi, '</h2>');
  return clean.trim();
}

function renderInlineMarkdown(text) {
  let out = escapeHtml(text);
  // Inline code
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Bold + italic
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
  // Links [label](url) — allow http(s), mailto, or relative /
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, rawUrl) => {
    const url = rawUrl.trim();
    const safe = /^(https?:\/\/|\/|#|mailto:)/i.test(url) ? url : '#';
    const external = /^https?:\/\//i.test(safe)
      ? ' target="_blank" rel="noopener noreferrer"'
      : '';
    return `<a href="${escapeHtml(safe)}"${external}>${label}</a>`;
  });
  return out;
}

/**
 * Detect whether input is already HTML or Markdown, and convert to clean semantic HTML.
 */
export function renderBodyContent(bodyMarkdownOrHtml) {
  const trimmed = String(bodyMarkdownOrHtml || '').trim();
  const looksLikeHtml = /^\s*<(?:h[1-6]|p|div|section|article|ul|ol|blockquote|table|figure)\b/i.test(trimmed);

  if (looksLikeHtml) {
    return injectHeadingIdsAndToc(sanitiseHtml(trimmed));
  }

  // Strip raw dangerous HTML blocks before Markdown conversion so scripts never leak as text either
  const preCleaned = trimmed
    .replace(/<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed)[^>]*\/?>/gi, '');
  const lines = preCleaned.replace(/\r\n/g, '\n').split('\n');
  const htmlBlocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Fenced code blocks
    if (line.trim().startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      htmlBlocks.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Headings (# -> h2 so page keeps single h1, ## -> h2, ### -> h3, #### -> h4)
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(4, Math.max(2, headingMatch[1].length));
      htmlBlocks.push(`<h${level}>${renderInlineMarkdown(headingMatch[2].trim())}</h${level}>`);
      i += 1;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      htmlBlocks.push(`<blockquote>${renderInlineMarkdown(quoteLines.join(' '))}</blockquote>`);
      continue;
    }

    // Markdown table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]+\s*$/.test(lines[i + 1])
    ) {
      const parseCells = (row) =>
        row
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseCells(line);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        bodyRows.push(parseCells(lines[i]));
        i += 1;
      }
      const headHtml = headers.map((h) => `<th scope="col">${renderInlineMarkdown(h)}</th>`).join('');
      const rowsHtml = bodyRows
        .map((cells) => {
          const [first = '', ...rest] = cells;
          return `<tr><th scope="row">${renderInlineMarkdown(first)}</th>${rest
            .map((c) => `<td>${renderInlineMarkdown(c)}</td>`)
            .join('')}</tr>`;
        })
        .join('\n');
      htmlBlocks.push(
        `<div class="matrix-wrap"><table class="vs-table"><thead><tr>${headHtml}</tr></thead><tbody>${rowsHtml}</tbody></table></div>`
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(`<li>${renderInlineMarkdown(lines[i].replace(/^\s*[-*]\s+/, ''))}</li>`);
        i += 1;
      }
      htmlBlocks.push(`<ul>\n${items.join('\n')}\n</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${renderInlineMarkdown(lines[i].replace(/^\s*\d+\.\s+/, ''))}</li>`);
        i += 1;
      }
      htmlBlocks.push(`<ol>\n${items.join('\n')}\n</ol>`);
      continue;
    }

    // Paragraph
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s+|>\s?|```|\s*[-*]\s+|\s*\d+\.\s+)/.test(lines[i])
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    htmlBlocks.push(`<p>${renderInlineMarkdown(paraLines.join(' '))}</p>`);
  }

  return injectHeadingIdsAndToc(htmlBlocks.join('\n\n'));
}

function injectHeadingIdsAndToc(bodyHtml) {
  const toc = [];
  const usedIds = new Set();

  const withIds = bodyHtml.replace(/<h2(\b[^>]*)>([\s\S]*?)<\/h2>/gi, (full, attrs, inner) => {
    const plainTitle = inner.replace(/<[^>]+>/g, '').trim();
    const existingIdMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
    let id = existingIdMatch ? existingIdMatch[1] : slugifyHeading(plainTitle);
    let suffix = 2;
    while (usedIds.has(id)) {
      id = `${slugifyHeading(plainTitle)}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(id);
    if (plainTitle) {
      toc.push({ id, title: plainTitle });
    }
    if (existingIdMatch) {
      return full;
    }
    return `<h2 id="${escapeHtml(id)}"${attrs}>${inner}</h2>`;
  });

  return { html: withIds, toc };
}

/**
 * Format an SEO-friendly 50-60 character <title> while preserving brand trademark.
 */
function buildSeoTitle(rawTitle) {
  const clean = String(rawTitle || '').trim();
  if (clean.length >= 50 && clean.length <= 60) {
    return clean;
  }
  const suffix = ' — Gallop OS™';
  if (!clean.includes('Gallop OS™') && clean.length + suffix.length <= 60) {
    const combined = `${clean}${suffix}`;
    if (combined.length >= 50) return combined;
    return `${clean} — Gallop OS™ Guide`.slice(0, 60);
  }
  if (clean.length > 60) {
    return `${clean.slice(0, 57).trimEnd()}...`;
  }
  return clean;
}

/**
 * Render the complete dark-mode Gallop OS™ article HTML page.
 */
export function renderBlogArticlePage({
  siteOrigin,
  title,
  slug,
  category,
  metaDescription,
  answerBox,
  bodyMarkdownOrHtml,
  faqs,
  publishedAt,
  subtitle,
  eyebrow,
  readingTime,
}) {
  const cat = getCategoryConfig(category);
  if (!cat) {
    throw new Error(`Unsupported category: ${category}`);
  }

  const origin = siteOrigin.replace(/\/+$/, '');
  const path = `/${category}/${slug}/`;
  const canonicalUrl = `${origin}${path}`;
  const { isoDate, display: displayDate } = formatUkDate(publishedAt || new Date().toISOString());
  const { html: renderedBody, toc } = renderBodyContent(bodyMarkdownOrHtml);
  const seoTitle = buildSeoTitle(title);
  const resolvedReadingTime = readingTime || estimateReadingMinutes(renderedBody);
  const resolvedEyebrow = eyebrow || cat.eyebrow;
  const resolvedSubtitle = subtitle || metaDescription;

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description: metaDescription,
    inLanguage: 'en-GB',
    datePublished: isoDate,
    dateModified: isoDate,
    mainEntityOfPage: canonicalUrl,
    author: {
      '@type': 'Organization',
      name: 'Gallop OS™',
      url: `${origin}/`,
    },
    publisher: {
      '@type': 'Organization',
      name: 'Neon Zebra Marketing',
      url: 'https://www.neonzebramarketing.com',
      logo: {
        '@type': 'ImageObject',
        url: `${origin}/assets/brand/gallop-os-icon-512.png`,
      },
    },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: cat.label, item: `${origin}/${category}/` },
      { '@type': 'ListItem', position: 3, name: title, item: canonicalUrl },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer,
      },
    })),
  };

  const faqItemsHtml = faqs
    .map(
      (f, idx) => `          <details class="faq-item"${idx === 0 ? ' open' : ''}>
            <summary><span>${escapeHtml(f.question)}</span><span class="faq-item__icon" aria-hidden="true"></span></summary>
            <div class="faq-item__answer">
              <p>${escapeHtml(f.answer)}</p>
            </div>
          </details>`
    )
    .join('\n');

  const tocHtml =
    toc.length > 0
      ? `            <div class="sidebar-card">
              <p class="sidebar-card__title">Inside This Article</p>
              <ul class="sidebar-toc">
${toc.map((item) => `                <li><a href="#${escapeHtml(item.id)}">${escapeHtml(item.title)}</a></li>`).join('\n')}
              </ul>
            </div>`
      : '';

  const currentAttr = (hub) => (hub === category ? ' aria-current="page"' : '');

  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <!-- Google Analytics 4 (G-Y6SWNHV6PP) + Consent Mode v2 -->
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('consent', 'default', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      functionality_storage: 'granted',
      security_storage: 'granted',
      wait_for_update: 500
    });
    try {
      var savedConsent = JSON.parse(localStorage.getItem('gallop_os_cookie_consent_v1') || 'null');
      if (savedConsent && typeof savedConsent === 'object') {
        gtag('consent', 'update', {
          analytics_storage: savedConsent.analytics ? 'granted' : 'denied',
          ad_storage: savedConsent.marketing ? 'granted' : 'denied',
          ad_user_data: savedConsent.marketing ? 'granted' : 'denied',
          ad_personalization: savedConsent.marketing ? 'granted' : 'denied'
        });
      }
    } catch (_) {}
    gtag('js', new Date());
    gtag('config', 'G-Y6SWNHV6PP');
  </script>
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-Y6SWNHV6PP"></script>
  <title>${escapeHtml(seoTitle)}</title>
  <meta name="description" content="${escapeHtml(metaDescription)}">
  <meta name="theme-color" content="#121419">
  <link rel="icon" type="image/svg+xml" href="/assets/brand/gallop-os-icon.svg">
  <link rel="icon" type="image/png" sizes="32x32" href="/assets/brand/gallop-os-icon-32.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/assets/brand/gallop-os-icon-180.png">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">

  <!-- Open Graph / Social -->
  <meta property="og:type" content="article">
  <meta property="og:locale" content="en_GB">
  <meta property="og:site_name" content="Gallop OS™">
  <meta property="og:title" content="${escapeHtml(seoTitle)}">
  <meta property="og:description" content="${escapeHtml(metaDescription)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta property="og:image" content="/assets/media/og-gallop-os.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(seoTitle)}">
  <meta name="twitter:description" content="${escapeHtml(metaDescription)}">
  <meta name="twitter:image" content="/assets/media/og-gallop-os.png">

  <!-- Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600;700&family=Space+Grotesk:wght@600;700&display=swap">

  <link rel="stylesheet" href="/assets/css/styles.css?v=8">

  <script type="application/ld+json">
${safeJsonLd(articleSchema)}
  </script>

  <script type="application/ld+json">
${safeJsonLd(breadcrumbSchema)}
  </script>

  <script type="application/ld+json">
${safeJsonLd(faqSchema)}
  </script>
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to main content</a>

  <!-- Shared Sticky Navigation Bar -->
  <header class="site-header">
    <div class="container nav-inner">
      <a class="brand-mark" href="/" aria-label="Gallop OS™ Home">
        <img class="brand-mark__logo" src="/assets/brand/gallop-os-logo-horizontal.svg" width="189" height="36" alt="Gallop OS™" decoding="async">
      </a>

      <nav class="nav-links" aria-label="Primary">
        <a class="nav-link" href="/#features">Features</a>
        <a class="nav-link" href="/pricing/">Pricing</a>
        <div class="nav-dropdown" data-nav-dropdown>
          <button class="nav-link nav-dropdown__trigger" type="button" aria-expanded="false" aria-controls="resources-menu" data-dropdown-trigger data-active="true">
            <span>Resources</span>
            <svg class="nav-dropdown__chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </button>
          <div class="nav-dropdown__menu" id="resources-menu" data-dropdown-menu>
            <a class="nav-dropdown__item" href="/compare/"${currentAttr('compare')}>
              <span class="nav-dropdown__title">Platform Comparisons</span>
              <span class="nav-dropdown__desc">Gallop OS™ vs. 14 marketing tools</span>
            </a>
            <a class="nav-dropdown__item" href="/playbooks/"${currentAttr('playbooks')}>
              <span class="nav-dropdown__title">Tactical Playbooks</span>
              <span class="nav-dropdown__desc">GTM launches, AEO &amp; anti-slop workflows</span>
            </a>
            <a class="nav-dropdown__item" href="/teardowns/"${currentAttr('teardowns')}>
              <span class="nav-dropdown__title">Teardowns &amp; 2027 Trends</span>
              <span class="nav-dropdown__desc">Ad reviews &amp; AI search teardowns</span>
            </a>
            <a class="nav-dropdown__item" href="/demos/"${currentAttr('demos')}>
              <span class="nav-dropdown__title">Product Walkthroughs</span>
              <span class="nav-dropdown__desc">Watch all 5 Gallop OS™ modules live</span>
            </a>
          </div>
        </div>
        <a class="nav-link" href="/pricing/#faq">FAQ</a>
      </nav>

      <div class="nav-actions">
        <a class="btn btn-ghost btn--sm" href="https://app.gallop-os.com/login">Log In</a>
        <a class="btn btn-primary btn--sm" href="/contact/" data-primary-cta>Request early access, get 25% off for 12 months</a>
      </div>

      <button class="nav-toggle" type="button" data-nav-toggle aria-expanded="false" aria-controls="mobile-menu" aria-label="Toggle navigation menu">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <line x1="4" y1="7" x2="20" y2="7"></line>
          <line x1="4" y1="12" x2="20" y2="12"></line>
          <line x1="4" y1="17" x2="20" y2="17"></line>
        </svg>
      </button>
    </div>

    <div class="mobile-menu" id="mobile-menu" data-mobile-menu>
      <nav class="mobile-menu__links" aria-label="Mobile Navigation">
        <a href="/#features">Features</a>
        <a href="/pricing/">Pricing</a>
        <p class="mobile-menu__section-label">Resources</p>
        <a class="mobile-menu__sublink" href="/compare/"${currentAttr('compare')}>Platform Comparisons</a>
        <a class="mobile-menu__sublink" href="/playbooks/"${currentAttr('playbooks')}>Tactical Playbooks</a>
        <a class="mobile-menu__sublink" href="/teardowns/"${currentAttr('teardowns')}>Teardowns &amp; 2027 Trends</a>
        <a class="mobile-menu__sublink" href="/demos/"${currentAttr('demos')}>Product Walkthroughs</a>
        <a href="/pricing/#faq">FAQ</a>
      </nav>
      <div class="mobile-menu__actions">
        <a class="btn btn-secondary btn--full" href="https://app.gallop-os.com/login">Log In</a>
        <a class="btn btn-primary btn--full" href="/contact/" data-primary-cta>Request early access, get 25% off for 12 months</a>
      </div>
    </div>
  </header>

  <main id="main-content">
    <section class="hub-hero">
      <div class="container">
        <div class="hub-hero__inner">
          <nav class="breadcrumb" aria-label="Breadcrumb">
            <ol class="breadcrumb__list">
              <li><a href="/">Home</a></li>
              <li class="breadcrumb__sep" aria-hidden="true">/</li>
              <li><a href="/${escapeHtml(category)}/">${escapeHtml(cat.label)}</a></li>
              <li class="breadcrumb__sep" aria-hidden="true">/</li>
              <li aria-current="page">${escapeHtml(title)}</li>
            </ol>
          </nav>
          <span class="pill">${escapeHtml(resolvedEyebrow)}</span>
          <h1 class="hub-hero__title">${escapeHtml(title)}</h1>
          <p class="hub-hero__subtitle">${escapeHtml(resolvedSubtitle)}</p>
          <div class="hub-hero__meta">
            <span>PUBLISHED: <strong>${escapeHtml(displayDate)}</strong></span>
            <span>•</span>
            <span>READING TIME: <strong>${escapeHtml(resolvedReadingTime)}</strong></span>
            <span>•</span>
            <span>BY <strong>${escapeHtml(cat.author.toUpperCase())}</strong></span>
          </div>

          <aside class="aeo-box" aria-label="Quick answer summary">
            <div class="aeo-box__header">
              <span class="aeo-box__label">THE SHORT ANSWER</span>
              <span class="aeo-box__tag">TL;DR</span>
            </div>
            <p class="aeo-box__text">${escapeHtml(answerBox)}</p>
          </aside>
        </div>
      </div>
    </section>

    <section class="section-tight">
      <div class="container">
        <div class="article-layout">
          <article class="article-prose">
${renderedBody}
          </article>

          <aside class="article-sidebar" aria-label="Article navigation and trial">
${tocHtml}
            <div class="sidebar-card sidebar-card--cta">
              <p class="sidebar-card__title">THE MARKETING OPERATING SYSTEM</p>
              <h3>Run this inside Gallop OS™</h3>
              <p>Brand Vault, Anti-Slop Copy, Creative &amp; 9:16 Video Studios, 7-ESP Email Studio, AI Search Radar &amp; 6-Platform Publishing from £39/mo.</p>
              <a class="btn btn-primary btn--full btn--sm" href="/contact/" data-primary-cta>Request early access, get 25% off for 12 months</a>
            </div>
          </aside>
        </div>
      </div>
    </section>

    <section class="section" id="faq">
      <div class="container">
        <div class="section-header section-header--center">
          <span class="pill">STRAIGHT ANSWERS</span>
          <h2 class="section-title">Frequently Asked Questions</h2>
          <p class="section-subtitle">Straight commercial answers to the questions UK founders and marketing leads ask most.</p>
        </div>

        <div class="faq-list">
${faqItemsHtml}
        </div>
      </div>
    </section>

    <section class="section-tight" style="padding-bottom: 88px;">
      <div class="container">
        <div class="cta-banner">
          <span class="pill">YOUR STRATEGY • 10X THE OUTPUT • ZERO AI SLOP</span>
          <h2>Stop duct-taping your marketing together.</h2>
          <p>Unite your Private Brand Vault, anti-slop copy, Creative &amp; 9:16 Video Studios, 7-ESP Email Studio, AI Search Radar, and 6-platform publishing in one UK workspace from £39/mo.</p>
          <div class="cta-banner__actions">
            <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:12px;">
              <a class="btn btn-primary btn--lg" href="/contact/" data-primary-cta>Request early access, get 25% off for 12 months</a>
              <a class="btn btn-secondary btn--lg" href="/pricing/">Compare Plans (£39–£349/mo)</a>
            </div>
            <p class="hero__microcopy" style="margin-top:0;" data-cta-microcopy data-live-text="Card required • Cancel anytime in 1 click • Includes starter trial allowances across copy, statics &amp; a sample Reel">Launching 4 January • Founders offer: 25% off for your first 12 months • No card needed today</p>
          </div>
        </div>
      </div>
    </section>
  </main>

  <!-- Shared Footer (#121419) -->
  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div class="footer-brand">
          <a class="brand-mark" href="/" aria-label="Gallop OS™ Home">
            <img class="brand-mark__logo" src="/assets/brand/gallop-os-logo-horizontal.svg" width="189" height="36" alt="Gallop OS™" loading="lazy" decoding="async">
          </a>
          <p>
            The Marketing Operating System for UK startup founders, in-house marketers, and ambitious SMEs. Your strategy. 10x the output. Zero AI slop.
          </p>
        </div>

        <div>
          <p class="footer-col__title">Product</p>
          <ul class="footer-links">
            <li><a href="/#features">Features</a></li>
            <li><a href="/pricing/">Pricing</a></li>
            <li><a href="/pricing/#faq">FAQ</a></li>
            <li><a href="https://app.gallop-os.com/login">Log In</a></li>
            <li><a href="/contact/" data-primary-cta>Request early access, get 25% off for 12 months</a></li>
          </ul>
        </div>

        <div>
          <p class="footer-col__title">Resources</p>
          <ul class="footer-links">
            <li><a href="/compare/">Platform Comparisons</a></li>
            <li><a href="/playbooks/">Tactical Playbooks</a></li>
            <li><a href="/teardowns/">Teardowns &amp; 2027 Trends</a></li>
            <li><a href="/demos/">Product Walkthroughs</a></li>
          </ul>
        </div>

        <div>
          <p class="footer-col__title">Legal &amp; Docs</p>
          <ul class="footer-links">
            <li><a href="/contact/">Contact &amp; Early Access</a></li>
            <li><a href="/terms/">Terms of Service</a></li>
            <li><a href="/privacy/">Privacy Policy</a></li>
            <li><button type="button" class="footer-cookie-btn" data-open-cookie-prefs>Cookie Preferences</button></li>
            <li><a href="/llms.txt">llms.txt</a></li>
          </ul>
        </div>
      </div>

      <div class="footer-bottom">
        <p>© 2026 Gallop OS™. Gallop OS™ is a trademark of Neon Zebra Marketing Ltd.</p>
        <p class="footer-attribution">
          Built by a marketer with 25 years of commercial &amp; marketing experience. Need hands-on marketing support?
          <a class="footer-credit" href="https://www.neonzebramarketing.com" target="_blank" rel="noopener noreferrer">Visit Neon Zebra Marketing →</a>
        </p>
      </div>
    </div>
  </footer>

  <script src="/assets/js/main.js?v=5" defer></script>
</body>
</html>
`;

  const cardHtml = `          <!-- GALLOP_POST_START:${slug} -->
          <a class="hub-card" href="/${escapeHtml(category)}/${escapeHtml(slug)}/">
            <div>
              <p class="${cat.kickerClass}">${escapeHtml(cat.kickerPrefix)}</p>
              <h3 class="hub-card__title">${escapeHtml(title)}</h3>
              <p class="hub-card__desc">${escapeHtml(metaDescription)}</p>
            </div>
            <div class="hub-card__footer">
              <span class="hub-card__meta">${escapeHtml(resolvedReadingTime)} • ${escapeHtml(displayDate)}</span>
              <span class="hub-card__cta">${escapeHtml(cat.ctaLabel)}</span>
            </div>
          </a>
          <!-- GALLOP_POST_END:${slug} -->`;

  return {
    html,
    cardHtml,
    canonicalUrl,
    isoDate,
    readingTime: resolvedReadingTime,
  };
}

/**
 * Idempotently insert or update a post card inside /{category}/index.html.
 */
export function upsertHubCard(hubHtml, category, slug, cardHtml) {
  const escapedSlug = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existingRe = new RegExp(
    `[ \\t]*<!-- GALLOP_POST_START:${escapedSlug} -->[\\s\\S]*?<!-- GALLOP_POST_END:${escapedSlug} -->`,
    'm'
  );
  if (existingRe.test(hubHtml)) {
    return hubHtml.replace(existingRe, cardHtml);
  }

  const marker = `<!-- GALLOP_AUTO_POSTS:${category} -->`;
  if (hubHtml.includes(marker)) {
    return hubHtml.replace(marker, `${marker}\n${cardHtml}`);
  }

  throw new Error(`Hub index /${category}/index.html is missing marker ${marker}`);
}

/**
 * Idempotently insert or update a <url> entry in sitemap.xml.
 */
export function upsertSitemapUrl(sitemapXml, canonicalUrl, isoDate) {
  const escapedLoc = canonicalUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const entry = `  <url>
    <loc>${escapeHtml(canonicalUrl)}</loc>
    <lastmod>${escapeHtml(isoDate)}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>`;

  const existingRe = new RegExp(
    `[ \\t]*<url>\\s*<loc>${escapedLoc}<\\/loc>[\\s\\S]*?<\\/url>`,
    'm'
  );
  if (existingRe.test(sitemapXml)) {
    return sitemapXml.replace(existingRe, entry);
  }

  if (!sitemapXml.includes('</urlset>')) {
    throw new Error('sitemap.xml is missing closing </urlset> tag');
  }
  return sitemapXml.replace('</urlset>', `${entry}\n</urlset>`);
}

/**
 * Idempotently insert or update a bullet entry in llms.txt under the matching section.
 */
export function upsertLlmsEntry(llmsTxt, category, title, canonicalUrl, summary) {
  const cat = getCategoryConfig(category);
  if (!cat) {
    throw new Error(`Unsupported category for llms.txt: ${category}`);
  }

  const cleanTitle = String(title).replace(/[\r\n[\]]+/g, ' ').trim();
  const cleanSummary = String(summary).replace(/[\r\n]+/g, ' ').trim();
  const line = `- [${cleanTitle}](${canonicalUrl}): ${cleanSummary}`;

  const escapedUrl = canonicalUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existingRe = new RegExp(`^- \\[[^\\]]*\\]\\(${escapedUrl}\\):.*$`, 'm');
  if (existingRe.test(llmsTxt)) {
    return llmsTxt.replace(existingRe, line);
  }

  if (llmsTxt.includes(cat.llmsMarker)) {
    return llmsTxt.replace(cat.llmsMarker, `${cat.llmsMarker}\n${line}`);
  }

  if (llmsTxt.includes(cat.llmsSectionHeading)) {
    return llmsTxt.replace(cat.llmsSectionHeading, `${cat.llmsSectionHeading}\n\n${line}`);
  }

  return `${llmsTxt.trimEnd()}\n\n${cat.llmsSectionHeading}\n\n${line}\n`;
}
