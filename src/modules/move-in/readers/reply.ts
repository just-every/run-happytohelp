/** One message or private note on a conversation an earlier import holds, as the rows of its own it has there. */
export function replyTables({projectId,conversation,target,sid,visible,person,actor,content,when,original}:{projectId:string;conversation:string;target:string;sid:string;visible:boolean;person:Record<string,any>;actor:string;content:string;when:number;original:unknown}):Record<string,Record<string,any>[]>{
 if(!visible)return {move_in_notes:[{id:target,project_id:projectId,conversation_id:conversation,author_json:JSON.stringify(person),content,created_at:when,source_time:JSON.stringify(original)}]}
 return {
  messages:[{id:target,project_id:projectId,conversation_id:conversation,local_id:`import:${sid}`,actor_id:actor,actor_role:person.role,content,created_at:when,intent_hash:null,bucket_id:null,erased_at:null,citations_json:'[]'}],
  move_in_message_sources:[{message_id:target,project_id:projectId,author_json:JSON.stringify(person),source_id:sid,source_time:JSON.stringify(original),time_provenance:'source'}]}
}
/** A message that had a file which stays in the other product names it. */
export const leftBehind=(product:string,attachments:unknown)=>{
 const names=(Array.isArray(attachments)?attachments:[]).map(file=>file?.name).filter(name=>typeof name==='string'&&name.trim())
 return names.length?`File left in ${product}: ${names.join(', ')}`:''
}
export const wordless=(body:unknown)=>body==null||typeof body==='string'&&!body.trim()
/** Intercom puts the words a customer reopened a conversation with, a quick reply they pressed, and the words a
 * teammate closed it with on parts of those types. Without words such a part is only an event. */
export const spoken=(part:any)=>part.part_type==='comment'||['open','close','quick_reply'].includes(part.part_type)&&typeof part.body==='string'&&part.body.trim()!==''
