import type {Env} from '../../../platform/env'
import {pageSize,readSwitchOn} from '../read'
import type {Filing,Status} from './filing-ticket'

/** `unknown` is a judgement too: nobody can tell from what is known. It is not the same as nobody having judged. */
export type Better='old'|'new'|'same'|'unknown'
export interface Judgement {better?:Better;note?:string;seconds?:number}
export interface Verdict extends Judgement {message_id:string;conversation_id:string}
/** One customer turn of the old service that was never imported, with what the manager would have done. */
export interface GivenEvent extends Judgement {id:string;conversation:string;at:number;title?:string;customer:string
 old?:{text:string;did:string;at:number|null}|null;would:'reply'|'act'|'hold'|'none';reply?:string;action?:string;needs?:string
 channel?:GivenChannel;ask_owner?:string
 /** What HappyToHelp's own intake looks at, as far as the old service kept it. */
 from?:string;cc?:string[];message_id?:string;headers?:{name:string;value:string}[];has_file?:boolean;follows?:string;no_more_mail?:boolean
 /** What the old service's people set the ticket to after this message and before the next. */
 states?:{status:Exclude<Status,'new'>;at:number}[]}
/** The channels of an old service, by the HappyToHelp channel that carries them. Any other one has no way in until it is connected. */
export const givenChannels={email:'email',chat:'widget',other:'other'} as const
export type GivenChannel=keyof typeof givenChannels
export interface Period {startAt:number;endAt:number}

/** Why a message is no fair comparison. Null means it is one. */
export type Reason='not_judged'|'not_answered'|'unknown'|'no_words'|'own_answer'|'repeated'|'already_here'|'outside_period'
export interface Case {key:string;conversation_id:string|null;at:number;title:string;customer:string;channel:string
 would:string;reply:string;action:string;needs:string;recorded_at:number|null
 /** Why this reply would need the owner's own yes, as the manager marks it on a real one. */
 ask_owner:string
 /** `did` is what the old service's people did without writing to the customer, such as a phone call. */
 old:{state:'answered'|'not_answered'|'unknown';text:string|null;did:string;at:number|null}
 /** When HappyToHelp really answered beside the old service, or null when this is only a replay. */
 ran_at:number|null
 /** What HappyToHelp itself would have done with the message. Null for one that is already here. */
 filing:Filing|null
 /** The old service had it answered and HappyToHelp would have shown it to nobody, whatever was judged of the words. */
 unseen:boolean
 has_headers:boolean;has_states:boolean;has_copies:boolean
 better:Better|null;note:string;seconds:number|null;reason:Reason|null}

export const mostRecorded=500
const day=86400000

type Turn=Awaited<ReturnType<typeof readSwitchOn>>['turns'][number]

function fairness(old:Case['old'],better:Better|undefined):Reason|null{
 if(better==='unknown')return null
 if(old.state==='unknown')return 'unknown'
 if(old.state==='answered'&&old.text===null&&!old.did)return 'no_words'
 // Leaving a message alone can be right, so an unanswered one counts as soon as somebody judged it.
 return better?null:old.state==='not_answered'?'not_answered':'not_judged'
}
const judged=({better,note,seconds}:Judgement)=>({better:better??null,note:note?.trim()??'',seconds:seconds??null})

function replayed(turn:Turn,verdict:Judgement={}):Case{
 const {actual,manager}=turn,reply=actual.reply
 // A reply HappyToHelp wrote itself is the new side. What the old service sent then stands under outside.
 const ours=!!reply&&!reply.imported&&(reply.by==='sponsored'||reply.by==='assistant')
 const outside=actual.outside?.state==='answered'?{state:'answered' as const,text:actual.outside.text||null,did:'',at:actual.outside.at}:null
 const old:Case['old']=outside??(reply&&!ours?{state:'answered',text:reply.text,did:'',at:reply.at}:{state:ours?'unknown':actual.state==='not_answered'?'not_answered':'unknown',text:null,did:'',at:null})
 return {key:turn.message_id,conversation_id:turn.conversation_id,at:turn.created_at,title:turn.subject,customer:turn.customer??'',channel:turn.channel,
  would:manager!.would,reply:ours?reply.text??'':manager!.reply,action:manager!.action,needs:manager!.needs,recorded_at:manager!.recorded_at,ask_owner:'',
  old,ran_at:ours?reply.at:null,filing:null,unseen:false,has_headers:false,has_states:false,has_copies:false,...judged(verdict),reason:ours&&!outside?'own_answer':fairness(old,verdict.better)}
}

