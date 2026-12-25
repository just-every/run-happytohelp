import { canonicalLinks } from '../../platform/product-site';
import type { DocsView } from './types';

/** Title, description and font preload for a docs page. Without a page (a 404) the root's not-found head applies. */
export function docsHead(view: DocsView | undefined) {
  if (!view) return {};
  const { page, site = null } = view;
  return {
    meta: [
      { title: page.slug ? `${page.title} · HappyToHelp docs` : 'HappyToHelp docs' },
      { name: 'description', content: page.description },
    ],
    links: [...canonicalLinks(site, page.slug ? `/docs/${page.slug}` : '/docs'), { rel: 'preload', href: '/fonts/outfit/outfit-latin-wght-normal.woff2', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' as const }],
  };
}
