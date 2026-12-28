const text={type:'string'} as const

/** A reading aid, never an escalation. Keep advice outside the partial need so the
 * reader can complete one quiet decision without copying an alert or a deadline. */
export const cannotWaitSchema={
 type:'object',
 description:'Optional guidance for a Business, never an urgency signal or permission. A decision takes a Yes. A cannot_wait alert cannot. Choose at most one. A future runs_out_at can trigger mail even with no_mail.',
 properties:{
  first:text,
  decision:{type:'object',description:'Only if a new decision is needed and allowed. Complete this part alone for session.report. Keep the same class and request_id for the same matter.',
   properties:{kind:{const:'decision'},request_id:text,where:text,no_mail:{const:true}},
   required:['kind','request_id','where','no_mail'],additionalProperties:false},
  how:text,mail:text,alert_only:text,after_reply:text,
 },
 required:['first','decision','how','mail','alert_only','after_reply'],additionalProperties:false,
} as const

export const cannotWait=(tool:string,number:string,where:string)=>({
 first:'Check the ticket, held approvals and Business handover first. If already asked, uncertain or without permission, file nothing. Keep any promise and deadline in the permitted handoff.',
 decision:{kind:'decision' as const,request_id:`${tool.toLowerCase()}-${number}`,where:`${tool}, ${where}`.slice(0,120),no_mail:true},
 how:'Need a Yes? Complete decision alone as need in session.report if supported. Add class, words, action, because and default (“Do this, because …”). Keep one request_id per matter. Silence gives no consent.',
 mail:'For Today alone keep no_mail true, omit runs_out_at and put any deadline in words. Only if email is allowed, remove no_mail and use runs_out_at for a real deadline with UTC offset. A future deadline can trigger mail even with no_mail, immediately within 24 hours.',
 alert_only:'A cannot_wait alert can email the owner and cannot take a Yes. Use it only for urgent information with mail allowed. Never add it to a decision.',
 after_reply:tool==='HappyToHelp'
  ?'Check the promise with the teammate. A separate decision cannot release a held reply or prove fulfilment.'
  :'Leave a teammate’s reply alone. Have them check the promise and deadline. Even a Yes cannot reopen drafting or prove fulfilment.',
})
