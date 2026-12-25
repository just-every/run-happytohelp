import {execFileSync,spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {Trouble} from './store.mjs';

const json=path=>{try{return JSON.parse(readFileSync(path,'utf8'));}catch{return null;}};
/** The entry that the agent itself uses: the one for this folder alone goes before the one for every folder. */
function claude({server,folder}){
 const own=json(join(process.env.CLAUDE_CONFIG_DIR??homedir(),'.claude.json'));
 const entry=[own?.projects?.[folder],own].map(place=>place?.mcpServers?.[server]).find(Boolean);
 return entry&&{address:entry.url,headers:entry.headers};
}
function codex({server,command}){
 try{const {transport}=JSON.parse(execFileSync(command,['mcp','get',server,'--json'],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:30_000}));return {address:transport.url,headers:transport.http_headers};}
 catch{return null;}
}
export const agents={
 // No tool of its own that reads files or runs commands: what a customer writes can ask for one.
 claude:{name:'Claude Code',connection:claude,args:({server})=>['-p','--permission-mode','dontAsk','--tools','ToolSearch','--allowedTools',`mcp__${server}`]},
 codex:{name:'Codex',connection:codex,args:({server})=>['exec','--sandbox','read-only','--skip-git-repo-check','-c',`mcp_servers.${server}.default_tools_approval_mode="approve"`,'-']},
};

/** The address and the key that the agent already has. The key is read for each look, kept nowhere else and never shown. */
export function connection(settings){
 const agent=agents[settings.agent],found=agent.connection(settings),again='Make a key at /agents/keys on your HappyToHelp address and run the line that the page shows for it.';
 if(!found?.address)throw new Trouble(`${agent.name} has no connection called “${settings.server}”. ${again}`);
 const key=/^Bearer (\S+)$/.exec(Object.entries(found.headers??{}).find(([name])=>name.toLowerCase()==='authorization')?.[1]??'')?.[1];
 if(!key||key.includes('${'))throw new Trouble(`The connection “${settings.server}” of ${agent.name} holds no key that this program can read. ${again}`);
 const {protocol,hostname}=new URL(found.address);
 if(protocol!=='https:'&&!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(hostname))throw new Trouble(`The connection “${settings.server}” does not use https, so the key is not sent.`);
 return {address:found.address,key};
}

/** Gives the agent its words and waits for it. Returns how it ended and the last it said. */
export function start(settings,longest){
 return new Promise(done=>{
  // Started by hand from a session of Claude Code, it is still a session of its own.
  const {CLAUDECODE:_,...env}=process.env;
  const child=spawn(settings.command,agents[settings.agent].args(settings),{cwd:settings.folder,env,stdio:['pipe','pipe','pipe'],detached:true});
  let said='',late=false;
  const hear=chunk=>{said=(said+chunk).slice(-20_000);},end=signal=>{try{process.kill(-child.pid,signal);}catch{/* It has ended. */}};
  const limit=setTimeout(()=>{late=true;end('SIGTERM');setTimeout(end,5000,'SIGKILL').unref();},longest);
  const closed=ended=>{clearTimeout(limit);process.off('SIGTERM',stop);process.off('SIGINT',stop);done({...ended,said});},stop=()=>{late=true;end('SIGTERM');};
  process.once('SIGTERM',stop);process.once('SIGINT',stop);
  child.stdout.on('data',hear);child.stderr.on('data',hear);child.stdin.on('error',()=>{});
  child.once('error',error=>closed({ok:false,how:`did not start (${error.code})`}));
  child.once('close',code=>closed({ok:code===0&&!late,how:late?'was ended before it finished':code===0?'finished':`ended with code ${code}`}));
  child.stdin.end(settings.words);
 });
}
