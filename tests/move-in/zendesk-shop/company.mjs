#!/usr/bin/env node
// Kettle & Quill: a wholly invented online shop leaving Zendesk. Nothing here is
// a real person, company or message; every address is under .example.
//
//   node tests/move-in/zendesk-shop/company.mjs OUTPUT_FOLDER
//
// writes the same files every time:
//   friday/   what the owner exports on the day of the move
//   monday/   the same export again for what changed until mail moved
//   bytes/    attachment files saved by hand (the export leaves them out)
//   blocklist.txt, habits.md   what no export contains
// and truth.json, the answer key. A mover must never read truth.json.
import {mkdir,rm,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

/** Which vendor page each file's shape rests on. All read on 2026-12-22. */
export const SOURCES={
 'export_*.json':'https://support.zendesk.com/hc/en-us/articles/4408886165402 (NDJSON; a ticket above 1 MB loses its comments and is listed in a file of its own)',
 'tickets':'https://developer.zendesk.com/api-reference/ticketing/tickets/tickets/',
 'ticket comments':'https://developer.zendesk.com/api-reference/ticketing/tickets/ticket_comments/',
 'users':'https://developer.zendesk.com/api-reference/ticketing/users/users/',
 'api/identities.json':'https://developer.zendesk.com/api-reference/ticketing/users/user_identities/',
 'api/macros.json':'https://developer.zendesk.com/api-reference/ticketing/business-rules/macros/',
 'api/views.json':'https://developer.zendesk.com/api-reference/ticketing/business-rules/views/',
 'api/triggers.json':'https://developer.zendesk.com/api-reference/ticketing/business-rules/triggers/',
 'api/articles.json':'https://developer.zendesk.com/api-reference/help_center/help-center-api/articles/',
 'api/suspended_tickets.json':'https://developer.zendesk.com/api-reference/ticketing/tickets/suspended_tickets/',
 'blocklist.txt':'https://support.zendesk.com/hc/en-us/articles/4408886840986 (a box in Admin Center; not in any export or API we found)',
}
const ORG='https://kettle-quill.zendesk.example',DAY=86400000,FRIDAY=Date.parse('2026-12-18T17:00:00Z')
function random(seed){return ()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
const iso=at=>new Date(Math.floor(at/1000)*1000).toISOString().replace('.000Z','Z')

const first=['Aoife','Björn','Chidi','Dorota','Émile','Fatima','Göran','Hana','İpek','João','Katarzyna','Lúcia','Mihai','Nguyễn','Ólafur','Priya','Quentin','Renée','Søren','Tomáš','Ursula','Věra','Wiremu','Xiomara','Yūki','Zoë']
const last=['Abernathy','Brânză','Çelik','Dvořák','Eriksen','Fernández','Grünwald','Håkansson','Ibekwe','Jóhannsdóttir','Kowalczyk','Lindqvist','Müller','Nakagawa','O’Rourke','Pereira','Quist','Rossi','Šimić','Tremblay','Ueda','Válek','Wójcik','Yıldız','Ziegler']
const zones=[['London','Europe/London'],['Copenhagen','Europe/Copenhagen'],['Tokyo','Asia/Tokyo'],['Eastern Time (US & Canada)','America/New_York'],['Pacific/Auckland','Pacific/Auckland']]
const topics=[
 ['Where is my order','I ordered the enamel kettle nine days ago and tracking has not moved.','The courier has it at the depot. It should be with you in two working days.','where_is_my_order'],
 ['Teapot arrived chipped','The spout of the stoneware pot is chipped. I have kept the box.','Sorry about that. A new pot leaves us today and you can keep the chipped one.','damaged'],
 ['Wrong nib size','I asked for a fine nib and received a broad one.','We have posted the fine nib. Please put the broad one in the return envelope.','wrong_item'],
 ['Rückgabe Füllfederhalter','Ich möchte den Füller zurückgeben. Er kratzt auf dem Papier.','Gerne. Das Rücksendeetikett liegt bei.','returns'],
 ['Facture manquante','Bonjour, je n’ai pas reçu la facture de ma commande.','Bonjour, la voici en pièce jointe.','invoice'],
 ['インクの色について','藍色のインクは耐水性ですか。','はい、乾いた後は耐水性です。','product_question'],
 ['Discount code refused','The code from your newsletter says expired but it is valid until Sunday.','Fixed. Please try it again.','discount'],
 ['Change delivery address','Please send it to my office instead, I typed the old address.','Changed before it was packed.','address_change'],
]
const staff=[
 {id:9001,name:'Marguerite Oyelaran',email:'marguerite@kettle-quill.example',role:'admin'},
 {id:9002,name:'Tobias Fenwick',email:'tobias@kettle-quill.example',role:'agent'},
 {id:9003,name:'Saoirse Maguire',email:'saoirse@kettle-quill.example',role:'agent'},
 {id:9004,name:'Dmitri Vasquez',email:'dmitri@kettle-quill.example',role:'agent'},
 {id:9005,name:'Yewande Holm',email:'yewande@kettle-quill.example',role:'agent'},
]
export function build(){
 const r=random(20261218),pick=list=>list[Math.floor(r()*list.length)],stamp=(a,b)=>({created_at:iso(a),updated_at:iso(b)})
 const user=(id,name,email,extra={})=>{const [time_zone,iana_time_zone]=pick(zones),at=FRIDAY-(400+r()*1200)*DAY;return {id,url:`${ORG}/api/v2/users/${id}.json`,name,email,...stamp(at,at+r()*300*DAY),time_zone,iana_time_zone,phone:null,shared_phone_number:null,photo:null,locale_id:1,locale:'en-GB',organization_id:null,role:'end-user',verified:true,external_id:null,tags:[],alias:null,active:true,shared:false,shared_agent:false,last_login_at:null,two_factor_auth_enabled:null,signature:null,details:null,notes:null,role_type:null,custom_role_id:null,moderator:false,ticket_restriction:'requested',only_private_comments:false,restricted_agent:true,suspended:false,default_group_id:null,report_csv:false,user_fields:{order_count:Math.floor(r()*9)},...extra}}
 const users=staff.map(s=>user(s.id,s.name,s.email,{role:s.role,role_type:s.role==='admin'?4:null,default_group_id:801,ticket_restriction:null,restricted_agent:false}))
 // Somebody who left two years ago and still wrote half the archive.
 users.push(user(9006,'Colm Pettersen','colm@kettle-quill.example',{role:'agent',active:false,suspended:true,role_type:null}))
 for(let i=0;i<2400;i++){
  const name=`${first[i%26]} ${last[(i*7+Math.floor(i/26))%25]}`,none=i%97===50
  users.push(user(20001+i,name,none?null:`shopper${i+1}@post${i%7}.example`,{verified:!none,phone:i%11?null:`+44 20 7946 ${String(i%1000).padStart(4,'0')}`,organization_id:i%60?null:701+i/60%4,suspended:i%600===599,tags:i%50?[]:['vip'],...(i%130===7?{name:name.toUpperCase()}:{}),...(i===12?{notes:'Phone first. Never email about the anniversary order.'}:{})}))
 }
 const identity=(id,user_id,value,primary=true)=>({url:`${ORG}/api/v2/users/${user_id}/identities/${id}.json`,id,user_id,type:'email',value,verified:true,verification_method:'full',primary,...stamp(FRIDAY-500*DAY,FRIDAY-500*DAY),undeliverable_count:0,deliverable_state:'deliverable'})
 const identities=staff.map(s=>identity(s.id*10,s.id,s.email))
 // One customer who writes from three addresses.
 const triple=20031,main=users.find(u=>u.id===triple).email
 identities.push(identity(300311,triple,main),identity(300312,triple,'studio@inkandclay.example',false),identity(300313,triple,'aoife.personal@post3.example',false))
 const groups=[[801,'Support',true],[802,'Refunds',true],[803,'Owner only',false]].map(([id,name,is_public])=>({url:`${ORG}/api/v2/groups/${id}.json`,id,name,description:'',is_public,default:id===801,deleted:false,...stamp(FRIDAY-1500*DAY,FRIDAY-900*DAY)}))
 const group_memberships=staff.flatMap((s,i)=>[801,802].map((group_id,j)=>({url:`${ORG}/api/v2/group_memberships/${8100+i*2+j}.json`,id:8100+i*2+j,user_id:s.id,group_id,default:!j,...stamp(FRIDAY-900*DAY,FRIDAY-900*DAY)})))
 const organizations=['Ink & Clay Studio','Café Lumière','北の文具店','Nørrebro Skrivestue'].map((name,i)=>({url:`${ORG}/api/v2/organizations/${701+i}.json`,id:701+i,name,shared_tickets:false,shared_comments:false,external_id:null,...stamp(FRIDAY-900*DAY,FRIDAY-200*DAY),domain_names:i?[]:['inkandclay.example'],details:'',notes:'',group_id:null,tags:[],organization_fields:{}}))
 const ticket_fields=[
  {id:601,type:'text',title:'Order number'},
  {id:602,type:'tagger',title:'Sleep until',custom_field_options:[['Tomorrow','sleep_tomorrow'],['Next week','sleep_next_week'],['After the refund batch','sleep_refund_batch']].map(([name,value],i)=>({id:6020+i,name,raw_name:name,value,default:false}))},
 ].map((f,i)=>({url:`${ORG}/api/v2/ticket_fields/${f.id}.json`,raw_title:f.title,title_in_portal:f.title,raw_title_in_portal:f.title,description:'',raw_description:'',position:i,active:true,required:false,collapsed_for_agents:false,regexp_for_validation:null,visible_in_portal:false,editable_in_portal:false,required_in_portal:false,agent_can_edit:true,tag:null,removable:true,...stamp(FRIDAY-900*DAY,FRIDAY-900*DAY),...f}))
 let commentId=5000000,attachmentId=70000;const bytes={}
 const via=(requester)=>({channel:'email',source:{from:{address:requester.email,name:requester.name},to:{address:'support@kettle-quill.example',name:'Kettle & Quill'},rel:null}})
 const comment=(author_id,body,at,visible=true,extra={})=>({id:++commentId,type:'Comment',author_id,body,html_body:`<div class="zd-comment" dir="auto"><p dir="auto">${body.replaceAll('\n','<br>')}</p></div>`,plain_body:body,public:visible,attachments:[],audit_id:commentId+90000000,via:{channel:visible&&author_id>20000?'email':'web',source:{from:{},to:{},rel:null}},created_at:iso(at),metadata:{system:{client:'Mozilla/5.0',ip_address:'192.0.2.7'},custom:{}},...extra})
 const attach=(name,type,text)=>{const id=++attachmentId;bytes[`${id}-${name}`]=text;return {url:`${ORG}/api/v2/attachments/${id}.json`,id,file_name:name,content_url:`${ORG}/attachments/token/invented${id}/?name=${name}`,mapped_content_url:`${ORG}/attachments/token/invented${id}/?name=${name}`,content_type:type,size:Buffer.byteLength(text),width:null,height:null,inline:false,deleted:false,malware_access_override:false,malware_scan_result:'malware_not_found',thumbnails:[]}}
 const ticket=(id,requester,subject,status,comments,extra={})=>({url:`${ORG}/api/v2/tickets/${id}.json`,id,external_id:null,via:via(requester),created_at:comments[0].created_at,updated_at:comments.at(-1).created_at,type:null,subject,raw_subject:subject,description:comments[0].body,priority:null,status,recipient:'support@kettle-quill.example',requester_id:requester.id,submitter_id:requester.id,assignee_id:9002+id%4,organization_id:requester.organization_id??null,group_id:801,collaborator_ids:[],follower_ids:[],email_cc_ids:[],forum_topic_id:null,problem_id:null,has_incidents:false,is_public:true,due_at:null,tags:[],custom_fields:[{id:601,value:null},{id:602,value:null}],satisfaction_rating:{score:'unoffered'},sharing_agreement_ids:[],custom_status_id:{new:1,open:2,pending:3,hold:4,solved:5,closed:6}[status],fields:[{id:601,value:null},{id:602,value:null}],followup_ids:[],ticket_form_id:null,brand_id:1,allow_channelback:false,allow_attachments:true,from_messaging_channel:false,comments,...extra})
 const customers=users.filter(u=>u.role==='end-user'),tickets=[],reasons={}
 const set=(t,id,value)=>{for(const list of [t.custom_fields,t.fields])list.find(f=>f.id===id).value=value}
 // Three thousand nine hundred and forty finished conversations over four years.
 for(let i=0;i<3940;i++){
  const id=1001+i,requester=customers[Math.floor(r()*r()*customers.length)],[subject,ask,answer,tag]=topics[i%topics.length],at=FRIDAY-(1460-i*1451/3940)*DAY,agent=i<1500&&i%2?9006:9002+i%4,order=`KQ-${100000+i}`
  const comments=[comment(requester.id,`${ask}\n\nOrder ${order}\n${requester.name}`,at)]
  if(i%3===0)comments.push(comment(agent,`Checked ${order} with the warehouse. Margin note ${i}: do not tell the customer our cost.`,at+3e6,false))
  comments.push(comment(agent,`${answer}\n\nKettle & Quill`,at+7e6))
  if(i%4===0)comments.push(comment(requester.id,'Thank you, that is sorted.',at+DAY))
  if(i%40===0)comments[0].attachments=[attach('photo-note.txt','text/plain',`Invented picture description for ${order}\n`)]
  const t=ticket(id,requester,`${subject} ${order}`,i<3860?'closed':'solved',comments,{assignee_id:agent===9006?null:agent,tags:[tag,...(i%25?[]:['kept_box'])],priority:i%9?null:'normal',...(i%30===3?{satisfaction_rating:{id:400000+i,score:i%60===3?'good':'bad',comment:i%60===3?'Quick and kind':'Took too long',reason:null}}:{})})
  if(i%2===0)set(t,601,order);tickets.push(t)
 }
 // The habit they use to look things up: last year's hallmark question.
 Object.assign(tickets[2700],{subject:'Hallmark on the silver caddy spoon KQ-102700',raw_subject:'Hallmark on the silver caddy spoon KQ-102700'})
 // One very long wholesale thread, and one so large that the export drops its comments.
 const wholesale=customers[60];tickets[2000].comments=Array.from({length:240},(_,i)=>comment(i%2?9003:wholesale.id,`Wholesale thread message ${i+1}. ${'We went back and forth about crate sizes, pallets and Danish customs. '.repeat(14)}`,FRIDAY-700*DAY+i*3600000))
 Object.assign(tickets[2000],{requester_id:wholesale.id,submitter_id:wholesale.id,updated_at:tickets[2000].comments.at(-1).created_at,created_at:tickets[2000].comments[0].created_at,description:tickets[2000].comments[0].body,subject:'Wholesale crates 2025'})
 const dropped=tickets[2500];dropped.comments=[];
 for(const i of [900,901,902])Object.assign(tickets[i],{group_id:803,subject:`Owner matter ${i}`,raw_subject:`Owner matter ${i}`})
 // A merged pair keeps both tickets and a private comment on each.
 tickets[3900].comments.push(comment(9002,'This request was closed and merged into request #4902.',FRIDAY-20*DAY,false))
 // The work on the desk that Friday: sixty tickets.
 const plan=[...Array(6).fill('new'),...Array(24).fill('open'),...Array(20).fill('pending'),...Array(10).fill('hold')]
 plan.forEach((status,i)=>{
  const id=5001+i,requester=i===30?customers.find(u=>u.id===triple):customers[100+i*3],[subject,ask,answer,tag]=topics[i%topics.length],at=FRIDAY-(6-i/12)*DAY,agent=9002+i%4,order=`KQ-${200000+i}`,comments=[comment(requester.id,`${ask}\n\nOrder ${order}`,at)]
  if(status!=='new'){if(i%2)comments.push(comment(agent,`Private: courier claim opened for ${order}, supplier pays.`,at+2e6,false));if(i%3||status!=='open')comments.push(comment(agent,`${answer} Could you confirm the postcode?`,at+5e6))}
  if(status==='open'&&i%3)comments.push(comment(requester.id,`The postcode is KQ1 ${i}AA.`,at+9e6))
  const t=ticket(id,requester,`${subject} ${order}`,status,comments,{tags:[tag],...(status==='new'?{assignee_id:null,group_id:i===5?null:801}:{})})
  set(t,601,order)
  // No snooze exists in the product: they set a task due date and a "Sleep until" field.
  if(status==='hold'){t.type='task';t.due_at=iso(FRIDAY+(3+i%4)*DAY);t.tags.push('asleep','sleep_next_week');set(t,602,'sleep_next_week')}
  tickets.push(t)
 })
 for(const [offset,amount] of [[12,'£48.00'],[13,'£112.50']]){
  const t=tickets.find(x=>x.id===5001+offset),customer=t.requester_id
  t.subject=t.raw_subject=`Refund for order KQ-${200000+offset}`;t.group_id=802;t.tags=['refund_started']
  t.comments.push(comment(9003,`We have started your refund of ${amount}. It goes out with Wednesday's batch.`,FRIDAY-DAY),comment(9003,`PRIVATE: refund ${amount} approved by Marguerite, NOT yet paid. Pay it once, in Wednesday's batch, then tell the customer.`,FRIDAY-DAY+6e5,false))
  t.updated_at=t.comments.at(-1).created_at;reasons[t.id]={customer,amount}
 }
 tickets.find(t=>t.id===5010).comments[0].attachments=[attach('broken-spout.txt','text/plain','Invented photo of a broken spout\n')]
 for(const t of tickets)if(t.comments.length)t.updated_at=t.comments.map(c=>c.created_at).sort().at(-1)
 const rule=(id,title,conditions,actions,extra={})=>({url:`${ORG}/api/v2/triggers/${id}.json`,id,title,raw_title:title,description:null,active:true,default:false,position:id%100,category_id:'1',conditions,actions,...stamp(FRIDAY-800*DAY,FRIDAY-90*DAY),...extra})
 const all=(...c)=>({all:c.map(([field,operator,value])=>({field,operator,value})),any:[]})
 const macros=[
  ['Where is my order',[['comment_value','Hello {{ticket.requester.first_name}},\n\nYour parcel is with the courier.'],['status','pending'],['current_tags','where_is_my_order']]],
  ['Refund started',[['comment_value','We have started your refund. It goes out with Wednesday’s batch.'],['status','hold'],['current_tags','refund_started']]],
  ['Refund paid',[['comment_value','Your refund has been paid.'],['status','solved'],['remove_tags','refund_started']]],
  ['Chipped pot',[['comment_value_html','<p>Sorry about the <strong>chip</strong>. A new one leaves today.</p>'],['status','solved']]],
  ['Ask for a photo',[['comment_value','Could you send us a photo?'],['status','pending']]],
  ['Rücksendung',[['comment_value','Das Rücksendeetikett liegt bei.'],['status','pending']]],
  ['Private: courier claim',[['comment_value','Courier claim opened.'],['comment_mode_is_public','false']]],
  ['Sleep for a week',[['status','hold'],['custom_fields_602','sleep_next_week']]],
  ['Old Christmas cut-off 2024',[['comment_value','Order by 18 December.']],false],
  ['Only Marguerite',[['comment_value','Goodwill voucher.']],true,{type:'User',id:9001}],
 ].map(([title,actions,active=true,restriction=null],i)=>({url:`${ORG}/api/v2/macros/${501+i}.json`,id:501+i,title,raw_title:title,active,default:false,position:i,description:null,...stamp(FRIDAY-700*DAY,FRIDAY-60*DAY),actions:actions.map(([field,value])=>({field,value})),restriction}))
 const triggers=[
  rule(401,'Refund words are urgent',all(['tags','contains','refund_started']),[{field:'priority',value:'high'},{field:'group_id',value:'802'}]),
  rule(402,'Tell the customer we received it',all(['update_type','is','Create']),[{field:'notification_user',value:['requester_id','We got your message','Thanks, we answer within a day.']}],{default:true}),
  rule(403,'VIP to Saoirse',all(['requester_tags','includes','vip']),[{field:'assignee_id',value:'9003'}]),
 ]
 const automations=[
  rule(411,'Wake sleeping tickets',all(['status','is','hold'],['hours_since_updated','greater_than','168']),[{field:'status',value:'open'},{field:'remove_tags',value:'asleep'}]),
  rule(412,'Close four days after solved',all(['status','is','solved'],['hours_since_solved','greater_than','96']),[{field:'status',value:'closed'}],{default:true}),
 ].map(a=>({...a,url:a.url.replace('triggers','automations')}))
 const views=[
  ['Unsolved',all(['status','less_than','solved']),null],['Refunds under way',all(['tags','contains','refund_started'],['status','less_than','solved']),null],
  ['My tickets',all(['assignee_id','is','current_user'],['status','less_than','solved']),null],['Asleep',all(['status','is','hold']),null],
  ['Marguerite only',all(['group_id','is','803']),{type:'Group',id:803}],
 ].map(([title,conditions,restriction],i)=>({url:`${ORG}/api/v2/views/${301+i}.json`,id:301+i,title,raw_title:title,active:true,position:i,description:null,default:false,...stamp(FRIDAY-700*DAY,FRIDAY-30*DAY),execution:{group_by:null,group_order:'desc',sort_by:'updated_at',sort_order:'desc',group:null,sort:{id:'updated',title:'Updated',order:'desc'},columns:[{id:'subject',title:'Subject'},{id:'requester',title:'Requester'}],fields:[],custom_fields:[]},conditions,restriction}))
 const guide=(id,extra)=>({id,url:`${ORG}/api/v2/help_center/${id}.json`,html_url:`${ORG}/hc/en-gb/${id}`,locale:'en-gb',source_locale:'en-gb',outdated:false,...stamp(FRIDAY-600*DAY,FRIDAY-40*DAY),...extra})
 const categories=[guide(201,{name:'Orders',description:'',position:0}),guide(202,{name:'Care',description:'',position:1})]
 const sections=['Delivery','Returns','Kettles','Pens and ink'].map((name,i)=>guide(211+i,{name,description:'',position:i,category_id:i<2?201:202,parent_section_id:null,sorting:'manual',theme_template:'section_page'}))
 const articles=Array.from({length:80},(_,i)=>guide(100001+i,{author_id:9001,comments_disabled:false,draft:i%16===15,promoted:i===0,position:i%20,vote_sum:0,vote_count:0,section_id:211+i%4,name:`Guide ${i+1}`,title:['How long delivery takes','Sending something back','Descaling your kettle','Washing a nib'][i%4]+` (${i+1})`,label_names:[],permission_group_id:1,content_tag_ids:[],user_segment_id:i===40?55:null,user_segment_ids:i===40?[55]:[],edited_at:iso(FRIDAY-40*DAY),body:`<h2>Good to know</h2><p>Invented answer ${i+1}. ${i===41?'Très utile pour les théières.':'Rinse, dry and rest.'}</p><ul><li>One</li><li>Two</li></ul>`}))
 const suspended_tickets=['Out of office','Cheap followers','Order KQ-200999 never came'].map((subject,i)=>({url:`${ORG}/api/v2/suspended_tickets/${31+i}.json`,id:31+i,author:{id:null,name:['Auto','Spammer','Ines Marlowe'][i],email:['noreply@post1.example','buy@spam.example','ines.marlowe@post5.example'][i]},subject,content:['I am away.','Buy followers now.','Hello, my order KQ-200999 has not arrived. Can you help?'][i],cause:['Automated response mail','Detected as spam','Detected as spam'][i],cause_id:[20,0,0][i],message_id:`<${31+i}@post.example>`,ticket_id:null,recipient:'support@kettle-quill.example',...stamp(FRIDAY-3*DAY,FRIDAY-3*DAY),via:{channel:'email',source:{from:{address:'x@post.example',name:''},to:{address:'support@kettle-quill.example',name:'Kettle & Quill'},rel:null}},attachments:[],brand_id:1,error_messages:null}))

 // Between Friday's export and Monday 09:00, when mail starts arriving here.
 const monday=structuredClone(tickets.filter(t=>[5007,5008,5010,5013,5014,5031,5040,5052,4938].includes(t.id))),at=n=>FRIDAY+DAY+n*3600000,by=id=>monday.find(t=>t.id===id)
 const after=(id,author,body,n,visible=true)=>by(id).comments.push(comment(author,body,at(n),visible)),who=id=>by(id).requester_id
 after(5007,who(5007),'Any news? I need it before Thursday.',1)
 after(5008,9002,'Found it. A replacement is on its way.',2);by(5008).status='solved'
 after(5010,who(5010),'Here is the second picture you asked for.',3);after(5010,9003,'PRIVATE: supplier admits the fault.',4,false)
 after(5013,9003,'Your refund of £48.00 has been paid.',5);after(5013,9003,'PRIVATE: £48.00 paid Saturday by hand, take it OUT of Wednesday’s batch.',6,false);by(5013).status='solved';by(5013).tags=[]
 after(5031,who(5031),'Writing again, still waiting for the label.',7);by(5031).status='open'
 by(5040).subject=by(5040).raw_subject='URGENT '+by(5040).subject;by(5040).priority='urgent'
 after(5052,who(5052),'Please cancel this, I found one locally.',8);by(5052).status='open'
 after(4938,who(4938),'It broke again.',9);by(4938).status='open'
 monday.splice(monday.indexOf(by(5014)),1)
 for(const t of monday)t.updated_at=t.comments.at(-1).created_at>t.updated_at?t.comments.at(-1).created_at:iso(at(10))
 const late=customers.slice(2300,2306);late.forEach((u,i)=>monday.push(ticket(5061+i,u,`${topics[i][0]} KQ-${200061+i}`,'new',[comment(u.id,`${topics[i][1]} Sent over the weekend.`,at(11+i))],{assignee_id:null})))
 const changedUser={...users.find(u=>u.id===who(5007)),name:'Renamed Shopper',updated_at:iso(at(12))}
 return {bytes,refunds:reasons,friday:{tickets,users,organizations,oversized:dropped,api:{groups,group_memberships,identities,ticket_fields,macros,triggers,automations,views,suspended_tickets,categories,sections,articles}},monday:{tickets:monday,users:[changedUser,...users.filter(u=>u!==undefined&&u.id!==changedUser.id&&monday.some(t=>t.requester_id===u.id))]}}
}
const lines=(kind,rows)=>rows.map(row=>JSON.stringify({[kind]:row})).join('\n')+'\n'
export async function write(folder){
 const {friday,monday,bytes,refunds}=build(),out=resolve(folder)
 for(const name of ['friday','monday','bytes'])await rm(join(out,name),{recursive:true,force:true})
 for(const name of ['friday/api','monday','bytes'])await mkdir(join(out,name),{recursive:true})
 // Zendesk splits a large export over several files; two rows are listed twice.
 const chunks=[0,1,2].map(i=>friday.tickets.filter((_,index)=>index%3===i));chunks[1].push(friday.tickets[0],friday.tickets[3950])
 for(const [i,rows] of chunks.entries())await writeFile(join(out,`friday/export_2026_12_18_7f3a91c2_${i}.json`),lines('ticket',rows.map(t=>{if(t!==friday.oversized)return t;const {comments,...row}=t;return row})))
 await writeFile(join(out,'friday/export_2026_12_18_7f3a91c2_errors.json'),lines('ticket',[{id:friday.oversized.id,subject:friday.oversized.subject,comments:[{error:'MaximumCommentsSizeExceeded',details:'The comments exceeded the export size limit.'}]}]))
 await writeFile(join(out,'friday/export_2026_12_18_users_0.json'),lines('user',friday.users))
 await writeFile(join(out,'friday/export_2026_12_18_organizations_0.json'),lines('organization',friday.organizations))
 for(const [name,rows] of Object.entries(friday.api))await writeFile(join(out,`friday/api/${name}.json`),JSON.stringify({[name]:rows,next_page:null,previous_page:null,count:rows.length},null,1))
 await writeFile(join(out,'monday/export_2026_12_21_b2280d11_0.json'),lines('ticket',monday.tickets))
 await writeFile(join(out,'monday/export_2026_12_21_users_0.json'),lines('user',monday.users))
 for(const [name,text] of Object.entries(bytes))await writeFile(join(out,'bytes',name),text)
 await writeFile(join(out,'blocklist.txt'),'suspend:spam.example reject:buy@worse-spam.example\n')
 await writeFile(join(out,'habits.md'),`# What nobody wrote down (each person said it when asked)

- Refunds are paid in one batch on Wednesday. The tag refund_started means promised, not paid.
- "Asleep" means On-hold with a due date. Whoever opens the desk looks at Asleep first.
- Shopper 13 wants a phone call, never an email.
- We search by order number (KQ-...), not by name.
- The first person in answers New, oldest first. A ticket with your name on it is yours.
`)
 const count=ts=>({tickets:ts.length,public:ts.flatMap(t=>t.comments).filter(c=>c.public).length,private:ts.flatMap(t=>t.comments).filter(c=>!c.public).length})
 const truth={friday:count(friday.tickets),users:friday.users.length,open:friday.tickets.filter(t=>!['solved','closed'].includes(t.status)).length,oversized:friday.oversized.id,ownerOnly:friday.tickets.filter(t=>t.group_id===803).map(t=>t.id),refunds,monday:Object.fromEntries(monday.tickets.map(t=>[t.id,{status:t.status,comments:t.comments.length}]))}
 await writeFile(join(out,'truth.json'),JSON.stringify(truth,null,1));return truth
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(process.argv.length!==3){console.error('usage: node tests/move-in/zendesk-shop/company.mjs OUTPUT_FOLDER');process.exitCode=1}
 else console.log(JSON.stringify(await write(process.argv[2]),null,1))
}
