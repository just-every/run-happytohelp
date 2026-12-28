import {randomUUID} from 'node:crypto';
import {Trouble,Unanswered} from './store.mjs';

const version='2026-07-28',prefix='io.modelcontextprotocol/';
const newKey='Make a new one at /agents/keys, give it to your agent and stop the old one.';
/** Agents are paused, or the Business is stopped: somebody chose that, so it is no fault. */
export class Paused extends Error{}

const refusals={
 agents_paused:()=>new Paused('Agents are paused in HappyToHelp, so nobody is started.'),
 insufficient_scope:()=>new Trouble(`The key may not read who waits. ${newKey}`),
 policy_unset:()=>new Trouble('HappyToHelp has no rules for agents yet. Save them at /agents.'),
 policy_blocked:()=>new Trouble('Your rules at /agents block reading who waits.'),
 rate_limited:()=>new Trouble('HappyToHelp had too many calls in this minute.'),
};
async function call({address,key},name,args){
 let response,body;
 try{
  response=await fetch(address,{method:'POST',redirect:'error',signal:AbortSignal.timeout(30_000),
   headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json',Accept:'application/json, text/event-stream','MCP-Protocol-Version':version,'Mcp-Method':'tools/call','Mcp-Name':name},
   body:JSON.stringify({jsonrpc:'2.0',id:randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:{[prefix+'protocolVersion']:version,[prefix+'clientCapabilities']:{}}}})});
  body=await response.json().catch(()=>null);
 }catch{throw new Unanswered(`HappyToHelp did not answer at ${new URL(address).host}.`);}
 if(response.status>=500)throw new Trouble(`HappyToHelp did not answer at ${new URL(address).host} (${response.status}).`);
 if(response.status===401)throw new Trouble(`HappyToHelp no longer takes the key. It ended or was stopped. ${newKey}`);
 const result=body?.result,code=body?.error?.data?.code??result?._meta?.['com.runeditrun/error']?.code;
 if(args.watch&&code==='insufficient_scope')throw new Trouble('--notify needs Freshdesk and a Look and work key without customer replies.');
 if(code)throw refusals[code]?.()??new Trouble(`HappyToHelp refused the look (${String(code).slice(0,60)}).`);
 if(!result?.structuredContent)throw new Trouble(`HappyToHelp did not answer as expected (${response.status}).`);
 return result.structuredContent;
}

const reach=7*86_400_000,pages=20;
/** The messages in the kept desk that wait now, by their ids alone. No words, names or addresses are in this answer. */
export async function waiting(connection,targets){
 const found=new Set();
 for(let since=new Date(Date.now()-reach).toISOString(),page=0;page<pages;page++){
  const {events,more}=await call(connection,'happytohelp.outside.list',{since}),before=found.size;
  for(const event of events)if(event.waits&&event.open.tool==='happytohelp.outside_desk.read'){
   found.add(event.id);targets?.set(event.id,event.open.args?.id);
  }
  if(!more||events.at(-1).at===since&&found.size===before)break;
  since=events.at(-1).at;
 }
 return [...found];
}
/** Whether HappyToHelp still sees the desk. Without that nobody is ever named, and it looks like a quiet day. */
export async function checkDesk(connection,request){
 const {connected,state,look_error,watch}=await call(connection,'happytohelp.outside_desk.list',request?{watch:request}:{});
 if(!connected)throw new Trouble('HappyToHelp has no help desk connected. Connect it under Settings → Your help desk.');
 if(look_error||/connect it again/.test(state))throw new Trouble('HappyToHelp cannot look at your help desk now. Settings → Your help desk says why.');
 if(request&&!watch?.destination)throw new Trouble('This HappyToHelp does not support --notify. Update the app and run on again.');
 return watch;
}
