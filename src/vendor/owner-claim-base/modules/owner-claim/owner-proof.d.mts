export const OWNER_CAN_SIGN_IN_HEADER: 'rer-owner-can-sign-in';
export const OWNER_PROOF_HEADER: 'rer-owner-proof';
export const OWNER_PROOF_SECRET: 'RER_OWNER_PROOF_SECRET';
export function validOwnerProofSecret(value: unknown): value is string;
/** `canSignIn` and `importSwitch` are the header values as sent; leave out what is not sent. */
export function ownerProof(secret: string, answer: { origin: string; canSignIn?: string; importSwitch?: string; body: string }): Promise<string>;
export function ownerAnswer(request: Request, value: unknown, options?: {
  headers?: HeadersInit;
  /** RER_OWNER_PROOF_SECRET as deployed; without it the answer carries no proof. */
  secret?: string;
  /** Whether the owner can sign in on the tool's own page now; undefined when the tool cannot tell. */
  canSignIn?: boolean;
}): Promise<Response>;
