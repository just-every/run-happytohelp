/** The specialist job: a granted agent reads one waiting conversation and the
 * company's own knowledge, then leaves its own words as an unsent reply. */
export const specialistJob = 'support-specialist'
export const specialistContextTool = 'happytohelp.drafts.context'
export const specialistWriteTool = 'happytohelp.drafts.write'
export const specialistScopes = [specialistContextTool, specialistWriteTool] as const
export const specialistResource = 'happytohelp://specialist-drafts/next'
/** Discovery lists at most this many waiting conversations, so one the caller holds never blocks the rest. */
export const specialistWaitingLimit = 10
/** The delegation identity's vocabulary for this job, beside support.drafts.prepare. */
export const specialistIdentityScope = 'support.drafts.write'
export const specialistTarget = (projectId:string) => `projects/${projectId}/specialist-drafts/next`

/** A connected application may hold the same job through native consent: exactly this scope and target. */
export function isSpecialistGrant(projectId:string, scopes:readonly string[], targets:readonly string[]) {
 return scopes.length===1 && scopes[0]===specialistIdentityScope &&
  targets.length===1 && targets[0]===specialistTarget(projectId)
}
