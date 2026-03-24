/**
 * Category: eeat
 * E-E-A-T: Experience, Expertise, Authoritativeness, Trustworthiness.
 *
 * AI models weight Trust (95/100 for Claude) and Relevance (95/100) above
 * all other factors. E-E-A-T signals are the primary trust indicators.
 */

import type { PageContext, AeoIssue } from '../types.js';

export function runEeatRules(ctx: PageContext): AeoIssue[] {
  const issues: AeoIssue[] = [];
  const $ = ctx.$;
  const html = ctx.html.toLowerCase();
  const bodyText = $('body').text().toLowerCase();

  // ── 1. About page ────────────────────────────────────────────────────────

  const aboutLinks: string[] = [];
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    if (/\/about|\/team|\/company|\/who-we-are/i.test(href)) {
      aboutLinks.push(href);
    }
  });

  if (aboutLinks.length === 0) {
    issues.push({
      id: 'eeat_no_about_page',
      category: 'eeat',
      severity: 'important',
      title: 'No About/Team page linked from this page',
      description: 'AI models use About and Team pages to assess the humans and organization behind the content. Missing About page is a trust red flag.',
      recommendation: 'Create an /about page and link it from your navigation and footer.',
      score_impact: 5,
      platform_impact: ['chatgpt', 'claude', 'perplexity'],
    });
  }

  // ── 2. Author attribution ────────────────────────────────────────────────

  const hasAuthor = html.includes('author') ||
    $('[rel="author"], [itemprop="author"], .author, .byline').length > 0;

  if (!hasAuthor && isContentPage(ctx.url)) {
    issues.push({
      id: 'eeat_no_author',
      category: 'eeat',
      severity: 'important',
      title: 'No author attribution on content page',
      description: 'Anonymous content is treated as lower-authority by AI models. Author attribution is a core Experience and Expertise signal.',
      recommendation: 'Add a visible byline ("By [Author Name]") and link to the author\'s bio page.',
      score_impact: 5,
      platform_impact: ['chatgpt', 'claude', 'perplexity', 'gemini'],
    });
  }

  // ── 3. Contact page ──────────────────────────────────────────────────────

  const contactLinks: string[] = [];
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    if (/\/contact|\/support|\/help|mailto:/i.test(href)) {
      contactLinks.push(href);
    }
  });

  if (contactLinks.length === 0) {
    issues.push({
      id: 'eeat_no_contact',
      category: 'eeat',
      severity: 'important',
      title: 'No contact link found',
      description: 'Reachability signals trustworthiness to both AI and users. AI models treat sites without contact information as less credible sources.',
      recommendation: 'Add a /contact page or visible email address and link it from the footer.',
      score_impact: 4,
      platform_impact: ['chatgpt', 'claude', 'gemini'],
    });
  }

  // ── 4. Privacy policy + Terms ────────────────────────────────────────────

  const hasPrivacy = $('a[href]').toArray().some(el => {
    const href = $(el).attr('href') ?? '';
    return /privacy|policy/i.test(href);
  });

  const hasTerms = $('a[href]').toArray().some(el => {
    const href = $(el).attr('href') ?? '';
    return /terms|tos|conditions/i.test(href);
  });

  if (!hasPrivacy) {
    issues.push({
      id: 'eeat_no_privacy_policy',
      category: 'eeat',
      severity: 'important',
      title: 'No Privacy Policy link found',
      description: 'Privacy policy is a baseline trust signal. Google and AI models use its presence as a Trustworthiness indicator.',
      recommendation: 'Create a /privacy-policy page and link it from the footer.',
      score_impact: 3,
      platform_impact: ['gemini', 'chatgpt'],
    });
  }

  if (!hasTerms) {
    issues.push({
      id: 'eeat_no_terms',
      category: 'eeat',
      severity: 'recommended',
      title: 'No Terms of Service link found',
      description: 'Terms of Service signals that this is a legitimate business, not a spam or thin-content site.',
      recommendation: 'Create a /terms page and link it from the footer.',
      score_impact: 2,
      platform_impact: ['gemini'],
    });
  }

  // ── 5. HTTPS ─────────────────────────────────────────────────────────────

  if (!ctx.url.startsWith('https://')) {
    issues.push({
      id: 'eeat_no_https',
      category: 'eeat',
      severity: 'critical',
      title: 'Site is not served over HTTPS',
      description: 'HTTPS is a hard requirement for AI citation trustworthiness. Non-HTTPS sites are blocked or deprioritised by all major AI platforms.',
      recommendation: 'Configure SSL/TLS on your server or use a CDN like Cloudflare.',
      score_impact: 8,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini', 'grok'],
    });
  }

  // ── 6. Social proof signals ──────────────────────────────────────────────

  const hasSocialProof = /review|testimonial|rating|customer|case.?study|\d+\s*(users|customers|companies|teams)/i.test(bodyText);
  if (!hasSocialProof) {
    issues.push({
      id: 'eeat_no_social_proof',
      category: 'eeat',
      severity: 'recommended',
      title: 'No social proof signals detected',
      description: 'Reviews, testimonials, customer counts, and case studies are Social Proof signals that improve AI citation authority (7.25/10 in AEO Periodic Table).',
      recommendation: 'Add customer testimonials, review counts, or a case study section. Include specific numbers where possible.',
      score_impact: 3,
      platform_impact: ['chatgpt', 'gemini', 'perplexity'],
    });
  }

  // ── 7. Verifiable metrics / statistics on page ───────────────────────────

  const statPattern = /\b\d+([.,]\d+)?(%|x|\s*(times|percent|million|billion|thousand|users|customers|companies))\b/i;
  const statsText = $('p, li, h2, h3').toArray().map(el => $(el).text()).join(' ');
  const statMatches = statsText.match(new RegExp(statPattern.source, 'gi')) ?? [];

  if (statMatches.length < 2) {
    issues.push({
      id: 'eeat_no_verifiable_metrics',
      category: 'eeat',
      severity: 'important',
      title: 'Insufficient verifiable metrics on page',
      description: 'Verifiable Performance Metrics (7.5/10 in AEO Periodic Table) — original statistics, case study numbers, and quantifiable results — are among the strongest AI citation triggers. AI models heavily favour content containing proprietary data.',
      recommendation: 'Include specific, verifiable statistics: customer counts, performance benchmarks, time-savings, revenue impact, etc.',
      score_impact: 5,
      platform_impact: ['chatgpt', 'perplexity', 'claude'],
    });
  }

  // ── 8. Expertise language / credentials ─────────────────────────────────

  const expertiseTerms = ['founded', 'years of experience', 'certified', 'degree', 'expert', 'specialist', 'built by', 'created by', 'team of'];
  const hasExpertiseSignal = expertiseTerms.some(t => bodyText.includes(t));

  if (!hasExpertiseSignal) {
    issues.push({
      id: 'eeat_no_expertise_signals',
      category: 'eeat',
      severity: 'recommended',
      title: 'No expertise or credential signals detected',
      description: 'Expertise signals (experience years, certifications, team credentials) help AI models gauge the authority of your content on a topic.',
      recommendation: 'Add "Built by [credentials]" or "X years of experience" signals on About, product, or content pages.',
      score_impact: 3,
      platform_impact: ['claude', 'chatgpt'],
    });
  }

  return issues;
}

function isContentPage(url: string): boolean {
  return /\/(blog|post|article|guide|tutorial|news|learn|resource)\//i.test(url);
}
