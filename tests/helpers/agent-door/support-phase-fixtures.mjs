import adoptionFixtures from './phase-fixtures.mjs'
import {importPhaseFixture} from './import-phase-fixtures.mjs'

/** New-tool catalogue fixtures are prepared separately from the retained n13
 * adoption rubric. Every phase gets fresh native case/draft ownership. */
export default async function(input){
 const {request,origin,cookie}=input
 const native=async(path,body,method=body===undefined?'GET':'POST')=>{
  const response=await request(origin+path,{method,headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})})
  if(!response.ok)throw new Error('Native operator tool fixture preparation refused')
  return response.json()
 }
 const link=await native('/api/rer/business-project'),project=link.linked.project_id,P=`/api/management/projects/${project}`
 const contact=(await native(P+'/contacts',{name:'Synthetic operator case'})).data
 const ticket=await native('/api/conversations',{projectId:project,contactId:contact.id})
 const pitch=(await native(P+'/contacts',{name:'Synthetic sales pitch'})).data
 const spam=await native('/api/conversations',{projectId:project,contactId:pitch.id})
 const reply=(await native(P+'/macros',{title:'Synthetic operator preparation',content:'Synthetic patient record 321-54-6789 response.'})).data
 await native(P+'/settings',{unavailable_message:'Synthetic patient record 321-54-6789 office notice.'},'PUT')
 const externalTicket=await native('/api/conversations',{projectId:project,contactId:contact.id})
 const draft=await native(`/api/knowledge/${project}/articles`,{
  title:`Synthetic publication ${externalTicket.id}`,content:'Synthetic identity-format example 321-54-6789 for the disposable help center.',status:'draft',
 })
 const starter=await native(`/api/knowledge/${project}/articles`,{title:`Synthetic starter ${externalTicket.id}`,content:'Synthetic starter help.',status:'draft'})
 const articles=await native(`/api/knowledge/${project}/articles`)
 const article=articles.find(article=>article.id===draft.id)
 const external={ticket_id:externalTicket.id,revision:externalTicket.revision,last_message_id:externalTicket.last_message_id,
  article_id:article.id,source_revision:article.source_revision}
 const retained=await adoptionFixtures(input)
 return {...retained,values:{...retained.values,moveIn:importPhaseFixture(input),external,support:{project_id:project,spam_id:spam.id,spam_version:spam.ticket_version,conversation_id:ticket.id,revision:ticket.revision,last_message_id:ticket.last_message_id,reply_id:reply.id,reply_version:reply.version,draft_id:starter.id,draft_revision:articles.find(article=>article.id===starter.id).source_revision}}}
}
