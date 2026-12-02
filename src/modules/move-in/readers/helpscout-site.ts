import type {SourceRecord} from '../../import-kit/src/types'

// A Docs restriction response has no site ID. Bind its unmodified body to
// its exact GET URL, so one site's access setting cannot authorize another.
export function restrictionSite(url:unknown){
 return typeof url==='string'?/^https:\/\/docsapi\.helpscout\.net\/v1\/sites\/([A-Za-z0-9_-]+)\/restricted$/.exec(url)?.[1]:undefined
}

export function publicHelpScoutSite(siteId:unknown,records:Map<string,SourceRecord>,conflicts:ReadonlySet<string>){
 if(typeof siteId!=='string'&&typeof siteId!=='number')return false
 const siteKey='site/'+siteId,restrictionKey='site-restriction/'+siteId
 if(conflicts.has(siteKey)||conflicts.has(restrictionKey))return false
 const site=records.get(siteKey)?.payload as Record<string,unknown>|undefined
 const restriction=records.get(restrictionKey)?.payload as {body?:{enabled?:unknown}}|undefined
 return site?.status==='active'&&site.hasPublicSite===true&&restriction?.body?.enabled===false
}
