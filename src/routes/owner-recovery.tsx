import { createFileRoute } from '@tanstack/react-router';
import { identityRoute } from '../ui/identity/installation-name';
import OwnerRecovery from '../ui/identity/OwnerRecovery';
export const Route = createFileRoute('/owner-recovery')({ ...identityRoute, component: OwnerRecovery });
