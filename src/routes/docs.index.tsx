import { createFileRoute } from '@tanstack/react-router';
import { DocsPage } from '../ui/docs/DocsPage';
import { docsHead } from '../ui/docs/head';
import { productSite } from '../platform/product-site';
import { loadDocsPage } from '../ui/docs/load';

// The docs home: README.md, rendered at build time (docs/site.json lists every page).
export const Route = createFileRoute('/docs/')({
  loader: () => loadDocsPage('', productSite()),
  head: ({ loaderData }) => docsHead(loaderData),
  component: DocsHome,
});

function DocsHome() {
  const view = Route.useLoaderData();
  return <DocsPage {...view} productSite={!!view.site} />;
}
