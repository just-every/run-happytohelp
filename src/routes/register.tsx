import { withVisualEdits } from '../editor/VisualEditBoundary';
import { createFileRoute } from '@tanstack/react-router';
import { identityRoute } from '../ui/identity/installation-name';
import Register from '../ui/identity/Register';
export const Route=createFileRoute('/register')({...identityRoute,component:withVisualEdits(Register)});
