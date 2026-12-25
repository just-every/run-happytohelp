import {mkdirSync,readFileSync,renameSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';

/** What a person has to know or do. Its message is shown as it stands and never holds a key. */
export class Trouble extends Error{}

export const home=join(homedir(),'.config','happytohelp','desk-watch');
export const paths={settings:join(home,'settings.json'),state:join(home,'state.json'),said:join(home,'last-run.txt'),program:join(home,'program'),folder:join(home,'folder'),lock:join(home,'lock')};
export const open=()=>mkdirSync(home,{recursive:true,mode:0o700});
const read=path=>{try{return JSON.parse(readFileSync(path,'utf8'));}catch(error){if(error.code==='ENOENT')return null;throw new Trouble(`${path} cannot be read. Run off and then on again.`);}};
export function write(path,text){const next=`${path}.${process.pid}`;writeFileSync(next,text,{mode:0o600});renameSync(next,path);}
export const settings=()=>read(paths.settings);
export const state=()=>({done:[],starts:[],...read(paths.state)});
export const keep=(path,value)=>write(path,JSON.stringify(value,null,1)+'\n');

const alive=pid=>{try{process.kill(pid,0);return true;}catch(error){return error.code==='EPERM';}};
/** One look at a time: a run of the agent can last longer than the time between two looks. Returns null while another one runs. */
export function lock(longest){
 for(let attempt=0;attempt<2;attempt++){
  try{writeFileSync(paths.lock,String(process.pid),{flag:'wx',mode:0o600});return()=>rmSync(paths.lock,{force:true});}
  catch(error){if(error.code!=='EEXIST')throw error;}
  try{if(alive(Number(readFileSync(paths.lock,'utf8')))&&Date.now()-statSync(paths.lock).mtimeMs<longest)return null;}catch(error){if(error.code!=='ENOENT')throw error;}
  rmSync(paths.lock,{force:true});
 }
 return null;
}
