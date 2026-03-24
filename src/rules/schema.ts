/**
 * Category: schema
 * Checks structured data (JSON-LD) for AI entity recognition.
 *
 * AI models use schema markup to:
 *  - Identify the entity type (organization, product, person)
 *  - Extract verifiable facts (founded, employees, pricing)
 *  - Build knowledge graph associations via sameAs
 *  - Parse FAQs for direct-answer extraction
 */

import type { PageContext, AeoIssue } from '../types.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getSchemaTypes(jsonLd: Record<string, unknown>[]): string[] {
  return jsonLd.flatMap(obj => {
    const type = obj['@type'];
    if (Array.isArray(type)) return type.map(String);
    if (typeof type === 'string') return [type];
    return [];
  });
}

function getSchema(jsonLd: Record<string, unknown>[], type: string): Record<string, unknown> | null {
  return (jsonLd.find(obj => {
    const t = obj['@type'];
    if (Array.isArray(t)) return t.includes(type);
    return t === type;
  }) ?? null) as Record<string, unknown> | null;
}

function hasProperty(schema: Record<string, unknown>, prop: string): boolean {
  const val = schema[prop];
  if (val === null || val === undefined) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (Array.isArray(val)) return val.length > 0;
  return true;
}

// ─── Rules ────────────────────────────────────────────────────────────────────

