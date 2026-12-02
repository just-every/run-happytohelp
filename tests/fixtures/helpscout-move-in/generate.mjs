import {writeFileSync} from 'node:fs'

// Juniper Field Supply, a fictional support desk. Each JSONL line is a complete
// Inbox v2 or Docs v1 response. The array wrappers belong to those APIs.
const baseTime = Date.parse('2024-10-20T15:00:00Z')
const at = (offset = 0) => new Date(baseTime + offset * 60_000).toISOString()
const api = 'https://api.helpscout.net/v2'
const link = href => ({href})
const hal = (kind, url, rows, size) => {
 const totalPages = Math.ceil(rows.length / size)
 const pageUrl = page => url + (url.includes('?') ? '&' : '?') + 'page=' + page
 return Array.from({length:totalPages}, (_, index) => ({
  _embedded:{[kind]:rows.slice(index * size, (index + 1) * size)},
  _links:{self:link(pageUrl(index + 1)),first:link(pageUrl(1)),last:link(pageUrl(totalPages)),
   ...(index + 1 < totalPages ? {next:link(pageUrl(index + 2))} : {}),
   ...(index ? {prev:link(pageUrl(index))} : {})},
  page:{size,totalElements:rows.length,totalPages,number:index + 1}
 }))
}
const organizations = [
 {id:5001,name:'Station Orchard Co-op',domains:[]},
 {id:5002,name:'Maple Ridge Guides',domains:[]}
]
const customers = Array.from({length:64}, (_, i) => ({
 id:2000 + i,firstName:['綾子','Amélie','João','Amina'][i % 4],
 lastName:['佐藤','Díaz','Kovač','Ng'][Math.floor(i / 4) % 4] + ' ' + (i + 1),
 createdAt:at(-2000 + i),updatedAt:at(-1800 + i),draft:false,organizationId:organizations[i%2].id,
 _embedded:{emails:[{id:6000 + i,value:'juniper.customer.' + (i + 1) + '@example.com',type:'work'}]},
 _links:{self:link(api + '/customers/' + (2000 + i))}
}))
// Distinct profiles sharing a mailbox must never be silently merged.
customers[63]._embedded.emails[0].value = customers[62]._embedded.emails[0].value
const staff = Array.from({length:14}, (_, i) => ({
 id:3000 + i,firstName:i === 0 ? 'Mara' : 'Oskar',lastName:i === 0 ? 'Kovač' : 'López ' + i,
 email:i === 0 ? 'mara.kovac@example.com' : 'juniper.staff.' + i + '@example.com',
 role:i === 0 ? 'owner' : i < 3 ? 'admin' : 'user',type:'user',
 timezone:['Europe/Ljubljana','Asia/Kathmandu','America/St_Johns'][i % 3],
 createdAt:at(-5000),updatedAt:at(-2000),lastVisit:i === 13 ? null : at(-20),
 _links:{self:link(api + '/users/' + (3000 + i))}
}))
const tags = ['Returns','配送','Wholesale','Warranty','Field trials','Billing'].map((name,i)=>({id:4000+i,name,slug:'juniper-'+i}))
const statuses = ['active','closed','pending','closed','spam']
const topics = ['A strap replacement','配送状況の確認','A wholesale invoice','Care instructions','Warranty photos']
const conversations = [], threadPages = []
for(let i=0;i<128;i++){
 const id=8000+i, customer=customers[i%customers.length], operator=staff[i%staff.length]
 const person={id:customer.id,type:'customer',first:customer.firstName,last:customer.lastName,email:customer._embedded.emails[0].value}
 const author={id:operator.id,type:'user',first:operator.firstName,last:operator.lastName,email:operator.email}
 const start=i*13, status=statuses[i%statuses.length]
 const threads=[
  {id:id*10+1,type:'customer',status,state:'published',body:i===1 ? '荷物の到着はいつですか？ 🌿\n\n'+'The carrier’s reference ends in 札幌.\n'.repeat(360) : 'I’m writing to Juniper Field Supply about '+topics[i%topics.length]+'.',createdAt:at(start),createdBy:person,customer:person},
  {id:id*10+2,type:'note',status,state:'published',body:'Private warehouse note — Juniper '+i,createdAt:at(start+5),createdBy:author},
  {id:id*10+3,type:'message',status,state:'published',body:'Hello! <strong>We checked the order.</strong> See <a href="https://example.com/dispatch">dispatch details</a>.',createdAt:at(start+8),createdBy:author,customer:person}
 ]
 if(i===0){
  threads[0].createdAt='2024-10-20T20:45:00+05:45'
  threads[0]._embedded={attachments:[{id:46001,filename:'納品書.pdf',mimeType:'application/pdf',size:64021,state:'valid',_links:{download:link(api+'/conversations/8000/attachments/46001/data')}}]}
  threads.push({id:id*10+4,type:'message',status,state:'draft',body:'Unsent quote',createdAt:at(start+9),createdBy:author})
  threads.push({id:id*10+5,type:'message',status,state:'hidden',body:'Removed by the support team',createdAt:at(start+10),createdBy:author})
 }
 if(i===1)threads[1]._embedded={attachments:[{id:46002,filename:'warehouse.txt',mimeType:'text/plain',size:98,state:'valid',_links:{download:link(api+'/conversations/8001/attachments/46002/data')}}]}
 if(i===2)threads.push({id:id*10+6,type:'message',status,state:'bounced',body:'This message bounced',createdAt:at(start+9),createdBy:author})
 conversations.push({
  id,number:101+i,threads:2,type:i%7===2?'phone':'email',state:'published',status,subject:topics[i%topics.length]+' · case '+(i+1),
  createdAt:at(start),userUpdatedAt:at(start+8),...(status==='closed'||status==='spam'?{closedAt:at(start+8)}:{}),
  primaryCustomer:person,...(i%2===0?{assignee:author}:{}),mailboxId:12,folderId:status==='closed'?61:60,
  tags:[{id:tags[i%tags.length].id,tag:tags[i%tags.length].name}],
  _links:{self:link(api+'/conversations/'+id),threads:link(api+'/conversations/'+id+'/threads'),web:link('https://example.com/old-inbox/'+id)}
 })
 threadPages.push(...hal('threads',api+'/conversations/'+id+'/threads',threads.reverse(),i===0?3:25))
}
const collection = {id:'671670000000000000000001',siteId:'671670000000000000000010',name:'Juniper Help',visibility:'public',order:1}
const publicCategory = {id:'671670000000000000000101',collectionId:collection.id,name:'配送 and returns',visibility:'public',defaultSort:'order',order:1}
const privateCategory = {id:'671670000000000000000102',collectionId:collection.id,name:'Warehouse playbook',visibility:'private',defaultSort:'order',order:2}
const categories = [publicCategory,privateCategory]
const articles = Array.from({length:12},(_,i)=>({
 id:'6716700000000000000002'+(10+i),collectionId:collection.id,categories:[categories[i===11?1:0].id],
 status:i===10?'notpublished':'published',hasDraft:false,name:i===0?'返品と返金 — Returns guide':'Juniper help page '+(i+1),
 text:i===0?'<p>Keep your <strong>packing slip</strong> and <a href="https://example.com/returns">start a return</a>.</p>':'<p>Juniper guide '+(i+1)+' · consultez votre facture.</p>',
 createdAt:at(-1000+i),updatedAt:i===0?null:at(-900+i)
}))
const inventory = (kind,items)=>({[kind]:{page:1,pages:1,count:items.length,items}})
const responses = [
 ...hal('organizations',api+'/organizations',organizations,50),
 ...hal('customers',api+'/customers',customers.toReversed(),50),
 ...hal('users',api+'/users',staff,50),
 ...hal('conversations',api+'/conversations?status=all&mailbox=12',conversations.toReversed(),25),
 ...threadPages,
 threadPages[0], // Identical page repeated when a read is retried.
 ...hal('tags',api+'/tags',tags,50),
 {site:{id:collection.siteId,status:'active',hasPublicSite:true}},
 {url:'https://docsapi.helpscout.net/v1/sites/'+collection.siteId+'/restricted',body:{enabled:false}},
 inventory('collections',[collection]),
 inventory('categories',categories),
 inventory('articles',[...articles.map(({text,categories,...ref})=>ref),{id:'671670000000000000000299',collectionId:collection.id,status:'published',hasDraft:false,name:'Spare parts archive',createdAt:at(-1000),updatedAt:null}]),
 ...articles.map(article=>({article}))
]
writeFileSync(new URL('juniper-field-supply.jsonl',import.meta.url),responses.map(response=>JSON.stringify(response)).join('\n')+'\n')
