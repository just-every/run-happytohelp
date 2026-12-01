import { withVisualEdits } from '../editor/VisualEditBoundary';
import { createFileRoute } from '@tanstack/react-router';
import ConfirmEmail from '../ui/identity/ConfirmEmail';
export const Route=createFileRoute('/confirm-email')({component:withVisualEdits(ConfirmEmail)});
