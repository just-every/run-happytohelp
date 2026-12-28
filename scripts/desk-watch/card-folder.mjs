import {accessSync,closeSync,constants,fstatSync,lstatSync,openSync,readSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {Trouble} from './store.mjs';

const identity=stat=>[stat.dev,stat.ino,stat.birthtimeNs].join('/');
const info=path=>lstatSync(path,{bigint:true});
const changed='The job card folder is missing, unreadable, linked or changed. Check the folder and run on again with all your options.';

export function cardFolder(path,expected){
 try{
  if(!path||!constants.O_NOFOLLOW||!constants.O_NONBLOCK)throw new Error();
  const full=resolve(path),stat=info(full),id=identity(stat);
  if(!stat.isDirectory()||expected&&expected!==id)throw new Error();
  accessSync(full,constants.X_OK|constants.R_OK);
  return {path:realpathSync(full),id};
 }catch{throw new Trouble(changed);}
}

// Only the single-threaded stdio child enters this directory. Its cwd holds
// that directory even if a parent is renamed. Verify it *after* entering, then
// open one relative leaf without following links. No directory enumeration.
export function readCard(folder,number){
 const prior=process.cwd();
 let fd;
 try{
  if(!/^[1-9][0-9]{0,19}$/.test(number))throw new Error();
  process.chdir(folder.path);
  if(identity(info('.'))!==folder.id)throw new Error();
  const name=number+'.txt',before=info(name);
  if(!before.isFile()||before.nlink!==1n)throw new Error();
  fd=openSync(name,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  const file=fstatSync(fd,{bigint:true});
  if(!file.isFile()||file.nlink!==1n||identity(file)!==identity(before)||file.size<1n||file.size>16000n)throw new Error();
  const bytes=Buffer.alloc(Number(file.size));
  if(readSync(fd,bytes)!==bytes.length)throw new Error();
  const after=fstatSync(fd,{bigint:true});
  if(after.ctimeNs!==file.ctimeNs||after.mtimeNs!==file.mtimeNs||after.size!==file.size)throw new Error();
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  if(!text.trim()||text.includes('\0'))throw new Error();
  return {text,saved:after.mtime};
 }catch{throw new Trouble('No usable card. Check the numbered text file with the team.');}
 finally{if(fd!==undefined)closeSync(fd);process.chdir(prior);}
}
