// ─── Categories ──────────────────────────────────────────────────────────────

export type AeoCategory =
  | 'crawlers'     // AI bot access — can the right bots reach the site?
  | 'llmstxt'      // llms.txt compliance — does the site speak AI's language?
  | 'schema'       // Structured data — does AI understand the entity?
  | 'citability'   // Content citability — is content optimised for AI quotes?
  | 'eeat'         // E-E-A-T signals — does AI trust the source?
  | 'entity'       // Brand/entity prominence — is the brand known to AI?
  | 'technical';   // Technical AEO foundations — can AI crawlers render/index?

// ─── Issue types ─────────────────────────────────────────────────────────────

export type AeoSeverity =
  | 'critical'      // Blocks AI from accessing or citing the site
  | 'important'     // Significantly reduces AI visibility
  | 'recommended';  // Best practice for maximum citability

/** Platforms most affected by this issue. */
export type AiPlatform = 'chatgpt' | 'perplexity' | 'claude' | 'gemini' | 'grok';

export interface AeoIssue {
  id: string;
  category: AeoCategory;
  severity: AeoSeverity;
  title: string;
  description: string;
  recommendation: string;
  /** How much fixing this improves the overall AEO score (0–10). */
  score_impact: number;
  /** Which AI platforms are most affected by this issue. */
  platform_impact: AiPlatform[];
}

// ─── Scores ──────────────────────────────────────────────────────────────────

export interface PlatformScore {
  platform: AiPlatform;
  score: number;    // 0–100
  /** Human-readable label */
  label: 'Not visible' | 'Weak' | 'Fair' | 'Good' | 'Excellent';
}

export interface CategoryScore {
  category: AeoCategory;
  score: number;       // 0–100
  /** Contribution weight to overall score */
  weight: number;
  passedRules: number;
  totalRules: number;
}

// ─── Citability ──────────────────────────────────────────────────────────────

/**
 * A "citation-ready block" is a self-contained passage of 134–167 words
 * that contains factual claims, statistics, or direct answers.
 * AI models preferentially extract and cite these blocks.
 */
export interface CitabilityBlock {
  wordCount: number;
  text: string;      // First 200 chars for reference
  hasStat: boolean;  // Contains a number/percentage/date
  hasDirectAnswer: boolean; // Starts with a direct declarative statement
}

// ─── Generated assets ────────────────────────────────────────────────────────

export interface GeneratedAssets {
  /** Ready-to-publish llms.txt content, if missing or incomplete. */
  llmstxt: string | null;
  /**
   * Ready-to-paste JSON-LD schema snippets keyed by schema type.
   * e.g. { Organization: '<script type="application/ld+json">...</script>' }
   */
  schemas: Record<string, string>;
}

// ─── Full audit result ───────────────────────────────────────────────────────

export interface AeoAuditResult {
  url: string;
  /** Overall AEO score 0–100. */
  overallScore: number;
  /** Per-AI-platform visibility scores. */
  platformScores: PlatformScore[];
  /** Per-category breakdown. */
  categoryScores: CategoryScore[];
  /** All issues found, sorted by score_impact desc. */
  issues: AeoIssue[];
  /** Issues that are both critical/important AND quick to fix. */
  quickWins: AeoIssue[];
  /** Citation-ready content blocks found on the page. */
  citabilityBlocks: CitabilityBlock[];
  /** Generated assets that can be published immediately. */
  generated: GeneratedAssets;
  crawledAt: string;
}

// ─── Internal rule context ────────────────────────────────────────────────────

/** All fetched page data passed to each rule module. */
export interface PageContext {
  url: string;
  origin: string;
  html: string;
  robotsTxt: string | null;
  llmsTxt: string | null;
  /** Parsed JSON-LD objects from <script type="application/ld+json"> tags. */
  jsonLd: Record<string, unknown>[];
  /** Cheerio root — available in rule modules that import cheerio. */
  $: import('cheerio').CheerioAPI;
  /** HTTP response headers from the main page fetch. */
  headers: Record<string, string>;
  /** True if sitemap.xml was accessible. */
  hasSitemap: boolean;
}

export type RuleResult = { issue: AeoIssue } | null;
