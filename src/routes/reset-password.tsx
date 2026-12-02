import { withVisualEdits } from '../editor/VisualEditBoundary';
import { createFileRoute } from '@tanstack/react-router';
import { identityRoute } from '../ui/identity/installation-name';
import ResetPassword from '../ui/identity/ResetPassword';
export const Route=createFileRoute('/reset-password')({...identityRoute,component:withVisualEdits(ResetPassword)});
