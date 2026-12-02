import { useLoaderData } from '@tanstack/react-router';
import { PRODUCT_NAME } from '../../modules/identity/installation-brand';
import { loadInstallationName } from './loaders';

/** Route options for a signed-out identity page: its loader reads the installation's name and its title carries it. */
export const identityRoute = {
    // The server function call itself can fail on client navigation; the page then keeps the product's name.
    loader: async () => ({ installationName: await loadInstallationName().catch(() => PRODUCT_NAME) }),
    head: ({ loaderData }: { loaderData?: { installationName?: string } }) => ({ meta: [{ title: loaderData?.installationName ?? PRODUCT_NAME }] }),
};

/** The name the page shows: the installation's own (identityRoute), else the product's. */
export function useInstallationName(): string {
    const data = useLoaderData({ strict: false }) as { installationName?: unknown } | undefined;
    return typeof data?.installationName === 'string' ? data.installationName : PRODUCT_NAME;
}
