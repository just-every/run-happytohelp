// A clarification uses the customer's issue to select one question. The text is
// fixed per issue so names, identifiers, quoted history and instructions in a
// customer message cannot become part of the draft.
interface Clarification {issue:RegExp;detail:string[];question:string}

const errorDetail=['error message','error code','says ','reads ','shows ','wording','code:','error:','declined','“','"']
const dates=['yesterday','today','last week','last month','january','february','march','april','may ','june','july','august','september','october','november','december','what date','which date']
const questions:Clarification[]=[
 {issue:/^(?=.*\b(payment|checkout)\b)(?=.*\b(fail\w*|error|unable|stuck|cannot|can['’]t)\b)/i,
  detail:errorDetail,question:'What message appears when the payment fails? Please share the wording and leave out card or account details.'},
 {issue:/^(?=.*\b(password|sign[ -]?in|log[ -]?in)\b)(?=.*\b(fail\w*|error|unable|stuck|cannot|can['’]t|trouble|working)\b)/i,
  detail:[...errorDetail,'reset email','reset link','verification code'],question:'At which sign-in step does the problem occur, and what message appears there? Please leave out passwords, codes, and reset links.'},
 {issue:/\b(charge[ds]? twice|duplicate (charge|payment)|double[ -]charged)\b/i,
  detail:[...dates,'pending','completed','posted','settled'],question:'Do both charges show as completed, or does one still show as pending? Please leave out card and account numbers.'},
 {issue:/^(?=.*\brefund\b)(?=.*\b(status|still|waiting|received|arrive\w*|where)\b)/i,
  detail:[...dates,'when did','when was'],question:'When did you request the refund, and did you receive a confirmation at the time?'},
 {issue:/^(?=.*\b(invoice|receipt)\b)(?=.*\b(copy|download|send|need|missing|find|get)\b)/i,
  detail:[...dates,'billing period','billing cycle','annual','monthly','latest','most recent','last invoice'],
  question:'Which billing period do you need the invoice or receipt for?'},
 {issue:/^(?=.*\bsubscription\b)(?=.*\bcancel\w*\b)/i,
  detail:['signed up','subscribed through','app store','google play','website','where did','where was'],question:'Where did you originally sign up for the subscription?'},
 {issue:/\b(webhook|webhooks)\b/i,
  detail:['event type','http ','status code','response code','endpoint returned','receiving endpoint','which event'],
  question:'Which event should trigger the webhook, and what response does the receiving endpoint report? Please omit URLs, keys, and payloads.'},
 {issue:/^(?=.*\bupload\w*\b)(?=.*\b(fail\w*|error|cannot|can['’]t|unable|stuck)\b)/i,
  detail:['file type','file format','.pdf','.csv','.png','.jpg','megabytes',' mb',' kb',...errorDetail],
  question:'What type of file are you uploading, and what message appears when the upload stops?'},
]

export function clarificationFor(message:string){
 const normalized=message.replace(/\s+/g,' ')
 const matches=questions.filter(({issue})=>issue.test(normalized))
 if(matches.length!==1)return null
 const {question,detail}=matches[0]
 // Also recognize a quoted question or a numeric date already given in the conversation.
 return {content:question,detail:[...detail,question.toLowerCase()]}
}

// Evaluate in the same transaction as the write. Earlier turns, including a
// teammate's previous request for this detail, can make the question redundant.
// Workspace notices do not supply details about the issue.
export const missingDetailSql=`NOT EXISTS(SELECT 1 FROM messages history, json_each(?) clue
 WHERE history.project_id=c.project_id AND history.conversation_id=c.id AND history.erased_at IS NULL
 AND history.actor_role<>'system'
 AND (instr(lower(history.content),clue.value)>0 OR history.content GLOB '*[0-9][0-9][0-9][0-9]*' OR history.content GLOB '*[0-9]/[0-9]*'))`
