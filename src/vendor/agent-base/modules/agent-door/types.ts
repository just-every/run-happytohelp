import type { Capability } from './capabilities.mjs'
import type { ToolRefusal } from './errors.ts'
import type { ClassFacts, ClassId } from './policy/catalogue.ts'
import type { Decision } from './policy/decide.ts'
import type { ApproverRef } from './policy/document.ts'
import type { PolicyDocument } from './policy/document.ts'

export type JsonSchema = boolean | { [key: string]: unknown }
export interface JsonSchemaObject { type: 'object'; properties?: Record<string, JsonSchema>; required?: string[]; [key: string]: unknown }
export interface Person { id: string; email: string; name: string; role: string; active: boolean }
export interface Agent { id: string; name: string; specialist?: string | null }
/** Where admission came from: a signed Business token, or the seed's own credential. Embedded invocations carry none. */
export type PrincipalSource = 'business' | 'local'
export interface EffectGrant {
  receiver?: import('./receiver-qualification.ts').ReceiverClaim
  subject: string; email: string; issuer: string; audience: string; business: string; installation: string
  expires: number; seq: number; revision: number; policyDigest: string; catalogue: 'rer-agent-classes/1' | 'rer-agent-classes/2'
}
export interface Principal { ownerSponsor?: string; installerGrantId?: string; grant?: EffectGrant; person: Person; agent: Agent; source?: PrincipalSource; scopes: string[]; clientId?: string; consent?: string; nativeProof?: { kind: string; reference: string }; operationId?: string; idempotencyKey?: string | null; continuationItemId?: string }
export interface PeopleAdapter {
  sponsor(claims: { sub: string }): Promise<Person | null>
  person(id: string): Promise<Person | null>
  session(request: Request): Promise<Person | null>
  /** Whether this session shows that its person is there; when it does not, it reads and never decides. See ADOPTING.md. */
  provesPerson?(request: Request): Promise<boolean>
  businessRole?(person: Person): 'owner' | 'editor' | null
  businessMember?(person: Person): Promise<{ id: string; role: 'owner' | 'editor' | null } | null>
  /** Reads the durable Business stop state; see README.md, Wire and authority, for the stop contract.
   * The subject mapping in sponsor() must survive a stop so signed policy remains adoptable. */
  businessStopped(): Promise<boolean>
}
export interface Trust { issuer: string; installationId: string; appOrigin: string; publicKeys: Record<string, JsonWebKey> }
export interface ClassAndFacts { class: ClassId; facts: ClassFacts }
export interface PreparedBy { agent: { id: string; name: string }; for: { id: string; name: string }; label: string }
export type EventActor = ({ kind: 'agent' } & PreparedBy) | { kind: 'person'; person: { id: string; name: string } } | { kind: 'business' }
export interface AgentEvent { id: string; type: string; uri: string; actor: EventActor; at: string; [key: string]: unknown }
export interface ToolContext {
  /** Native writes under an attested sponsor include this live SELECT in their transaction. */
  readonly ownerSponsorGuard?: import('./owner-sponsor.ts').SponsorGuard
  readonly grant?: Readonly<EffectGrant>
  readonly db: D1Database
  readonly person: Readonly<Person>; readonly agent: Readonly<Agent>
  readonly consent?: string; readonly scopes: readonly string[]; readonly clientId?: string
  readonly operationId: string; readonly idempotencyKey: string | null
  readonly continuationItemId?: string
  /** Present during tool execution, for native transactions that fence the policy decision. */
  readonly decidedPolicy?: Readonly<{ source: 'business' | 'local'; revision: number }>
  readonly nativeProof?: Readonly<{ kind: string; reference: string }>
  readonly actor: { readonly agent: Readonly<PreparedBy['agent']>; readonly for: Readonly<PreparedBy['for']>; readonly label: string }
  readonly seed: string; readonly origin: string; readonly door: 'mcp' | 'embedded'
  readonly approvers: readonly Readonly<{ id: string; name: string }>[]
  readonly now: () => number
  readonly emit: (type: string, uri: string, data?: Record<string, unknown>) => void
  /** The owner's standing approval this call sends under. Native writes assert it in their own transaction. */
  readonly standing?: Readonly<import('./effect-types.ts').EffectGuard & { standing: string }>
  /** True while the person's yes this call carries out is still this call's (interrupted.ts). Native writes assert it in their own
   * transaction, so a run whose yes was given back writes nothing. */
  readonly held?: Readonly<import('./effect-types.ts').EffectGuard>
}
export interface NativeTarget { kind: string; id: string }
export interface InvocationIdentity {
  person: Pick<Person, 'id'>; agent: Agent; scopes: readonly string[]; clientId?: string; consent?: string
  /** Resume a native queue item using its door-issued admission identity. */
  operationId?: string
}

