import { verifyJws } from './credentials.ts'
import { error, json, ToolRefusal } from './errors.ts'
import { readNativeApproval } from './native-approval-read.ts'
import { pullBody } from './relay.ts'
import { CATALOGUE } from './policy/catalogue.ts'
import type { PolicyState, Principal, Runtime, ToolDefinition } from './types.ts'
import { challenge, protocolVersion, rpcError, rpcResult, toolResult, type Rpc } from './wire.ts'

export const NATIVE_APPROVAL_READ_PATH = '/api/rer/native-approval-read'
export const NATIVE_APPROVAL_READ_TOOL = 'native_approval.read'
/** Business asks for a first ask on its owner's own authority. Unsigned: it grants nothing and only picks the answer's form. */
const OWNER_AUTHORITY_HEADER = 'Rer-Native-Approval-Owner-Authority'
/** Business can carry a first ask past the policy it was opened under. Unsigned as well; every answer to it says that this door can too. */
export const POLICY_CHANGE_HEADER = 'Rer-Native-Approval-Policy-Change'
/** Business shows a request in the tool's own words. Unsigned as well: it only picks the answer's form. */
const BUSINESS_TODAY_HEADER = 'Rer-Business-Today'
const pullType = 'rer-native-approval-read+jwt'
const pullClaims = ['v', 'iss', 'aud', 'sub', 'business', 'manager', 'owner', 'approval', 'decision', 'jti', 'iat', 'exp']
const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0

export const nativeApprovalReadTool = {
  name: NATIVE_APPROVAL_READ_TOOL,
  title: 'Read native approval',
  description: 'Recover the approval for an original native call using its idempotency key.',
  inputSchema: {
    type: 'object', properties: { idempotency_key: { type: 'string', minLength: 1, maxLength: 200 } },
    required: ['idempotency_key'], additionalProperties: false,
  },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
}

function targetsInstallation(rt: Runtime, url: URL, path: string): boolean {
  return url.protocol === 'https:' && url.origin === rt.options.origin &&
    url.origin === rt.options.trust?.appOrigin && url.pathname === path
}

export async function relayNativeApproval(rt: Runtime, request: Request): Promise<Response> {
  const { trust, nativeApprovalRead } = rt.options
  if (!trust || !nativeApprovalRead?.length) return error('not_found', 404)
  if (request.method !== 'POST') return json({ code: 'method_not_allowed' }, 405, { allow: 'POST' })
  const url = new URL(request.url)
  if (!targetsInstallation(rt, url, NATIVE_APPROVAL_READ_PATH) || url.search || url.hash) return error('not_found', 404)
  const pull = await pullBody(request)
  if (pull === null) return error('native_approval_read_invalid')
  const value = await verifyJws(pull, pullType, trust.publicKeys)
  if (!value || Object.keys(value).length !== pullClaims.length || pullClaims.some(key => !Object.hasOwn(value, key))) {
    return error('native_approval_read_unauthenticated', 401)
  }
  const { v, iss, aud, sub, business, manager, owner, approval, decision, jti, iat, exp } = value
  const now = rt.now() / 1000
  if (v !== 1 || !nonempty(iss) || iss !== trust.issuer || aud !== trust.appOrigin || !nonempty(sub) || sub !== trust.installationId ||
    !nonempty(business) || !nonempty(manager) || !nonempty(owner) || !nonempty(approval) || !nonempty(decision) || !nonempty(jti) ||
    typeof iat !== 'number' || !Number.isSafeInteger(iat) || typeof exp !== 'number' || !Number.isSafeInteger(exp) ||
    !Number.isFinite(now) || iat > now || now >= exp || exp - iat > 60) return error('native_approval_read_unauthenticated', 401)
  try {
    const projection = await readNativeApproval(rt, { business, manager, owner, approval, decision,
      ownerAuthority: request.headers.get(OWNER_AUTHORITY_HEADER) === 'v1', policyChange: request.headers.get(POLICY_CHANGE_HEADER) === 'v1',
      describe: request.headers.get(BUSINESS_TODAY_HEADER) === 'v1' })
    return projection && rt.now() / 1000 < exp ? json({ ...projection, jti }) : error('native_approval_unavailable', 404)
  } catch (cause) {
    return error('native_approval_unavailable', cause instanceof ToolRefusal ? 404 : 503)
  }
}

function canUseNativeApprovalRead(rt: Runtime, request: Request, principal: Principal): boolean {
  const { grant } = principal, { trust } = rt.options
  return !!trust && targetsInstallation(rt, new URL(request.url), '/mcp') && principal.source === 'business' &&
    !!principal.consent && !!grant && grant.issuer === trust.issuer && grant.installation === trust.installationId &&
    grant.audience === trust.appOrigin + '/mcp' && grant.expires * 1000 > rt.now()
}

export function advertisesNativeApprovalRead(rt: Runtime, request: Request, state: PolicyState, principal: Principal, visible: readonly ToolDefinition[]): boolean {
  const { grant } = principal
  // Under /1 only the tool's held first sends are read; their digest is checked on each read.
  const policy = state.effectAdoption ? grant?.policyDigest === state.effectAdoption.document_sha256 : grant?.catalogue === CATALOGUE && rt.tools.some(tool => tool.standing)
  return policy && !!grant && grant.business === state.business && grant.seq === state.seq && grant.revision === state.revision &&
    visible.some(tool => principal.scopes.includes(tool.scope) && rt.options.nativeApprovalRead?.includes(tool.name)) &&
    canUseNativeApprovalRead(rt, request, principal)
}

/** The existing MCP door authenticates and admits the caller before this lookup. */
export async function callNativeApprovalRead(rt: Runtime, request: Request, rpc: Rpc, principal: Principal): Promise<Response> {
  if (!rt.options.nativeApprovalRead?.length) return rpcError(rpc.id, -32602, 'Unknown tool', 400, { code: 'tool_not_found' })
  if (!canUseNativeApprovalRead(rt, request, principal)) return rpcError(rpc.id, -32001, 'Unauthorized', 401, undefined, challenge(rt))
  const args = rpc.params?.arguments
  const key = args && typeof args === 'object' && !Array.isArray(args) && Object.keys(args).join() === 'idempotency_key'
    ? (args as { idempotency_key: unknown }).idempotency_key : undefined
  if (typeof key !== 'string' || !key.length || key.length > 200 || key.includes('\0')) {
    return rpcError(rpc.id, -32602, 'Invalid approval read arguments', 400, { code: 'invalid_arguments' })
  }
  try {
    const projection = await readNativeApproval(rt, { manager: principal.agent.id, key, principal })
    if (projection) return rpcResult(rpc, toolResult({ outcome: 'done', decision: null, result: projection }, protocolVersion(request, rpc), undefined))
  } catch (cause) {
    if (!(cause instanceof ToolRefusal)) return rpcError(rpc.id, -32603, 'Native approval unavailable', 503, { code: 'native_approval_unavailable' })
  }
  return rpcError(rpc.id, -32000, 'Native approval unavailable', 404, { code: 'native_approval_unavailable' })
}
