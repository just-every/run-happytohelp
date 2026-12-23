import {businessReplyChannel} from '../../integrations/notification-recipients'
import type {Better,Case,Reason} from './cases'
import {duration} from './duration'
import type {FilingRules} from './filing-rules'
import {lands,notes,type AutomaticMail} from './filing-words'

export interface Measure {label:string;old:string|number|null;new:string|number|null;better:Better|null}
/** What the live reply path answers today: the state of the owner's permission and whether mail leaves at all. */
export interface Live {replies:string;mail:boolean}
export interface Report {basis:'replay'|'side_by_side';period:{from:string;to:string};timezone:string;ran_at:string;cases:number;looked_through:number
 headline:string;measures:Measure[];not_compared:string[];live:Live}

const mayGo=new Set(['allowed','allowed_with_review'])
export type Leaves='by_itself'|'after_first_yes'|'waits'|'handed_over'|'no_reply'|'unseen'
/** Whether this reply would go out by itself under the permission the reply tool itself answers to.
 * A message the manager gives to a person is no answer that waits for a yes: somebody has to do the work. */
export function leaves(item:Pick<Case,'would'|'channel'|'ask_owner'|'unseen'>,live:Live):Leaves{
 if(item.unseen)return 'unseen'
 if(item.would==='hold')return 'handed_over'
 if(item.would!=='reply')return 'no_reply'
 // A reply that gives something away waits for its own yes under every permission (edition/agent-door/ask-owner.ts).
 if(item.ask_owner||!businessReplyChannel(item.channel))return 'waits'
 return mayGo.has(live.replies)?'by_itself':live.replies==='first_reply_asks'?'after_first_yes':'waits'
}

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
 first_reply_asks:'You have not yet said yes to a first reply, so today every reply would wait for you. After that yes, ordinary replies go out by themselves.',
 each_reply_asks:'Your policy asks for your yes on every reply, so every reply counts as waiting for you.',
}

type Settings=Pick<FilingRules,'undecided'|'routed'>
/** What HappyToHelp itself would have done with the messages, and what of it the export or the settings leave open. */
function filed(cases:readonly Case[],{undecided,routed}:Settings):{unseen:number;measures:Measure[];open:string[]}{
 const events=[...new Map(cases.flatMap(item=>item.filing&&!['already_here','outside_period'].includes(item.reason??'')?[[item.filing.id,item] as const]:[])).values()]
 if(!events.length)return {unseen:0,measures:[],open:[]}
 const all=events.map(item=>item.filing!),mails=(kind:AutomaticMail)=>all.flatMap(filing=>filing.mail).filter(mail=>mail.kind===kind).length
 const unseen=events.filter(item=>item.unseen).length,unsure=all.filter(filing=>filing.lands==='cannot_tell').length,part=all.filter(filing=>filing.notes.includes('below_quote')).length,copied=events.filter(item=>item.has_copies).length,aside=all.filter(filing=>filing.lands==='held'||filing.lands==='refused').length
 const warned=events.filter(({old,filing})=>filing!.warned_at&&(old.at===null||filing!.warned_at<old.at)).length,bare=events.filter(item=>item.channel==='email'&&!item.has_headers).length,unset=events.filter(item=>item.old.state==='answered'&&!item.has_states&&!item.unseen).length
 return {unseen,measures:[
  {label:`Of all ${plural(events.length,'message')}: shown to nobody, set aside or refused`,old:null,new:aside,better:null},
  ...(part?[{label:'Messages your team is shown only in part, because the rest stands below the quoted mail',old:null,new:part,better:null}]:[]),
  {label:'Automatic mails to customers',old:null,new:`${plural(mails('received'),'receipt')}, ${plural(mails('solved'),'solved notice')}, ${plural(mails('reminder'),'reminder')}`,better:null},
  ...(warned?[{label:'Messages your team would have been warned about before they were answered',old:null,new:warned,better:null}]:[]),
 ],open:[
  unsure?`For ${plural(unsure,'message')} nobody can tell where HappyToHelp would have put ${unsure===1?'it':'them'}. The case says why.`:'',
  bare?`${bare} of ${plural(events.filter(item=>item.channel==='email').length,'email')} came without mail headers, so nobody can tell whether HappyToHelp would have set them aside as spam or taken them for mail from a program.`:'',
  unset?`For ${plural(unset,'answered message')} nobody said what the ticket was set to afterwards, so the solved notice, the reminders and later messages to those tickets may differ.`:'',
  warned?'Whether a warning would have brought an answer sooner, nobody can tell.':'',
  copied?'People in copy get the answers and the solved notice too, and the customer gets a copy of what they write. The automatic mails counted here are the customer’s own.':'',
  routed?'New tickets are given to your people by rule. When nobody is free, HappyToHelp mails the team at once. Who was free on those days nobody can tell, so those mails are not counted.':'',
  undecided?`${plural(undecided,'published rule')} of yours can also mail customers under conditions these messages do not show. Those mails are not counted.`:'',
  mails('received')+mails('solved')+mails('reminder')?'The automatic mails say the same words to every customer, in the language you wrote them in.':'',
 ]}
}

