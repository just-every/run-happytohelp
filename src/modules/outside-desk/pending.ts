import type {Env} from '../../platform/env'
import {sameDesk,type DeskRow} from './store'

/** The desk already keeps numbers to visit. Bare numbers are webhook work, due in seconds. A number that
 * could not be read waits for an ordinary look instead. Keep no search text or provider error with it. */
const later='unreadable:'
export const announced=(json:string)=>(JSON.parse(json) as string[]).filter(value=>!value.startsWith(later))
export const unreadable=(json:string)=>(JSON.parse(json) as string[]).filter(value=>value.startsWith(later)).map(value=>value.slice(later.length))
export const announcedCountSql=`(SELECT count(*) FROM json_each(named_json) WHERE value NOT LIKE '${later}%')`

/** All waiting reads bind the project first. Keep a previously waiting ticket and its work intact, but
 * neither show its cached details nor wake anybody for it while the desk refuses it. */
export const waitingSql=`t.state='waiting' AND '${later}'||t.number NOT IN
 (SELECT value FROM outside_desks,json_each(named_json) WHERE project_id=?1)`

/** Update only numbers actually checked, in the batch with their tickets. A concurrent hook or another look
 * may have added others. A repeated refusal goes to the back so the next ticket gets a turn. */
export function recordReads(env:Env,row:DeskRow,checked:Set<string>,denied:Set<string>){
 const same=sameDesk(row),marked=(numbers:Set<string>)=>JSON.stringify([...numbers].map(number=>later+number))
 return env.DB.prepare(`UPDATE outside_desks SET named_json=(SELECT json_group_array(value) FROM (
  SELECT value FROM json_each(named_json) WHERE value NOT IN (SELECT value FROM json_each(?))
  UNION ALL SELECT value FROM json_each(?))) WHERE ${same.sql}`).bind(marked(checked),marked(denied),...same.params)
}
