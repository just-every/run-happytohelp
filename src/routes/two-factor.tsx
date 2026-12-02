import { createFileRoute } from '@tanstack/react-router';
import { identityRoute } from '../ui/identity/installation-name';
import TwoFactor from '../ui/identity/TwoFactor';
export const Route = createFileRoute('/two-factor')({ ...identityRoute, component: TwoFactor });
