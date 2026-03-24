import * as cheerio from 'cheerio';
import type { AeoAuditResult, AeoIssue, AeoCategory, CategoryScore, PlatformScore, AiPlatform, PageContext } from './types.js';
import { runCrawlerRules } from './rules/crawlers.js';
import { runLlmsTxtRules } from './rules/llmstxt.js';
import { runSchemaRules } from './rules/schema.js';
import { runCitabilityRules } from './rules/citability.js';
import { runEeatRules } from './rules/eeat.js';
import { runEntityRules } from './rules/entity.js';
import { runTechnicalRules } from './rules/technical.js';
import { generateLlmsTxt } from './generators/llmstxt.js';
import { generateMissingSchemas } from './generators/schema.js';

// ─── Category weights ─────────────────────────────────────────────────────────

const CATEGORY_WEIGHTS: Record<AeoCategory, number> = {
  crawlers:    0.20,
  citability:  0.20,
  schema:      0.15,
  eeat:        0.15,
  entity:      0.15,
  llmstxt:     0.10,
  technical:   0.05,
};

// ─── Per-platform category weight multipliers ─────────────────────────────────
// Based on AEO Periodic Table v3 platform-specific factor weightings.

const PLATFORM_WEIGHT_MULTIPLIERS: Record<AiPlatform, Partial<Record<AeoCategory, number>>> = {
  chatgpt:    { crawlers: 1.5, citability: 1.3, entity: 1.2, eeat: 1.1 },
  perplexity: { schema: 1.5, citability: 1.4, crawlers: 1.4, llmstxt: 1.3 },
  claude:     { eeat: 1.5, citability: 1.4, crawlers: 1.3, entity: 1.2 },
  gemini:     { schema: 1.4, eeat: 1.3, entity: 1.3, crawlers: 1.2 },
  grok:       { technical: 1.4, crawlers: 1.3, eeat: 1.1, citability: 1.1 },
};

function platformScoreLabel(score: number): PlatformScore['label'] {
  if (score >= 80) return 'Excellent';
  if (score >= 65) return 'Good';
  if (score >= 45) return 'Fair';
  if (score >= 25) return 'Weak';
  return 'Not visible';
}

// ─── Auditor ──────────────────────────────────────────────────────────────────

export class Auditor {
  private timeout: number;

  constructor(options: { timeout?: number } = {}) {
    this.timeout = options.timeout ?? 15_000;
  }

  async audit(url: string): Promise<AeoAuditResult> {
    const origin = new URL(url).origin;
    const ctx = await this.buildContext(url, origin);

    // Run all rule modules
    const crawlerIssues = runCrawlerRules(ctx);
    const llmsTxtIssues = runLlmsTxtRules(ctx);
    const schemaIssues = runSchemaRules(ctx);
    const { issues: citabilityIssues, blocks: citabilityBlocks } = runCitabilityRules(ctx);
    const eeatIssues = runEeatRules(ctx);
    const entityIssues = runEntityRules(ctx);
    const technicalIssues = runTechnicalRules(ctx);

    const allIssues: AeoIssue[] = [
      ...crawlerIssues,
      ...llmsTxtIssues,
      ...schemaIssues,
      ...citabilityIssues,
      ...eeatIssues,
      ...entityIssues,
      ...technicalIssues,
    ].sort((a, b) => b.score_impact - a.score_impact);

    // Compute category scores
    const categoryScores = this.computeCategoryScores(allIssues);

    // Compute overall score (weighted average of category scores)
    const overallScore = Math.round(
      Object.entries(categoryScores).reduce((acc, [, cs]) => acc + cs.score * cs.weight, 0),
    );

    // Compute per-platform scores
    const platformScores = this.computePlatformScores(categoryScores);

    // Quick wins: critical or important issues with score_impact >= 4 and easy-to-fix categories
    const quickWins = allIssues.filter(
      i => (i.severity === 'critical' || i.severity === 'important') &&
        i.score_impact >= 4 &&
        ['llmstxt', 'schema', 'technical', 'crawlers'].includes(i.category),
    ).slice(0, 5);

    // Generate assets
    const llmstxtContent = ctx.llmsTxt
      ? null
      : generateLlmsTxt(ctx.$, url, origin);

    const generatedSchemas = generateMissingSchemas(schemaIssues, ctx.$, url, origin);

    return {
      url,
      overallScore,
      platformScores,
      categoryScores: Object.values(categoryScores),
      issues: allIssues,
      quickWins,
      citabilityBlocks,
      generated: {
        llmstxt: llmstxtContent,
        schemas: generatedSchemas,
      },
      crawledAt: new Date().toISOString(),
    };
  }

  // ─── Build page context ────────────────────────────────────────────────────

