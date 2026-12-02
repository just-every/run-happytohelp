import { withVisualEdits } from '../editor/VisualEditBoundary';
import { createFileRoute } from '@tanstack/react-router';
import { identityRoute } from '../ui/identity/installation-name';
import AcceptInvitation from '../ui/identity/AcceptInvitation';
export const Route=createFileRoute('/accept-invitation')({...identityRoute,component:withVisualEdits(AcceptInvitation)});
