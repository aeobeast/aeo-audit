/**
 * Category: crawlers
 * Checks whether AI bots — both citation fetchers and training crawlers —
 * are allowed or blocked in robots.txt.
 *
 * KEY DISTINCTION:
 *   Citation bots  → must be ALLOWED (they drive AI visibility)
 *   Training bots  → operator choice; blocking doesn't hurt AEO
 *
 * Score impact is only assigned for citation bots being blocked.
 */

import type { PageContext, AeoIssue, RuleResult } from '../types.js';

// ─── Bot registry ─────────────────────────────────────────────────────────────

interface BotEntry {
  userAgent: string;
  platform: string;
  type: 'citation' | 'training' | 'hybrid';
  description: string;
}

export const AI_BOTS: BotEntry[] = [
  // ── Citation / search bots ───────────────────────────────────────────────
  { userAgent: 'OAI-SearchBot',     platform: 'ChatGPT',    type: 'citation', description: 'ChatGPT web search citations' },
  { userAgent: 'ChatGPT-User',      platform: 'ChatGPT',    type: 'citation', description: 'ChatGPT user-triggered page loads' },
  { userAgent: 'ClaudeBot',         platform: 'Claude',     type: 'citation', description: 'Claude real-time citation fetching' },
  { userAgent: 'claude-web',        platform: 'Claude',     type: 'citation', description: 'Claude web content crawler' },
  { userAgent: 'PerplexityBot',     platform: 'Perplexity', type: 'citation', description: 'Perplexity AI search index' },
  { userAgent: 'Perplexity-User',   platform: 'Perplexity', type: 'citation', description: 'Perplexity user-triggered fetches' },
  { userAgent: 'DuckAssistBot',     platform: 'DuckDuckGo', type: 'citation', description: 'DuckAssist AI answers' },
  { userAgent: 'YouBot',            platform: 'You.com',    type: 'citation', description: 'You.com AI search and browser assistant' },
  { userAgent: 'MistralAI-User',    platform: 'Mistral',    type: 'citation', description: 'Le Chat citation fetching' },
  { userAgent: 'Applebot',          platform: 'Apple',      type: 'citation', description: 'Apple Intelligence / Siri web results' },
  { userAgent: 'Amazonbot',         platform: 'Amazon',     type: 'citation', description: 'Alexa AI features' },
  // ── Training bots (informational — blocking doesn't hurt AEO) ───────────
  { userAgent: 'GPTBot',            platform: 'OpenAI',     type: 'training', description: 'OpenAI model training crawler' },
  { userAgent: 'anthropic-ai',      platform: 'Anthropic',  type: 'training', description: 'Claude model training data collection' },
  { userAgent: 'Google-Extended',   platform: 'Google',     type: 'training', description: 'Gemini training (separate from Googlebot)' },
  { userAgent: 'cohere-ai',         platform: 'Cohere',     type: 'training', description: 'Cohere model training' },
  // ── Hybrid (training + search) ───────────────────────────────────────────
  { userAgent: 'Googlebot',         platform: 'Google',     type: 'hybrid',   description: 'Google Search + AI Overviews indexing' },
  { userAgent: 'Bingbot',           platform: 'Microsoft',  type: 'hybrid',   description: 'Bing Search + Copilot indexing' },
  // ── Research / academic ──────────────────────────────────────────────────
  { userAgent: 'AI2Bot',            platform: 'Allen Institute', type: 'training', description: 'AI2 research crawler' },
  { userAgent: 'CCBot',             platform: 'Common Crawl',    type: 'training', description: 'Open dataset — used by many LLMs' },
  { userAgent: 'Diffbot',           platform: 'Diffbot',         type: 'citation', description: 'Structured data extraction' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isBotBlocked(robotsTxt: string, userAgent: string): boolean {
  const lines = robotsTxt.split('\n').map(l => l.trim());
  let inBlock = false;

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (lower.startsWith('user-agent:')) {
      const ua = line.split(':')[1]?.trim() ?? '';
      inBlock = ua === '*' || ua.toLowerCase() === userAgent.toLowerCase();
    }
    if (inBlock && lower.startsWith('disallow:')) {
      const path = line.split(':')[1]?.trim() ?? '';
      if (path === '/' || path === '') return true;
    }
  }
  return false;
}

function isBotExplicitlyAllowed(robotsTxt: string, userAgent: string): boolean {
  const lower = robotsTxt.toLowerCase();
  return lower.includes(`user-agent: ${userAgent.toLowerCase()}`);
}

// ─── Rules ────────────────────────────────────────────────────────────────────

export function runCrawlerRules(ctx: PageContext): AeoIssue[] {
  const issues: AeoIssue[] = [];
  const robots = ctx.robotsTxt ?? '';

  if (!ctx.robotsTxt) {
    issues.push({
      id: 'crawler_no_robots_txt',
      category: 'crawlers',
      severity: 'critical',
      title: 'robots.txt not found',
      description: 'No robots.txt file was found. AI crawlers default to crawling everything, but without explicit rules you cannot control training vs citation bot access.',
      recommendation: 'Create a /robots.txt file. At minimum, explicitly allow all citation bots.',
      score_impact: 6,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini', 'grok'],
    });
    return issues;
  }

  // Check each citation bot
  const citationBots = AI_BOTS.filter(b => b.type === 'citation');
  const blockedCitationBots: BotEntry[] = [];

  for (const bot of citationBots) {
    if (isBotBlocked(robots, bot.userAgent)) {
      blockedCitationBots.push(bot);
    }
  }

  if (blockedCitationBots.length > 0) {
    const names = blockedCitationBots.map(b => `${b.userAgent} (${b.platform})`).join(', ');
    issues.push({
      id: 'crawler_citation_bots_blocked',
      category: 'crawlers',
      severity: 'critical',
      title: `${blockedCitationBots.length} citation bot(s) blocked in robots.txt`,
      description: `The following AI citation crawlers are blocked: ${names}. These bots fetch pages to cite in AI responses — blocking them directly prevents your content from appearing in AI answers.`,
      recommendation: `Add explicit Allow rules for: ${blockedCitationBots.map(b => b.userAgent).join(', ')}`,
      score_impact: 9,
      platform_impact: [...new Set(blockedCitationBots.flatMap(b => {
        const map: Record<string, AeoIssue['platform_impact'][number][]> = {
          'ChatGPT': ['chatgpt'], 'Claude': ['claude'],
          'Perplexity': ['perplexity'], 'Google': ['gemini'],
          'DuckDuckGo': ['chatgpt'], 'You.com': ['chatgpt'],
          'Mistral': ['chatgpt'], 'Apple': ['chatgpt'],
          'Amazon': ['chatgpt'], 'Diffbot': ['chatgpt'],
        };
        return map[b.platform] ?? ['chatgpt'];
      }))],
    });
  }

  // Check for wildcard Disallow: / with no bot-specific overrides
  const hasWildcardBlock =
    /user-agent:\s*\*/i.test(robots) &&
    /disallow:\s*\//i.test(robots);

  if (hasWildcardBlock) {
    const hasOverridesForCitationBots = citationBots.some(b =>
      isBotExplicitlyAllowed(robots, b.userAgent),
    );
    if (!hasOverridesForCitationBots) {
      issues.push({
        id: 'crawler_wildcard_block_no_overrides',
        category: 'crawlers',
        severity: 'critical',
        title: 'robots.txt blocks all bots with no AI-specific overrides',
        description: 'A "User-agent: *" with "Disallow: /" blocks all crawlers including AI citation bots, and no explicit Allow rules exist for AI platforms.',
        recommendation: 'Add bot-specific User-agent blocks with Allow: / for citation bots above the wildcard rule.',
        score_impact: 10,
        platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini', 'grok'],
      });
    }
  }

  // Check Google-Extended (training) — informational if blocked
  if (isBotBlocked(robots, 'Google-Extended')) {
    issues.push({
      id: 'crawler_google_extended_blocked',
      category: 'crawlers',
      severity: 'recommended',
      title: 'Google-Extended (Gemini training) is blocked',
      description: 'Blocking Google-Extended prevents Google from using your content to train Gemini. This is a valid choice, but note it may reduce your entity prominence in Gemini responses over time.',
      recommendation: 'Consider allowing Google-Extended if you want to improve visibility in Gemini AI responses.',
      score_impact: 2,
      platform_impact: ['gemini'],
    });
  }

  // Check crawl-delay
  const crawlDelayMatch = robots.match(/crawl-delay:\s*(\d+)/i);
  if (crawlDelayMatch && parseInt(crawlDelayMatch[1]) > 10) {
    issues.push({
      id: 'crawler_high_crawl_delay',
      category: 'crawlers',
      severity: 'important',
      title: `Crawl-delay of ${crawlDelayMatch[1]}s may slow AI indexing`,
      description: 'A crawl-delay above 10 seconds significantly slows how quickly AI bots can index your site, delaying when your content becomes citable.',
      recommendation: 'Reduce crawl-delay to 5 or remove it. AI bots are generally well-behaved.',
      score_impact: 3,
      platform_impact: ['chatgpt', 'perplexity', 'claude', 'gemini'],
    });
  }

  // Positive check: are key citation bots explicitly listed?
  const majorCitationBots = ['OAI-SearchBot', 'ClaudeBot', 'PerplexityBot'];
  const hasExplicitAllowance = majorCitationBots.some(ua =>
    isBotExplicitlyAllowed(robots, ua),
  );
  if (!hasWildcardBlock && !hasExplicitAllowance) {
    issues.push({
      id: 'crawler_no_explicit_ai_rules',
      category: 'crawlers',
      severity: 'recommended',
      title: 'No explicit rules for major AI citation bots',
      description: 'robots.txt has no explicit User-agent entries for ChatGPT, Claude, or Perplexity crawlers. While they may be implicitly allowed, explicit rules signal AI-readiness and can prevent accidental blocking.',
      recommendation: 'Add explicit "User-agent: OAI-SearchBot / Allow: /" entries for major AI platforms.',
      score_impact: 2,
      platform_impact: ['chatgpt', 'perplexity', 'claude'],
    });
  }

  return issues;
}
