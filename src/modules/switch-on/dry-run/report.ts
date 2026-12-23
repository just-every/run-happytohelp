import {businessReplyChannel} from '../../integrations/notification-recipients'
import type {Better,Case,Reason} from './cases'
import {duration} from './duration'

export interface Measure {label:string;old:string|number|null;new:string|number|null;better:Better|null}
/** What the live reply path answers today: the state of the owner's permission and whether mail leaves at all. */
export interface Live {replies:string;mail:boolean}
export interface Report {basis:'replay'|'side_by_side';period:{from:string;to:string};timezone:string;ran_at:string;cases:number;looked_through:number
 headline:string;measures:Measure[];not_compared:string[];live:Live}

const mayGo=new Set(['allowed','allowed_with_review'])
export type Leaves='by_itself'|'waits'|'no_reply'
/** Whether this reply would go out by itself under the permission the reply tool itself answers to. */
export const leaves=(item:Pick<Case,'would'|'channel'>,live:Live):Leaves=>item.would==='reply'?mayGo.has(live.replies)&&businessReplyChannel(item.channel)?'by_itself':'waits':item.would==='hold'?'waits':'no_reply'

const reasons:Record<Reason|'not_recorded',string>={
 not_recorded:'not looked at by your manager',not_judged:'not judged',not_answered:'never answered',
 unknown:'with no answer HappyToHelp knows of',no_words:'answered in words nobody recorded',own_answer:'answered only by HappyToHelp',
 repeated:'sent twice or followed by another message before the answer',already_here:'given although the ticket is already in HappyToHelp',outside_period:'given but outside the period',
}
const plural=(count:number,one:string,many=`${one}s`)=>`${count} ${count===1?one:many}`

const median=(values:number[])=>{
 const sorted=[...values].sort((a,b)=>a-b),half=Math.floor(sorted.length/2)
 return sorted.length%2?sorted[half]:(sorted[half-1]+sorted[half])/2
}
export const newSeconds=(item:Case)=>item.ran_at===null?item.seconds:Math.max(0,(item.ran_at-item.at)/1000)
export const oldSeconds=(item:Case)=>item.old.at===null||item.old.at<item.at?null:(item.old.at-item.at)/1000

const permission:Record<string,string>={
 allowed:'If your policy limits how many replies go out in a day, a busy day would have held some of these; that is not worked out here.',
 first_reply_asks:'You have not yet said yes to a first reply, so every reply counts as waiting for you. After that yes, ordinary replies go out by themselves.',
 each_reply_asks:'Your policy asks for your yes on every reply, so every reply counts as waiting for you.',
}

