// Static source pages for rer. The router composes the approved homepage with
// current docs; its /run and /contract come directly from this build.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Homepage from '../ui/homepage/Homepage'
import { DocsPage } from '../ui/docs/DocsPage'
import { buildSite } from '../ui/docs/build/site'
import { contractPageHtml } from './base/contract-page'
import { runPageHtml, siteNotFoundHtml, type SiteBuild, type SiteContext } from './base/run-site'
import { hostingPageHtml } from './base/hosting-page'
import { identity } from './identity'
import { run } from './run'
import { sitemapPage, withCanonical } from './sitemap'
import { withReleaseHosting, withReleaseLaunch } from './release-launch'

export function sitePages({ contract, hosting = null, styles = [] }: Partial<SiteContext> = {}): SiteBuild {
  const docs = buildSite(process.cwd())
  if (docs.problems.length) throw Error(docs.problems.join('\n'))
  const document = (body: string, title: string) => '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + `<title>${title}</title>` + styles.map(href => `<link rel="stylesheet" href="${href}">`).join('') + '</head><body>' + body.replace(/href="\/(contact|login|projects|setup|downloads(?:\/[^"]*)?)"/g, (_, path: string) => `href="https://happytohelp.com/${path}"`) + '</body></html>'
  const pages = [
    { path: '/', html: document(renderToStaticMarkup(createElement(Homepage, { productSite: true })), 'HappyToHelp — Customer Support, Solved.') },
    ...docs.pages.map(page => ({ path: page.href, html: document(renderToStaticMarkup(createElement(DocsPage, { page, sections: docs.sections, repository: docs.repository, version: 0, productSite: true })), 'HappyToHelp docs') })),
    { path: '/run', html: withReleaseLaunch(runPageHtml(identity, run, contract)) },
    { path: '/docs/hosting', html: withReleaseHosting(hostingPageHtml(identity, run, hosting, contract)) },
    ...(contract ? [{ path: '/contract', html: contractPageHtml(identity, run, contract) }] : []),
    { path: '/404', html: siteNotFoundHtml(identity, run, contract) },
  ].map(withCanonical)
  return {
    pages: [...pages, sitemapPage(pages.map(page => page.path))],
    assets: ['rer-theme.css', 'fonts/fonts.css', 'fonts/outfit', 'homepage/media/brands'],
  }
}