/** The replay's recorded messages in the period, as the replay itself picks and reads them. */
export async function replayCases(env:Env,projectId:string,userId:string,{startAt,endAt}:Period,verdicts:readonly (Judgement&{message_id:string})[]){
 // The replay counts back from a moment, so a window of one day that ends a day later starts exactly at `since`.
 const read=(since:number,page=1)=>readSwitchOn(env,projectId,userId,{days:1,page},since+day)
 const [all,later]=await Promise.all([read(startAt),read(endAt)])
 const recorded=all.totals.looked_at-later.totals.looked_at,notRecorded=all.totals.turns-later.totals.turns-recorded
 if(recorded>mostRecorded)return {recorded,notRecorded,cases:null}
 const first=Math.floor(later.totals.looked_at/pageSize)+1,last=Math.ceil(all.totals.looked_at/pageSize)
 const pages=await Promise.all(Array.from({length:Math.max(0,last-first+1)},(_,index)=>first+index===1?all:read(startAt,first+index)))
 const given=new Map(verdicts.map(verdict=>[verdict.message_id,verdict]))
 return {recorded,notRecorded,cases:pages.flatMap(page=>page.turns).filter(turn=>turn.created_at<endAt).map(turn=>replayed(turn,given.get(turn.message_id)))}
}

/** What the agent brought from the old service. The list is its own, so repeats and tickets already here are taken out. */
export async function givenCases(env:Env,projectId:string,{startAt,endAt}:Period,events:readonly GivenEvent[],filings:ReadonlyMap<string,Filing>):Promise<Case[]>{
 if(!events.length)return []
 const {results}=await env.DB.prepare('SELECT DISTINCT source_id FROM move_in_conversations WHERE project_id=? AND source_id IN (SELECT value FROM json_each(?))')
  .bind(projectId,JSON.stringify([...new Set(events.map(event=>event.conversation))])).all<{source_id:string}>()
 const here=new Set(results.map(row=>row.source_id)),seen=new Set<string>(),ordered=[...events].sort((a,b)=>a.at-b.at)
 return ordered.map((event,index)=>{
  const again=seen.has(event.id)
  seen.add(event.id)
  // As in the replay, several messages in a row are one turn and stand under the last one.
  const next=ordered.slice(index+1).find(item=>item.conversation===event.conversation&&item.id!==event.id)
  const superseded=!!next&&!(event.old&&(event.old.at===null||event.old.at<next.at))
  const old:Case['old']=event.old?{state:'answered',text:event.old.text.trim()||null,did:event.old.did.trim(),at:event.old.at}:{state:event.old===null?'not_answered':'unknown',text:null,did:'',at:null}
  // An answer to a message nobody would have seen could not have been given, so the old service did better there.
  const filing=filings.get(event.id)??null,unseen=old.state==='answered'&&(filing?.lands==='held'||filing?.lands==='refused'),better=unseen?'old' as const:event.better
  const reason=event.at<startAt||event.at>=endAt?'outside_period':here.has(event.conversation)?'already_here':again||superseded&&!unseen?'repeated':fairness(old,better)
  return {key:again?`${event.id}~${index}`:event.id,conversation_id:null,at:event.at,title:event.title?.trim()??'',customer:event.customer,channel:givenChannels[event.channel??'email'],
   would:event.would,reply:event.reply?.trim()??'',action:event.action?.trim()??'',needs:event.needs?.trim()??'',recorded_at:null,ask_owner:event.ask_owner?.trim()??'',old,ran_at:null,filing,unseen,has_headers:!!event.headers,has_states:!!event.states?.length,has_copies:!!event.cc?.length,...judged({...event,better}),reason}
 })
}
