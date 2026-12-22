#!/usr/bin/env node
// Reviews and applies every batch of a split export, one after another, with the
// product's own command, and adds up what each review said.
//
//   node tests/move-in/zendesk-shop/move.mjs STATE_FOLDER BATCH_FOLDER [check|undo]
//
// `check` compares every applied file with the workspace and adds up what arrived.
// `undo` reverses the plans a previous run recorded in BATCH_FOLDER/plans.json.
import {execFile} from 'node:child_process'
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {promisify} from 'node:util'
const run=promisify(execFile),[state,folder,action]=process.argv.slice(2),desk=JSON.parse(await readFile(join(state,'desk.json'),'utf8'))
const env={...process.env,H2H_AGENT_ORIGIN:desk.origin,H2H_AGENT_TOKEN_FILE:desk.tokenFile},script=new URL('../../../scripts/move-zendesk-local.mjs',import.meta.url).pathname
let commands=0
const cli=async(...args)=>{commands++;return JSON.parse((await run(process.execPath,[script,'--vendor','zendesk',...args],{env,maxBuffer:1<<28})).stdout)}
const plans=[],rejected=[],notes={},began=Date.now()
if(action==='undo'){
 for(const plan of JSON.parse(await readFile(join(folder,'plans.json'),'utf8')).reverse()){const at=Date.now(),result=await cli('undo',plan.id);console.log(plan.file,result.job.state,`${((Date.now()-at)/1000).toFixed(1)}s`)}
}else if(action==='check'){
 const total={},differs=[];let records=0,same=0
 for(const plan of JSON.parse(await readFile(join(folder,'plans.json'),'utf8'))){
  const {arrived}=await cli('status',plan.id);records+=arrived.records;same+=arrived.same;differs.push(...arrived.differs.map(row=>({file:plan.file,...row})))
  for(const [name,count] of Object.entries({...arrived.byKind,public_messages:arrived.public_messages,private_notes:arrived.private_notes,files:arrived.files}))total[name]=(total[name]??0)+count
 }
 const {export:exported}=JSON.parse(await readFile(join(folder,'report.json'),'utf8'))
 console.log(JSON.stringify({export:{...exported,not_solved:exported.not_solved.length},records,same,arrived:total,differs},null,1))
}else{
 for(const file of (await readdir(folder)).filter(name=>name.endsWith('.ndjson')).sort()){
  const at=Date.now(),review=await cli('review',join(folder,file)),looked=Date.now()
  if(process.env.KEEP)await writeFile(join(folder,file+'.review'),JSON.stringify(review))
  for(const item of review.rejected)rejected.push({file,kind:item.kind,id:item.sourceId,why:item.reason})
  for(const item of review.unmappedByReason??review.unmapped.flatMap(row=>row.reasons.map(reason=>({kind:row.kind,reason,records:1})))){const key=item.kind+' '+item.reason.split(':')[0];notes[key]=(notes[key]??0)+item.records}
  const done=review.summary.created?await cli('apply',review.planId,review.fingerprint):null
  if(done)plans.push({file,id:review.planId});else if(review.summary.sourceRecords)await cli('apply',review.planId,review.fingerprint).catch(error=>console.log('  empty plan:',error.stderr?.trim()))
  console.log(file,`review ${((looked-at)/1000).toFixed(1)}s apply ${((Date.now()-looked)/1000).toFixed(1)}s`,JSON.stringify(review.summary),done?.job.state??'nothing to apply')
 }
 if(plans.length)await writeFile(join(folder,'plans.json'),JSON.stringify(plans))
}
console.log(JSON.stringify({commands,seconds:Math.round((Date.now()-began)/1000),rejected,notes},null,1))
