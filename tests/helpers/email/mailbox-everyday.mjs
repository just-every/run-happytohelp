import assert from 'node:assert/strict'
import {officeDesk} from './mailbox-answers.mjs'

/** A teammate writes to clients from their own mail program and puts the office in copy. */
export async function teammateMailJourney(){
 const desk=await officeDesk('gmail','teammate-mail'),{app,office,mailed,workspace}=desk,olga=`Olga <operator-${workspace.projectId.slice(2)}@example.test>`,adam=`admin-${workspace.projectId.slice(2)}@example.test`
 try{
  await desk.connect();await desk.read()
  office.put({id:'olga-1',from:olga,to:`${adam}, Pia <pia@north.example>, Rolf <rolf@north.example>`,cc:'office@gable.example',subject:'Your gate',text:'We come on Monday.'})
  office.put({id:'olga-2',from:olga,to:'Quin <quin@south.example>',cc:'office@gable.example',subject:'The fence',text:'The fence is ready.'})
  office.put({id:'olga-3',from:olga,to:'Pia <pia@north.example>',cc:'office@gable.example',subject:'The invoice',text:'Here is the invoice.'})
  await desk.read();await desk.settle()
  assert.deepEqual(await desk.tickets(olga.match(/<(.+)>/)[1]),[],'the teammate is nobody\'s customer')
  const pia=await desk.tickets('pia@north.example'),[quin]=await desk.tickets('quin@south.example')
  assert.equal(pia.length,2,'two matters stay two tickets')
  assert.deepEqual([await desk.told(pia[0].id),await desk.told(pia[1].id),await desk.told(quin.id)],[[['team','We come on Monday.']],[['team','Here is the invoice.']],[['team','The fence is ready.']]])
  assert.deepEqual([office.sent,mailed.filter(mail=>mail.to.some(to=>/north|south/.test(to)))],[[],[]],'the client has the mail and gets no second copy')
  // The client's answer comes back to that ticket.
  office.put({id:'pia-1',from:'Pia <pia@north.example>',answers:'olga-1',text:'Monday is fine.'})
  await desk.read();assert.deepEqual((await desk.told(pia[0].id)).at(-1),['customer','Monday is fine.']);assert.equal((await desk.tickets('pia@north.example')).length,2)
  await desk.settle();assert.deepEqual(office.sent,[],'an answer to a teammate is no new request')
  // Who writes to the office alone, or to a colleague, asks the office something.
  office.put({id:'olga-4',from:olga,to:`office@gable.example, sam@example.test`,cc:'boss@gable.example',subject:'My badge',text:'My badge is broken.'})
  await desk.read();const [own]=await desk.tickets(olga.match(/<(.+)>/)[1]);assert.deepEqual(await desk.told(own.id),[['customer','My badge is broken.']])
 }finally{await app.close()}
}

/** "Request received" and "solved" come from the mailbox the customer wrote to, and so does nothing else. */
export async function mailboxNoticesJourney(only){
 for(const provider of typeof only==='string'?[only]:['gmail','microsoft','imap']){
  const desk=await officeDesk(provider,'notices-'+provider),{app,office,mailed,workspace,token}=desk,to=raw=>raw.match(/^To: <(.*)>$/m)[1],from=raw=>raw.match(/^From: .*<(.*)>$/m)[1]
  try{
   await desk.connect();await desk.read()
   office.put({id:'wim-1',from:'Wim <wim@dune.example>',subject:'The roof',text:'The roof leaks.'})
   await desk.read();await desk.settle()
   assert.deepEqual(office.sent.map(raw=>[from(raw),to(raw)]),[['office@gable.example','wim@dune.example']],provider+' the receipt comes from the mailbox')
   const [ticket]=await desk.tickets('wim@dune.example')
   await app.ok(`/api/dashboard/projects/${workspace.projectId}/conversations/${ticket.id}`,{token,body:{resolved:true},method:'PUT'});await desk.settle()
   assert.equal(office.sent.length,2,provider+' so does the word that it is solved')
   assert.deepEqual(mailed.filter(mail=>mail.to.includes('wim@dune.example')),[],'no second sender writes to the customer')
   // What HappyToHelp sent lies in the sent mail, and is not taken for an answer.
   await desk.read();assert.deepEqual(await desk.told(ticket.id),[['customer','The roof leaks.']])
   // Without the mailbox the workspace's sender is the one that is left.
   await app.ok(`${desk.boxes}/${desk.box.id}`,{token,method:'DELETE'})
   const contact=await app.first('SELECT contact_id FROM conversations WHERE id=?',ticket.id)
   await app.db.prepare("INSERT INTO conversations(id,project_id,contact_id,mailbox_id,created_at,updated_at) VALUES('later',?,?,?,?,?)").bind(workspace.projectId,contact.contact_id,desk.box.id,Date.now(),Date.now()).run()
   await app.ok(`/api/dashboard/projects/${workspace.projectId}/conversations/later`,{token,body:{resolved:true},method:'PUT'});await desk.settle()
   assert.equal(office.sent.length,2);assert.equal(mailed.filter(mail=>mail.to.includes('wim@dune.example')).length,1,provider+' a disconnected mailbox sends nothing')
  }finally{await app.close()}
 }
}

/** Mail that reaches the Inbox only after it arrived: a filter archived it, or somebody moves it back. */
export async function movedMailJourney(only){
 for(const provider of typeof only==='string'?[only]:['gmail','microsoft','imap']){
  const desk=await officeDesk(provider,'moved-'+provider),{app,office}=desk
  try{
   office.put({id:'old-1',from:'Vera <vera@lake.example>',subject:'Old',text:'From long ago.',at:Date.now()-90*86400000,folders:['ARCHIVE']})
   await desk.connect();await desk.read()
   office.put({id:'una-1',from:'Una <una@lake.example>',subject:'A boat',text:'Do you mend boats?',folders:['ARCHIVE']})
   await desk.read();assert.deepEqual(await desk.tickets('una@lake.example'),[],provider+' archived mail stays out')
   office.move('una-1','INBOX');office.move('old-1','INBOX');await desk.read()
   for(const [email,words] of [['una@lake.example','Do you mend boats?'],['vera@lake.example','From long ago.']]){
    const [ticket,...more]=await desk.tickets(email);assert.ok(ticket,`${provider} ${email}: mail put into the Inbox arrives`);assert.deepEqual([await desk.told(ticket.id),more],[[['customer',words]],[]])
   }
   await desk.settle()
   assert.deepEqual([...desk.mailed.flatMap(mail=>mail.to),...office.sent.map(raw=>raw.match(/^To: <(.*)>$/m)[1])].filter(to=>/lake/.test(to)),['una@lake.example'],provider+' only the new mail is acknowledged')
   // Out and in again is still one message.
   office.move('una-1','ARCHIVE');await desk.read();office.move('una-1','INBOX');await desk.read()
   const again=await desk.tickets('una@lake.example');assert.equal(again.length,1);assert.equal((await desk.told(again[0].id)).length,1)
  }finally{await app.close()}
 }
}
