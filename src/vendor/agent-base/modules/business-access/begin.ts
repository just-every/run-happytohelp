import { CATALOGUE } from '../agent-door/policy/catalogue.ts'
import type { Ask } from './setting.mjs'

/** A statement of the app's own that ends something given out before. `only` is true in the one batch that begins this setting. */
export type Ending = (only: { sql: string; values: string[] }) => D1PreparedStatement[]
export interface BeginOptions { db: D1Database; ask: Ask; now(): number; ends?: Ending }

const begun = new Set<string>()
/** While a new version spreads, an old one can still let the Business in. rer then has this begin once more (deploy-kit
 * business-access.mjs), so the record is read at every request until that time is over. */
const SPREADS_FOR = 15 * 60_000
export const PAUSED_BY_BUSINESS = 2

/** The first request after the owner turned the setting on ends what let anybody in before it: the policy that admits passes, every
 * agent key and grant, every lasting yes and whatever waits, the rules saved here before, and with `ends` the app's own sign-ins. Only
 * rules that a person saves after this count. It is one transaction, and it runs once for each time the setting is turned on. The last policy stays beside the owner's rules, as a limit. */
export async function beginAsking({ db, ask, now, ends }: BeginOptions): Promise<void> {
  const name = `${ask.link?.RER_OWNER_CLAIM_INSTALLATION_ID}:${ask.since}`
  if (begun.has(name)) return
  // No signed policy is kept while this stands. One that is there came in through a version that does not know the setting, so whatever
  // the Business let in meanwhile ends too.
  const entered = 'EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND envelope IS NOT NULL)'
  const held = await db.prepare(`SELECT since FROM agent_door_business_asks WHERE id=1 AND NOT ${entered}`).first<number>('since')
  if (held !== ask.since) {
    const turn = crypto.randomUUID(), at = Math.floor(now()), iso = new Date(at).toISOString()
    const only = { sql: 'EXISTS(SELECT 1 FROM agent_door_business_asks WHERE id=1 AND turn=?)', values: [turn] }
    await db.batch([
      db.prepare(`UPDATE agent_door_business_asks SET since=0 WHERE id=1 AND ${entered}`),
      db.prepare(`INSERT INTO agent_door_business_asks(id,since,turn,business,seq,iat,revision,document,relayed,stopped)
        SELECT 1,?,?,COALESCE(json_extract(door.envelope,'$.business'),(SELECT json_extract(document,'$.business') FROM bs_settings WHERE singleton=1)),
          COALESCE(json_extract(door.envelope,'$.seq'),-1),COALESCE(json_extract(door.envelope,'$.iat'),0),json_extract(door.envelope,'$.revision'),
          CASE WHEN json_extract(door.envelope,'$.document.catalogue')=? THEN json_extract(door.envelope,'$.document') END,
          (SELECT COALESCE(MAX(sequence),0) FROM agent_door_audit),COALESCE((SELECT stopped FROM bs_settings WHERE singleton=1),0)
        FROM (SELECT 1 AS id) one LEFT JOIN agent_door_state door USING(id) WHERE 1
        ON CONFLICT(id) DO UPDATE SET since=excluded.since,turn=excluded.turn,business=COALESCE(excluded.business,business),
          seq=MAX(seq,excluded.seq),iat=MAX(iat,excluded.iat),revision=COALESCE(excluded.revision,revision),document=COALESCE(excluded.document,document),
          relayed=excluded.relayed,stopped=excluded.stopped WHERE since<>excluded.since`).bind(ask.since, turn, CATALOGUE),
      db.prepare(`UPDATE agent_door_state SET local_paused=CASE WHEN local_paused=0 AND json_extract(envelope,'$.paused')=1 THEN ${PAUSED_BY_BUSINESS} ELSE local_paused END,
        envelope=NULL,local_document=NULL,local_revision=0 WHERE id=1 AND ${only.sql}`).bind(...only.values),
      db.prepare(`UPDATE agent_door_approvals SET state='expired',version=version+1 WHERE state='pending' AND ${only.sql}`).bind(...only.values),
      db.prepare(`UPDATE agent_door_standing_approvals SET revoked_at=?,revoked_by='system:business-access' WHERE revoked_at IS NULL AND ${only.sql}`).bind(iso, ...only.values),
      db.prepare(`UPDATE agent_door_installer_grants SET revoked_at=?,revoked_by='system:business-access' WHERE revoked_at IS NULL AND ${only.sql}`).bind(at, ...only.values),
      ...ends?.(only) ?? [],
    ])
  }
  if (now() - ask.since > SPREADS_FOR) begun.add(name)
}

const over = new WeakSet<D1Database>()
/** After the owner let the Business enter again. The pause it set here gives way to the one its next policy carries: until then a
 * linked tool lets no agent act. The rest of the record goes once that policy is here. */
export async function endAsking(db: D1Database): Promise<void> {
  if (over.has(db)) return
  const held = await db.prepare('SELECT 1 FROM agent_door_business_asks WHERE id=1').first()
  if (held) await db.batch([
    db.prepare(`UPDATE agent_door_state SET local_paused=0 WHERE id=1 AND local_paused=${PAUSED_BY_BUSINESS}`),
    // Turned on again, it ends once more what was given out in between, also where the choice carries no time.
    db.prepare('UPDATE agent_door_business_asks SET since=0 WHERE id=1'),
    db.prepare('DELETE FROM agent_door_business_asks WHERE EXISTS(SELECT 1 FROM agent_door_state WHERE id=1 AND envelope IS NOT NULL)'),
  ])
  else over.add(db)
}
