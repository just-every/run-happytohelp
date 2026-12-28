import type {Env} from '../../platform/env'
import type {DeskFound} from './contract'
import type {DeskRow} from './store'
import {sameWords} from './words'

/** At most this many notes, of one ticket the newest, each and together so many characters. */
const most={notes:12,ticket:3,each:1500,all:9000}
/** What stands in every note of HappyToHelp, for one whose row is gone here, such as after a new connection. */
const legacy=/\b(?:Draft|Question to the team) from HappyToHelp\b[^]*The customer does not see this note\.$/
const ours=/^\s*Team only\. HappyToHelp agent “[^”]*” wrote this using the account shown\./
/** What teammates wrote to each other on other tickets. HappyToHelp's own notes are left out: they are drafts, and nobody said so. One
 * that a person changed is theirs. */
export async function theirNotes(env:Env,row:Pick<DeskRow,'project_id'|'author_id'|'author_name'>,notes:DeskFound['notes']){
 if(!notes.length)return []
 const {results:own}=await env.DB.prepare("SELECT number,remote_id,body FROM outside_writes WHERE project_id=? AND kind='note' AND number IN (SELECT value FROM json_each(?))")
  .bind(row.project_id,JSON.stringify([...new Set(notes.map(({number})=>number))])).all<{number:string;remote_id:string|null;body:string|null}>()
 const isOurs=({number,id,note,edited}:DeskFound['notes'][number])=>!edited&&(ours.test(note)||legacy.test(note.trimEnd())||own.some(write=>write.number===number&&(write.remote_id===null?write.body!==null&&sameWords(write.body,note):write.remote_id===id)))
 const on=new Map<string,number>(),theirs=notes.filter(note=>{
  if(isOurs(note))return false
  const count=(on.get(note.number)??0)+1
  on.set(note.number,count)
  return count<=most.ticket
 }).slice(0,most.notes)
 let left=most.all
 return theirs.flatMap(({id:_,edited:__,note,author,...shown})=>{
  const words=note.trim().slice(0,Math.min(most.each,left))
  left-=words.length
  return words?[{...shown,note:words,author:author??(shown.author_id===row.author_id?row.author_name:null),cut:words.length<note.trim().length}]:[]
 })
}
