/**
 * Category: technical
 * Technical AEO foundations — infrastructure that enables AI crawlability.
 *
 * Grok weights Technical Performance at 76/100.
 * All AI bots depend on correct robots.txt, sitemaps, canonical tags,
 * and non-JS-gated content to successfully index pages.
 */

import type { PageContext, AeoIssue } from '../types.js';

export function runTechnicalRules(ctx: PageContext): AeoIssue[] {
  const issues: AeoIssue[] = [];
  const $ = ctx.$;
  const headers = ctx.headers;

  // ── 1. Sitemap ───────────────────────────────────────────────────────────

  if (!ctx.hasSitemap) {
    issues.push({
      id: 'technical_no_sitemap',
      category: 'technical',
      severity: 'important',
      title: 'No sitemap.xml found at /sitemap.xml',
      description: 'A sitemap tells AI crawlers exactly which pages exist and should be indexed. Without one, bots must discover pages by following links, which means many pages are missed.',
      recommendation: 'Generate and publish a sitemap.xml. Reference it in robots.txt with "Sitemap: https://yourdomain.com/sitemap.xml".',
      score_impact: 5,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
  }

  // Check if sitemap is referenced in robots.txt
  if (ctx.hasSitemap && ctx.robotsTxt && !ctx.robotsTxt.toLowerCase().includes('sitemap:')) {
    issues.push({
      id: 'technical_sitemap_not_in_robots',
      category: 'technical',
      severity: 'recommended',
      title: 'Sitemap not referenced in robots.txt',
      description: 'While /sitemap.xml exists, it is not referenced in robots.txt. The Sitemap directive in robots.txt is how AI crawlers discover it reliably.',
      recommendation: 'Add "Sitemap: https://yourdomain.com/sitemap.xml" to the bottom of robots.txt.',
      score_impact: 2,
      platform_impact: ['chatgpt', 'perplexity', 'gemini'],
    });
  }

  // ── 2. Canonical tag ─────────────────────────────────────────────────────

  const canonical = $('link[rel="canonical"]').attr('href');
  if (!canonical) {
    issues.push({
      id: 'technical_no_canonical',
      category: 'technical',
      severity: 'important',
      title: 'No canonical tag found',
      description: 'Without a canonical tag, AI crawlers may index multiple URL variants (with/without trailing slash, query params) as duplicate content, splitting citation signals.',
      recommendation: 'Add <link rel="canonical" href="https://yourdomain.com/page"> to every page head.',
      score_impact: 4,
      platform_impact: ['chatgpt', 'perplexity', 'gemini'],
    });
  }

  // ── 3. Meta robots — noindex check ───────────────────────────────────────

  const metaRobots = $('meta[name="robots"]').attr('content') ?? '';
  if (metaRobots.toLowerCase().includes('noindex')) {
    issues.push({
      id: 'technical_noindex',
      category: 'technical',
      severity: 'critical',
      title: 'Page has noindex meta tag — AI crawlers will skip it',
      description: 'A noindex directive tells all crawlers (including AI bots) not to index this page. If this is your homepage or a key content page, it is invisible to AI search.',
      recommendation: 'Remove the noindex directive from this page unless intentional.',
      score_impact: 10,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini', 'grok'],
    });
  }

  // ── 4. Page title ─────────────────────────────────────────────────────────

  const title = $('title').text().trim();
  if (!title) {
    issues.push({
      id: 'technical_no_title',
      category: 'technical',
      severity: 'important',
      title: 'No <title> tag found',
      description: 'The page title is the primary signal for what a page is about. Missing title means AI cannot accurately categorize or cite this page.',
      recommendation: 'Add a descriptive <title> tag (50–60 characters, includes primary keyword).',
      score_impact: 4,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
  } else if (title.length > 70) {
    issues.push({
      id: 'technical_title_too_long',
      category: 'technical',
      severity: 'recommended',
      title: 'Page title is too long (over 70 characters)',
      description: 'Excessively long titles are truncated in AI results and less likely to match query intent precisely.',
      recommendation: 'Shorten title to 50–65 characters.',
      score_impact: 2,
      platform_impact: ['chatgpt', 'gemini'],
    });
  }

  // ── 5. Meta description ──────────────────────────────────────────────────

  const metaDesc = $('meta[name="description"]').attr('content') ?? '';
  if (!metaDesc) {
    issues.push({
      id: 'technical_no_meta_description',
      category: 'technical',
      severity: 'important',
      title: 'No meta description',
      description: 'AI models use meta descriptions as a quick-read summary of page content. Without one, AI must infer the page summary, increasing citation inaccuracy.',
      recommendation: 'Add a meta description (145–160 characters, includes primary keyword, ends with action).',
      score_impact: 3,
      platform_impact: ['chatgpt', 'perplexity', 'gemini'],
    });
  }

  // ── 6. Content behind JavaScript / SSR check ────────────────────────────

  const bodyContent = $('body').text().trim();
  const hasMinimalBody = bodyContent.length < 200;
  const hasNextData = ctx.html.includes('__NEXT_DATA__') || ctx.html.includes('__NUXT__');

  if (hasMinimalBody) {
    issues.push({
      id: 'technical_js_gated_content',
      category: 'technical',
      severity: 'critical',
      title: 'Page appears to require JavaScript to render content',
      description: 'Most AI crawlers do not execute JavaScript. If your key content is JS-rendered, it is invisible to ClaudeBot, PerplexityBot, OAI-SearchBot, and others. Only Googlebot can partially render JS.',
      recommendation: 'Implement Server-Side Rendering (SSR) or Static Site Generation (SSG) so content is in the initial HTML response.',
      score_impact: 9,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'grok'],
    });
  }

  // ── 7. HTTPS redirect ────────────────────────────────────────────────────

  const xForwardedProto = headers['x-forwarded-proto'] ?? '';
  if (ctx.url.startsWith('http://') || xForwardedProto === 'http') {
    issues.push({
      id: 'technical_http_not_https',
      category: 'technical',
      severity: 'critical',
      title: 'Page served over HTTP, not HTTPS',
      description: 'Non-HTTPS pages are treated as untrustworthy by all major AI platforms and receive no citation weight.',
      recommendation: 'Enable HTTPS via a valid SSL certificate. Redirect all HTTP traffic to HTTPS.',
      score_impact: 8,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini', 'grok'],
    });
  }

  // ── 8. X-Robots-Tag header ───────────────────────────────────────────────

  const xRobotsTag = (headers['x-robots-tag'] ?? '').toLowerCase();
  if (xRobotsTag.includes('noindex')) {
    issues.push({
      id: 'technical_x_robots_noindex',
      category: 'technical',
      severity: 'critical',
      title: 'X-Robots-Tag header includes noindex',
      description: 'The X-Robots-Tag: noindex HTTP header prevents all crawlers from indexing this page — including AI citation bots.',
      recommendation: 'Remove the noindex directive from the X-Robots-Tag response header.',
      score_impact: 10,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini', 'grok'],
    });
  }

  return issues;
}
