# @aeobeast/aeo-audit

> Programmatic AEO/GEO audit engine. 83 rules across 7 categories. Per-platform AI visibility scores. llms.txt generator. Powers [aeobeast.co](https://aeobeast.co).

[![npm](https://img.shields.io/npm/v/@aeobeast/aeo-audit)](https://www.npmjs.com/package/@aeobeast/aeo-audit)
[![license](https://img.shields.io/npm/l/@aeobeast/aeo-audit)](https://github.com/aeobeast/aeo-audit/blob/main/LICENSE)

Looking for the Claude Code skill? → [aeobeast/claude-aeo](https://github.com/aeobeast/claude-aeo)

## What it audits

| Category | Weight | What it checks |
|---|---|---|
| **AI Crawlers** | 20% | Citation vs training bots, robots.txt blocks, crawl-delay |
| **Content Citability** | 20% | 134–167 word citable blocks, FAQs, stats, question headings |
| **Structured Data** | 15% | Organization, FAQPage, WebSite, Article, BreadcrumbList schemas |
| **E-E-A-T Signals** | 15% | Author, About/Contact pages, social proof, HTTPS |
| **Entity Prominence** | 15% | sameAs Knowledge Graph, authority domains, co-occurrence |
| **llms.txt** | 10% | Spec compliance, blockquote summary, link descriptions |
| **Technical AEO** | 5% | Sitemap, canonical, noindex, JS-gated content, title/meta |

## Per-platform scoring

Returns individual visibility scores for: **ChatGPT · Perplexity · Claude · Gemini · Grok**

Scores are weighted based on the AEO Periodic Table v3 — each platform weights categories differently (Claude weights Trust 95/100, Perplexity weights Schema 80 + Freshness 87, Grok weights Technical 76).

## Install

```bash
npm install @aeobeast/aeo-audit
```

## Usage

```typescript
import { Auditor } from '@aeobeast/aeo-audit';

const auditor = new Auditor();
const result = await auditor.audit('https://yourdomain.com');

console.log(`AEO Score: ${result.overallScore}/100`);
console.log(result.platformScores);
// [
//   { platform: 'chatgpt',    score: 62, label: 'Fair' },
//   { platform: 'perplexity', score: 58, label: 'Fair' },
//   { platform: 'claude',     score: 71, label: 'Good' },
//   { platform: 'gemini',     score: 65, label: 'Good' },
//   { platform: 'grok',       score: 54, label: 'Fair' },
// ]

// Quick wins — high impact, fixable today
result.quickWins.forEach(issue => {
  console.log(`[${issue.severity}] ${issue.title} (+${issue.score_impact} pts)`);
});

// Generated assets — paste-ready
if (result.generated.llmstxt) {
  console.log(result.generated.llmstxt);
}
Object.entries(result.generated.schemas).forEach(([type, script]) => {
  console.log(`--- ${type} ---\n${script}`);
});
```

## API

### `new Auditor()`

Creates an auditor instance.

### `auditor.audit(url: string): Promise<AeoAuditResult>`

Fetches the URL (plus `/robots.txt`, `/llms.txt`, `/sitemap.xml`) and runs all 83 rules.

### `AeoAuditResult`

```typescript
{
  url: string;
  overallScore: number;              // 0–100
  platformScores: PlatformScore[];   // per ChatGPT/Perplexity/Claude/Gemini/Grok
  categoryScores: CategoryScore[];   // per category with weight + pass/total
  issues: AeoIssue[];                // all issues, sorted by score_impact desc
  quickWins: AeoIssue[];             // critical/important issues with score_impact ≥ 5
  citabilityBlocks: CitabilityBlock[]; // 100–200 word citable passages found
  generated: {
    llmstxt: string | null;          // ready-to-publish llms.txt (if missing)
    schemas: Record<string, string>; // paste-ready <script> blocks by type
  };
  crawledAt: string;
}
```

## Individual exports

```typescript
import {
  Auditor,
  AI_BOTS,                // full AI bot registry (19 bots, citation/training/hybrid)
  detectCitabilityBlocks, // extract citation-ready passages from text
  generateLlmsTxt,        // generate llms.txt from PageContext
  generateMissingSchemas, // generate JSON-LD for missing schema types
} from '@aeobeast/aeo-audit';
```

## Powered by aeobeast.co

[AEOBeast](https://aeobeast.co) uses this library to run weekly AI visibility audits, alert on score drops, and automatically fix issues — so your site stays visible to ChatGPT, Perplexity, Claude, and Gemini over time.

## License

MIT
