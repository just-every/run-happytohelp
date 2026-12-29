import {execFile} from 'node:child_process';
import {existsSync,realpathSync} from 'node:fs';
import {uptime} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Trouble} from './store.mjs';

const minute=60_000,longestStart=15*minute;
/** HappyToHelp does not run here and nothing says that it ended by itself: somebody chose that, so it is no fault. */
export class Stopped extends Error{}

/** The rer that this copy was installed with. What it prints can hold the owner's sign-in link, so nobody passes that on. */
const rer=(folder,args,limit)=>new Promise(done=>execFile(process.execPath,[join(folder,'node_modules','@runeditrun','rer','global','rer.mjs'),...args],
 {cwd:folder,encoding:'utf8',timeout:limit,maxBuffer:16*1024*1024},(error,stdout)=>done(error?null:stdout)));
/** What rer knows of this copy: the address while it runs, and how it ended if nobody asked for that. A stop that somebody asked for leaves neither. */
async function known(folder){
 try{const {url,ended}=JSON.parse(await rer(folder,['list',dirname(folder),'--json'],minute)).checkouts.find(({path})=>path===folder);return {url,ended};}
 catch{throw new Trouble(`HappyToHelp did not answer, and rer could not say whether the copy in ${folder} runs. Nothing was started.`);}
}

/** The copy that this program belongs to, if it is the one that the agent's key opens. Only that one is ever started. */
export async function ownCopy(address){
 const folder=realpathSync(fileURLToPath(new URL('../..',import.meta.url)));
 if(!existsSync(join(folder,'OPERATIONS.json')))throw new Trouble('--app needs the folder in which HappyToHelp runs. Go to run-happytohelp and run node scripts/desk-watch/main.mjs on --server NAME --app there with your connection name and other options.');
 const {url}=await known(folder),{origin}=new URL(address);
 if(!url||new URL(url).origin!==origin)throw new Trouble(`--app brings back the HappyToHelp in ${folder}, but your agent uses the one at ${origin}. ${url?`This one runs at ${url}.`:'This one does not run now.'} Leave --app out, or give your agent a key of this one.`);
 return folder;
}

/** Starts the copy again if it ended and nobody asked for that. `tried`: the starts since it last ran by itself, kept by `note` before each
 * one, so that a start that is cut off counts too. Each waits twice as long as the one before, and a restart of the computer ends the wait. */
export async function bringBack(folder,every,tried,note){
 const {url,ended}=await known(folder);
 if(url)return false;
 if(!ended||ended.reason==='quiet')throw new Stopped(`HappyToHelp does not run on this computer. ${ended?'It ended after the quiet time that is set for it':'It was stopped by hand or not started yet'}, so it is left like that. To start it: rer dev --detach, in ${folder}`);
 const now=Date.now(),before=tried&&tried.at>=now-uptime()*1000?tried:null,by=`Run rer dev --detach in ${folder} to see why.`;
 if(before&&now<before.next)throw new Trouble(`HappyToHelp ended on this computer, and starting it did not help. Tries: ${before.count}. The next one is after ${new Date(before.next).toLocaleString()}. ${by}`);
 const count=(before?.count??0)+1;
 note({count,at:now,next:now+Math.min(every*2**(count-1),60)*minute});
 if(await rer(folder,['dev','--detach','--cwd',folder],longestStart)===null)throw new Trouble(`HappyToHelp ended on this computer and did not start again. ${by}`);
 return true;
}
