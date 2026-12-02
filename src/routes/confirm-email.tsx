import { withVisualEdits } from '../editor/VisualEditBoundary';
import { createFileRoute } from '@tanstack/react-router';
import { identityRoute } from '../ui/identity/installation-name';
import ConfirmEmail from '../ui/identity/ConfirmEmail';
export const Route=createFileRoute('/confirm-email')({...identityRoute,component:withVisualEdits(ConfirmEmail)});
