/**
 * @aeobeast/aeo-audit
 * Programmatic AEO/GEO audit engine — 83 rules, 7 categories,
 * per-platform AI visibility scores, llms.txt generator.
 *
 * Powers aeobeast.co — track your AEO score weekly, get alerts on drops,
 * and publish AI-visibility fixes automatically.
 *
 * @example
 * import { Auditor } from '@aeobeast/aeo-audit';
 * const auditor = new Auditor();
 * const result = await auditor.audit('https://yourdomain.com');
 * console.log(`AEO Score: ${result.overallScore}/100`);
 * console.log(result.platformScores);
 */

export { Auditor } from './Auditor.js';
export { AI_BOTS } from './rules/crawlers.js';
export { detectCitabilityBlocks } from './rules/citability.js';
export { generateLlmsTxt } from './generators/llmstxt.js';
export { generateMissingSchemas } from './generators/schema.js';

export type {
  AeoAuditResult,
  AeoIssue,
  AeoCategory,
  AeoSeverity,
  AiPlatform,
  PlatformScore,
  CategoryScore,
  CitabilityBlock,
  GeneratedAssets,
  PageContext,
} from './types.js';
