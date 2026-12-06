/** The specialist job: a granted agent reads one waiting conversation and the
 * company's own knowledge, then leaves its own words as an unsent reply. */
export const specialistJob = 'support-specialist'
export const specialistContextTool = 'happytohelp.drafts.context'
export const specialistWriteTool = 'happytohelp.drafts.write'
export const specialistScopes = [specialistContextTool, specialistWriteTool] as const
export const specialistResource = 'happytohelp://specialist-drafts/next'
/** The delegation identity's vocabulary for this job, beside support.drafts.prepare. */
export const specialistIdentityScope = 'support.drafts.write'
export const specialistTarget = (projectId:string) => `projects/${projectId}/specialist-drafts/next`
