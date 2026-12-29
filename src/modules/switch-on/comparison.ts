import {checkMoney} from './money'

// The report, replay and policy projection all count the same visible rows.
// Neither a pasted copy nor an unimported ticket has a shared identity here.
const scopeNote='Outcomes and reply times cover reviewed rows only. An import and a pasted chat can repeat one turn or answer. Tickets only in another desk are missing. Unique counts are unknown. Keep the original desk in charge and check each ticket, sender and turn there.'
const clockNote='The clock runs from the last customer message in each reviewed row to the first reply saved here, including imports, or the recorded outside answer if there is no reply here. A pasted copy can start later. The clock cannot show delivery, resolution or how fast the manager would reply.'

type Grade='well'|'different'|'wrong'
type Service='new'|'old'|'same'|'unknown'
interface Proposal {would:string|null;reply:string;action:string}
interface First extends Proposal {needs:string;recorded_at:number|null;compared?:{verdict:Grade|null;better:Service|null;why:string;money:number;unbound:number;reply_id:string|null}|null}
export interface ComparisonRow extends Proposal {
 message_id:string;created_at:number;answered_at:number|null;reply_id:string|null;outside:string|null;real:string
 rewritten:number|null;first_json:string|null;verdict:Grade|null;better:Service|null;money:number
}
export const comparisonColumns=`message_id,created_at,answered_at,reply_id,outside,would,rewritten,verdict,better,money,
 CASE WHEN would IS NOT NULL THEN first_json END first_json,CASE WHEN would IS NOT NULL THEN real END real,
 CASE WHEN would IN ('reply','act') THEN reply ELSE '' END reply,CASE WHEN would='act' THEN action ELSE '' END action`

// Check the words even if nobody graded them. Without a reference answer the
// amount is a reason to check, never evidence that the team said something else.
export function moneyReview(proposal:Proposal,real:string,grade:Grade|null){
 if(proposal.would!=='reply'&&proposal.would!=='act')return null
 const own=proposal.reply+(proposal.would==='act'?'\n'+proposal.action:'')
 return checkMoney(own,real,!!grade)
}

export function firstProposal(row:ComparisonRow){
 if(!row.first_json)return null
 const {compared,...first}=JSON.parse(row.first_json) as First
 const valid=compared&&(!compared.verdict||row.real)&&(compared.unbound||compared.reply_id===row.reply_id)
 const verdict=valid&&first.would==='reply'&&first.reply?compared.verdict:null
 return {...first,money_review:moneyReview(first,row.real,verdict),
  compared:valid&&(verdict||compared.better)?{verdict,better:compared.better,why:compared.why,money:!!compared.money}:null}
}

const grades=()=>({recorded:0,holds:0,graded:0,ungraded:0,well:0,different:0,wrong:0,money:0,ungraded_money:0})
function add(to:ReturnType<typeof grades>,proposal:Proposal,grade:Grade|null,money:boolean){
 to.recorded++
 if(proposal.would==='hold')to.holds++
 if(grade){to.graded++;to[grade]++}
 else if(proposal.would==='reply')to.ungraded++
 if(money){to.money++;if(!grade)to.ungraded_money++}
}

export function elapsed(row:ComparisonRow){
 return row.answered_at!==null&&row.answered_at>=row.created_at?(row.answered_at-row.created_at)/1000:null
}

export function comparisonOf(rows:ComparisonRow[]){
 const service={old:0,new:0,same:0,unknown:0,unjudged:0}
 const first=grades(),revised=grades(),latest=grades(),times:number[]=[],flagged:string[]=[]
 let answered=0,unknown=0,not_answered=0,missing_words=0,overlap=0,money_wrong=0
 for(const row of rows){
  if(!row.would)continue
  service[row.better??'unjudged']++
  if(row.reply_id||row.outside==='answered'){
   answered++
   if(!row.real)missing_words++
   const seconds=elapsed(row)
   if(seconds!==null)times.push(seconds)
  }else if(row.outside==='not_answered')not_answered++
  else unknown++
  if(row.would==='reply'&&row.outside==='answered')overlap++
  const original=firstProposal(row),money=!!moneyReview(row,row.real,row.verdict)
  add(latest,row,row.verdict,money)
  if(row.rewritten){
   add(revised,row,row.verdict,money)
   if(original)add(first,original,original.compared?.verdict??null,!!original.money_review)
  }else add(first,row,row.verdict,money)
  if(money||original?.money_review)flagged.push(row.message_id)
  if((money&&row.verdict==='wrong')||(original?.money_review&&original.compared?.verdict==='wrong'))money_wrong++
 }
 times.sort((a,b)=>a-b)
 const half=times.length>>1
 const team=times.length?{seconds:times.length%2?times[half]!:(times[half-1]!+times[half]!)/2,answers:times.length}:null
 return {flagged,money_wrong,comparison:{scope:scopeNote,clock:clockNote,rows:rows.length,reviewed:latest.recorded,answered,unknown,not_answered,overlap,missing_words,missing_time:answered-times.length,
  team,service,first,revised,latest,missing_first:latest.recorded-first.recorded,money_review:flagged.length}}
}
