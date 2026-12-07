import type {ToolContext} from '../../../../vendor/agent-base/modules/agent-door/index'
import type {EffectGuard} from '../../../../vendor/agent-base/modules/agent-door/effect-types'
import type {D1Sql} from '../../../import-kit/src/d1/types'
import {sql} from '../../../import-kit/src/door/store'

const historyGuard=Symbol('reviewed Zendesk history grant')

export function withHistoryGuard(ctx:ToolContext,fence:EffectGuard,native:D1Sql[]=[]) {
 return {...ctx,[historyGuard]:sql([fence,...native].map(item=>'('+item.sql+')').join(' AND '),
  ...fence.values,...native.flatMap(item=>item.params??[]))}
}

export function historyAuthority(ctx:ToolContext,predicate:D1Sql):D1Sql {
 const guard=(ctx as ToolContext&{[historyGuard]?:D1Sql})[historyGuard]
 return guard?sql('('+predicate.sql+') AND ('+guard.sql+')',...predicate.params??[],...guard.params??[]):predicate
}
