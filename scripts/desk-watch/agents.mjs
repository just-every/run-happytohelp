import {execFileSync,spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Trouble,fingerprint} from './store.mjs';

const json=path=>{try{return JSON.parse(readFileSync(path,'utf8'));}catch{return null;}};
/** The entry that the agent itself uses: the one for this folder alone goes before the one for every folder. */
function claude({server,folder}){
 const own=json(join(process.env.CLAUDE_CONFIG_DIR??homedir(),'.claude.json'));
 for(const place of [own?.projects?.[folder],own]){
  if(!Object.hasOwn(place?.mcpServers??{},server))continue;
  const entry=place.mcpServers[server];
  return entry&&{address:entry.url,headers:entry.headers,entry};
 }
}
function codex({server,command}){
 try{
  const {enabled,transport}=JSON.parse(execFileSync(command,['mcp','get',server,'--json'],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:30_000}));
  if(enabled===false)return null;
  return {address:transport.url,headers:transport.http_headers};
 }
 catch{return null;}
}
function claudeArgs({server,session}){
 const args=['-p','--permission-mode','dontAsk','--tools','ToolSearch'];
 if(!session)return [...args,'--allowedTools',`mcp__${server}`];
 // No addresses, keys, ticket identifiers or words in the command. This private
 // stdio server dies with the start and exposes no pass-through MCP method.
 const program=fileURLToPath(new URL('./card-session.mjs',import.meta.url));
 const mcpServers={desk:{command:process.execPath,args:[program,session.id]}};
 return [...args,'--strict-mcp-config','--mcp-config',JSON.stringify({mcpServers}),
  '--setting-sources','project','--settings','{"disableAllHooks":true}','--disable-slash-commands',
  '--no-chrome','--no-session-persistence','--allowedTools',session.names.map(name=>'mcp__desk__'+name).join(',')];
}
export const agents={
 // No tool of its own that reads files or runs commands: what a customer writes can ask for one.
 claude:{name:'Claude Code',connection:claude,args:claudeArgs},
 codex:{name:'Codex',connection:codex,args:({server})=>['exec','--sandbox','read-only','--skip-git-repo-check','-c',`mcp_servers.${server}.default_tools_approval_mode="approve"`,'-']},
};

/** The address and the key that the agent already has. The key is read for each look, kept nowhere else and never shown. */
export function connection(settings){
 const agent=agents[settings.agent],found=agent.connection(settings);
 const setup=settings.agent==='claude'?'Paste the key only at the hidden prompt. Never run a command containing it.':'Save the Codex block in private settings. It contains the key.';
 const again=`Check the connection name and address in your agent against /agents/keys. For new setup use HappyToHelp 0.4.156 or later. ${setup} Run on --server NAME with the exact connection name and all your options.`;
 if(!found?.address)throw new Trouble(`${agent.name} has no active connection called “${settings.server}”. ${again}`);
 const key=/^Bearer (\S+)$/.exec(Object.entries(found.headers??{}).find(([name])=>name.toLowerCase()==='authorization')?.[1]??'')?.[1];
 if(!key||key.includes('${'))throw new Trouble(`The connection “${settings.server}” of ${agent.name} holds no key that this program can read. ${again}`);
 if(!safeAddress(found.address))throw new Trouble(`Check the HTTPS address for “${settings.server}”. The key was not sent.`);
 const desk={address:found.address,key};
 if(settings.connection&&settings.connection!==fingerprint(desk))
  throw new Trouble('The address or key for this connection changed. Check the desk and run on --server NAME again with all your options.');
 return desk;
}

export function safeAddress(address){
 try{
  const {protocol,hostname,username,password,hash}=new URL(address);
  return !username&&!password&&!hash&&!address.includes('${')&&
   (protocol==='https:'||protocol==='http:'&&/^(localhost|127\.0\.0\.1|\[::1\])$/.test(hostname));
 }catch{return false;}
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
