import type {Env} from '../../platform/env'

/** Opens the ticket for a signed-in teammate. The link itself grants nothing. */
export const ticketUrl=(env:Env,requestUrl:string,project:string,id:string)=>new URL(`/projects/${encodeURIComponent(project)}/conversations/${encodeURIComponent(id)}`,String(env.APP_ORIGIN||requestUrl)).href

export type SourceRow={source_product:string;source_ref:string|null;source_url:string|null}
/** The sending tool's own reference, in the shape it supplied on create. */
export const sourceReference=(row?:SourceRow|null)=>row?.source_ref?{product:row.source_product,ref:row.source_ref,url:row.source_url}:null