export function runSchemaRules(ctx: PageContext): AeoIssue[] {
  const issues: AeoIssue[] = [];
  const types = getSchemaTypes(ctx.jsonLd);

  // ── 1. Organization / SoftwareApplication schema ─────────────────────────

  const orgSchema = getSchema(ctx.jsonLd, 'Organization') ??
    getSchema(ctx.jsonLd, 'SoftwareApplication') ??
    getSchema(ctx.jsonLd, 'Product');

  if (!orgSchema) {
    issues.push({
      id: 'schema_no_org',
      category: 'schema',
      severity: 'critical',
      title: 'No Organization or SoftwareApplication schema found',
      description: 'AI models rely on Organization/SoftwareApplication JSON-LD to identify your entity. Without it, AI cannot reliably extract your business name, description, or category.',
      recommendation: 'Add an Organization or SoftwareApplication schema to your homepage <head>.',
      score_impact: 8,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini', 'grok'],
    });
  } else {
    // 2. sameAs array — critical for knowledge graph linking
    const sameAs = orgSchema['sameAs'];
    if (!sameAs || (Array.isArray(sameAs) && sameAs.length === 0)) {
      issues.push({
        id: 'schema_no_same_as',
        category: 'schema',
        severity: 'critical',
        title: 'Organization schema missing sameAs property',
        description: 'The sameAs property links your entity to its Wikipedia page, Wikidata entry, LinkedIn, Twitter/X, GitHub, and other authoritative profiles. AI models use sameAs to cross-reference your entity across their training data.',
        recommendation: 'Add sameAs: ["https://en.wikipedia.org/wiki/...", "https://www.linkedin.com/company/...", "https://twitter.com/...", "https://github.com/..."]',
        score_impact: 7,
        platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
      });
    } else if (Array.isArray(sameAs) && sameAs.length < 3) {
      issues.push({
        id: 'schema_sparse_same_as',
        category: 'schema',
        severity: 'important',
        title: `sameAs has only ${sameAs.length} profile link(s) — add more`,
        description: 'More sameAs entries = stronger entity signal. AI models cross-reference across training data — the more authoritative profiles you link, the higher your entity prominence.',
        recommendation: 'Add at minimum: Wikipedia (if exists), LinkedIn, Twitter/X, GitHub/npm (if SaaS), Crunchbase, Product Hunt.',
        score_impact: 4,
        platform_impact: ['chatgpt', 'claude', 'gemini'],
      });
    }

    // 3. description
    if (!hasProperty(orgSchema, 'description')) {
      issues.push({
        id: 'schema_no_description',
        category: 'schema',
        severity: 'important',
        title: 'Organization schema missing description property',
        description: 'AI models extract your schema description to summarize your business in answers. Without it, they generate their own (often inaccurate) description.',
        recommendation: 'Add description: "One-sentence summary of what your product does and who it\'s for."',
        score_impact: 4,
        platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
      });
    }

    // 4. url
    if (!hasProperty(orgSchema, 'url')) {
      issues.push({
        id: 'schema_no_url',
        category: 'schema',
        severity: 'recommended',
        title: 'Organization schema missing url property',
        description: 'The url property explicitly tells AI the canonical home of your entity.',
        recommendation: 'Add url: "https://yourdomain.com"',
        score_impact: 2,
        platform_impact: ['chatgpt', 'claude'],
      });
    }
  }

  // ── 5. FAQPage schema ────────────────────────────────────────────────────

  const faqSchema = getSchema(ctx.jsonLd, 'FAQPage');
  if (!faqSchema) {
    issues.push({
      id: 'schema_no_faq',
      category: 'schema',
      severity: 'important',
      title: 'No FAQPage schema found',
      description: 'FAQPage JSON-LD is among the highest-impact schemas for AI visibility. AI models directly extract FAQ entries to answer user questions — a well-structured FAQPage means your content gets cited verbatim.',
      recommendation: 'Add FAQPage schema with at least 5 Q&A pairs covering your most-asked questions.',
      score_impact: 6,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
  } else {
    // Check that it has mainEntity with acceptedAnswer
    const mainEntity = faqSchema['mainEntity'];
    if (!Array.isArray(mainEntity) || mainEntity.length < 3) {
      issues.push({
        id: 'schema_faq_too_few_entries',
        category: 'schema',
        severity: 'recommended',
        title: 'FAQPage schema has fewer than 3 Q&A entries',
        description: 'More FAQ entries = more opportunities for AI to cite your content. Aim for 5–10 entries covering your core product questions.',
        recommendation: 'Expand FAQPage mainEntity to include 5–10 Question items with acceptedAnswer.',
        score_impact: 3,
        platform_impact: ['chatgpt', 'perplexity', 'claude'],
      });
    }
  }

  // ── 6. Article / BlogPosting schema ─────────────────────────────────────

  const isArticlePage = ctx.url.includes('/blog') || ctx.url.includes('/post') ||
    ctx.url.includes('/article') || ctx.url.includes('/guide');
  const articleSchema = getSchema(ctx.jsonLd, 'Article') ??
    getSchema(ctx.jsonLd, 'BlogPosting') ??
    getSchema(ctx.jsonLd, 'TechArticle');

  if (isArticlePage && !articleSchema) {
    issues.push({
      id: 'schema_article_page_no_schema',
      category: 'schema',
      severity: 'important',
      title: 'Article/blog page missing Article schema',
      description: 'This looks like a content page but has no Article or BlogPosting JSON-LD. Perplexity and Google AI Overviews heavily weight Article schema for citing content.',
      recommendation: 'Add Article/BlogPosting schema with author, datePublished, dateModified, and headline.',
      score_impact: 5,
      platform_impact: ['perplexity', 'gemini', 'chatgpt'],
    });
  }

  if (articleSchema) {
    // Check author — E-E-A-T signal
    if (!hasProperty(articleSchema, 'author')) {
      issues.push({
        id: 'schema_article_no_author',
        category: 'schema',
        severity: 'important',
        title: 'Article schema missing author property',
        description: 'AI models use author attribution as an E-E-A-T signal. Articles without authors are treated as less authoritative sources.',
        recommendation: 'Add author: { "@type": "Person", "name": "Author Name", "url": "author-bio-url" }',
        score_impact: 4,
        platform_impact: ['chatgpt', 'claude', 'perplexity'],
      });
    }

    // Check dateModified — freshness signal for Perplexity
    if (!hasProperty(articleSchema, 'dateModified')) {
      issues.push({
        id: 'schema_article_no_date_modified',
        category: 'schema',
        severity: 'recommended',
        title: 'Article schema missing dateModified',
        description: 'Perplexity weights content freshness at 87/100 — dateModified tells it your content is up to date. Without it, older content may be deprioritised.',
        recommendation: 'Add dateModified: "2025-03-24" (ISO 8601). Update it whenever content is revised.',
        score_impact: 3,
        platform_impact: ['perplexity'],
      });
    }
  }

  // ── 7. WebSite + SearchAction ────────────────────────────────────────────

  const websiteSchema = getSchema(ctx.jsonLd, 'WebSite');
  if (!websiteSchema) {
    issues.push({
      id: 'schema_no_website',
      category: 'schema',
      severity: 'recommended',
      title: 'No WebSite schema found',
      description: 'WebSite schema with a SearchAction potentialAction allows AI assistants to understand your site\'s search capability and navigate it like a user would.',
      recommendation: 'Add WebSite schema with name, url, and optionally a SearchAction potentialAction.',
      score_impact: 2,
      platform_impact: ['gemini', 'chatgpt'],
    });
  }

  // ── 8. BreadcrumbList ────────────────────────────────────────────────────

  const hasBreadcrumb = types.includes('BreadcrumbList');
  if (!hasBreadcrumb) {
    issues.push({
      id: 'schema_no_breadcrumb',
      category: 'schema',
      severity: 'recommended',
      title: 'No BreadcrumbList schema found',
      description: 'BreadcrumbList helps AI understand your site hierarchy and where each page sits within it. This aids in accurate contextual citations.',
      recommendation: 'Add BreadcrumbList schema to inner pages showing the path from homepage.',
      score_impact: 2,
      platform_impact: ['gemini', 'chatgpt'],
    });
  }

  // ── 9. No JSON-LD at all ──────────────────────────────────────────────────

  if (ctx.jsonLd.length === 0) {
    issues.push({
      id: 'schema_no_json_ld',
      category: 'schema',
      severity: 'critical',
      title: 'No JSON-LD structured data found on page',
      description: 'This page has no structured data whatsoever. Structured data is the primary mechanism by which AI models understand your entity and extract citable facts.',
      recommendation: 'Add at minimum Organization + WebSite + FAQPage JSON-LD to the homepage.',
      score_impact: 9,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini', 'grok'],
    });
  }

  return issues;
}
