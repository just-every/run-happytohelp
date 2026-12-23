/** A status is kept under its own ticket, so the statuses of one ticket are found together by key. */
export const statusTarget=(conversation:string,sourceId:string)=>`${conversation}/${sourceId}`

/** The time in its own desk of the newest state an import holds for each of these tickets: the ticket as it first came,
 * or a status brought since. An older file imported later carries an older time and must not put a ticket back. */
export async function newestStates(db:D1Database,project:string,conversations:string[]){
 const rows=(await db.prepare(`SELECT wanted.value id,
  (SELECT json_extract(o.source_json,'$.updated_at') FROM move_in_origins o WHERE o.project_id=?1 AND o.target_kind='conversation' AND o.target_id=wanted.value) imported,
  (SELECT max(json_extract(o.source_json,'$.at')) FROM move_in_origins o WHERE o.project_id=?1 AND o.target_kind='status' AND o.target_id>wanted.value||'/' AND o.target_id<wanted.value||'0') status
  FROM json_each(?2) wanted`).bind(project,JSON.stringify([...new Set(conversations)])).all<{id:string;imported:string|number|null;status:number|null}>()).results
 // Intercom gives its times in Unix seconds.
 return new Map(rows.map(({id,imported,status})=>[id,Math.max(typeof imported==='number'?imported*1000:Date.parse(imported??'')||0,status??0)]))
}
