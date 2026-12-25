// The product site's own list of pages, at the domain in deploy-site.json. An installed app has no sitemap.
import { domain } from '../../deploy-site.json'

const address = (path: string) => `https://${domain}${path}`
/** Built with the site, but not published there: happytohelp.com serves the app's own docs, which have no such page. */
const unpublished = ['/404', '/docs/hosting']

export const withCanonical = (page: { path: string; html: string }) => page.path === '/404' ? page
  : { ...page, html: page.html.replace('</title>', () => `</title><link rel="canonical" href="${address(page.path)}">`) }

export const sitemapPage = (paths: string[]) => ({ path: '/sitemap.xml', html: '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + paths.filter(path => !unpublished.includes(path)).map(path => `<url><loc>${address(path)}</loc></url>\n`).join('') + '</urlset>\n' })
