/** A password-reset link belongs to the address and password the account had when it was mailed. Changing either
 * spends every outstanding link in the same batch as the change. */
export const retireResets=(db:D1Database,userId:string,now=Date.now(),guard?:{sql:string;params:unknown[]})=>db.prepare(`UPDATE identity_tokens SET consumed_at=? WHERE user_id=? AND kind='reset' AND consumed_at IS NULL${guard?` AND ${guard.sql}`:''}`).bind(now,userId,...(guard?.params??[]))
/** Inside redemption: the account still signs in with the address the link was issued to (`t` is the token row). */
export const resetAddressCurrentSql=(t='t')=>`EXISTS(SELECT 1 FROM users reset_user WHERE reset_user.id=${t}.user_id AND lower(reset_user.email)=lower(${t}.email))`
