import { withVisualEdits } from '../editor/VisualEditBoundary';
import { createFileRoute } from '@tanstack/react-router';
import { identityRoute } from '../ui/identity/installation-name';
import Login from '../ui/identity/Login';
export const Route=createFileRoute('/login')({...identityRoute,component:withVisualEdits(Login)});
