/**
 * Category: llmstxt
 * Validates the /llms.txt file against the llmstxt.org specification.
 * Also validates /llms-full.txt if present.
 *
 * Spec: https://llmstxt.org
 * Required: H1 heading only.
 * Optional but strongly recommended: blockquote summary, H2 sections with file lists.
 */

import type { PageContext, AeoIssue } from '../types.js';

// ─── Rules ────────────────────────────────────────────────────────────────────

export function runLlmsTxtRules(ctx: PageContext): AeoIssue[] {
  const issues: AeoIssue[] = [];

  if (!ctx.llmsTxt) {
    issues.push({
      id: 'llmstxt_missing',
      category: 'llmstxt',
      severity: 'important',
      title: 'llms.txt file not found',
      description: 'No /llms.txt file exists. This file tells AI crawlers how to efficiently understand your site structure — without it, AI must guess what pages are important.',
      recommendation: 'Create /llms.txt following the llmstxt.org spec. The audit will generate a starter file for you.',
      score_impact: 7,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
    return issues;
  }

  const content = ctx.llmsTxt;
  const lines = content.split('\n').map(l => l.trim());

  // 1. Must have H1 heading
  const hasH1 = lines.some(l => /^#\s+\S/.test(l) && !/^##/.test(l));
  if (!hasH1) {
    issues.push({
      id: 'llmstxt_no_h1',
      category: 'llmstxt',
      severity: 'critical',
      title: 'llms.txt missing H1 heading (required by spec)',
      description: 'The llmstxt.org specification requires an H1 heading with the project/site name. Without it the file is non-compliant.',
      recommendation: 'Add "# Your Site Name" as the first line of llms.txt.',
      score_impact: 5,
      platform_impact: ['chatgpt', 'perplexity', 'claude'],
    });
  }

  // 2. Should have a blockquote summary
  const hasBlockquote = lines.some(l => l.startsWith('>'));
  if (!hasBlockquote) {
    issues.push({
      id: 'llmstxt_no_summary',
      category: 'llmstxt',
      severity: 'important',
      title: 'llms.txt missing blockquote summary',
      description: 'The spec recommends a blockquote ("> ...") after the H1 with a brief site/product summary. AI models use this to understand context before crawling links.',
      recommendation: 'Add "> Your product in one sentence" after the H1.',
      score_impact: 4,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
  }

  // 3. Should have H2 sections with file lists
  const hasH2 = lines.some(l => /^##\s+\S/.test(l));
  if (!hasH2) {
    issues.push({
      id: 'llmstxt_no_sections',
      category: 'llmstxt',
      severity: 'important',
      title: 'llms.txt has no H2 sections',
      description: 'llms.txt should have H2-delimited sections (e.g., "## Docs", "## Pricing", "## Blog") with markdown link lists pointing to key pages.',
      recommendation: 'Add H2 sections grouping your most important URLs. Use "- [Page title](url): description" format.',
      score_impact: 4,
      platform_impact: ['chatgpt', 'perplexity', 'claude'],
    });
  }

  // 4. Should have markdown links
  const linkPattern = /\[.+?\]\(https?:\/\//;
  const hasLinks = lines.some(l => linkPattern.test(l));
  if (!hasLinks) {
    issues.push({
      id: 'llmstxt_no_links',
      category: 'llmstxt',
      severity: 'critical',
      title: 'llms.txt contains no page links',
      description: 'The purpose of llms.txt is to list key pages as markdown links. Without links, AI cannot navigate your site structure from this file.',
      recommendation: 'Add markdown links: "- [Page Name](https://yourdomain.com/page): Brief description"',
      score_impact: 6,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
  }

  // 5. Check that links include descriptions (colon after the link)
  const linkLines = lines.filter(l => linkPattern.test(l));
  const linksWithDescription = linkLines.filter(l => /\]\([^)]+\):/.test(l));
  if (linkLines.length > 0 && linksWithDescription.length < linkLines.length * 0.5) {
    issues.push({
      id: 'llmstxt_links_missing_descriptions',
      category: 'llmstxt',
      severity: 'recommended',
      title: 'Most llms.txt links lack descriptions',
      description: 'The spec allows "- [title](url): description" with a colon and description after the URL. Descriptions help AI understand what each page contains without fetching it.',
      recommendation: 'Add ": brief description" after each link URL.',
      score_impact: 2,
      platform_impact: ['chatgpt', 'claude', 'perplexity'],
    });
  }

  // 6. File should not be empty or trivially short
  if (content.trim().length < 100) {
    issues.push({
      id: 'llmstxt_too_short',
      category: 'llmstxt',
      severity: 'important',
      title: 'llms.txt exists but is nearly empty',
      description: 'The llms.txt file is present but very short — likely a placeholder with no useful structure for AI crawlers.',
      recommendation: 'Expand llms.txt with your site\'s key sections and pages.',
      score_impact: 5,
      platform_impact: ['chatgpt', 'perplexity', 'claude'],
    });
  }

  // 7. Recommend llms-full.txt companion file
  // (We don't fetch it separately — just check if it's referenced or linked)
  const hasFullReference = content.toLowerCase().includes('llms-full.txt') ||
    content.toLowerCase().includes('llms-ctx');
  if (!hasFullReference && hasH2 && hasLinks) {
    issues.push({
      id: 'llmstxt_no_full_variant',
      category: 'llmstxt',
      severity: 'recommended',
      title: 'Consider adding a /llms-full.txt companion file',
      description: 'The spec supports a /llms-full.txt with expanded page content (full markdown) for AI agents that want richer context without crawling every page.',
      recommendation: 'Create /llms-full.txt with the full text of your most important pages in markdown.',
      score_impact: 2,
      platform_impact: ['claude', 'chatgpt'],
    });
  }

  // 8. Check that the H1 title is not generic/placeholder
  const h1Line = lines.find(l => /^#\s+\S/.test(l) && !/^##/.test(l));
  const h1Text = h1Line?.replace(/^#\s+/, '').trim() ?? '';
  const genericTitles = ['my site', 'website', 'home', 'untitled', 'example', 'test'];
  if (h1Text && genericTitles.some(g => h1Text.toLowerCase().includes(g))) {
    issues.push({
      id: 'llmstxt_generic_title',
      category: 'llmstxt',
      severity: 'recommended',
      title: 'llms.txt H1 title appears generic',
      description: `The H1 title "${h1Text}" is too generic. AI models use this to identify your site — use your actual product/brand name.`,
      recommendation: 'Replace the H1 with your specific product or company name.',
      score_impact: 1,
      platform_impact: ['chatgpt', 'claude'],
    });
  }

  return issues;
}
