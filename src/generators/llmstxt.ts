/**
 * Generates a compliant /llms.txt file from the page's existing structure.
 * Output follows the llmstxt.org specification.
 */

import type { CheerioAPI } from 'cheerio';

export function generateLlmsTxt($: CheerioAPI, url: string, origin: string): string {
  // Extract site name
  const siteName =
    $('meta[property="og:site_name"]').attr('content') ||
    $('title').text().split(/[-|]/)[0]?.trim() ||
    new URL(origin).hostname;

  // Extract description
  const description =
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    '';

  // Collect internal links by section
  const navLinks: Array<{ text: string; href: string }> = [];
  const footerLinks: Array<{ text: string; href: string }> = [];
  const contentLinks: Array<{ text: string; href: string }> = [];

  $('nav a[href], header a[href]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    const text = $(el).text().trim();
    if (!text || text.length > 60) return;
    const full = href.startsWith('http') ? href : `${origin}${href.startsWith('/') ? '' : '/'}${href}`;
    if (full.startsWith(origin) && !navLinks.some(l => l.href === full)) {
      navLinks.push({ text, href: full });
    }
  });

  $('footer a[href]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    const text = $(el).text().trim();
    if (!text || text.length > 60) return;
    const full = href.startsWith('http') ? href : `${origin}${href.startsWith('/') ? '' : '/'}${href}`;
    if (full.startsWith(origin) && !navLinks.some(l => l.href === full) && !footerLinks.some(l => l.href === full)) {
      footerLinks.push({ text, href: full });
    }
  });

  // Blog/docs/content links
  $('main a[href], article a[href]').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    const text = $(el).text().trim();
    if (!text || text.length > 80 || text.length < 5) return;
    const full = href.startsWith('http') ? href : `${origin}${href.startsWith('/') ? '' : '/'}${href}`;
    if (
      full.startsWith(origin) &&
      !navLinks.some(l => l.href === full) &&
      !contentLinks.some(l => l.href === full) &&
      contentLinks.length < 15
    ) {
      contentLinks.push({ text, href: full });
    }
  });

  // Build the file
  const lines: string[] = [];

  lines.push(`# ${siteName}`);
  lines.push('');

  if (description) {
    lines.push(`> ${description}`);
    lines.push('');
  }

  lines.push(`${siteName} is a web application. The pages below are the most important for understanding what we do and how to use it.`);
  lines.push('');

  // Main pages section (from nav)
  if (navLinks.length > 0) {
    lines.push('## Core Pages');
    lines.push('');
    for (const link of navLinks.slice(0, 10)) {
      lines.push(`- [${link.text}](${link.href})`);
    }
    lines.push('');
  }

  // Content section (blog, docs)
  if (contentLinks.length > 0) {
    lines.push('## Content');
    lines.push('');
    for (const link of contentLinks.slice(0, 10)) {
      lines.push(`- [${link.text}](${link.href})`);
    }
    lines.push('');
  }

  // Legal section (from footer)
  const legalLinks = footerLinks.filter(l =>
    /privacy|terms|legal|cookie|about|contact|faq/i.test(l.text),
  );
  if (legalLinks.length > 0) {
    lines.push('## Optional');
    lines.push('');
    for (const link of legalLinks.slice(0, 6)) {
      lines.push(`- [${link.text}](${link.href})`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