export interface ApprovalSummary {
  target?: { id?: string; name?: string; email?: string }; recipients?: string[]
  amount?: { value: number; currency: string }; payee?: string; role?: string; items?: string[]
}
export type ApprovalDisplaySummary = (ApprovalSummary | { arguments: Record<string, unknown> } | { uri: string }) & { nativeTarget?: NativeTarget; company_policy?: CompanyPolicyDecision }
export interface UndoContext {
  db: D1Database; person: Person; agent: null; actor: { kind: 'person'; person: { id: string; name: string }; label: string }
  seed: string; origin: string; now(): number; door: 'mcp' | 'embedded'
  emit(type: string, uri: string, data?: Record<string, unknown>): void
}
export interface ToolDefinition {
  effectPolicy?: import('./effect-types.ts').EffectPolicy
  /**
   * Customer-reaching kinds: the first call of a kind waits for the owner's yes on the exact words, even where his
   * policy lets it run, and his yes stands for the kind until he takes it back. `words` is the sentence his first
   * ask shows for each kind; `kind` names the kind this call sends, or null when it reaches no customer. `relay: false`
   * keeps the kinds off Business's signed standing read: the owner sees and takes them back on the tool's own page.
   * `standsOnly: true`: what the call sets off runs under the standing approval itself, so a yes to one call alone cannot do it.
   * `ends`: his yes stands until a last day he sees and may change before he says yes: `days` from now unless he picks another of `choices`.
   * `once: true`: a yes never stands for these kinds, whatever the policy allows.
   */
  standing?: { words: Readonly<Record<string, string>>; relay?: boolean; standsOnly?: true; once?: true; ends?: { days: number; choices: readonly number[] }; kind(args: Record<string, unknown>, ctx: ToolContext, classes: readonly ClassAndFacts[]): string | null | Promise<string | null> }
  name: string; title: string; description: string; scope: string; readOnly: boolean
  /** Only invoke may call this tool; omitted keeps MCP discovery and calls. */
  exposure?: 'invoke'
  inputSchema: JsonSchemaObject; outputSchema: JsonSchema; classes: ClassId[]; clauses: string[]
  /** Always enforce current native authority. On completed replay, use the
   * recorded effect facts instead of requiring consumed preparation state. */
  classify(args: Record<string, unknown>, ctx: ToolContext, completed?: readonly ClassAndFacts[]): ClassAndFacts[] | Promise<ClassAndFacts[]>
  /** What the tool itself adds to a call before it is classified, decided once, when the call first arrives. It is saved with the call:
   * a person approves it, and a repeat of the call gets it back. Arguments the schema does not declare can only come from here. */
  amend?(args: Record<string, unknown>, ctx: ToolContext): Promise<Record<string, unknown>>
  run(args: Record<string, unknown>, ctx: ToolContext): Promise<{ result: unknown; resources?: Array<{ uri: string; name: string }>; undo?: unknown }>
  /** Read the public result from a native witness committed in the same D1 transaction as the mutation.
   * The context carries the retained operation ID. Return null when the witness is absent.
   * Recovery is read-only and does not reconstruct resources or Undo data. */
  committedResult?(args: Record<string, unknown>, ctx: ToolContext): Promise<unknown | null>
  /** What the tool's own records say of a run that a person's yes began and that never reported back: its public result, the
   * `refusal` it ended with, 'nothing' where they prove that it wrote nothing, or null where they cannot say. It only reads. After an erasure an empty record proves nothing.
   * Without it the door asks `committedResult`, which can only prove that the act was done. `since`: when the yes was given. */
  reconcile?(args: Record<string, unknown>, ctx: ToolContext, since: number): Promise<{ result: unknown; resources?: Array<{ uri: string; name: string }> } | { refusal: ToolRefusal } | 'nothing' | null>
  revisionType?: 'integer' | 'number' | 'string'
  revision?(args: Record<string, unknown>, ctx: ToolContext): Promise<string | number | null>
  summary?(args: Record<string, unknown>, ctx: ToolContext): ApprovalSummary | Promise<ApprovalSummary>
  target?(args: Record<string, unknown>, ctx: ToolContext): NativeTarget | null | Promise<NativeTarget | null>
  /** Resolve persisted native queue identity, bound to its originating admission. */
  continuationItem?(args: Record<string, unknown>, ctx: ToolContext): { id: string; operationId: string } | null | Promise<{ id: string; operationId: string } | null>
  undo?(saved: unknown, ctx: UndoContext): Promise<void>
  authority?: 'none' | ((args: Record<string, unknown>, ctx: ToolContext) => Promise<{ subject: string; widens: boolean } | null>)
  effect?: { kind: 'record'; justification: string }
  proof?: 'native'; proofKind?: string
  widens?: false; narrowing?: { effect: 'revoke' | 'narrow'; target: string | string[] }
  untrusted?: boolean
  /** For a read that a program repeats to learn whether there is work: true when this answer holds none. Such an answer, where the
   * policy lets the read run by itself, writes nothing: no audit row, no usage. Any other answer is recorded like every call. */
  empty?(result: unknown): boolean
}
export type ResourceContext = Principal & Pick<ToolContext, 'ownerSponsorGuard'> & { db: D1Database }
export interface ResourceDefinition {
  uriTemplate: string; name: string; description?: string; mimeType?: string; scope?: string; classes: ClassId[]
  /** Stable qualified surface for a side-effect-free native resource read. */
  effectSurface?: string
  /** Additional scope for a local credential to list this resource template. */
  localDiscoveryScope?: string
  classify(record: { json?: unknown; text?: string }, ctx: ResourceContext): ClassAndFacts[] | Promise<ClassAndFacts[]>
  read(uri: string, ctx: ResourceContext): Promise<{ json?: unknown; text?: string; untrusted?: boolean } | null>
}
export type CompanyPolicyDecision =
  | { decision: 'allow'; rule: string; revision: string }
  | { decision: 'deny'; rule: string; revision: string }
  | { decision: 'hold'; rule: string; revision: string; approvers: ApproverRef[]; wait: string }
