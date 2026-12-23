import {randomUUID} from 'node:crypto'
import supportFixtures from './support-phase-fixtures.mjs'
import {connectDraftClient} from './draft-client.mjs'
import {legacyPhaseFixture} from './legacy-phase-fixtures.mjs'
import {outsideDeskFixture} from './outside-desk-phase-fixtures.mjs'

const reply='You can change the delivery address in Orders, then Edit address, until the order ships.'

export default async function(input){
 const fixtures=await supportFixtures(input)
 const project=fixtures.values.support.project_id
 const draft=await connectDraftClient({...input,project})
 // The specialist job through native consent, with one waiting request of its own.
 const specialist=await connectDraftClient({...input,project,scope:'support.drafts.write',targets:[`projects/${project}/specialist-drafts/next`]})
 const db=await input.database('DB')
 const contact=randomUUID(),ticket=randomUUID(),message=randomUUID(),at=Date.now()-600_000
 await db.prepare('INSERT INTO contacts(id,project_id,name,created_at) VALUES(?,?,?,?)').bind(contact,project,'Synthetic specialist requester',at).run()
 await db.prepare(`INSERT INTO conversations(id,project_id,contact_id,requester_id,status_id,status_category,subject,priority,revision,last_message_id,created_at,updated_at)
  VALUES(?,?,?,?,'open','open','Synthetic delivery address request','normal',1,?,?,?)`).bind(ticket,project,contact,contact,message,at,at).run()
 await db.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
  VALUES(?,?,?,?,?,'contact','Where can I change the delivery address for my order?',1,?)`).bind(message,project,ticket,randomUUID(),contact,at).run()
 const wake=await db.prepare('SELECT wake_key FROM h2h_draft_work_wakes WHERE current=1 AND grant_id=? AND conversation_id=?')
  .bind(specialist.clientId.slice('edition:'.length),ticket).first()
 if(!wake)throw new Error('The specialist grant received no wake for its waiting request')
 // A finished conversation, for what a manager would have done before sending was on.
 const past={contact_id:contact,conversation_id:randomUUID(),message_id:randomUUID()}
 await db.prepare(`INSERT INTO conversations(id,project_id,contact_id,requester_id,status_id,status_category,subject,priority,revision,last_message_id,created_at,updated_at)
  VALUES(?,?,?,?,'solved','solved','Synthetic past request','normal',1,?,?,?)`).bind(past.conversation_id,project,contact,contact,past.message_id,at,at).run()
 await db.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
  VALUES(?,?,?,?,?,'contact','Is synthetic record 321-54-6789 still on file?',1,?)`).bind(past.message_id,project,past.conversation_id,randomUUID(),contact,at).run()
 // An answer already recorded beside the one the customer got, ready to be compared.
 const pair={conversation_id:randomUUID(),message_id:randomUUID()},reply_id=randomUUID()
 await db.prepare(`INSERT INTO conversations(id,project_id,contact_id,requester_id,status_id,status_category,subject,priority,revision,last_message_id,created_at,updated_at)
  VALUES(?,?,?,?,'solved','solved','Synthetic answered request','normal',2,?,?,?)`).bind(pair.conversation_id,project,contact,contact,reply_id,at,at).run()
 for(const [id,actor,role,content,revision] of [[pair.message_id,contact,'contact','When does the synthetic parcel leave?',1],[reply_id,'import:synthetic:1','operator','It leaves on Monday.',2]])await db.prepare(`INSERT INTO messages(id,project_id,conversation_id,local_id,actor_id,actor_role,content,revision,created_at)
  VALUES(?,?,?,?,?,?,?,?,?)`).bind(id,project,pair.conversation_id,randomUUID(),actor,role,content,revision,at).run()
 await db.prepare("INSERT INTO switch_on_turns(message_id,project_id,conversation_id,would,reply,proposed_at) VALUES(?,?,?,'reply','It leaves on Monday morning.',?)").bind(pair.message_id,project,pair.conversation_id,at).run()
 const legacyPackage=await legacyPhaseFixture(input,project)
 const outside=await outsideDeskFixture(input,project)
 return {...fixtures,values:{...fixtures.values,legacyPackage,outside,specialist:{wake_key:wake.wake_key,conversation_id:ticket,reply},switchOn:past,switchOnPair:pair},clients:{...fixtures.clients,draft,specialist}}
}
