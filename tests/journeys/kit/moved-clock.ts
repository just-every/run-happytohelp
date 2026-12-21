const modifiers:Array<[RegExp,(seconds:string)=>string]>=[
 [/\bunixepoch\(\)/g,at=>`unixepoch('now',${at})`],
 [/\bunixepoch\('subsec'\)/g,at=>`unixepoch('now','subsec',${at})`],
 [/\b(julianday|unixepoch|datetime)\('now'\)/g,at=>`$1('now',${at})`],
 [/\bstrftime\(('[^']*'),'now'\)/g,at=>`strftime($1,'now',${at})`],
]
// A request that arrives later: the Worker's clock and the time its SQL reads move together,
// so a deadline checked in code and one checked inside a write both see the same day.
export async function laterRequest<T>(env:{DB:D1Database},ahead:number,run:(DB:D1Database)=>Promise<T>):Promise<T>{
 if(!ahead)return run(env.DB)
 const at=`'+${ahead/1000} seconds'`,DB=env.DB,RealDate=Date
 const moved=(sql:string)=>modifiers.reduce((text,[pattern,replace])=>text.replace(pattern,replace(at)),sql)
 globalThis.Date=class extends RealDate{
  constructor(...args:unknown[]){super(...(args.length?args:[RealDate.now()+ahead]) as [number])}
  static now(){return RealDate.now()+ahead}
 } as DateConstructor
 try{
  return await run({prepare:(sql:string)=>DB.prepare(moved(sql)),batch:DB.batch.bind(DB),exec:(sql:string)=>DB.exec(moved(sql)),dump:()=>DB.dump()} as D1Database)
 }finally{globalThis.Date=RealDate}
}
