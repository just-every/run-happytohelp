/** A statement that cannot write: retrying it after any transient D1 error repeats nothing. */
const selects=(sql:string|undefined)=>sql!==undefined&&/^\s*SELECT\b/i.test(sql)

// Only the binding's direct rate-limit refusal qualifies for a mutating statement.
// A transport error can wrap an earlier overload even if this attempt committed.
const refused=(error:unknown)=>error instanceof Error&&error.cause===undefined&&
 /^D1_ERROR: D1 DB is overloaded\. Too many resources consumed within a 10 second window\.?$/.test(error.message)

/** Observe each binding call, including a batch as one unit. Once a mutation has
 * started, only an explicit refusal can rule out effects from that attempt. */
export function observeD1(db:D1Database,retry:(error:unknown,select:boolean)=>Promise<boolean>=async()=>false){
 const raw=new WeakMap<object,D1PreparedStatement>(),sqls=new WeakMap<object,string>()
 const failures:unknown[]=[]
 let writes=0,uncertain=false
 const note=async<T>(run:(repeating:boolean)=>Promise<T>,select:boolean)=>{
  for(let attempt=0;;attempt++){
   if(!select)writes++
   try{return await run(attempt>0)}
   catch(error){
    const refusedWrite=!select&&refused(error)
    if(refusedWrite)writes--
    else if(!select)uncertain=true
    if((select||refusedWrite)&&await retry(error,select))continue
    if(failures.length<20)failures.push(error)
    throw error
   }
  }
 }
 const wrap=(input:D1Database,statement:D1PreparedStatement,sql:string,values:unknown[]=[]):D1PreparedStatement=>{
  const select=selects(sql)
  const first=async(...args:any[])=>note(repeating=>{
   let current=statement
   // Agent admission binds the minute before its identity upsert. A wait can
   // cross a boundary. Rebind all three minute parameters and fence the update
   // against a later window counted by a concurrent request.
   if(repeating&&/^UPDATE agent_door_agents SET requests=/i.test(sql)){
    const minute=Math.floor(Date.now()/60000)
    current=input.prepare(sql.replace(' RETURNING requests',' AND window<=? RETURNING requests'))
     .bind(minute,minute,values[2],minute,values[4],minute)
   }
   return (current.first as any)(...args)
  },select)
  const result={
   bind:(...params:unknown[])=>wrap(input,statement.bind(...params),sql,params),
   first,all:()=>note(()=>statement.all(),select),run:()=>note(()=>statement.run(),select),
   raw:(...args:any[])=>note(()=>(statement.raw as any)(...args),select),
  } as D1PreparedStatement
  raw.set(result,statement);sqls.set(result,sql);return result
 }
 const instrument=(input:D1Database):D1Database=>{
  const rebase=(input as any)[Symbol.for('happytohelp.d1.layer')]
  if(rebase)return rebase(instrument)
  return {prepare:(sql:string)=>wrap(input,input.prepare(sql),sql),
   batch:(statements:D1PreparedStatement[])=>note(()=>input.batch(statements.map(statement=>raw.get(statement)??statement)),statements.every(statement=>selects(sqls.get(statement)))),
   exec:(sql:string)=>note(()=>input.exec(sql),false),dump:()=>input.dump()} as unknown as D1Database
 }
 return {database:instrument(db),failures,get mayHaveWritten(){return writes>0},get uncertain(){return uncertain}}
}

/** A D1 error's kind (D1_ERROR, D1_EXEC_ERROR, ...) or the error's name: never its message, which can carry SQL or values. */
export const d1ErrorKind=(error:unknown)=>error instanceof Error?/^D1_[A-Z_]+:/.exec(error.message)?.[0].slice(0,-1)??error.name:typeof error

/** What D1 said, for a log: its own words, without what it repeats from the statement. It quotes a bound value or a
 * piece of SQL, and names an unknown column as typed, so those give way to "…". Any other error gives nothing. */
export function d1ErrorMessage(error:unknown){
 if(!(error instanceof Error)||!/^D1_[A-Z_]+:/.test(error.message))return undefined
 return error.message
  .replace(/(?<!\w)["'`](?:.*["'`]|.*$)/s,'…')
  .replace(/(no such column: )\S+/g,'$1…')
  .replace(/\S*@\S*/g,'…')
  .replace(/\s+/g,' ').slice(0,300)
}
