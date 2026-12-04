import {chmod,copyFile,lstat,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {refuse} from '@runeditrun/rer/errors';

const sidecars=['-journal','-wal','-shm'];

async function fileState(path,optional){
 try{
  const stat=await lstat(path,{bigint:true});
  if(!stat.isFile())throw refuse('Export refused: Durable Object storage is not a regular file. Preserve the original installation.');
  if(optional&&stat.size>0n)throw refuse('Export refused: Durable Object recovery files are present. Preserve the files together. Open the original installation with its own storage, let it checkpoint, stop it, then export again. If the files came from different installations, use a verified original backup.');
  return [stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join(':');
 }catch(error){
  if(optional&&error.code==='ENOENT')return null;
  throw error;
 }
}

/** An offline SQLite journal cannot prove which instance produced it. Read only
 * a stable, checkpointed main file. SQLite never opens the source or its sidecars. */
export async function readStoppedSqlite(path,read){
 const states=()=>Promise.all(['',...sidecars].map(suffix=>fileState(path+suffix,suffix!=='')));
 const before=await states();
 const scratch=await mkdtemp(join(tmpdir(),'h2h-do-snapshot-'));
 try{
  const copy=join(scratch,'instance.sqlite');
  await copyFile(path,copy);
  await chmod(copy,0o600);
  const after=await states();
  if(before.some((state,index)=>state!==after[index]))throw refuse('Export refused: Durable Object storage changed while taking its snapshot.');
  const db=new DatabaseSync(copy,{readOnly:true});
  try{return read(db);}finally{db.close();}
 }finally{await rm(scratch,{recursive:true,force:true});}
}
