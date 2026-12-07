import type { Trust } from './types.ts'

/** For installations using Base's verified Business settings. Custom pairing stores supply their own predicate. */
export function settingsEffectAuthority(db: D1Database, trust: Trust) {
  return async (business: string, installation: string) => {
    if (installation !== trust.installationId) return null
    const sql = `singleton=1 AND stopped=0 AND json_extract(document,'$.business')=?
      AND json_extract(document,'$.iss')=? AND json_extract(document,'$.sub')=? AND json_extract(document,'$.aud')=?
      AND owner_id IS NOT NULL AND owner_id=json_extract(document,'$.owner_id')`
    const values = [business,trust.issuer,installation,trust.appOrigin]
    const row = await db.prepare(`SELECT owner_id,rev FROM bs_settings WHERE ${sql}`).bind(...values).first<{owner_id:string;rev:number}>()
    return row ? {owner:row.owner_id,guard:{sql:`EXISTS(SELECT 1 FROM bs_settings WHERE ${sql} AND owner_id=? AND rev=?)`,
      values:[...values,row.owner_id,row.rev]}} : null
  }
}
