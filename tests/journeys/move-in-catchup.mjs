import test from 'node:test'
import {nativeHarness} from '../move-in/harness.mjs'
import {catchupInstallation,catchupJourney} from '../move-in/catchup-journey.mjs'

for(const catalogue2 of [false,true])test(catalogue2?'a manager finishes a signed Zendesk history move while general imports stay closed':'a permissive catalogue 1 policy cannot open the new Zendesk catch-up order',{timeout:300_000},async()=>{
 const installation=await catchupInstallation()
 const h=await nativeHarness({fresh:true,bindings:installation.bindings,network:async()=>new Response(null,{status:503})})
 try{
  const t={
   raw:async(path,init={})=>{const {response,data}=await h.raw(path,init);return {status:response.status,data}},
   rows:async(sql,...args)=>(await h.db.prepare(sql).bind(...args).all()).results,
   drain:async()=>{while(h.queued.some(job=>job.type==='move-in'))await h.step(h.queued.splice(h.queued.findIndex(job=>job.type==='move-in'),1))},
   outbound:async()=>h.outbound,
  }
  await catchupJourney(t,installation,{catalogue2})
 }finally{await h.close()}
})