type Immutable<T> = T extends object ? { readonly [K in keyof T]: Immutable<T[K]> } : T
export type CompanyPolicyInput = Immutable<{
  tool: string; args: Record<string, unknown>; classes: ClassAndFacts[]; target: NativeTarget | null; policy: Decision
}>
export type CompanyPolicyContext = Pick<ToolContext, 'db' | 'person' | 'agent' | 'consent' | 'scopes' | 'clientId' | 'operationId' | 'idempotencyKey' | 'seed' | 'origin' | 'now' | 'door'>
/** A job the tool lets its installing agent grant itself; scopes must be ones the door serves. */
export interface InstallerJob { id: string; title: string; scopes: string[]; specialist?: string | null }
export interface InstallerGrantOptions {
  renewalGuard?(grantId: string): Promise<import('./effect-types.ts').EffectGuard | null>
  /** Public P-256 JWKs by kid, set only by whoever deploys the installation; null or empty keeps the door dark. */
  keys: Record<string, JsonWebKey> | null
  /** The native person every installer grant acts for, normally the installation's current owner. */
  sponsor(): Promise<Person | null>
  jobs: InstallerJob[]
}
export interface AgentDoorOptions {
  /** Native tools whose original approval can be referred to its named owner. */
  presentPage?(rt: Runtime, request: Request, person: Person | null): Promise<Response>
  presentSummary?(tool: string, summary: ApprovalDisplaySummary): Promise<ApprovalSummary | undefined>
  nativeApprovalRead?: readonly string[]
  /** The native approval read of a request that `companyPolicy` holds. Without it such a request cannot be read from outside. */
  companyHoldRead?(rt: Runtime, record: import('./native-approval-record.ts').NativeRecord, lookup: import('./native-approval-record.ts').NativeLookup): Promise<object | null>
  policySeed?: string
  requireLocalPolicy?: boolean
  /** Keep a native edition's scoped v1 tool discovery. */
  scopedToolDiscovery?: boolean
  erasure?: import("./erasure.ts").AgentErasureOptions
  seed: string; name: string; specialist: string; version?: string; db: D1Database; origin: string; trust: Trust | null
  capabilities?: readonly Capability[]
  tools: ToolDefinition[]; resources?: ResourceDefinition[]
  prompts?: Array<{ name: string; title?: string; description: string; clauses?: string[]; messages(args: Record<string, string>): unknown[] }>
  notTools?: Array<{ clauses: string[]; reason: 'device' | 'screen' | 'connector' | 'import-door' | 'installation' }>
  people: PeopleAdapter
  ownerSponsor?: import('./owner-sponsor.ts').OwnerSponsorOptions
  effectAuthority?(business: string, installation: string): Promise<{owner: string; receiverOwnerId?: string; guard: import('./effect-types.ts').EffectGuard} | null>
  receiverQualification?: import('./receiver-qualification.ts').ReceiverQualification
  /** This edition already uses the rerg_ format for its own registered keys. Only applies without a Base installer. */
  nativeInstallerTokenFormat?: boolean
  nativeInstaller?(principal: Principal, grantId: string): Promise<{
    installer: InstallerGrantOptions; agentId: string; scopes: string[]; guard: import('./effect-types.ts').EffectGuard
  } | null>
  installer?: InstallerGrantOptions
  localCredentials?(request: Request): Promise<{ sponsor: { id: string }; agent: Agent; scopes: string[]; clientId?: string; installerGrantId?: string } | null>
  nativeProof?: {
    handoff(input: { kind: string; tool: string; principal: Principal }): string | Promise<string>
    verify(input: { kind: string; tool: string; args: Record<string, unknown>; principal: Principal; reference: string }): Promise<boolean>
  }
  /** Read-only native rule evaluation; may only restrict the class policy. */
  companyPolicy?: { /** A call it says nothing about is decided and recorded as if there were none. */ applies?(tool: string, args: Readonly<Record<string, unknown>>): boolean; decide(input: CompanyPolicyInput, ctx: CompanyPolicyContext): CompanyPolicyDecision | Promise<CompanyPolicyDecision> }
  currentScopes?(principal: Principal): Promise<string[]>
  /** Whether the Business enters this tool or only asks (modules/business-access). Leave it out in an app without that gate. */
  businessAccess?: 'enter' | 'ask' | 'ask-with-words'
  /** What else ends when the Business may only ask, in one or two sentences for its owner. rer prints it. */
  businessAccessEnds?: string
  /** A section of the app's own on Agents, for its owner. */
  ownerSection?(): string | Promise<string>
  paths?: string[]; limits?: { requestsPerMinute?: number; maxBodyBytes?: number }
  onEvent?(event: AgentEvent): void | Promise<void>; now?(): number
}
export interface DecisionMeta { company_policy?: CompanyPolicyDecision; id: string; disposition: string; revision: number | null; classes: Array<{ class: string; facts: object; rule: string | null; do: string }> }
export interface CallResult {
  outcome: 'done' | 'pending' | 'refused'; code?: string; result?: unknown; decision: DecisionMeta | null
  fields?: Record<string, unknown>; resources?: Array<{ uri: string; name: string }>; review?: { id: string }
  approval?: { id: string; url: string; expires_at: string }; receipt?: Record<string, unknown>; requestState?: string; untrusted?: boolean; execution_id?: string
}
export interface AgentDoor {
  handle(request: Request): Promise<Response | null>
  invoke(name: string, args: Record<string, unknown>, who: InvocationIdentity, proofReference?: string): Promise<CallResult>
  emit(event: { type: string; uri: string; person: Person; data?: Record<string, unknown> }): Promise<void>
}
export interface PolicyState {
  effectAdoption?: {owner:string; document_sha256:string; surfaces:string[]; bindings?:string[]; binding_epoch?:number; predecessor?: {
    seq: number; revision: number; document_sha256: string; document: PolicyDocument
    revoked?: {agents: string[]; consents: string[]}
  }}
  business: string | null; seq: number | null; revision: number | null; paused: boolean; localPaused: boolean
  revoked: { agents: string[]; consents: string[] }; document: PolicyDocument | null; expires: number | null; iat: number | null
}
export interface Runtime {
  options: AgentDoorOptions; tools: ToolDefinition[]; now(): number
}
