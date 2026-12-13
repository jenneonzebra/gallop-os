/**
 * POST /api/publish-blog
 *
 * Secure 1-click SEO/AEO blog publishing endpoint for the Gallop OS™ web app.
 * Authenticates via `Authorization: Bearer ${GALLOP_PUBLISH_SECRET}`, renders a
 * dark-mode static HTML page matching the Gallop OS™ design system (including
 * 50-word AEO Answer Box, Article JSON-LD, BreadcrumbList JSON-LD, and 1:1
 * character-synced FAQPage JSON-LD), updates /{category}/index.html, sitemap.xml,
 * and llms.txt in one atomic Git commit so hosting auto-deploys cleanly.
 */

import crypto from 'node:crypto';
import { metric } from '@vercel/functions';
import {
  getCategoryConfig,
  renderBlogArticlePage,
  upsertHubCard,
  upsertLlmsEntry,
  upsertSitemapUrl,
} from './_lib/blog-renderer.mjs';
import { commitFilesAtomically, fetchRepoFile } from './_lib/github-commit.mjs';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_PAYLOAD_BYTES = 512 * 1024; // 512 KB generous limit for HTML/Markdown posts

function buildCorsHeaders() {
  const origin = process.env.GALLOP_CORS_ORIGIN || 'https://app.gallop-os.com';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Cache-Control': 'no-store',
  };
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...buildCorsHeaders(),
    },
  });
}

function verifyBearerToken(authHeader, expectedSecret) {
  if (!authHeader || !expectedSecret) return false;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) return false;
  const provided = Buffer.from(match[1], 'utf8');
  const expected = Buffer.from(expectedSecret, 'utf8');
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(provided, expected);
}

function validatePayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { error: 'Request body must be a JSON object.' };
  }

  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const slug = typeof raw.slug === 'string' ? raw.slug.trim().toLowerCase() : '';
  const category = typeof raw.category === 'string' ? raw.category.trim().toLowerCase() : '';
  const metaDescription = typeof raw.metaDescription === 'string' ? raw.metaDescription.trim() : '';
  const answerBox = typeof raw.answerBox === 'string' ? raw.answerBox.trim() : '';
  const bodyMarkdownOrHtml =
    typeof raw.bodyMarkdownOrHtml === 'string' ? raw.bodyMarkdownOrHtml.trim() : '';
  const publishedAt =
    typeof raw.publishedAt === 'string' && raw.publishedAt.trim()
      ? raw.publishedAt.trim()
      : new Date().toISOString();
  const subtitle = typeof raw.subtitle === 'string' ? raw.subtitle.trim() : '';
  const eyebrow = typeof raw.eyebrow === 'string' ? raw.eyebrow.trim() : '';
  const readingTime = typeof raw.readingTime === 'string' ? raw.readingTime.trim() : '';
  const dryRun = Boolean(raw.dryRun);

  if (!title || title.length > 160) {
    return { error: '`title` is required and must be 160 characters or fewer.' };
  }
  if (!slug || slug.length > 90 || !SLUG_RE.test(slug)) {
    return {
      error: '`slug` is required and must be lowercase kebab-case (a-z, 0-9, hyphens only, max 90 chars).',
    };
  }
  if (!getCategoryConfig(category)) {
    return { error: '`category` must be either "playbooks" or "teardowns".' };
  }
  if (!metaDescription || metaDescription.length < 40 || metaDescription.length > 180) {
    return {
      error: '`metaDescription` is required (target 140–155 characters; accepted 40–180 characters).',
    };
  }
  if (!answerBox || answerBox.length < 40 || answerBox.length > 650) {
    return { error: '`answerBox` is required (target a crisp ~50-word AEO Answer Box summary).' };
  }
  if (!bodyMarkdownOrHtml || bodyMarkdownOrHtml.length < 80) {
    return { error: '`bodyMarkdownOrHtml` is required and must contain the article body.' };
  }

  if (!Array.isArray(raw.faqs) || raw.faqs.length < 1 || raw.faqs.length > 10) {
    return { error: '`faqs` must be an array of 1 to 10 `{ question, answer }` objects.' };
  }

  const faqs = [];
  for (let i = 0; i < raw.faqs.length; i += 1) {
    const item = raw.faqs[i];
    const question = item && typeof item.question === 'string' ? item.question.trim() : '';
    const answer = item && typeof item.answer === 'string' ? item.answer.trim() : '';
    if (!question || !answer) {
      return { error: `FAQ item at index ${i} must include non-empty \`question\` and \`answer\` strings.` };
    }
    faqs.push({ question, answer });
  }

  return {
    data: {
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
      dryRun,
    },
  };
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: buildCorsHeaders() });
}

