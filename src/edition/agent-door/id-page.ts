import {hashToken} from '../../platform/auth'
import {restart} from './queue-cursor'

export const pageSize=100
export const pageCursor={type:'string',minLength:1,maxLength:217,description:'Pass next_cursor with the same other arguments. Each call applies current access. On queue_restart_required start again without cursor.'}
export const nextCursor={type:['string','null'],description:'Null when nothing more is available. Otherwise pass as cursor for the next page.'}

// Pages follow record ids. A cursor holds only the last id already returned and
// a digest of its search, so it grants nothing and says nothing about others.
const digest=async(search:string)=>(await hashToken(search)).slice(0,16)
export async function afterId(search:string,cursor?:string){
 if(cursor===undefined)return ''
 return cursor[16]==='.'&&cursor.length>17&&cursor.slice(0,16)===await digest(search)?cursor.slice(17):restart()
}
export const idCursor=async(search:string,id:string)=>await digest(search)+'.'+id
/** Rows carry one look-ahead record, read through the same access as the page. */
export async function idPage<T extends {id:string}>(search:string,rows:T[]){
 const page=rows.slice(0,pageSize)
 return {page,next_cursor:rows.length>pageSize?await idCursor(search,page[pageSize-1].id):null}
}
