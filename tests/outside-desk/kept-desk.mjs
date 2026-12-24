import assert from 'node:assert/strict'
import {loginDestination} from '../../src/platform/dashboard-path.js'
import {followInstallation} from '../move-in/follow-installation.mjs'
import {playedZendesk} from './played-zendesk.mjs'

export const connectZendesk=async(f,zendesk,clientId='synthetic-desk-client')=>{
 const {url}=await f.app.ok(f.desks+'/zendesk/connect',{token:f.owner.token,body:{account:zendesk.account,client_id:clientId}}),{code,state}=zendesk.consent(url)
 const {headers}=await f.app.call(`/api/outside-desk/zendesk/callback?${new URLSearchParams({code,state})}`,{token:f.owner.token,status:302})
 const page=headers.get('location');assert.match(page,/outside-desk\?zendesk=connected$/)
 assert.equal(loginDestination(page,f.app.origin),page,'the browser comes back to a page that exists')
}
/** A Business-linked workspace whose company keeps its own desk. Every request to that desk is answered by the played one. */
export async function keptDesk({played=playedZendesk(),outbound,...options}={}){
 const host=new URL(played.origin).host
 const f=await followInstallation({...options,outbound:request=>new URL(request.url).host===host?played.answers(request):outbound?.(request)??new Response(null,{status:503})})
 f.desks='/api/outside-desk/projects/'+f.owner.projectId
 const page=async(path='',given={})=>f.app.ok(f.desks+path,{token:f.owner.token,...given})
 /** The next minute, with everything it queued. */
 const look=async()=>{await page('/look',{method:'POST'});await f.settle()}
 const desk=(name,args,key)=>f.call('outside_desk.'+name,args,key),waiting=async()=>Object.fromEntries((await desk('list')).waiting.map(row=>[row.number,row]))
 return Object.assign(f,{played,page,look,tool:desk,waiting,
  /** What the company's program reads every few minutes to start its agent. */
  heard:async()=>(await f.call('outside.list',{since:new Date(Date.now()-86_400_000).toISOString()})).events,
  /** Reads a waiting ticket as an agent does before it writes. */
  async reads(number){const {id}=(await waiting())[number],{ticket}=await desk('read',{id});return ticket},
  tables:async()=>(await f.app.sql("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'")).map(row=>row.name),
 })
}
/** Everything the store holds, as text, to look for words and keys that may not be there. */
export async function stored(f){
 const names=await f.tables();return (await f.app.db.batch(names.map(name=>f.app.db.prepare(`SELECT * FROM "${name}"`)))).map(({results},index)=>names[index]+JSON.stringify(results))
}
export const holding=(tables,word)=>tables.filter(table=>table.includes(word)).map(table=>table.slice(0,table.indexOf('[')))
