import {chmod,copyFile,lstat,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

async function fileState(path,optional){
 try{
  const stat=await lstat(path,{bigint:true});
  if(!stat.isFile())throw Error('Durable Object storage must be a regular file.');
  return [stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join(':');
 }catch(error){
  if(optional&&error.code==='ENOENT')return null;
  throw error;
 }
}

/** SQLite may need to roll back an unfinished transaction before its first read.
 * Let it recover a private copy of the stopped instance, including its journal. */
export async function readStoppedSqlite(path,read){
 const suffixes=['','-journal','-wal'];
 const states=()=>Promise.all(suffixes.map(suffix=>fileState(path+suffix,suffix!=='')));
 const before=await states();
 const scratch=await mkdtemp(join(tmpdir(),'h2h-do-snapshot-'));
 const copy=join(scratch,'instance.sqlite');
 try{
  for(const [index,suffix] of suffixes.entries()){
   if(before[index]===null)continue;
   await copyFile(path+suffix,copy+suffix);
   await chmod(copy+suffix,0o600);
  }
  const after=await states();
  if(before.some((state,index)=>state!==after[index]))throw Error('Durable Object storage changed while taking its snapshot.');
  const db=new DatabaseSync(copy);
  try{
   db.exec('PRAGMA query_only=ON');
   return read(db);
  }finally{db.close();}
 }finally{await rm(scratch,{recursive:true,force:true});}
}
