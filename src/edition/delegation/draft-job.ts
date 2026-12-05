/** A connected application names a native job. Record selection stays inside HappyToHelp. */
export const draftJobScope = 'support.drafts.prepare'
export const draftJobTool = 'happytohelp.drafts.prepare'
export const draftJobTarget = (projectId:string) => `projects/${projectId}/draft-jobs/next`

export function isDraftJobGrant(projectId:string, scopes:readonly string[], targets:readonly string[]) {
 return scopes.length===1 && scopes[0]===draftJobScope &&
  targets.length===1 && targets[0]===draftJobTarget(projectId)
}