export function report(cases:readonly Case[],notRecorded:number,about:{from:string;to:string;timezone:string;now:number;live:Live;rules:Settings}):Report{
 const {live}=about,fair=cases.filter(item=>!item.reason),messages=cases.length+notRecorded
 const count=(better:Better)=>fair.filter(item=>item.better===better).length
 const same=count('same'),newer=count('new'),older=count('old'),open=count('unknown'),goes=fair.filter(item=>leaves(item,live)==='by_itself')
 const leaving=(how:Leaves)=>fair.filter(item=>leaves(item,live)===how).length
 const later=leaving('after_first_yes'),waits=leaving('waits'),handed=leaving('handed_over'),silent=leaving('no_reply')
 const both=fair.filter(item=>item.ran_at!==null&&oldSeconds(item)!==null),waited=fair.flatMap(item=>oldSeconds(item)??[])
 const written=fair.flatMap(item=>item.ran_at===null&&item.would==='reply'&&item.seconds!==null?[item.seconds]:[])
 const known=cases.filter(item=>item.old.state!=='unknown'&&!['repeated','already_here','outside_period'].includes(item.reason??''))
 const sideBySide=!!fair.length&&fair.every(item=>item.ran_at!==null),own=filed(cases,about.rules),here=cases.filter(item=>!item.filing).length
 const measures:Measure[]=fair.length?[
  {label:'Served the customer better',old:older,new:newer,better:older===newer?'same':older>newer?'old':'new'},
  {label:'As good as each other',old:same,new:same,better:'same'},
  ...(open?[{label:'Nobody can tell which is better',old:open,new:open,better:null}]:[]),
  later?{label:'Your manager’s replies that go out by themselves once you have said yes to a first one',old:null,new:later,better:null}
   :{label:'Your manager’s replies that go out by themselves',old:null,new:goes.length,better:null},
  ...(waits?[{label:'Your manager’s replies that wait for your yes',old:null,new:waits,better:null}]:[]),
  {label:'Handed to a person, who has to answer or act',old:null,new:handed,better:null},
  {label:'No reply from your manager, and nobody asked',old:null,new:silent,better:null},
 ]:[]
 // A wait is compared only where both really answered. The time a replayed answer took to write is no wait.
 if(both.length){
  const before=median(both.map(item=>oldSeconds(item)!)),after=median(both.map(item=>newSeconds(item)!))
  measures.push({label:`Typical wait for the answer, ${plural(both.length,'message')}`,old:duration(before),new:duration(after),better:before===after?'same':before<after?'old':'new'})
 }else if(waited.length)measures.push({label:`Typical wait for the answer, ${plural(waited.length,'message')}`,old:duration(median(waited)),new:null,better:null})
 // On the new side these are the manager's alone. A holding line beside a handover answers nothing.
 if(known.length)measures.push({label:`Answered in words, of ${known.length}: by your people then, by your manager alone here`,old:known.filter(item=>item.old.text!==null).length,new:known.filter(item=>!item.unseen&&item.reply&&(item.would==='reply'||item.ran_at!==null)).length,better:null})

 measures.push(...own.measures)
 const tally=new Map<Reason|'not_recorded',number>(notRecorded?[['not_recorded',notRecorded]]:[])
 for(const {reason} of cases)if(reason)tally.set(reason,(tally.get(reason)??0)+1)
 const left=messages-fair.length
 const not_compared=[
  left?`${left} of ${plural(messages,'message')} ${left===1?'was':'were'} no fair comparison: ${[...tally].map(([reason,number])=>`${number} ${reasons[reason]}`).join(', ')}.`:'',
  ...own.open,
  here?`For ${plural(here,'message')} already in HappyToHelp this does not say where they would have gone or which automatic mails would have left.`:'',
  ...(fair.length?[
   permission[live.replies]??(mayGo.has(live.replies)?'':'Your policy does not let your manager send replies today, so no reply counts as going out by itself.'),
   live.mail?'':'Outbound email is off in HappyToHelp today, so none of these replies could really have been emailed.',
   'Your manager judged its own work, and HappyToHelp cannot tell whether it had read the old answer first. Read the pairs yourself.',
   sideBySide?'':`How long customers would have waited here cannot be shown.${written.length?` Your manager says it needed typically ${duration(median(written))} to write a reply, but not how soon it would have noticed the message.`:''} What waits for you or a person takes as long as they do.`,
   'What customers would have written back to a different answer cannot be shown, nor what your manager would have known on that day.',
  ]:[]),
 ].filter(Boolean)
 const headline=!messages?'There were no customer messages in this period, so there is nothing to compare.'
  :!fair.length?`None of the ${plural(messages,'customer message')} could be compared fairly.`
  :`Of ${plural(messages,'customer message')}, ${fair.length-open} could be compared fairly: HappyToHelp was worse in ${older}, as good in ${same} and better in ${newer}.${open?` In ${open} more nobody can tell.`:''} Your manager would have answered ${goes.length+later+waits} itself${later?', once you had said yes to a first reply':waits?`, ${waits} of them only after your yes`:''}, and handed ${handed} to a person.${own.unseen?` ${own.unseen} that your old service answered, HappyToHelp would have shown to nobody.`:''}`
 return {basis:sideBySide?'side_by_side':'replay',period:{from:about.from,to:about.to},timezone:about.timezone,ran_at:new Date(about.now).toISOString(),
  cases:fair.length,looked_through:messages,headline,measures,not_compared,live}
}