export function report(cases:readonly Case[],notRecorded:number,about:{from:string;to:string;timezone:string;now:number;live:Live}):Report{
 const {live}=about,fair=cases.filter(item=>!item.reason),messages=cases.length+notRecorded
 const count=(better:Better)=>fair.filter(item=>item.better===better).length
 const same=count('same'),newer=count('new'),older=count('old'),open=count('unknown'),goes=fair.filter(item=>leaves(item,live)==='by_itself'),waits=fair.filter(item=>leaves(item,live)==='waits')
 const timed=(fair.some(item=>item.ran_at!==null)?fair:goes).filter(item=>newSeconds(item)!==null&&oldSeconds(item)!==null)
 const known=cases.filter(item=>item.old.state!=='unknown'&&!['repeated','already_here','outside_period'].includes(item.reason??''))
 const sideBySide=!!fair.length&&fair.every(item=>item.ran_at!==null)
 const measures:Measure[]=fair.length?[
  {label:'Had the better answer',old:older,new:newer,better:older===newer?'same':older>newer?'old':'new'},
  {label:'Answers as good as each other',old:same,new:same,better:'same'},
  ...(open?[{label:'Nobody can tell which is better',old:open,new:open,better:null}]:[]),
  {label:'Would go out without waiting for you',old:null,new:goes.length,better:null},
  {label:'Would wait for you',old:null,new:waits.length,better:null},
  {label:'Would get no reply',old:null,new:fair.length-goes.length-waits.length,better:null},
 ]:[]
 if(timed.length){
  const before=median(timed.map(item=>oldSeconds(item)!)),after=median(timed.map(item=>newSeconds(item)!))
  measures.push({label:`Typical time to the answer, ${plural(timed.length,'message')}`,old:duration(before),new:duration(after),better:before===after?'same':before<after?'old':'new'})
 }
 if(known.length)measures.push({label:`Messages with an answer, sent or ready for your yes, of ${known.length}`,old:known.filter(item=>item.old.state==='answered').length,new:known.filter(item=>item.reply).length,better:null})

 const tally=new Map<Reason|'not_recorded',number>(notRecorded?[['not_recorded',notRecorded]]:[])
 for(const {reason} of cases)if(reason)tally.set(reason,(tally.get(reason)??0)+1)
 const left=messages-fair.length
 const not_compared=[
  left?`${left} of ${plural(messages,'message')} ${left===1?'was':'were'} no fair comparison: ${[...tally].map(([reason,number])=>`${number} ${reasons[reason]}`).join(', ')}.`:'',
  ...(fair.length?[
   permission[live.replies]??(mayGo.has(live.replies)?'':'Your policy does not let your manager send replies today, so no reply counts as going out by itself.'),
   live.mail?'':'Outbound email is off in HappyToHelp today, so none of these replies could really have been emailed.',
   'Your manager judged its own answers, and HappyToHelp cannot tell whether it had read the old answer first. Read the pairs yourself.',
   sideBySide?'':'The new times are what your manager says it needed to write each reply. How long it takes to notice a message is not in them, and a reply that waits also takes as long as you do.',
   'What customers would have written back to a different answer cannot be shown, nor what your manager would have known on that day.',
  ]:[]),
 ].filter(Boolean)
 const headline=!messages?'There were no customer messages in this period, so there is nothing to compare.'
  :!fair.length?`None of the ${plural(messages,'customer message')} could be compared fairly.`
  :`Of ${plural(messages,'customer message')}, ${fair.length} could be compared fairly: your manager’s answer was as good in ${same}, better in ${newer} and worse in ${older}${open?`, nobody can tell in ${open}`:''}, and${goes.length} would have gone out without waiting for you.`
 return {basis:sideBySide?'side_by_side':'replay',period:{from:about.from,to:about.to},timezone:about.timezone,ran_at:new Date(about.now).toISOString(),
  cases:fair.length,looked_through:messages,headline,measures,not_compared,live}
}

const clip=(text:string,length:number)=>text.length>length?text.slice(0,length-1).trimEnd()+'…':text
/** The manager's side in words, also where it would have sent none. */
export function newWords({would,reply,action,needs}:Pick<Case,'would'|'reply'|'action'|'needs'>){
 if(reply)return reply
 const why=action||needs
 return (would==='act'?'Done without a reply':would==='hold'?'Waited for you':'Left alone')+(why?`: ${why}`:'')
}
/** Up to 12 pairs. The ones where the old service did better come first and take at least half when there are that many. */
export function examples(cases:readonly Case[],url:(item:Case)=>string){
 const of=(better:Better)=>cases.filter(item=>!item.reason&&item.better===better)
 const worst=of('old'),rest=[...of('unknown').slice(0,2),...of('new').slice(0,2),...of('same').slice(0,2)],shown=worst.slice(0,12-rest.length)
 const more=[...of('unknown').slice(2),...of('new').slice(2),...of('same').slice(2)].slice(0,12-shown.length-rest.length)
 return [...shown,...rest,...more].map(item=>({at:new Date(item.at).toISOString(),title:clip(item.title||item.customer.trim().replace(/\s+/g,' ')||'Customer message',120),
  old:clip([item.old.did&&`Done without writing: ${item.old.did}`,item.old.text].filter(Boolean).join('\n\n'),1000)||null,new:clip(newWords(item),1000),better:item.better,...(item.note?{note:clip(item.note,500)}:{}),url:url(item)}))
}
