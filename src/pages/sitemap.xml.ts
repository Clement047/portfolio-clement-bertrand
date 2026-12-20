import type { APIRoute } from 'astro';
import { indexablePaths, SITE_URL } from '../data/seo.js';

// One catalogue drives both page metadata and discovery. No fake lastmod dates.
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const GET: APIRoute = ({ site }) => {
  const base = site ?? new URL(SITE_URL);
  const urls = indexablePaths.map(path => '  <url><loc>' + escape(new URL(path, base).href) + '</loc></url>').join('\n');
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + '\n</urlset>\n', { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
