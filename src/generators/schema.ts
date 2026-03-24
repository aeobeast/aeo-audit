/**
 * Generates ready-to-paste JSON-LD snippets for missing schemas.
 * Returns a record keyed by schema type (e.g. "Organization", "FAQPage").
 */

import type { AeoIssue } from '../types.js';
import type { CheerioAPI } from 'cheerio';

export function generateMissingSchemas(
  issues: AeoIssue[],
  $: CheerioAPI,
  url: string,
  origin: string,
): Record<string, string> {
  const generated: Record<string, string> = {};
  const issueIds = new Set(issues.map(i => i.id));

  const siteName =
    $('meta[property="og:site_name"]').attr('content') ||
    $('title').text().split(/[-|]/)[0]?.trim() ||
    new URL(origin).hostname;

  const description =
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    `${siteName} — describe your product here.`;

  const logoUrl = $('link[rel="icon"]').attr('href') ?? `${origin}/favicon.ico`;

  // Organization schema
  if (issueIds.has('schema_no_org') || issueIds.has('schema_no_same_as')) {
    generated['Organization'] = wrap({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: siteName,
      url: origin,
      description,
      logo: {
        '@type': 'ImageObject',
        url: logoUrl.startsWith('http') ? logoUrl : `${origin}${logoUrl}`,
      },
      sameAs: [
        '<!-- https://www.linkedin.com/company/YOUR-COMPANY -->',
        '<!-- https://twitter.com/YOUR-HANDLE -->',
        '<!-- https://github.com/YOUR-ORG -->',
        '<!-- https://en.wikipedia.org/wiki/YOUR-PAGE (if exists) -->',
      ],
    });
  }

  // FAQPage schema
  if (issueIds.has('schema_no_faq')) {
    generated['FAQPage'] = wrap({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: `What is ${siteName}?`,
          acceptedAnswer: { '@type': 'Answer', text: description },
        },
        {
          '@type': 'Question',
          name: `How does ${siteName} work?`,
          acceptedAnswer: { '@type': 'Answer', text: '<!-- Describe the core workflow in 2–3 sentences -->' },
        },
        {
          '@type': 'Question',
          name: `Who is ${siteName} for?`,
          acceptedAnswer: { '@type': 'Answer', text: '<!-- Describe your ICP in 1–2 sentences -->' },
        },
        {
          '@type': 'Question',
          name: `How much does ${siteName} cost?`,
          acceptedAnswer: { '@type': 'Answer', text: `<!-- Describe pricing at ${origin}/pricing -->` },
        },
        {
          '@type': 'Question',
          name: `Is ${siteName} free to try?`,
          acceptedAnswer: { '@type': 'Answer', text: '<!-- Describe free tier / trial -->' },
        },
      ],
    });
  }

  // WebSite schema
  if (issueIds.has('schema_no_website')) {
    generated['WebSite'] = wrap({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: siteName,
      url: origin,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${origin}/search?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    });
  }

  return generated;
}

function wrap(obj: Record<string, unknown>): string {
  return `<script type="application/ld+json">\n${JSON.stringify(obj, null, 2)}\n</script>`;
}
