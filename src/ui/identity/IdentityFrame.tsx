import { HydrationUnit } from '../../vendor/base/hydration/unit';
import type { ReactNode } from 'react';
import { BrandLockup } from '../homepage/BrandLockup';
import { PRODUCT_NAME } from '../../modules/identity/installation-brand';
import { useInstallationName } from './installation-name';
import '../homepage/outfit.css';
import '../homepage/brand-tokens.css';
import './identity.css';

/** The public frame for sign-in, sign-up, recovery and invitation pages: the installation's name home (the HappyToHelp
 *  lockup until setup names it), one panel, a way back. A named installation credits HappyToHelp only in the footer.
 *  Sign-in and sign-up add a drawing beside the panel (below it on a phone). */
export default function IdentityFrame({ children, wide = false, drawing }: { children: ReactNode; wide?: boolean; drawing?: ReactNode }) {
    const name = useInstallationName(), named = name !== PRODUCT_NAME;
    return <div className="h2h-identity">
        <HydrationUnit><header className="id-header">{named ? <a className="id-company" href="/">{name}</a> : <BrandLockup home="/" />}</header></HydrationUnit>
        <HydrationUnit><main className={drawing ? 'id-main id-main--drawn' : 'id-main'}><div className={wide ? 'id-panel id-panel--wide' : 'id-panel'}>{children}</div>{drawing}</main></HydrationUnit>
        <HydrationUnit><footer className="id-footer"><a href="/">Back to home</a>{named && <span className="id-credit">Powered by {PRODUCT_NAME}</span>}</footer></HydrationUnit>
    </div>;
}