export async function POST(request) {
  const startedAt = performance.now();
  let outcome = 'error';
  let categoryTag = 'unknown';

  try {
    const publishSecret = process.env.GALLOP_PUBLISH_SECRET;
    if (!publishSecret) {
      outcome = 'config_error';
      console.error('[publish-blog] Missing GALLOP_PUBLISH_SECRET environment variable');
      return jsonResponse(
        { ok: false, error: 'Publishing endpoint is not configured (missing GALLOP_PUBLISH_SECRET).' },
        500
      );
    }

    const authHeader = request.headers.get('authorization');
    if (!verifyBearerToken(authHeader, publishSecret)) {
      outcome = 'unauthorized';
      return jsonResponse({ ok: false, error: 'Unauthorized: invalid or missing Bearer token.' }, 401);
    }

    const rawText = await request.text();
    if (Buffer.byteLength(rawText, 'utf8') > MAX_PAYLOAD_BYTES) {
      outcome = 'invalid_payload';
      return jsonResponse({ ok: false, error: 'Payload exceeds 512 KB limit.' }, 413);
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (_) {
      outcome = 'invalid_payload';
      return jsonResponse({ ok: false, error: 'Invalid JSON request body.' }, 400);
    }

    const validation = validatePayload(parsed);
    if (validation.error) {
      outcome = 'invalid_payload';
      return jsonResponse({ ok: false, error: validation.error }, 400);
    }

    const payload = validation.data;
    categoryTag = payload.category;

    const siteOrigin = (process.env.GALLOP_SITE_URL || 'https://gallop-os.com').replace(/\/+$/, '');
    const rendered = renderBlogArticlePage({
      siteOrigin,
      ...payload,
    });

    const articlePath = `${payload.category}/${payload.slug}/index.html`;
    const hubPath = `${payload.category}/index.html`;

    if (payload.dryRun) {
      outcome = 'dry_run';
      console.info('[publish-blog] Dry-run rendered article', {
        slug: payload.slug,
        category: payload.category,
        url: rendered.canonicalUrl,
      });
      return jsonResponse(
        {
          ok: true,
          dryRun: true,
          url: rendered.canonicalUrl,
          filesPlanned: [articlePath, hubPath, 'sitemap.xml', 'llms.txt'],
          htmlBytes: Buffer.byteLength(rendered.html, 'utf8'),
        },
        200
      );
    }

    const githubToken = process.env.GITHUB_TOKEN;
    const githubRepo = process.env.GITHUB_REPO;
    const githubBranch = process.env.GITHUB_BRANCH || 'main';

    if (!githubToken || !githubRepo || !githubRepo.includes('/')) {
      outcome = 'config_error';
      console.error('[publish-blog] Missing GITHUB_TOKEN or GITHUB_REPO environment variable');
      return jsonResponse(
        {
          ok: false,
          error:
            'Git publishing credentials not configured. Set GITHUB_TOKEN and GITHUB_REPO (owner/repo) in environment variables.',
        },
        503
      );
    }

    const [owner, repo] = githubRepo.split('/', 2);

    const [currentHubHtml, currentSitemapXml, currentLlmsTxt] = await Promise.all([
      fetchRepoFile({ owner, repo, branch: githubBranch, filePath: hubPath, token: githubToken }),
      fetchRepoFile({ owner, repo, branch: githubBranch, filePath: 'sitemap.xml', token: githubToken }),
      fetchRepoFile({ owner, repo, branch: githubBranch, filePath: 'llms.txt', token: githubToken }),
    ]);

    const updatedHubHtml = upsertHubCard(currentHubHtml, payload.category, payload.slug, rendered.cardHtml);
    const updatedSitemapXml = upsertSitemapUrl(currentSitemapXml, rendered.canonicalUrl, rendered.isoDate);
    const updatedLlmsTxt = upsertLlmsEntry(
      currentLlmsTxt,
      payload.category,
      payload.title,
      rendered.canonicalUrl,
      payload.metaDescription
    );

    const commit = await commitFilesAtomically({
      owner,
      repo,
      branch: githubBranch,
      message: `publish(${payload.category}): ${payload.title}`,
      token: githubToken,
      files: [
        { path: articlePath, content: rendered.html },
        { path: hubPath, content: updatedHubHtml },
        { path: 'sitemap.xml', content: updatedSitemapXml },
        { path: 'llms.txt', content: updatedLlmsTxt },
      ],
    });

    outcome = 'success';
    console.info('[publish-blog] Published live article commit', {
      slug: payload.slug,
      category: payload.category,
      url: rendered.canonicalUrl,
      commitSha: commit.commitSha,
    });

    return jsonResponse(
      {
        ok: true,
        url: rendered.canonicalUrl,
        commitSha: commit.commitSha,
        commitUrl: commit.commitUrl,
        filesUpdated: [articlePath, hubPath, 'sitemap.xml', 'llms.txt'],
      },
      200
    );
  } catch (error) {
    outcome = 'error';
    console.error('[publish-blog] Publish failed', {
      message: error instanceof Error ? error.message : String(error),
      category: categoryTag,
    });
    return jsonResponse(
      {
        ok: false,
        error: 'Failed to publish blog post. Check function logs for details.',
      },
      500
    );
  } finally {
    const durationMs = performance.now() - startedAt;
    metric('blog_publish.requests', 1, { outcome, category: categoryTag });
    metric('blog_publish.duration_ms', durationMs, { outcome, category: categoryTag });
  }
}
