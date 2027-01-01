import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {connectZendesk,keptDesk} from './kept-desk.mjs'
import {playedZendesk} from './played-zendesk.mjs'

/** What an agent read before it wrote changes: a teammate leaves a private note, or the owner changes a rule. The last public message
 * stays as it was. Nothing written on the old reading goes in, at once or after a yes, and a fresh reading does. */
export async function changedSinceReadJourney(){
 const played=playedZendesk({customers:10,closed:4,open:6}),f=await keptDesk({played}),{tool}=f,shown=number=>played.ticket(number).comments.length
 const see=async number=>tool('read',{id:(await f.waiting())[number].id}),words=({ticket:{id,last_message_id,revision}},content,rules=[])=>({id,last_message_id,revision,content,rests_on:{answers:[],rules}})
 const conflict=async(call,reason)=>{const {refused}=await call;assert.equal(refused?.code,'revision_conflict',JSON.stringify(refused));assert.match(refused.reason,reason);assert.match(refused.next,/outside_desk\.read/)}
 try{
  await connectZendesk(f,played);await f.settle();await f.page('/rules',{body:{content:'Always offer to call back.'}})
  const [noted,ruled,held,kept]=played.numbers('new','open').map(String)
  // A teammate's private note: the customer's message is still the last, and the draft from before is not written.
  const before=await see(noted);assert.deepEqual(before.rules.map(row=>[row.rule,row.from]),[['Always offer to call back.','owner']])
  played.staffAnswers(noted,'Wait with this one, I call them first.',{public:false});const count=shown(noted)
  await conflict(tool('draft',words(before,'The refund is on its way.')),/private note/);assert.equal(shown(noted),count)
  const after=await see(noted);assert.equal(after.ticket.last_message_id,before.ticket.last_message_id);assert.ok(after.ticket.messages.some(row=>!row.public&&row.text.startsWith('Wait with')))
  // The agent's own note changes nothing for it: the same reading still serves for another draft and for an answer that rests on one rule.
  const key=randomUUID(),draft=words(after,'We call you today.'),written=await tool('draft',draft,key);assert.equal(written.draft?.state,'written',JSON.stringify(written));assert.equal((await tool('draft',words(after,'We call you this afternoon.'))).draft?.state,'written')
  const asked=await tool('answer',{...words(after,'We call you this afternoon.',[{id:after.rules[0].id,part:'call back'}]),money:'none',then:'open',owed:null});assert.equal((await f.yes(asked.refused.approval.id)).state,'executed')
  // The owner's yes from then on covers ordinary answers, but not one from before his new rule.
  const old=await see(ruled);await f.page('/rules',{body:{content:'Do not say a refund has started.'}})
  assert.deepEqual(await tool('draft',draft,key),written,'a call that is only repeated keeps its answer');const quiet=shown(ruled)
  await conflict(tool('answer',{...words(old,'Your refund has started.'),money:'none',then:'open',owed:null}),/rules changed/);await conflict(tool('draft',words(old,'Your refund has started.')),/rules changed/);assert.equal(shown(ruled),quiet)
  const now=await see(ruled);assert.equal(now.rules.length,2);assert.equal((await tool('answer',{...words(now,'We look into it.'),money:'none',then:'open',owed:null})).answer?.state,'written')
  // Waiting for the owner: a note or a rule in between, and his yes sends nothing. Left alone, it goes out.
  const waits=async(number,content)=>(await tool('answer',{...words(await see(number),content),money:'none',then:'open',owed:null,ask_owner:'May I?'})).refused.approval.id,became=async id=>(await tool('list')).owner_answers.find(row=>row.approval_id===id)
  const first=await waits(held,'It ships today.');played.staffAnswers(held,'Out of stock until Friday.',{public:false});const still=shown(held);assert.equal((await f.yes(first)).state,'refused');assert.equal(shown(held),still);assert.equal((await became(first)).answer,'yes_not_sent')
  const second=await waits(kept,'It ships on Friday.');await f.page('/rules/'+now.rules[0].id,{method:'DELETE'});assert.equal((await became(second)).answer,'overtaken');const same=shown(kept);assert.equal((await f.yes(second)).state,'refused');assert.equal(shown(kept),same)
  const third=await waits(kept,'It ships on Friday.');assert.equal((await became(third)).answer,'waiting');assert.equal((await f.yes(third)).state,'executed');assert.equal(played.ticket(kept).comments.at(-1).text,'It ships on Friday.')
  // Named case: a short note goes out first and the full answer is held on a fresh reading. The note answered the ticket, and the answer still waits, until somebody finishes the ticket there.
  const [answered,ended]=played.numbers('new','open').map(String).slice(4,6)
  const afterNote=async number=>{
   const {id}=(await f.waiting())[number],now=()=>tool('read',{id});assert.equal((await tool('answer',{...words(await now(),'I passed it on. Until you hear otherwise the term stands.'),money:'none',then:'open',owed:null})).answer?.state,'written')
   return (await tool('answer',{...words(await now(),'You can keep it.'),money:'none',then:'open',owed:null,ask_owner:'May I?'})).refused.approval.id
  }
  const full=await afterNote(answered),stops=await afterNote(ended);await f.look();assert.equal((await became(full)).answer,'waiting');assert.equal((await f.yes(full)).state,'executed');assert.equal(played.ticket(answered).comments.at(-1).text,'You can keep it.')
  played.staffAnswers(ended,'Done.',{public:false,solve:true});assert.equal((await became(stops)).answer,'overtaken');assert.equal((await f.yes(stops)).state,'refused')
  assert.deepEqual(played.unexpected,[])
 }finally{await f.app.close()}
}
