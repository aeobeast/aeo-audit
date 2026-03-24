/**
 * Category: citability
 * Checks whether page content is optimised for AI citation.
 *
 * Research-backed rules:
 *  - Optimal citation blocks: 134–167 words, self-contained, fact-rich
 *  - 44.2% of AI citations come from the first 30% of text
 *  - AI engines extract the first 1–2 sentences of a section for answer candidates
 *  - Direct-answer sentences (declarative, upfront) are preferred over narrative lead-ins
 *  - Content with statistics/numbers is 3x more likely to be cited
 *  - Minimum word count: 1500w for comprehensive coverage
 */

import type { PageContext, AeoIssue, CitabilityBlock } from '../types.js';

// ─── Block analyser ───────────────────────────────────────────────────────────

const STAT_PATTERN = /\b\d+([.,]\d+)?(%|x|k|m|b|\s*(times|percent|million|billion|thousand|seconds|ms|users|customers))?\b/i;
const DIRECT_ANSWER_STARTERS = [
  /^[A-Z][^.]{5,60}\s(is|are|was|were|means|refers|enables|allows|helps|provides)\s/,
  /^(yes|no)[,.]?\s/i,
  /^the\s+\w+\s+(is|are|was|were)\s/i,
];

export function detectCitabilityBlocks(text: string): CitabilityBlock[] {
  // Split into paragraphs by blank lines or double newlines
  const paragraphs = text.split(/\n{2,}|\r\n{2,}/).map(p => p.trim()).filter(p => p.length > 30);
  const blocks: CitabilityBlock[] = [];

  for (let i = 0; i < paragraphs.length; i++) {
    // Try single paragraph
    const single = paragraphs[i];
    const singleWords = single.split(/\s+/).filter(Boolean).length;

    if (singleWords >= 100 && singleWords <= 200) {
      blocks.push({
        wordCount: singleWords,
        text: single.slice(0, 200),
        hasStat: STAT_PATTERN.test(single),
        hasDirectAnswer: DIRECT_ANSWER_STARTERS.some(r => r.test(single.trim())),
      });
      continue;
    }

    // Try merging consecutive short paragraphs
    if (i + 1 < paragraphs.length) {
      const combined = `${paragraphs[i]} ${paragraphs[i + 1]}`;
      const combinedWords = combined.split(/\s+/).filter(Boolean).length;
      if (combinedWords >= 100 && combinedWords <= 200) {
        blocks.push({
          wordCount: combinedWords,
          text: combined.slice(0, 200),
          hasStat: STAT_PATTERN.test(combined),
          hasDirectAnswer: DIRECT_ANSWER_STARTERS.some(r => r.test(combined.trim())),
        });
      }
    }
  }

  return blocks;
}

// ─── Rules ────────────────────────────────────────────────────────────────────

