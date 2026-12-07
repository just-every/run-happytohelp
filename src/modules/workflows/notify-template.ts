export const customerNoticeKind=(kind:string)=>['customer_update','request_received','solved'].includes(kind)

export function workflowNoticeTemplate(kind:string,message?:string){
 const subject=kind==='request_received'?'Request {{ticket.id}} received':kind==='solved'?'Request {{ticket.id}} solved':'Support ticket {{ticket.id}}'
 const body=message||(kind==='request_received'?'We received your support request {{ticket.id}}.':kind==='solved'?'Your support request {{ticket.id}} has been solved. Reply if you need more help.':customerNoticeKind(kind)?'There is an update to your support request {{ticket.id}}.':'Support ticket {{ticket.id}} needs your attention.')
 return {subject,body}
}
