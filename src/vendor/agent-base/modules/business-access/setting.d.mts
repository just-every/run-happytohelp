export type AskMode = 'ask' | 'ask-with-words';
export type BusinessLink = Record<string, string>;
export interface Ask {
  mode: AskMode; carriesWords: boolean; since: number; link: BusinessLink | null;
  trust: { issuer: string; installationId: string; appOrigin: string; publicKeys: Record<string, JsonWebKey> } | null;
}
export const BUSINESS_ASK: 'RER_BUSINESS_ASK';
export const BUSINESS_ACCESS: 'RER_BUSINESS_ACCESS';
export const businessAccessValues: readonly (AskMode | 'enter')[];
export const BUSINESS_ACCESS_HEADER: 'Rer-Business-Access';
export const linkNames: readonly string[];
export function askSetting(link: Record<string, string | undefined>, setting: { carriesWords?: boolean; since: number }): string;
export function changedAccess(bindings: string[], vars?: Record<string, string | undefined>): AskMode | 'enter' | undefined;
export function readAsk(value: unknown): Ask | null;
export function accessSecret(access: AskMode, since: number): string;
export function underAccessSetting<E extends object>(env: E): E;
