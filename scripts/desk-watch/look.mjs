import {connection,start} from './agents.mjs';
import {Paused,checkDesk,waiting} from './desk.mjs';
import {Trouble,keep,lock,paths,state,write} from './store.mjs';
import {tell} from './timer.mjs';

const minute=60_000,longestRun=60*minute,checkEvery=6*60*minute,tellAfter=30*minute,tries=5;
const people=count=>count===1?'1 customer':`${count} customers`;
/** After a run that failed, such as at the end of a plan's allowance: 30 minutes, then twice as long each time. */
const pause=count=>30*minute*2**(count-1);

// Allow three missed intervals and the same grace period as a trouble notification.
export const silentAfter=every=>Math.max(3*every*minute,tellAfter);

/** Older looks kept the initial count, but a pause replaced its time. Never pair the two after a pause. */
export function lastQueue({queue,looked_at,waits,paused}){
 if(!paused&&looked_at!=null&&waits!=null&&(!queue||looked_at>queue.at))return {at:looked_at,waits};
 return queue;
}

/** One look. Starts the agent when somebody waits for whom it was not started yet, and otherwise nothing. */
export async function look(settings,{timed=false,now=Date.now()}={}){
 const release=lock(longestRun+5*minute);
 if(!release)return {says:'Another look is still running.'};
 try{
  const seen=state();
  if(timed)seen.timed_at=now;
  seen.queue=lastQueue(seen);
  let ids,desk;
  try{
   desk=connection(settings);
   ids=await waiting(desk);
   seen.queue={at:now,waits:ids.length};
   if(now-(seen.checked_at??0)>=checkEvery){await checkDesk(desk);seen.checked_at=now;}
  }catch(error){
   if(error instanceof Paused){keep(paths.state,{...seen,looked_at:now,trouble:undefined,paused:true});return {says:error.message};}
   if(!(error instanceof Trouble))throw error;
   const trouble={since:now,...seen.trouble,last_at:now,looks:(seen.trouble?.looks??0)+1,what:error.message};
   // A computer that wakes up has no network for a moment.
   if(timed&&!trouble.told&&trouble.looks>2&&now-trouble.since>=tellAfter){tell(error.message);trouble.told=true;}
   keep(paths.state,{...seen,trouble});return {says:error.message,failed:true};
  }
  Object.assign(seen,{looked_at:now,trouble:undefined,paused:undefined,waits:ids.length});
  const fresh=ids.filter(id=>!seen.done.includes(id)),{retry}=seen;
  if(!fresh.length){keep(paths.state,{...seen,retry:undefined});return {says:ids.length?`${people(ids.length)} still wait${ids.length===1?'s':''}, and your agent was already started for them. It is not started again.`:'Nobody waits. Your agent was not started.'};}
  const early=!!retry&&now<retry.at;
  if(early&&fresh.every(id=>retry.ids.includes(id))){keep(paths.state,seen);return {says:`${people(fresh.length)} waits. The last start failed, and the next try is at ${new Date(retry.at).toLocaleString()}.`};}
  keep(paths.state,seen);
  const {ok,how,said}=await start(settings,longestRun);
  write(paths.said,said);
  // An agent that never reached HappyToHelp can end as if all were well. Null: nobody could be asked.
  const remaining=ok?await waiting(desk).catch(()=>null):null;
  const left=remaining?fresh.filter(id=>remaining.includes(id)).length:null;
  const after=ok?{at:Date.now(),left}:undefined;
  if(remaining)seen.queue={at:after.at,waits:remaining.length};
  const ended=how+(left?`, but ${left===1?'1 still waits':`${left} still wait`} without a note`:'');
  // A new message is tried at once, and that try does not use up one of the later ones.
  const count=early?retry.count:(retry?.count??0)+1,over=ok||count>=tries;
  if(over)seen.done=[...seen.done,...fresh].slice(-2000);
  seen.retry=over?undefined:{ids:fresh,count,at:early?retry.at:Date.now()+pause(count)};
  seen.starts=[...seen.starts,{at:now,for:fresh.length,how:ended,after}].slice(-20);
  keep(paths.state,seen);
  if(timed&&!ok&&!early&&(count===2||count===tries))tell(`Customers wait. Your agent was started ${count} times and ${how}.${over?' It is not tried again for them.':''}`);
  if(timed&&left===fresh.length)tell(`Your agent was started and left no note. What it said is in ${paths.said}`);
  return {says:`${people(fresh.length)} waited. Your agent was started and ${ended}. What it said is in ${paths.said}`,failed:!ok||left===fresh.length};
 }finally{release();}
}
