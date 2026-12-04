import {lstat,readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {pathToFileURL} from 'node:url'

const LOCK_WAIT_MS=5000
const SIDECARS=['-journal','-wal','-shm']

async function conversationDatabases(persist){
 const base=join(persist,'v3','do')
 const databases=new Map()
 const namespaces=await readdir(base,{withFileTypes:true}).catch(error=>{
  if(error.code==='ENOENT')return []
  throw error
 })
 for(const namespace of namespaces){
  if(!namespace.name.endsWith('-ConversationSocket'))continue
  const directory=join(base,namespace.name)
  if(!namespace.isDirectory())throw new Error(`Invalid fixture storage directory: ${directory}`)
  for(const entry of await readdir(directory,{withFileTypes:true})){
   if(!entry.name.endsWith('.sqlite'))continue
   const path=join(directory,entry.name)
   const file=await lstat(path,{bigint:true})
   if(!file.isFile())throw new Error(`Invalid fixture database: ${path}`)
   databases.set(path,`${file.dev}:${file.ino}`)
  }
 }
 return databases
}

// The journey owns this state directory from initial creation. Reserve
// each SQLite writer while workerd is still live, then hold those reservations
// through its confirmed exit so shutdown cannot interrupt a new transaction.
export async function stopAndCheckpoint(persist,stop){
 const before=await conversationDatabases(persist),connections=new Map()
 const deadline=performance.now()+LOCK_WAIT_MS
 try{
  for(const path of before.keys()){
   try{
    const url=pathToFileURL(path)
    url.searchParams.set('mode','rw')
    const db=new DatabaseSync(url)
    connections.set(path,db)
    const remaining=Math.max(0,Math.floor(deadline-performance.now()))
    db.exec(`PRAGMA busy_timeout=${remaining}; BEGIN IMMEDIATE`)
   }catch(cause){throw new Error(`Could not reserve the fixture SQLite writer: ${path}`,{cause})}
  }
  await stop()
  const after=await conversationDatabases(persist)
  if(before.size!==after.size||[...before].some(([path,id])=>after.get(path)!==id)){
   throw new Error(`Fixture ConversationSocket databases changed during shutdown: ${persist}`)
  }
  for(const [path,db] of connections){
   try{
    db.exec('ROLLBACK')
    if(db.prepare('PRAGMA journal_mode').get().journal_mode==='wal'){
     const {busy,log,checkpointed}=db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get()
     if(busy!==0||log!==0||checkpointed!==0)throw new Error(`Incomplete WAL checkpoint (${busy}, ${log}, ${checkpointed})`)
    }
   }catch(cause){throw new Error(`Could not checkpoint the stopped fixture database: ${path}`,{cause})}
  }
 }finally{
  for(const db of connections.values())db.close()
 }
 for(const path of before.keys())for(const suffix of SIDECARS){
  const sidecar=path+suffix
  const file=await lstat(sidecar).catch(error=>{
   if(error.code!=='ENOENT')throw error
  })
  if(file&&(!file.isFile()||file.size!==0))throw new Error(`Fixture SQLite recovery file remains after checkpoint: ${sidecar}`)
 }
}