export function runCitabilityRules(ctx: PageContext): { issues: AeoIssue[]; blocks: CitabilityBlock[] } {
  const issues: AeoIssue[] = [];

  // Extract visible text from HTML
  const $ = ctx.$;
  $('script, style, nav, footer, header, aside, noscript').remove();
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
  const wordCount = bodyText.split(/\s+/).filter(Boolean).length;

  // Extract structured text for block analysis (preserve paragraph breaks)
  const paragraphs: string[] = [];
  $('p, li, blockquote, td').each((_, el) => {
    const text = $(el).text().trim();
    if (text.length > 50) paragraphs.push(text);
  });
  const structuredText = paragraphs.join('\n\n');

  const citabilityBlocks = detectCitabilityBlocks(structuredText);
  const goodBlocks = citabilityBlocks.filter(b => b.hasStat || b.hasDirectAnswer);

  // ── 1. Word count ────────────────────────────────────────────────────────

  if (wordCount < 800) {
    issues.push({
      id: 'citability_too_short',
      category: 'citability',
      severity: 'critical',
      title: `Page has only ~${wordCount} words — too thin for AI citation`,
      description: 'AI models strongly prefer citing pages with substantial content. Under 800 words rarely provides enough depth to be considered authoritative.',
      recommendation: 'Expand to at least 1500 words with factual depth, examples, and data.',
      score_impact: 8,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
  } else if (wordCount < 1500) {
    issues.push({
      id: 'citability_below_recommended_length',
      category: 'citability',
      severity: 'important',
      title: `Page is ${wordCount} words — below the 1500w recommended minimum`,
      description: 'Perplexity favours long-form content (87/100 weighting on content length). Pages under 1500 words are cited less frequently.',
      recommendation: 'Expand content to 1500–2500 words with specific facts, statistics, and direct answers.',
      score_impact: 4,
      platform_impact: ['perplexity', 'chatgpt'],
    });
  }

  // ── 2. Citability blocks ─────────────────────────────────────────────────

  if (goodBlocks.length === 0) {
    issues.push({
      id: 'citability_no_citable_blocks',
      category: 'citability',
      severity: 'critical',
      title: 'No citation-ready content blocks detected',
      description: 'AI citation research shows optimal blocks are 134–167 words, self-contained, and contain factual claims or statistics. None were found. This page is unlikely to be quoted by AI engines.',
      recommendation: 'Structure key sections as self-contained 130–170 word paragraphs that start with a direct factual statement and include at least one statistic.',
      score_impact: 8,
      platform_impact: ['chatgpt', 'perplexity', 'claude'],
    });
  } else if (goodBlocks.length < 3) {
    issues.push({
      id: 'citability_few_citable_blocks',
      category: 'citability',
      severity: 'important',
      title: `Only ${goodBlocks.length} citation-ready block(s) found — aim for 5+`,
      description: 'Fewer citation blocks means fewer opportunities for AI to quote your content. Each major point should have its own citable block.',
      recommendation: 'Expand each key claim into a 130–170 word self-contained paragraph with supporting data.',
      score_impact: 5,
      platform_impact: ['chatgpt', 'perplexity', 'claude'],
    });
  }

  // ── 3. First-30% rule ────────────────────────────────────────────────────

  // Get text from first 30% of body
  const allText = paragraphs.join(' ');
  const first30pctEnd = Math.floor(allText.length * 0.3);
  const first30pct = allText.slice(0, first30pctEnd);
  const first30pctWordCount = first30pct.split(/\s+/).filter(Boolean).length;
  const hasStatInFirst30 = STAT_PATTERN.test(first30pct);

  if (!hasStatInFirst30 && wordCount > 500) {
    issues.push({
      id: 'citability_no_stat_in_intro',
      category: 'citability',
      severity: 'important',
      title: 'No statistics or data in the first 30% of content',
      description: '44.2% of all AI citations come from the first 30% of text. Pages that lead with facts, numbers, or direct answers are cited far more often than those that bury data in later sections.',
      recommendation: 'Move your strongest statistic or factual claim into the opening section — ideally the first 2–3 paragraphs.',
      score_impact: 5,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
  }

  // ── 4. H2/H3 headings as questions ──────────────────────────────────────

  const headings: string[] = [];
  $('h2, h3').each((_, el) => { headings.push($(el).text().trim()); });
  const questionHeadings = headings.filter(h => h.endsWith('?') || /^(what|how|why|when|is|are|can|does|will|should)\s/i.test(h));

  if (headings.length > 3 && questionHeadings.length === 0) {
    issues.push({
      id: 'citability_no_question_headings',
      category: 'citability',
      severity: 'important',
      title: 'No question-format headings (H2/H3)',
      description: 'AI models scan H2/H3 headings to match user queries. Question-format headings ("What is X?", "How does Y work?") directly align with how users ask AI engines — the text under them becomes a candidate answer.',
      recommendation: 'Reframe at least 30–50% of your H2 headings as questions that users would ask an AI.',
      score_impact: 5,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
  } else if (headings.length > 3 && questionHeadings.length < headings.length * 0.3) {
    issues.push({
      id: 'citability_few_question_headings',
      category: 'citability',
      severity: 'recommended',
      title: `Only ${questionHeadings.length}/${headings.length} headings are question-format`,
      description: 'More question headings = more query-match opportunities for AI citation.',
      recommendation: 'Convert more headings to questions targeting People Also Ask style queries.',
      score_impact: 3,
      platform_impact: ['chatgpt', 'perplexity'],
    });
  }

  // ── 5. Direct-answer sentences ───────────────────────────────────────────

  const directAnswerCount = paragraphs.filter(p =>
    DIRECT_ANSWER_STARTERS.some(r => r.test(p.trim())),
  ).length;

  if (directAnswerCount < 2 && wordCount > 500) {
    issues.push({
      id: 'citability_no_direct_answers',
      category: 'citability',
      severity: 'important',
      title: 'Content lacks direct-answer sentences',
      description: 'AI engines extract the first 1–2 sentences of a section to determine if it answers a query. Sections that begin with narrative ("In today\'s world...") are skipped. Sections that start with a direct fact ("X is the process of...") are preferred.',
      recommendation: 'Start each major section with a direct declarative sentence that defines or answers the section topic.',
      score_impact: 6,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
  }

  // ── 6. Publication/modification date visible on page ────────────────────

  const pageText = bodyText.toLowerCase();
  const hasVisibleDate = /(\d{1,2}\s+\w+\s+20\d{2}|20\d{2}-\d{2}-\d{2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec).+20\d{2}/i.test(bodyText);
  if (!hasVisibleDate && isArticleLikePage(ctx.url)) {
    issues.push({
      id: 'citability_no_visible_date',
      category: 'citability',
      severity: 'recommended',
      title: 'No publication date visible on page',
      description: 'Perplexity weights content freshness at 87/100. A visible publication or update date tells AI (and users) when information was last verified.',
      recommendation: 'Display a "Published: [date]" or "Updated: [date]" near the top of content pages.',
      score_impact: 3,
      platform_impact: ['perplexity'],
    });
  }

  // ── 7. External citations / sources ─────────────────────────────────────

  let externalLinkCount = 0;
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    if (href.startsWith('http') && !href.includes(ctx.origin)) {
      externalLinkCount++;
    }
  });

  if (externalLinkCount === 0 && wordCount > 500) {
    issues.push({
      id: 'citability_no_external_citations',
      category: 'citability',
      severity: 'important',
      title: 'No external citations or source links',
      description: 'AI models favour content that cites sources — it signals factual accuracy and research quality. Pages with zero external links are perceived as less authoritative.',
      recommendation: 'Cite at least 2–3 authoritative external sources (research papers, official docs, reputable publications).',
      score_impact: 5,
      platform_impact: ['chatgpt', 'perplexity', 'claude'],
    });
  }

  // ── 8. FAQ section present ───────────────────────────────────────────────

  const faqHeadings = headings.filter(h =>
    /faq|frequently asked|common questions/i.test(h),
  );
  const hasFaqSection = faqHeadings.length > 0 ||
    pageText.includes('faq') ||
    $('[itemtype*="FAQPage"], [data-faq]').length > 0;

  if (!hasFaqSection && wordCount > 500) {
    issues.push({
      id: 'citability_no_faq_section',
      category: 'citability',
      severity: 'important',
      title: 'No FAQ section detected',
      description: 'FAQ sections are among the highest-performing content structures for AI citation — AI engines directly extract Q&A pairs to answer user questions.',
      recommendation: 'Add an FAQ section with 5–10 real questions your customers ask. Pair with FAQPage JSON-LD.',
      score_impact: 6,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
  }

  return { issues, blocks: citabilityBlocks };
}

function isArticleLikePage(url: string): boolean {
  return /\/(blog|post|article|guide|tutorial|news|learn)\//i.test(url);
}
