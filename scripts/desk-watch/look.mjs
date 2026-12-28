import {setTimeout as rest} from 'node:timers/promises';
import {connection,start} from './agents.mjs';
import {Stopped,bringBack} from './app.mjs';
import {Paused,checkDesk,waiting} from './desk.mjs';
import {confirm,instructions,notify,review,sameConnection} from './review.mjs';
import {readerConnections,guidance,inspect,session} from './readers.mjs';
import {Trouble,Unanswered,keep,lock,paths,settings as chosen,state,write} from './store.mjs';
import {tell} from './timer.mjs';

const minute=60_000,longestRun=60*minute,checkEvery=6*60*minute,tellAfter=30*minute,tries=5;
const people=count=>count===1?'1 customer':`${count} customers`;
/** After a run that failed, such as at the end of a plan's allowance: 30 minutes, then twice as long each time. */
const pause=count=>30*minute*2**(count-1);
/** Allow the next minute tick and a little time for the desk read. A slow desk can still miss this check. */
const untilKnown=now=>minute-now%minute+20_000;

// Allow three missed intervals and the same grace period as a trouble notification.
export const silentAfter=every=>Math.max(3*every*minute,tellAfter);

/** Older looks kept the initial count, but a pause replaced its time. Never pair the two after a pause. */
export function lastQueue({queue,looked_at,waits,paused,stopped}){
 if(!paused&&!stopped&&looked_at!=null&&waits!=null&&(!queue||looked_at>queue.at))return {at:looked_at,waits};
 return queue;
}

/** Writes down how a start ended, and whether and when these messages are tried again. */
function ended(seen,{at,ids,count,until,answers},{ok,how,after}){
 const over=ok||count>=tries||answers===ids.length;
 if(over)seen.done=[...seen.done,...ids].slice(-2000);
 seen.retry=over?undefined:{ids:answers?ids.slice(0,-answers):ids,count,at:until??Date.now()+pause(count)};
 seen.starts=[...seen.starts,{at,for:ids.length,answers,how,after}].slice(-20);
 seen.running=undefined;
 return over;
}

/** Waits, and ends early when the timer is taken away. */
async function wait(ms){
 const gone=new AbortController(),end=()=>gone.abort();
 process.once('SIGTERM',end);process.once('SIGINT',end);
 try{await rest(ms,undefined,{signal:gone.signal});return true;}catch(error){if(gone.signal.aborted)return false;throw error;}
 finally{process.off('SIGTERM',end);process.off('SIGINT',end);}
}
/** A look. After a start that went well it looks again for those who wrote meanwhile, until nobody new waits: they do not wait for
 * the timer. By hand it looks once. */
export async function look(settings,{timed=false}={}){
 const held=lock(longestRun+5*minute);
 if(!held)return {says:'Another look is still running.'};
 // After `off`, or `on` with other options, this look starts nobody any more.
 const still=()=>held.mine()&&JSON.stringify(chosen())===JSON.stringify(settings);
 try{
  const options={timed,held,still};
  let last=await once(settings,options);
  // A newly started app can answer before its first desk read. Give it one more queue check under the same lock.
  if(last.returnedAddress&&still()&&await wait(untilKnown(Date.now()))&&still())
   last=await once(settings,{...options,returnedAddress:last.returnedAddress});
  let {failed}=last;
  while(timed&&last.ok&&still()){
   if(!last.more&&!(await wait(untilKnown(Date.now()))&&still()))break;
   last=await once(settings,options);failed||=last.failed;
  }
  return {...last,failed};
 }finally{held.release();}
}

