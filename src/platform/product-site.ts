import { createIsomorphicFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { domain } from '../../deploy-site.json';

const hostname = createIsomorphicFn().server(() => new URL(getRequest().url).hostname).client(() => window.location.hostname);

/** The address of the product's own public site when this page is served there, and null on every installation. A company's own copy is
 * never at that hostname, so it never names our address as its own. */
export const productSite = (): string | null => hostname() === domain ? `https://${domain}` : null;
/** The one address of a page, for search engines. An installation says nothing. */
export const canonicalLinks = (site: string | null, path: string) => site ? [{ rel: 'canonical', href: site + path }] : [];
