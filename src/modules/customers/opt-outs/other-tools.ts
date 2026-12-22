import type {Env} from '../../../platform/env'
import {sameAddress} from '../do-not-write'

/** The other tools this person told never to write to them. Taking the mark back here does not reach
 * them, so whoever takes it back is told their names. */
export async function otherTools(env:Env,projectId:string,contactId:string):Promise<string[]>{
 const rows=(await env.DB.prepare(`SELECT DISTINCT json_extract(o.value,'$.tool') tool FROM contacts ct JOIN contacts marked ON marked.id=ct.id OR ${sameAddress('ct')}
  JOIN json_each(marked.metadata_json,'$.opt_outs') o WHERE ct.project_id=? AND ct.id=? AND json_extract(o.value,'$.scope')='everything' ORDER BY tool`).bind(projectId,contactId).all<{tool:string}>()).results
 return rows.map(row=>row.tool)
}
