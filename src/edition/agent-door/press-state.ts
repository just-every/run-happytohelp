import type {ApprovalRecord} from '../../vendor/agent-base/modules/agent-door/approvals'
import type {PressStatus} from './native-press-wire'
import {WITHDRAWN} from './withdraw-reply'

type Decision=Pick<ApprovalRecord,'state'|'result'>

/** The native receipt tells us what happened. Mail accepted by the tool is not proof of delivery. */
export function outcome(row:Decision,won:boolean):PressStatus{
 const result=row.result&&JSON.parse(row.result)
 if(result?.code===WITHDRAWN)return 'withdrawn'
 if(row.state==='expired')return 'expired'
 if(row.state==='rejected')return won?'rejected':'already_rejected'
 if(row.state==='executing')return 'executing'
 if(row.state==='pending')return 'changed'
 const mail=result?.result?.message?.email_status?.state
 if(result?.code==='execution_failed'||result?.result?.answer?.state==='unconfirmed'||['uncertain','unavailable'].includes(mail))return 'uncertain'
 if(row.state==='refused'||mail==='failed')return 'failed'
 return row.state==='executed'&&result?.outcome==='done'?(won?'executed':'already_executed'):'uncertain'
}

/** A subsequent look, including after the result was lost, must agree with the immediate answer. */
export function reportedState(row:Decision,observed:string,expires:string,now:number){
 if(row.state==='pending')return now>=Date.parse(expires)?'expired':observed
 const status=outcome(row,true)
 return status==='failed'?'refused':status
}
