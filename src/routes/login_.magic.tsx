import { createFileRoute } from '@tanstack/react-router';
import { identityRoute } from '../ui/identity/installation-name';
import MagicLogin from '../ui/identity/MagicLogin';
export const Route = createFileRoute('/login_/magic')({ ...identityRoute, component: MagicLogin });
