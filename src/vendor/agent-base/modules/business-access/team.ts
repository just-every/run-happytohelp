import type { ManagedMember, Member, TeamAdapter } from '../business-settings/types.ts'

/** The app's team adapter for a Business that may only ask: it can take people away and lower what they may do. Somebody new, and
 * more access for somebody who is here, come back as `conflict` and are not done.
 * `roleOf`: the role this person has here now in the Business's words, 'owner' for one the Business cannot change, null for nobody. */
export function onlyLess(team: TeamAdapter, roleOf: (operatorId: string) => Promise<Member['role'] | 'owner' | null>): TeamAdapter {
  return { ...team, async prepare(input) {
    const refused: ManagedMember[] = [], members: Member[] = []
    for (const member of input.members) {
      const known = input.managed.find(row => row.email === member.email), role = known?.operatorId ? await roleOf(known.operatorId) : null
      const more = role === 'member' && member.role === 'admin'
      if (!known || role === null || more) refused.push({ email: member.email, operatorId: known?.operatorId ?? null, invite: known?.invite ?? member.invite, state: 'conflict' })
      // A larger invite is a new way in, so it stays the one that was sent.
      if (known && role !== null) members.push({ ...member, role: more ? 'member' : member.role, invite: known.invite })
    }
    const plan = await team.prepare({ ...input, members }), emails = new Set(refused.map(row => row.email))
    return { ...plan, rows: [...plan.rows.filter(row => !emails.has(row.email)), ...refused.filter(row => !row.operatorId || !plan.gone?.includes(row.operatorId))] }
  } }
}
