import { installerContinuity } from './installer-continuity.ts'
import { grantMatchesPolicy } from './legacy-policy.ts'
import { effectIdentity, usesEffects } from './effect-admission.ts'
import { offers } from './capabilities.mjs'
import type { Principal, Runtime } from './types.ts'
import { revoked } from './execution.ts'
import { authenticate } from './credentials.ts'
import { isOwnKeyAgent, keyScopeHelp } from './own-keys.ts'
import { narrowPrincipal } from './principal.ts'
import { admit, admitLook, countLook, isLook } from './admission.ts'
import { policyRefusal, policyState } from './policy-store.ts'
import { answered } from './policy/document.ts'
import { decidePolicy } from './audit.ts'
import { callTool } from './pipeline.ts'
import { resourceAdmissionScope, resourceTool } from './resource-tool.ts'
import { describeTool } from './registry.ts'
import { subscriptions } from './subscriptions.ts'
import { advertisesNativeApprovalRead, callNativeApprovalRead, NATIVE_APPROVAL_READ_TOOL, nativeApprovalReadTool } from './native-approval-wire.ts'
import { cache, doorCapabilities, challenge, discovery, metaOf, parseRequest, protocolVersion, rpcError, rpcResult, toolResult, type Rpc } from './wire.ts'

const methods = ['server/discover', 'initialize', 'tools/list', 'tools/call', 'resources/templates/list', 'resources/read', 'prompts/list', 'prompts/get', 'subscriptions/listen']
function readGuard(rt: Runtime, rpc: Rpc, state: Awaited<ReturnType<typeof policyState>>, principal: Principal): Response | null {
  const refusal = policyRefusal(rt, state, ['standard'])
  if (refusal) return rpcError(rpc.id, -32000, refusal.code, 200, { code: refusal.code, ...refusal.fields })
  const decision = decidePolicy(rt,{ document: state.document, revision: state.revision, call: { specialist: principal.agent.specialist ?? null, agent: principal.agent.id, classes: [{ class: 'standard', facts: { measure: 1 } }] }, usageToday: () => 0 })
  return ['blocked', 'approval', 'unset'].includes(decision.result) ? rpcError(rpc.id, -32000, 'Read refused by policy', 200, { code: decision.result === 'blocked' ? 'policy_blocked' : decision.result === 'unset' ? 'policy_unset' : 'approval_required', revision: state.revision }) : null
}
export async function mcp(rt: Runtime, request: Request): Promise<Response> {
  if (request.method !== 'POST') return rpcError(null, -32600, 'Method not allowed', 405)
  const state = await policyState(rt), authenticated = await authenticate(rt.options, request, state.business)
  if (authenticated?.installerGrantId && usesEffects(state)) {
    const installer = await installerContinuity(rt,state,authenticated)
    if (installer) authenticated.grant = installer.grant
  }
  const principal = authenticated && await narrowPrincipal(rt, authenticated)
  // Challenge before reading the body or negotiating transport headers, even
  // for initialize. Keep resource metadata available at its well-known URL.
  if (!principal || principal.grant?.catalogue === 'rer-agent-classes/2' && !usesEffects(state)) return rpcError(null, -32001, 'Unauthorized', 401, undefined, challenge(rt))
  const rpc = await parseRequest(rt, request)
  if (rpc instanceof Response) return rpc
  if (revoked(state, principal) && rpc.method !== 'tools/call') return rpcError(rpc.id, -32001, 'Unauthorized', 401, undefined, challenge(rt))
  if (!methods.includes(rpc.method) && !rpc.method.startsWith('notifications/')) return rpcError(rpc.id, -32601, 'Method not found', 404)
  if (rpc.method === 'server/discover') return rpcResult(rpc, discovery(rt))
  if (rpc.method === 'initialize') return rpcResult(rpc, { protocolVersion: protocolVersion(request, rpc), capabilities: doorCapabilities(rt), serverInfo: { name: rt.options.name, version: rt.options.version ?? '1' }, instructions: discovery(rt).instructions })
  const approvalRead = rpc.method === 'tools/call' && rpc.params?.name === NATIVE_APPROVAL_READ_TOOL
  const look = rpc.method === 'tools/call' && isLook(rt, rpc.params?.name)
  const capacity = revoked(state, principal) ? 'revoked' : await (look ? admitLook : admit)(rt, principal)
  if (capacity === 'revoked' && (rpc.method !== 'tools/call' || approvalRead)) return rpcError(rpc.id, -32001, 'Unauthorized', 401, undefined, challenge(rt))
  if (typeof capacity === 'number') return rpcError(rpc.id, -32000, 'Capacity exceeded', 429, { code: 'rate_limited' }, { 'retry-after': String(capacity) })
  if (rpc.id === undefined) return new Response(null, { status: 202 })
  if (principal.ownerSponsor && (approvalRead || ['prompts/get', 'subscriptions/listen'].includes(rpc.method)))
    return rpcError(rpc.id, -32000, 'Insufficient scope', 403, { code: 'insufficient_scope' })
  if (approvalRead) return callNativeApprovalRead(rt, request, rpc, principal)
  const params = rpc.params ?? {}, meta = metaOf(rpc)
  const ownKey = rt.options.ownKeys && principal.source === 'local' && isOwnKeyAgent(principal.agent.id)
  if (rpc.method === 'tools/call') {
    const answer = await callTool(rt, String(params.name ?? ''), params.arguments, principal, 'mcp', meta.traceparent, undefined, params.requestState, meta['com.runeditrun/native-proof'])
    if (look && capacity === null && !answer.unrecorded) await countLook(rt, principal)
    if (answer.status === 401) return rpcError(rpc.id, -32001, 'Unauthorized', 401, { code: answer.result.code }, challenge(rt))
    if (answer.status === 409) return rpcError(rpc.id, -32000, 'Subject erasure in progress', 409, { code: answer.result.code })
    if (answer.status === 500) return rpcError(rpc.id, -32603, 'Tool execution failed', 500, { code: answer.result.code })
    if (answer.result.code === 'tool_not_found') return rpcError(rpc.id, -32602, 'Unknown tool', 400, { code: 'tool_not_found' })
    if (answer.status === 403) {
      const message = ownKey && answer.scope ? keyScopeHelp(rt.options, String(params.name), answer.scope) : 'Insufficient scope'
      return rpcError(rpc.id, -32000, message, 403, { code: 'insufficient_scope' }, challenge(rt, answer.scope))
    }
    return rpcResult(rpc, toolResult({ ...answer.result, ...(offers(rt.options.capabilities, 'resources') ? {} : { resources: undefined }) }, protocolVersion(request, rpc), meta['io.modelcontextprotocol/clientCapabilities'], params.requestState))
  }
  if (rpc.method === 'tools/list') {
    const effects = usesEffects(state)
    if (effects && principal.grant) {
      try { await effectIdentity(rt,state,principal) } catch { return rpcResult(rpc,{...cache,tools:[]}) }
    }
    const visible = policyRefusal(rt, state, []) ? [] : rt.tools.filter(tool => tool.exposure !== 'invoke' && (effects
      ? tool.effectPolicy?.surfaces.some(id => state.effectAdoption?.surfaces.includes(id) && (!principal.grant?.receiver || principal.grant.receiver.effects.some(effect => effect.surface === id))) && grantMatchesPolicy(state,principal) && principal.grant?.installation === rt.options.trust?.installationId && principal.scopes.includes(tool.scope)
      : (!(rt.options.scopedToolDiscovery || principal.ownerSponsor || ownKey) || principal.scopes.includes(tool.scope)) && tool.classes.every(cls => answered(state.document, cls))))
    const tools = [...visible.map(describeTool), ...(advertisesNativeApprovalRead(rt, request, state, principal, visible) ? [nativeApprovalReadTool] : [])]
      // By code point, as the conformance run orders names: a locale sort puts ai_replies before ai.read.
      .sort((a, b) => a.name < b.name ? -1 : 1)
    return rpcResult(rpc, { ...cache, tools })
  }
  if (rpc.method === 'resources/templates/list') {
    if (usesEffects(state)) {
      try { await effectIdentity(rt,state,principal) } catch { return rpcResult(rpc,{...cache,resourceTemplates:[]}) }
    }
    const resources = offers(rt.options.capabilities, 'resources') && !policyRefusal(rt, state, ['standard'])
      ? rt.options.resources ?? [] : []
    const resourceTemplates = resources
      .filter(resource => !usesEffects(state) || grantMatchesPolicy(state,principal) &&
        !!resource.effectSurface && state.effectAdoption?.surfaces.includes(resource.effectSurface) &&
        (!principal.grant?.receiver || principal.grant.receiver.effects.some(effect => effect.surface === resource.effectSurface)))
      .filter(resource => {
        const scope = resourceAdmissionScope(resource, usesEffects(state)), local = resource.localDiscoveryScope
        return (scope ? principal.scopes.includes(scope) : !principal.ownerSponsor) &&
          (!usesEffects(state) || !!resource.scope || principal.source === 'local') &&
          (principal.source !== 'local' || !local || principal.scopes.includes(local))
      })
      .sort((a, b) => a.uriTemplate.localeCompare(b.uriTemplate))
      .map(({ read: _read, classify: _classify, classes: _classes, scope: _scope, localDiscoveryScope: _localScope, effectSurface: _surface, ...resource }) => resource)
    return rpcResult(rpc, { ...cache, resourceTemplates })
  }
  if (rpc.method === 'prompts/list') return rpcResult(rpc, { ...cache, prompts: principal.ownerSponsor || usesEffects(state) || !offers(rt.options.capabilities, 'prompts') || policyRefusal(rt, state, ['standard']) ? [] : [...rt.options.prompts ?? []].sort((a, b) => a.name.localeCompare(b.name)).map(({ messages: _messages, ...prompt }) => prompt) })
  if (rpc.method === 'resources/read') {
    const uri = String(params.uri ?? ''), resource = resourceTool(rt, uri, principal)
    const answer = await callTool(rt, 'resources/read', { uri }, principal, 'mcp', meta.traceparent, resource, params.requestState)
    if (answer.status === 403) return rpcError(rpc.id, -32000, 'Insufficient scope', 403, { code: 'insufficient_scope' }, challenge(rt, answer.scope))
    if (['resource_unavailable', 'tool_not_found'].includes(answer.result.code ?? '')) return rpcError(rpc.id, -32602, 'Resource unavailable', 200, { code: answer.result.code })
    if (answer.result.outcome === 'pending') return rpcError(rpc.id, -32000, 'approval_required', 200, { code: 'approval_required', approval: answer.result.approval, requestState: answer.result.requestState, _meta: { 'com.runeditrun/decision': answer.result.decision } })
    if (answer.result.outcome !== 'done') return rpcError(rpc.id, -32000, answer.result.code ?? 'Read refused', answer.status ?? 200, { code: answer.result.code, ...answer.result.fields, _meta: { 'com.runeditrun/decision': answer.result.decision } })
    return rpcResult(rpc, { ...cache, ...answer.result.result as object, _meta: { 'com.runeditrun/decision': answer.result.decision, ...(answer.result.review ? { 'com.runeditrun/review': answer.result.review } : {}) } })
  }
  const optional = rpc.method === 'prompts/get' ? 'prompts' : rpc.method === 'subscriptions/listen' ? 'subscriptions' : null
  if (optional && !offers(rt.options.capabilities, optional)) return rpcError(rpc.id, -32000, 'Capability not declared', 200, { code: 'capability_not_declared', capability: optional })
  const refused = readGuard(rt, rpc, state, principal)
  if (refused) return refused
  if (rpc.method === 'prompts/get') {
    const prompt = rt.options.prompts?.find(prompt => prompt.name === params.name)
    if (!prompt) return rpcError(rpc.id, -32602, 'Prompt unavailable', 200)
    const args = params.arguments
    if (args !== undefined && (!args || typeof args !== 'object' || Array.isArray(args) || Object.values(args).some(value => typeof value !== 'string'))) return rpcError(rpc.id, -32602, 'Invalid prompt arguments', 200)
    return rpcResult(rpc, { ...cache, description: prompt.description, messages: prompt.messages((args ?? {}) as Record<string, string>) })
  }
  if (rpc.method === 'subscriptions/listen') return subscriptions(rt, request, rpc, principal)
  return rpcError(rpc.id, -32601, 'Method not found', 404)
}
