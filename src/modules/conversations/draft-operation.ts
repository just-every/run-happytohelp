/** The door's decision owns one native draft operation, including a held retry. */
export const draftOperationPrefix = 'agent-draft:'
export const draftOperationUri = (projectId:string, operationId:string) =>
  `happytohelp://projects/${projectId}/operations/${encodeURIComponent(operationId)}`
