import type {SourceRecord} from '../../import-kit/src/types'
import {htmlToMarkdown} from '../../knowledge/importers'
import {validLocale} from '../../knowledge/experience'
import {text,time} from './common'

/** Translations belong to the article's audience and revision. Store a draft
 * for stale translations and never expose a translation of a restricted item. */
export async function articleTranslations(records:SourceRecord[], article:Record<string,any>, sourceLocale:unknown, omissions:string[]){
 const rows:Record<string,any>[]=[]
 const seen=new Set<string>()
 for(const record of records){
  const p=record.payload as Record<string,any>
  const locale=validLocale(p.locale)
  if(seen.has(locale.toLowerCase()))throw new Error('duplicate_translation_locale')
  seen.add(locale.toLowerCase())
  if(locale.toLowerCase()===String(sourceLocale).toLowerCase()){omissions.push('translation_source_locale_in_base_article:'+record.sourceId);continue}
  if(typeof p.draft!=='boolean'||(p.outdated!=null&&typeof p.outdated!=='boolean'))throw new Error('translation_publication_unknown')
  const title=text(p.title,'translation_title_required',500),content=await htmlToMarkdown(text(p.body,'translation_body_required'))
  const updated=time(p.updated_at,'iso'),published=article.status==='published'&&!p.draft&&!p.outdated
  if(p.outdated)omissions.push('outdated_translation_kept_as_draft:'+record.sourceId)
  rows.push({article_id:article.id,locale,title,content,summary:'',review_status:published?'reviewed':'draft',reviewed_by:null,reviewed_at:published?updated:null,updated_at:updated,published_json:published?JSON.stringify({title,content,summary:''}):null})
 }
 return rows
}
