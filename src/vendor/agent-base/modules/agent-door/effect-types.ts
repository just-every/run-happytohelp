import type { Person, ToolContext, ToolDefinition } from './types.ts'

export interface Continuation { tool: string; item: string; approvedSurface?: string }
export interface EffectPlan {
  surfaceId: string
  surface: 'business-tool' | 'business-control' | 'incumbent'
  operation: 'ordinary' | 'import-apply' | 'import-undo'
  complete: true
  effects: Array<{kind: string; [key: string]: unknown}>
  evidence: Record<string, unknown>
  import?: Record<string, unknown>
  continuations?: Continuation[]
}
export interface EffectGuard { sql: string; values: Array<string | number | null> }
export interface EffectFence extends EffectGuard {
  plan: EffectPlan; fingerprint: string
  /** The owner's standing approval this send relies on instead of a per-call approval; the guard already asserts it is active. */
  standing?: string
}
export interface EffectPolicy {
  surfaces: string[]
  /**
   * Customer-send surfaces whose first owner approval may stand for the kind, each with the plain sentence his
   * first ask shows (what his yes sends and that it lets the manager send this kind from now on until he takes it back).
   */
  standing?: Readonly<Record<string, string>>
  /** Opt in to a named native owner's direct response. Bind native identity, target and evidence at commit. */
  ownerResponse?(args: Record<string, unknown>, ctx: ToolContext, owner: Person): Promise<EffectGuard | null>
  prepare(args: Record<string, unknown>, ctx: ToolContext): Promise<EffectPlan>
  execute(args: Record<string, unknown>, ctx: ToolContext, fence: EffectFence): ReturnType<ToolDefinition['run']>
}
export interface EffectBinding {
  fingerprint: string
  surface: string
  policyDigest: string
  seq: number
  owner: string
  leaseExpiresAt?: number
  nativeOwner?: string
  ownerResponse?: 'named-native-owner'
  installerGrantId?: string
  grant: import('./types.ts').EffectGrant
  continuations: Continuation[]
  dispatchFingerprint?: string
  nativeClasses: import('./types.ts').ClassAndFacts[]
}
