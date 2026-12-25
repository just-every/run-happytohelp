import { HydrationUnit } from '../../vendor/base/hydration/unit';
import { BrandLockup } from './BrandLockup';
import { docsUrl, installerUrl, licenseUrl, sourceUrl } from './repository';

/** `productSite`: the public product site, not an installation, says whose product this is. It has no workspace of its own: a reader
 * sets up a copy, and only somebody with an account on the hosted app signs in there. */
export function SiteFooter({ home = '#top', productSite = false }: { home?: string; productSite?: boolean }) {
  return <HydrationUnit><footer className="site-footer">
    <BrandLockup home={home} />
    <nav aria-label="Footer navigation">
      <a href={docsUrl}>Docs</a><a href={sourceUrl}>GitHub</a>
      {productSite ? <><a href={installerUrl}>Set up</a><a href="/login">Hosted account log in</a><a href="https://runeditrun.com/projects/happytohelp">On Run Edit Run</a><a href="https://justevery.com/happytohelp/">Part of JustEvery</a></>
        : <><a href="/projects">Workspace</a><a href="/setup">Set up</a><a href="/login">Log in</a></>}
      <a className="pill pill--outline" href={licenseUrl}>MIT licence</a>
    </nav>
  </footer></HydrationUnit>;
}
