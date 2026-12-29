// The control shares a prefix, never a requester, comment or search term.
// The only change between files is to the first ticket.
const at=day=>`2026-05-0${day}T12:00:00Z`
const user=(id,name,role='end-user')=>({user:{id,name,email:`synthetic-hh-${id}@example.test`,role,created_at:at(1),updated_at:at(1)}})
const comment=(id,body,day,author_id,visible=true)=>({id,body,created_at:at(day),author_id,public:visible})
const ticket=(id,subject,requester_id,comments)=>({ticket:{id,subject,requester_id,status:'open',via:{channel:'email'},comments,created_at:at(1),updated_at:comments.at(-1).created_at}})
export function correctedFile(corrected){
 return Buffer.from([
  user(31,'Fictional Buyer'),user(32,'Fictional Control'),user(33,'Fictional Teammate','agent'),
  ticket(7312,'Wood selection',31,[comment(81001,'Please advise',1,31),comment(81002,corrected?'Cedar':'Pine',2,33),
   ...corrected?[comment(81003,'Check inventory privately',3,33,false),comment(81004,'Ready for collection',4,33)]:[]]),
  ticket(73120012,'Other selection',32,[comment(82001,'Elm',1,32),comment(82002,'Control team only',2,33,false)]),
 ].map(JSON.stringify).join('\n')+'\n')
}
