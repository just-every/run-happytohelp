import type {Env} from '../../platform/env'
import type {ApprovalRecord} from '../../vendor/agent-base/modules/agent-door/approvals'
import {settleListed} from '../../vendor/agent-base/modules/agent-door/interrupted'
import {registry} from '../../vendor/agent-base/modules/agent-door/registry'
import {happyDoorOptions} from './index'

/** The requests a list of ours shows. Where a yes among them never said how it ended, the shared door looks at what became of it, which
 * carries nothing out, and the list is read once more. */
export async function readSettled<T extends ApprovalRecord>(env:Env,origin:string,read:()=>Promise<T[]>):Promise<T[]>{
 const rows=await read()
 if(!rows.some(row=>row.state==='executing'))return rows
 const options=happyDoorOptions(env,origin)
 return await settleListed({options,tools:registry(options),now:options.now??Date.now},rows)?read():rows
}
