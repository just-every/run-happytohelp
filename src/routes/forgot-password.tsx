import { withVisualEdits } from '../editor/VisualEditBoundary';
import { createFileRoute } from '@tanstack/react-router';
import { identityRoute } from '../ui/identity/installation-name';
import ForgotPassword from '../ui/identity/ForgotPassword';
export const Route=createFileRoute('/forgot-password')({...identityRoute,component:withVisualEdits(ForgotPassword)});
