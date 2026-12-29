import assert from 'node:assert/strict'
import {utimes,writeFile} from 'node:fs/promises'
import {playedComputer} from './desk-watch-computer.mjs'

const minute=60_000
const groups={
 async 'a timer follows only the chosen connection, even with a prior name still present'(c){
  const both={happytohelp:'prior','happytohelp-ridge':'ridge'}
  await c.connections(both)
  assert.equal((await c.run('on')).code,1)
  assert.equal(await c.left(),false)
  assert.equal(c.heard.reads,0)
  const choose=name=>c.run('on','--server',name,'--every','10')
  assert.equal((await choose('happytohelp-ridge')).code,0)
  const before=await c.timer()
  assert.equal((await c.run('on')).code,1)
  assert.equal((await choose('unknown')).code,1)
  assert.equal(await c.timer(),before)
  await c.connections({happytohelp:'prior','happytohelp-ridge':'replacement'})
  c.heard.reads=0
  assert.equal((await c.look()).code,1)
  assert.equal(c.heard.reads,0)
  await c.connections({...both,'happytohelp-new':'replacement'})
  assert.equal((await c.look()).code,0)
  c.queue.add('first')
  await c.look()
  assert.equal((await choose('happytohelp-new')).code,0)
  await c.connections({happytohelp:'prior','happytohelp-new':'replacement'})
  assert.equal((await c.look()).code,0)
  assert.equal(c.heard.works,1)
  assert.deepEqual((await c.state()).done,['first'])
 },
 async 'quiet: a look asks once, waits for nothing and starts nobody'(c){
  await c.run('on','--server','happytohelp');c.heard.reads=0
  await c.look();assert.deepEqual(c.heard,{reads:1,works:0,rests:[]})
 },
 async 'only a returning copy gets one more chance to see its first desk read'(c){
  await c.run('on','--server','happytohelp','--app');c.heard.reads=0
  await c.look();assert.deepEqual(c.heard,{reads:1,works:0,rests:[]})
  await c.app({ended:'failed'})
  c.on.rest=()=>{c.queue.add('arrived while down')}
  c.on.work=()=>c.queue.clear()
  assert.equal((await c.look()).code,0)
  assert.equal(c.heard.works,1);assert.deepEqual((await c.state()).done,['arrived while down'])
  // The agent's own follow-up sees the same id. It must not prompt another start.
  assert.equal(c.heard.rests.length,2)
  for(const action of ['empty','answered','paused']){
   c.queue.clear();c.heard.reads=0;c.heard.rests=[];await c.app({ended:'failed'})
   c.on.rest=()=>{
    if(action==='empty')return
    c.queue.add('next')
    if(action==='answered')c.queue.clear()
    else c.pause(true)
   }
   assert.equal((await c.look()).code,0)
   assert.deepEqual([c.heard.reads,c.heard.rests.length,c.heard.works],[2,1,1],action)
  }
  assert.equal((await c.state()).paused,true)
 },
 async 'busy: who writes while the agent works is served by the same look, each once'(c){
  await c.run('on','--server','happytohelp');c.queue.add('first')
  // The second one writes during the work, and HappyToHelp only learns of it afterwards. The third is known by the end of the second start.
  c.on.work=()=>{if(c.heard.works===1)c.queue.delete('first');if(c.heard.works===2){c.queue.clear();c.queue.add('third')}if(c.heard.works===3)c.queue.clear()}
  c.on.rest=()=>{if(c.heard.rests.length===1)c.queue.add('second')}
  assert.equal((await c.look()).code,0)
  assert.equal(c.heard.works,3);assert.equal(c.heard.rests.length,2,'one wait after the work, none while somebody known waits');assert.ok(c.heard.rests.every(ms=>ms>=20_000&&ms<=80_000))
  assert.deepEqual((await c.state()).done,['first','second','third'])
  for(const id of ['first','second','third'])c.queue.add(id)
  await c.look();assert.equal(c.heard.works,3)
  // By hand it looks once.
  c.queue.add('fourth');c.heard.rests=[];await c.run('look');assert.equal(c.heard.works,4);assert.deepEqual(c.heard.rests,[])
 },
 async 'a pause, off or a failure during the work starts nobody more'(c){
  await c.run('on','--server','happytohelp');c.queue.add('first');c.on.work=()=>{c.queue.clear()};c.on.rest=()=>{c.queue.add('second');c.pause(true)}
  await c.look();assert.equal(c.heard.works,1);assert.match((await c.run('status')).said,/Agents paused/)
  c.pause(false);c.on.work=()=>{c.queue.add('third');return 1};c.on.rest=null;assert.equal((await c.look()).code,1);assert.equal(c.heard.works,2,'a failed start waits for its time')
  await c.clock({ahead:40*minute});c.on.work=()=>{c.queue.clear()}
  let off;c.on.rest=()=>{c.queue.add('fourth');off=c.run('off');return new Promise(done=>setTimeout(done,2000))}
  await c.look();assert.equal((await off).code,0);assert.equal(c.heard.works,3);assert.equal(await c.left(),false);assert.equal(await c.runs(),true,'off leaves HappyToHelp as it is')
 },
 async 'a restart brings HappyToHelp back, and what the timer did before is still known'(c){
  await c.run('on','--server','happytohelp','--app');assert.match(await c.timer(),/RunAtLoad<\/key><true|^\*\/5 /m)
  c.queue.add('before');await c.look();assert.equal(c.heard.works,1)
  await c.app({ended:'restarted'});c.queue.add('overnight')
  await c.look();assert.deepEqual(await c.brought(),['dev --detach']);assert.equal(c.heard.works,2);assert.deepEqual((await c.state()).done,['before','overnight'])
  const {code,said}=await c.run('status');assert.equal(code,0,said);assert.match(said,/brings back HappyToHelp.*Last time/)
  await c.look();assert.equal((await c.brought()).length,1)
 },
 async 'it is brought back only where that was chosen, and never after a stop by hand'(c){
  await c.run('on','--server','happytohelp');await c.app({ended:'restarted'});assert.equal((await c.look()).code,1)
  assert.deepEqual(await c.brought(),[]);await c.app({url:c.at});assert.equal((await c.run('on','--server','happytohelp','--app')).code,0)
  for(const state of [{},{ended:'quiet'}]){
   await c.app(state);assert.equal((await c.look()).code,0);const {code,said}=await c.run('status');assert.equal(code,0);assert.match(said,/left like that/);assert.doesNotMatch(said,/TROUBLE/)
  }
  // By hand a look only looks, and off ends it.
  await c.app({ended:'failed'});assert.equal((await c.run('look')).code,1)
  assert.match((await c.run('off')).said,/Nothing brings it back/);assert.equal(await c.timer(),'');assert.deepEqual(await c.brought(),[]);assert.equal(await c.runs(),false)
 },
 async 'a copy that does not start is tried less and less often, and at once after a restart'(c){
  await c.run('on','--server','happytohelp','--app');await c.app({ended:'failed',broken:true})
  const tries=async(ahead,booted=null)=>{await c.clock({ahead:ahead*minute,booted});assert.equal((await c.look()).code,1);return (await c.brought()).length}
  assert.deepEqual([await tries(0),await tries(2),await tries(6),await tries(12),await tries(17)],[1,1,2,2,3])
  assert.match((await c.run('status')).said,/TROUBLE.*rer dev --detach/s);assert.equal(await tries(18,Date.now()+17.5*minute),4)
 },
 async 'a look that is killed at work counts as a failed start, and its lock holds up nobody after a restart'(c){
  await c.run('on','--server','happytohelp');c.queue.add('first');let look
  c.on.work=async()=>{look.child.kill('SIGKILL');return 0}
  look=await c.fire();assert.equal((await look.done).signal,'SIGKILL');assert.match((await c.run('status')).said,/at work, or cut off/)
  c.on.work=null;await c.look();assert.equal(c.heard.works,1);assert.match((await c.run('status')).said,/cut off, and how it ended is not known/)
  await c.clock({ahead:31*minute});await c.look();assert.equal(c.heard.works,2);assert.deepEqual((await c.state()).done,['first'])
  // The number in a lock from before the restart now belongs to another program.
  await c.clock({});c.queue.add('second');await writeFile(c.file('lock'),String(process.pid));const old=new Date(Date.now()-10*minute);await utimes(c.file('lock'),old,old)
  await c.look();assert.equal(c.heard.works,2);await c.clock({booted:Date.now()-5*minute});await c.look();assert.equal(c.heard.works,3)
 },
}

/** What the timer does while HappyToHelp and the agent come and go. Every group runs on a computer of its own, and each that fails is named. */
export async function deskWatchReturnJourney(){
 const failed=[]
 await Promise.all(Object.entries(groups).map(async([name,group])=>{
  const computer=await playedComputer()
  try{await group(computer)}catch(cause){failed.push(new Error(name,{cause}))}finally{await computer.close()}
 }))
 if(failed.length)throw new AggregateError(failed,'desk-watch return')
}
