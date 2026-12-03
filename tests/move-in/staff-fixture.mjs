import {zip} from './zip.mjs'

const created='2026-08-17T02:10:00Z',updated='2026-11-05T05:40:00Z'
const address=id=>`person-${id}@harbor.example`
const group=(id,name)=>({group:{id,name,is_public:true,deleted:false,created_at:created,updated_at:updated}})
const person=(id,name,role,extra={})=>({user:{id,name,role,email:address(id),created_at:created,updated_at:updated,active:true,suspended:false,verified:true,...extra}})
const identity=id=>({identity:{id:3000+id,user_id:id,type:'email',value:address(id),verified:true,primary:true}})
const supportRole={custom_role_id:null,role_type:null,only_private_comments:false,shared:false,shared_agent:false}
const ticket=(id,groupId,subject)=>({ticket:{id,group_id:groupId,subject,requester_id:31,organization_id:21,status:'open',priority:'normal',created_at:created,updated_at:updated,via:{channel:'email'},comments:[
 {id:id+200,author_id:31,created_at:created,body:'The restored lantern is ready for collection.',public:true},
 {id:id+300,author_id:51,created_at:updated,body:'Check the marine-grade replacement wick.',public:false}
]}})

/** Zendesk Full JSON uses line-delimited singular wrappers in the downloaded ZIP.
 * The account file includes the additional documented API records for access. */
export function staffFixture(){
 const records=[
  person(51,'Ruth Clarke','agent',{...supportRole,ticket_restriction:'groups',restricted_agent:true,default_group_id:61}),
  person(52,'Wayne Li','admin',{...supportRole,ticket_restriction:null,restricted_agent:false}),
  person(53,'Marc Vale','agent',{...supportRole,suspended:true}),
  person(54,'Asha Bell','agent',{...supportRole,active:false}),
  person(55,'Alfred Shaw','agent',{...supportRole,verified:false,ticket_restriction:null,restricted_agent:false}),
  person(56,'Ali Wood','agent',{...supportRole,ticket_restriction:'assigned',restricted_agent:true}),
  person(31,'Iris Peake','end-user',{organization_id:21}),
  person(32,'Leon Moray','end-user',{organization_id:21,suspended:true}),
  {organization:{id:21,name:'Harbor Tours',created_at:created,updated_at:updated}},
  group(61,'Restoration'),group(62,'Shipping'),
  {group_membership:{id:6101,group_id:61,user_id:51,default:true,created_at:created,updated_at:updated}},
  ...[51,52,53,54,56].map(identity),
  ticket(71,61,'Lantern restoration'),ticket(72,62,'Shipment confirmation')
 ]
 const ndjson=records.map(JSON.stringify).join('\r\n')+'\r\n'
 return {records,ndjson,archive:zip([{name:'export_2026_12_03_102938_1.json',body:ndjson}],{infoZipMetadata:true})}
}
