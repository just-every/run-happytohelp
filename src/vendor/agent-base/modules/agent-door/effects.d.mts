import type { ClassAndFacts } from './types.ts'
export function planDigest(plan: object): Promise<string>
export function policyClasses(principal: object, plan: object): Promise<ClassAndFacts[]>
