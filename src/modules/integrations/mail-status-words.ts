/** What a person reads about the email of one message, the same in the inbox and on the page of the request that sent it. */
const labels:Readonly<Record<string,string>>={
 sent:'Email sent to provider · delivery not confirmed',
 suppressed:'Email not sent: email is off on this computer',
 sending:'Email send in progress',
 rate_limited:'Email not sent · outbound notice rate limit reached; no automatic retry',
 consent_refused:'Email not sent · requester unavailable or email notices disabled; no automatic retry',
 recipient_unverified:'Email stopped',
 recipient_changed:'Email stopped',
 mail_changed:'Email stopped',
 failed:'Email failed · check the delivery before following up',
 uncertain:'Email outcome unknown · check your provider before resending',
 not_configured:'Email not sent · configure an email provider',
 disabled:'Email not sent · workspace email is disabled',
 no_recipient:'Email not sent · no eligible recipient',
 do_not_write:'Email not sent · this person asked not to be written to',
 sent_directly:'Email not sent again · it went straight to the customer',
 sender_address:'Email not sent · the visitor’s address matches the reply sender’s',
 not_recorded:'No email attempt recorded',
}
export interface ShownMailStatus {state:string;reason?:string;detail?:string}
export const mailStatusLine=({state,reason,detail}:ShownMailStatus)=>(state==='uncertain'&&reason?`Email outcome unknown · ${reason}`:labels[state]??'Email status unknown')+(detail?' · '+detail:'')