  private async buildContext(url: string, origin: string): Promise<PageContext> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);

    try {
      const [pageRes, robotsRes, llmsRes, sitemapRes] = await Promise.allSettled([
        fetch(url, {
          signal: controller.signal,
          headers: { 'User-Agent': 'AEOBeast-Audit/0.1 (+https://aeobeast.co)' },
        }),
        fetch(`${origin}/robots.txt`).catch(() => null),
        fetch(`${origin}/llms.txt`).catch(() => null),
        fetch(`${origin}/sitemap.xml`).then(r => r.ok).catch(() => false),
      ]);

      const pageResponse = pageRes.status === 'fulfilled' ? pageRes.value : null;
      if (!pageResponse?.ok) throw new Error(`Failed to fetch ${url}: ${pageResponse?.status}`);

      const html = await pageResponse.text();
      const $ = cheerio.load(html);

      const headers: Record<string, string> = {};
      pageResponse.headers.forEach((value, key) => { headers[key.toLowerCase()] = value; });

      const robotsTxt = robotsRes.status === 'fulfilled' && robotsRes.value
        ? await (robotsRes.value as Response).text().catch(() => null)
        : null;

      const llmsTxt = llmsRes.status === 'fulfilled' && llmsRes.value
        ? await (llmsRes.value as Response).ok
          ? await (llmsRes.value as Response).text().catch(() => null)
          : null
        : null;

      const hasSitemap = sitemapRes.status === 'fulfilled' ? sitemapRes.value as boolean : false;

      // Extract JSON-LD
      const jsonLd: Record<string, unknown>[] = [];
      $('script[type="application/ld+json"]').each((_, el) => {
        try {
          const parsed = JSON.parse($(el).html() ?? '');
          if (Array.isArray(parsed)) {
            jsonLd.push(...parsed);
          } else if (typeof parsed === 'object' && parsed !== null) {
            jsonLd.push(parsed as Record<string, unknown>);
            // Handle @graph
            const graph = (parsed as Record<string, unknown>)['@graph'];
            if (Array.isArray(graph)) jsonLd.push(...graph as Record<string, unknown>[]);
          }
        } catch {
          // Ignore invalid JSON-LD
        }
      });

      return { url, origin, html, robotsTxt, llmsTxt, jsonLd, $, headers, hasSitemap };
    } finally {
      clearTimeout(timer);
    }
  }

  // ─── Category scoring ──────────────────────────────────────────────────────

  private computeCategoryScores(issues: AeoIssue[]): Record<AeoCategory, CategoryScore> {
    const categories: AeoCategory[] = ['crawlers', 'llmstxt', 'schema', 'citability', 'eeat', 'entity', 'technical'];

    // Approximate total rules per category (for pass rate)
    const TOTAL_RULES: Record<AeoCategory, number> = {
      crawlers: 7, llmstxt: 8, schema: 10, citability: 8, eeat: 8, entity: 7, technical: 8,
    };

    const result = {} as Record<AeoCategory, CategoryScore>;

    for (const category of categories) {
      const catIssues = issues.filter(i => i.category === category);
      const totalImpact = catIssues.reduce((sum, i) => sum + i.score_impact, 0);
      // Max possible deduction capped at 40 points per issue means max penalty is 100
      const rawScore = Math.max(0, 100 - totalImpact * 8);
      const score = Math.min(100, Math.round(rawScore));

      result[category] = {
        category,
        score,
        weight: CATEGORY_WEIGHTS[category],
        passedRules: Math.max(0, TOTAL_RULES[category] - catIssues.length),
        totalRules: TOTAL_RULES[category],
      };
    }

    return result;
  }

  // ─── Platform scoring ──────────────────────────────────────────────────────

  private computePlatformScores(categoryScores: Record<AeoCategory, CategoryScore>): PlatformScore[] {
    const platforms: AiPlatform[] = ['chatgpt', 'perplexity', 'claude', 'gemini', 'grok'];

    return platforms.map(platform => {
      const multipliers = PLATFORM_WEIGHT_MULTIPLIERS[platform];
      let weightedSum = 0;
      let totalWeight = 0;

      for (const [cat, cs] of Object.entries(categoryScores) as [AeoCategory, CategoryScore][]) {
        const baseWeight = cs.weight;
        const multiplier = (multipliers as Record<string, number>)[cat] ?? 1.0;
        const effectiveWeight = baseWeight * multiplier;
        weightedSum += cs.score * effectiveWeight;
        totalWeight += effectiveWeight;
      }

      const score = Math.round(weightedSum / totalWeight);

      return {
        platform,
        score,
        label: platformScoreLabel(score),
      };
    });
  }
}
