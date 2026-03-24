/**
 * Category: entity
 * Brand / entity prominence — how well-established is this entity in AI training data?
 *
 * Co-occurrence research: brand mentions now correlate 3x more strongly
 * with AI visibility than backlinks.
 *
 * Key signals: sameAs completeness, Knowledge Panel readiness,
 * social profile linking, brand + category co-occurrence, Wikipedia signals.
 */

import type { PageContext, AeoIssue } from '../types.js';

// Known authoritative profile domains — AI training data covers these heavily
const AUTHORITY_DOMAINS = [
  'linkedin.com', 'twitter.com', 'x.com', 'github.com',
  'producthunt.com', 'crunchbase.com', 'en.wikipedia.org',
  'wikidata.org', 'npmjs.com', 'g2.com', 'capterra.com',
  'trustpilot.com', 'ycombinator.com', 'techcrunch.com',
];

// ─── Rules ────────────────────────────────────────────────────────────────────

export function runEntityRules(ctx: PageContext): AeoIssue[] {
  const issues: AeoIssue[] = [];
  const $ = ctx.$;

  // Collect all external links
  const externalLinks: string[] = [];
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    if (href.startsWith('http') && !href.includes(ctx.origin)) {
      externalLinks.push(href);
    }
  });

  const authorityLinks = externalLinks.filter(href =>
    AUTHORITY_DOMAINS.some(d => href.includes(d)),
  );

  // ── 1. Social / authority profile links ─────────────────────────────────

  const hasLinkedIn = authorityLinks.some(h => h.includes('linkedin.com'));
  const hasTwitter = authorityLinks.some(h => h.includes('twitter.com') || h.includes('x.com'));
  const hasGitHub = authorityLinks.some(h => h.includes('github.com'));

  const missingProfiles: string[] = [];
  if (!hasLinkedIn) missingProfiles.push('LinkedIn');
  if (!hasTwitter) missingProfiles.push('Twitter/X');

  if (missingProfiles.length > 0) {
    issues.push({
      id: 'entity_missing_social_profiles',
      category: 'entity',
      severity: 'important',
      title: `No ${missingProfiles.join(' or ')} profile linked`,
      description: `Social profile links on your site reinforce entity prominence — AI models cross-reference these pages when building entity understanding. Missing: ${missingProfiles.join(', ')}.`,
      recommendation: `Add visible links to your ${missingProfiles.join(' and ')} profile(s) in your footer or About page.`,
      score_impact: 4,
      platform_impact: ['chatgpt', 'gemini', 'claude'],
    });
  }

  // ── 2. Authority profile breadth ────────────────────────────────────────

  const uniqueAuthorityDomains = new Set(
    authorityLinks.map(href => AUTHORITY_DOMAINS.find(d => href.includes(d))).filter(Boolean),
  );

  if (uniqueAuthorityDomains.size < 3) {
    issues.push({
      id: 'entity_low_authority_link_breadth',
      category: 'entity',
      severity: 'important',
      title: `Only ${uniqueAuthorityDomains.size} authoritative profile(s) linked — aim for 4+`,
      description: 'Entity prominence improves with cross-referencing across multiple authoritative domains. AI training data recognises brands that appear consistently across LinkedIn, GitHub, Crunchbase, ProductHunt, etc.',
      recommendation: 'Link to: LinkedIn company page, Twitter/X, GitHub org, ProductHunt listing, Crunchbase, G2 or Capterra (if SaaS).',
      score_impact: 4,
      platform_impact: ['chatgpt', 'claude', 'gemini'],
    });
  }

  // ── 3. Knowledge Graph readiness (sameAs in schema) ─────────────────────

  const sameAsValues: string[] = [];
  for (const obj of ctx.jsonLd) {
    const sa = obj['sameAs'];
    if (Array.isArray(sa)) {
      sameAsValues.push(...sa.filter((v): v is string => typeof v === 'string'));
    } else if (typeof sa === 'string') {
      sameAsValues.push(sa);
    }
  }

  const sameAsHasWikipedia = sameAsValues.some(v => v.includes('wikipedia.org'));
  const sameAsHasWikidata = sameAsValues.some(v => v.includes('wikidata.org'));
  const sameAsHasLinkedIn = sameAsValues.some(v => v.includes('linkedin.com'));

  if (!sameAsHasLinkedIn && sameAsValues.length < 3) {
    issues.push({
      id: 'entity_weak_knowledge_graph_signal',
      category: 'entity',
      severity: 'critical',
      title: 'Organization schema has insufficient sameAs entries for Knowledge Graph',
      description: 'AI models build entity graphs by matching sameAs URLs across training data. Fewer than 3 sameAs entries means your entity is weakly defined — AI will conflate you with similar businesses or generate hallucinated facts.',
      recommendation: 'Add sameAs entries for: LinkedIn company, Twitter/X, GitHub, Wikipedia (if exists), Crunchbase, ProductHunt.',
      score_impact: 7,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
  }

  if (!sameAsHasWikipedia) {
    issues.push({
      id: 'entity_no_wikipedia_same_as',
      category: 'entity',
      severity: 'recommended',
      title: 'No Wikipedia entry linked in sameAs',
      description: 'Wikipedia is the highest-trust sameAs source for AI entity recognition. If a Wikipedia article exists for your company, not linking it leaves significant entity signal on the table.',
      recommendation: 'If a Wikipedia article exists for your company/product, add it to sameAs. If not, focus on building one long-term.',
      score_impact: 3,
      platform_impact: ['chatgpt', 'claude', 'gemini'],
    });
  }

  // ── 4. Co-occurrence signal ──────────────────────────────────────────────

  // Check that the brand name and core category appear together on the page
  // We infer the brand from the og:site_name or title
  const ogSiteName = $('meta[property="og:site_name"]').attr('content') ?? '';
  const titleText = $('title').text() ?? '';
  const brandCandidate = ogSiteName || (titleText.split(/[-|]/)[0]?.trim() ?? '');

  const bodyText = $('body').text().toLowerCase();
  const brandLower = brandCandidate.toLowerCase();

  if (brandLower.length > 2) {
    const brandMentionCount = (bodyText.match(new RegExp(brandLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? []).length;
    if (brandMentionCount < 3) {
      issues.push({
        id: 'entity_low_brand_cooccurrence',
        category: 'entity',
        severity: 'recommended',
        title: `Brand name "${brandCandidate}" appears fewer than 3 times on the page`,
        description: 'Co-occurrence (brand appearing alongside relevant category terms) now correlates 3x more strongly with AI visibility than backlinks. Consistent brand mentions on your own pages strengthen entity recognition.',
        recommendation: `Ensure your brand name appears naturally 5–10 times on the homepage alongside your core category terms.`,
        score_impact: 3,
        platform_impact: ['chatgpt', 'claude', 'perplexity'],
      });
    }
  }

  // ── 5. Open Graph tags for brand consistency ─────────────────────────────

  const ogTitle = $('meta[property="og:title"]').attr('content');
  const ogDescription = $('meta[property="og:description"]').attr('content');
  const ogImage = $('meta[property="og:image"]').attr('content');

  if (!ogTitle || !ogDescription || !ogImage) {
    const missing = [
      !ogTitle ? 'og:title' : null,
      !ogDescription ? 'og:description' : null,
      !ogImage ? 'og:image' : null,
    ].filter(Boolean).join(', ');

    issues.push({
      id: 'entity_incomplete_og_tags',
      category: 'entity',
      severity: 'recommended',
      title: `Incomplete Open Graph tags: missing ${missing}`,
      description: 'Open Graph tags define how your brand appears when shared and scraped. AI training data includes social previews — complete OG tags improve brand description consistency.',
      recommendation: `Add the missing OG meta tags: ${missing}.`,
      score_impact: 2,
      platform_impact: ['chatgpt', 'gemini'],
    });
  }

  // ── 6. ProductHunt / YC / prominent launch signals ───────────────────────

  const hasProductHunt = authorityLinks.some(h => h.includes('producthunt.com'));
  const hasYC = authorityLinks.some(h => h.includes('ycombinator.com'));

  if (!hasProductHunt && !hasYC) {
    issues.push({
      id: 'entity_no_launch_authority_signal',
      category: 'entity',
      severity: 'recommended',
      title: 'No ProductHunt or YC Hacker News launch signal',
      description: 'ProductHunt listings and YC company pages are heavily indexed in AI training data. A featured launch creates a strong entity signal that AI associates with your brand.',
      recommendation: 'Launch on ProductHunt. Add the ProductHunt embed or link to your homepage. If YC-backed, link ycombinator.com profile.',
      score_impact: 2,
      platform_impact: ['chatgpt', 'claude'],
    });
  }

  return issues;
}
