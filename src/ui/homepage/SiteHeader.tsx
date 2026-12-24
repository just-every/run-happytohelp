import { HydrationUnit } from '../../vendor/base/hydration/unit';
import { BrandLockup } from './BrandLockup';
import { docsUrl, sourceUrl } from './repository';

/** `home` is where the brand links: the in-page anchor on the homepage, `/` on other public pages. `current` marks the docs.
 * `productSite`: the public product site has no workspace to sign in to. */
export function SiteHeader({ home = '#top', current, productSite = false }: { home?: string; current?: 'docs'; productSite?: boolean }) {
  return <HydrationUnit><header className="site-header">
    <BrandLockup home={home} />
    <nav aria-label="Main navigation"><a href={docsUrl} aria-current={current === 'docs' ? 'true' : undefined}>Docs</a><a href={sourceUrl}>GitHub</a>{!productSite && <a href="/login">Sign in</a>}<a className="pill pill--ink" href={sourceUrl}>Get the code</a></nav>
  </header></HydrationUnit>;
}
