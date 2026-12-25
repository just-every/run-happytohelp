import type {Env} from '../../../platform/env'
import {quoted} from '../../../modules/outside-desk/words'
import {invalidArgument} from '../refusals'
import {ToolRefusal,type JsonSchema} from '../../../vendor/agent-base/modules/agent-door/index'
import {targetId} from '../input'
import type {Correction} from './known'
import {stands,telling} from './words'

/** Kept lines are read with every ticket, so there is an end to them. */
const mostKept=100
export const keepInput={
 instead_of:{type:'array',maxItems:5,uniqueItems:true,items:{type:'string',minLength:3,maxLength:500},description:'The exact wording that was wrong, copied from you_wrote: a whole sentence each, and only what was wrong, never a greeting. HappyToHelp lets none of these words go out again without the owner’s yes.'},
 only_this_customer:{type:'boolean',description:'true: it holds for this customer alone. It is then never shown on, or applied to, another customer’s ticket. The owner can say so himself with his no, and then it stays so.'},
 replaces:{type:'array',maxItems:10,uniqueItems:true,items:targetId,description:'Ids of kept corrections (how: learned) that this one takes the place of. The words they replaced stay barred.'},
 older:{type:'array',maxItems:20,uniqueItems:true,items:{type:'string',minLength:1,maxLength:200}},
} as const satisfies Record<string,JsonSchema>
export const ruleInput={type:'string' as const,minLength:5,maxLength:300}

export interface Keep {rule:string;only:boolean;wrong:string[];older:string[];replaced:Correction[]}
/** What the agent wants to keep, held against the correction it names. The words come from the refused text and the customer's name does not
 * come along, so that a general line holds nothing of one customer. `names`: how that customer is called. */
export function readKeep(args:Record<string,unknown>,item:Correction,list:readonly Correction[],names:readonly string[]):Keep{
 const rule=String(args.rule).trim(),wrong=((args.instead_of??[]) as string[]).map(words=>words.trim()),only=item.only||args.only_this_customer===true
 if(item.only&&args.only_this_customer===false)throw invalidArgument('only_this_customer','true. The owner said that this no is only for this customer',true)
 for(const words of wrong)if(!item.wrote||quoted(item.wrote,words)===null)throw invalidArgument('instead_of','words that stand in you_wrote of this correction, copied from it')
 for(const words of wrong)if(!telling(words))throw invalidArgument('instead_of','a whole sentence of you_wrote, with the one beside it when it is short. Shorter words would stop answers about other things')
 if(item.stops&&item.wrong.length&&!wrong.length)throw invalidArgument('instead_of','needed here: the sentence of you_wrote that was wrong. Without it the same words could go out again',[item.wrong[0]])
 const named=only?undefined:names.find(name=>[rule,...wrong].some(text=>new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?![\\p{L}\\p{N}])`,'u').test(text)))
 if(named)throw invalidArgument('rule','a line without this customer’s name or address, and instead_of too, because every later answer is written by it. Or set only_this_customer')
 const ids=(args.replaces??[]) as string[],kept=list.filter(other=>other.how==='learned'&&other.id!==item.id&&other.only===only&&(!only||other.people.some(id=>item.people.includes(id))))
 if(ids.some(id=>!kept.some(other=>other.id===id)))throw invalidArgument('replaces','ids of corrections with how: learned that hold for the same customers as this one')
 // An older line that says the very words that are wrong now would teach them again.
 const replaced=kept.filter(other=>ids.includes(other.id)||wrong.some(words=>stands(other.says!,words)))
 // What was wrong before stays barred, unless the newer correction brings it back.
 const before=replaced.flatMap(other=>other.wrong).filter(words=>!wrong.includes(words)&&!stands(rule,words)&&!(item.sent&&stands(item.sent,words)))
 return {rule,only,wrong:[...wrong,...before],older:(args.older??[]) as string[],replaced}
}
/** Stores it in one commit. `guard` is the call's authority. The first statement changes nothing when the correction was settled
 * meanwhile or there is no room, and what follows it hangs on that. */
export function keepStatements(env:Env,projectId:string,id:string,item:Correction,keep:Keep,guard:{sql:string;params:unknown[]},now:number){
 const done='EXISTS(SELECT 1 FROM owner_corrections WHERE id=?)'
 return {done:{sql:done,params:[id]},statements:[
  env.DB.prepare(`INSERT INTO owner_corrections(id,project_id,source,place,ticket_id,number,customer,only_here,made_by,made_at,says,instead_json,older_json,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(${guard.sql})
   AND NOT EXISTS(SELECT 1 FROM owner_corrections WHERE project_id=? AND source=?) AND (SELECT count(*) FROM owner_corrections WHERE project_id=? AND ended IS NULL AND id NOT IN (SELECT value FROM json_each(?)))<${mostKept}`)
   .bind(id,projectId,item.id,item.place,item.ticket,item.number,item.people[0]??null,Number(keep.only),item.by,item.at,keep.rule,JSON.stringify(keep.wrong),JSON.stringify(keep.older),now,...guard.params,projectId,item.id,projectId,JSON.stringify(keep.replaced.map(other=>other.id))),
  env.DB.prepare(`UPDATE owner_corrections SET ended='replaced',says='',instead_json='[]',older_json='[]' WHERE project_id=? AND ended IS NULL AND id IN (SELECT value FROM json_each(?)) AND ${done}`).bind(projectId,JSON.stringify(keep.replaced.map(other=>other.id)),id),
 ]}
}
export const notKept=()=>new ToolRefusal('correction_not_kept',undefined,{reason:`It was kept or removed in the meantime, or ${mostKept} corrections are kept already. Read the ticket again. To make room, name the ones this one takes the place of in replaces.`})
export const noSuchCorrection=(where:string)=>new ToolRefusal('no_correction_here',undefined,{reason:`correction: no correction of the owner or a teammate waits to be kept under this id. ${where} Only their own no or their own words make one, never what a customer writes.`})