const clip=(text:string,length:number)=>text.length>length?text.slice(0,length-1).trimEnd()+'…':text
/** Where one message goes and what leaves by itself, for the agent. The owner's page says the same with its own headings. */
export const messages=(cases:readonly Case[])=>[...new Map(cases.flatMap(({filing})=>filing?[[filing.id,filing] as const]:[])).values()].map(({warned_at,mail,notes:codes,...filing})=>({...filing,
 mail:mail.map(({kind,at})=>({kind,at:new Date(at).toISOString()})),...(warned_at?{team_warned_at:new Date(warned_at).toISOString()}:{}),...(codes.length?{why:codes.map(code=>notes[code]).join(' ')}:{})})).reverse()
/** The manager's side in words, also where it would have sent none. */
export function newWords({would,reply,action,needs,unseen,filing}:Pick<Case,'would'|'reply'|'action'|'needs'|'unseen'|'filing'>){
 // Nobody reads an answer to a message nobody saw.
 if(unseen&&filing)return `${lands[filing.lands]}. ${filing.notes.map(code=>notes[code]).join(' ')}`
 if(reply&&would==='reply')return reply
 const why=action||needs
 return (would==='act'?'Done without a reply':would==='hold'?'Handed to a person':'Left alone')+(why?`: ${why}`:'')+(reply?`\n\nIts line to the customer meanwhile: ${reply}`:'')
}
/** Up to 12 pairs. The ones where the old service did better come first and take at least half when there are that many. */
export function examples(cases:readonly Case[],url:(item:Case)=>string){
 const of=(better:Better)=>cases.filter(item=>!item.reason&&item.better===better)
 const worst=of('old'),rest=[...of('unknown').slice(0,2),...of('new').slice(0,2),...of('same').slice(0,2)],shown=worst.slice(0,12-rest.length)
 const more=[...of('unknown').slice(2),...of('new').slice(2),...of('same').slice(2)].slice(0,12-shown.length-rest.length)
 return [...shown,...rest,...more].map(item=>({at:new Date(item.at).toISOString(),title:clip(item.title||item.customer.trim().replace(/\s+/g,' ')||'Customer message',120),
  old:clip([item.old.did&&`Done without writing: ${item.old.did}`,item.old.text].filter(Boolean).join('\n\n'),1000)||null,new:clip(newWords(item),1000),better:item.better,...(item.note?{note:clip(item.note,500)}:{}),url:url(item)}))
}
