import { withVisualEdits } from '../editor/VisualEditBoundary';
import { createFileRoute } from '@tanstack/react-router';
import { identityRoute } from '../ui/identity/installation-name';
import VerifyEmail from '../ui/identity/VerifyEmail';
export const Route=createFileRoute('/verify-email')({...identityRoute,component:withVisualEdits(VerifyEmail)});