/** Asks who waits, and starts the agent when somebody does for whom it was not started yet. `more`: others wait by its end. */
async function once(settings,{timed,held,still,returnedAddress}){
 const now=Date.now(),seen=state(),{running}=seen,save=value=>{if(held.mine())keep(paths.state,value);};
 held.renew();
 if(timed)seen.timed_at=now;
 // The look that started this one is gone: the computer went off, or somebody ended it. It counts as a start that failed.
 if(running)ended(seen,{...running,until:running.until??running.at+pause(running.count)},{ok:false,how:'was cut off, and how it ended is not known'});
 seen.queue=lastQueue(seen);
 let ids,desk,brought=false,answers=[],partial=false;
 const targets=new Map(),inactive=new Set();
 const queue=async checking=>{
  targets.clear();
  const read={},customers=await waiting(desk,targets,read);
  const result=settings.notify&&await review(desk,settings.notify,seen,checking);
  // Discovery sends no ticket. Keep the live check after it, immediately before
  // the start, and leave a blocked wait unconsumed for the next look.
  if(settings.readers&&!checking&&(customers.some(id=>!seen.done.includes(id))||result?.answers.length)){
   await inspect(settings,desk);
  }
  const checks=await confirm(desk,targets,seen,{checking,now,answers:result?.answers});
  if(settings.readers)readerConnections(settings,connection(settings));
  // A disconnected desk can also return an empty event list. Check the
  // connection before counting a disappearance or clearing an incomplete read.
  if(result||checks||checking||seen.partial){
   if(!result&&!checks)await checkDesk(desk);
   if(!still()||!sameConnection(settings,desk))throw new Stopped('The timer or connection was changed meanwhile.');
   seen.checked_at=Date.now();
  }
  if(result){notify(seen,result.notes,save);answers=result.answers;}
  partial=read.partial;
  for(const [id,outcome] of checks??[]){
   if(outcome==='inactive')inactive.add(id);
   if(outcome==='unknown'||outcome==='deferred')partial=true;
  }
  // The follow-up reopens only messages that prompted this start. A stale
  // list must not add back a different message ruled out in the same look.
  const current=customers.filter(id=>!inactive.has(id)&&(!checks?.has(id)||checks.get(id)==='waiting'));
  return [...current,...answers.map(item=>item.id)];
 };
 try{
  desk=connection(settings);
  if(settings.readers)readerConnections(settings,desk);
  if(returnedAddress&&desk.address!==returnedAddress)return {says:'The connection was changed meanwhile.'};
  try{ids=await queue();seen.app=undefined;}
  catch(error){
   if(error instanceof Paused)seen.app=undefined;
   if(!timed||!settings.app||!(error instanceof Unanswered))throw error;
   brought=await bringBack(settings.app,settings.every,seen.app,tried=>{
    if(!still())throw new Stopped('The timer was changed meanwhile.');
    if(returnedAddress)throw error; // Respect a Stop, but never launch the app a second time for this check.
    seen.app=tried;save(seen);
   });
   if(!still())return {says:'The timer was changed meanwhile.'};
   held.renew();ids=await queue();if(brought)seen.brought_at=Date.now();
  }
  if(!partial)seen.queue={at:Date.now(),waits:ids.length};
  if(now-(seen.checked_at??0)>=checkEvery){await checkDesk(desk);seen.checked_at=now;}
 }catch(error){
  if(error instanceof Paused||error instanceof Stopped){save({...seen,looked_at:now,trouble:undefined,paused:error instanceof Paused||undefined,stopped:error instanceof Stopped?error.message:undefined});return {says:error.message};}
  if(!(error instanceof Trouble))throw error;
  const trouble={since:now,...seen.trouble,last_at:now,looks:(seen.trouble?.looks??0)+1,what:error.message};
  // A computer that wakes up has no network for a moment.
  if(timed&&still()&&!trouble.told&&trouble.looks>2&&now-trouble.since>=tellAfter){tell(settings.notify||settings.readers?'The timer needs attention. Check status.':error.message);trouble.told=true;}
  save({...seen,stopped:undefined,trouble});return {says:error.message,failed:true};
 }
 Object.assign(seen,{looked_at:now,trouble:undefined,paused:undefined,stopped:undefined,waits:partial?undefined:ids.length,partial:partial||undefined});
 const fresh=ids.filter(id=>!seen.done.includes(id)),{retry}=seen;
 const early=!!retry&&now<retry.at;
 // An empty queue before that first sync must not erase a retry for interrupted work.
 const deferred=early&&fresh.every(id=>retry.ids.includes(id));
 if(brought&&(!fresh.length||deferred)){save(seen);return {returnedAddress:desk.address};}
 if(!fresh.length&&partial){save(seen);return {says:'Some messages could not be checked. Check the desk. Your agent was not started.'};}
 if(!fresh.length){save({...seen,retry:undefined});return {says:ids.length?`Your agent already had a start for ${people(ids.length)} in the saved queue. It is not started again.`:'No new work found. Your agent was not started.'};}
 if(deferred){save(seen);return {says:`${people(fresh.length)} in the saved queue. The last start failed, and the next try is at ${new Date(retry.at).toLocaleString()}.`};}
 // A new message is tried at once, and that try does not use up one of the later ones.
 const begun={at:now,ids:fresh,count:early?retry.count:(retry?.count??0)+1,until:early?retry.at:undefined};
 let work=settings;
 if(settings.notify||settings.readers){
  if(!sameConnection(settings,desk))return {says:'The connection was changed meanwhile.'};
  const extra=answers.filter(item=>fresh.includes(item.id));
  // A private answer asks for one attempt, even if the computer goes off before its result comes back.
  if(extra.length){begun.answers=extra.length;seen.handled.push(...extra.map(({id,at})=>({id,at})));}
  work={...settings,words:instructions(settings.words,fresh,targets,extra)};
  if(settings.readers){
   begun.session=session(settings,fresh,targets,extra);
   work.session=begun.session;
   work.words+=guidance(settings.readers);
  }
 }
 if(!still())return {says:'The timer was changed meanwhile.'};
 // Written down before the start, so that a restart of the computer in the middle starts nobody twice at once.
 save({...seen,running:begun});
 const {ok,how,said}=await start(work,longestRun);
 // `off` forgets everything, also what this start said.
 if(!held.mine())return {says:'The timer was taken away meanwhile.'};
 write(paths.said,said);
 // An agent that never reached HappyToHelp can end as if all were well. Null: nobody could be asked.
 const prior=new Set(targets.keys()),warn=timed&&!ok&&!early&&(begun.count===2||begun.count===tries);
 const checked=(ok||settings.notify||warn)&&still()?await queue(fresh).catch(()=>null):null;
 const remaining=ok&&checked&&!partial?checked:null;
 if(!held.mine())return {says:'The timer was taken away meanwhile.'};
 const left=remaining?fresh.filter(id=>remaining.includes(id)).length:null;
 const after=ok?{at:Date.now(),left}:undefined;
 if(checked&&!partial&&!seen.partial)seen.queue={at:after?.at??Date.now(),waits:checked.length};
 if(checked?partial:ok||warn)seen.partial=true;
 const end=how+(left?`, but ${left===1?'1 still waits':`${left} still wait`} without a note`:ok&&left===null?'. Follow-up unavailable. Check the desk':'');
 const over=ended(seen,begun,{ok,how:end,after});
 save(seen);
 if(warn&&still()&&checked?.some(id=>fresh.includes(id)))tell(settings.notify?'The timer needs attention. Check status.':`Customers wait. Your agent was started ${begun.count} times and ${how}.${over?' It is not tried again for them.':''}`);
 if(timed&&still()&&left===fresh.length)tell(settings.notify?'No new note confirmed. Check Freshdesk.':`Your agent was started and left no note. What it said is in ${paths.said}`);
 // Stale or unchecked events already listed before work are not new arrivals.
 const more=!!remaining?.some(id=>!prior.has(id)&&!seen.done.includes(id));
 const gaps=seen.partial&&left!==null?' Some messages could not be checked. Check the desk.':'';
 return {ok,more,says:`${people(fresh.length)} waited. Your agent was started and ${end}.${gaps} What it said is in ${paths.said}`,failed:!ok||left===fresh.length};
}
