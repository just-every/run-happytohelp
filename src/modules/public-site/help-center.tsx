import {activeProjectSql} from '../knowledge/door'
import {supportContact} from './support-contact'
import {reserved} from './path'
import {renderPublicKnowledgeHtml} from '../knowledge/public-html'
import {listForms} from '../forms/store'
import {createReadReceipt} from '../knowledge/read-attribution'
import { Hono } from 'hono'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {remarkNativeFileLinks} from '../legacy-import/file-links.js'
import type { AppEnv,Env } from '../../platform/env'
import { requireProject } from '../../platform/auth'
import { escapeHtml as e } from './html'
import { categoryTree } from './category-tree'
import { missingArticlePage,missingHelpCenterPage } from './not-found'
import { shell } from './shell'
import {importedHelpOnly} from './import-noindex'
import {hasRestrictedCollections,resolveHelpAccess} from '../knowledge/access'
import {getKnowledgeExperience,selectKnowledgeLocale,listAccessibleCategories,listAccessibleArticles,lookupAccessibleArticle} from '../knowledge/experience'
import {knowledgeVisitorHash,recordReadEvent} from '../knowledge/feedback'
import {admitHelpRead} from '../knowledge/public-read-budget'
import {helpControls,signInContent,helpfulContent,localeQuery} from './help-controls'
import {helpTemplate} from './help-template'
import {publicAppearance} from '../widget/appearance.js'
const articleComponents: React.ComponentProps<typeof Markdown>['components'] = {
 pre: ({children}) => <pre tabIndex={0} role="region" aria-label="Code block">{children}</pre>,
 table: ({children}) => <div className="help-center-table-scroll" tabIndex={0} role="region" aria-label="Article table"><table>{children}</table></div>,
}
export async function resolvePublicProject(env:Env,key:string) {
 const project=await env.DB.prepare(`SELECT p.id,p.name,s.settings_json FROM projects p
  LEFT JOIN project_settings s ON s.project_id=p.id LEFT JOIN public_project_aliases a ON a.project_id=p.id
  WHERE (p.id=? OR a.slug=?) AND ${activeProjectSql('p.id')} LIMIT 1`)
  .bind(key,key).first<{id:string,name:string,settings_json:string|null}>()
 if(!project)return null
 const settings=JSON.parse(project.settings_json||'{}')
 return {id:project.id,name:project.name,brand:publicAppearance(settings,project.name),contactHtml:supportContact(settings)}
}
export const helpCenterRoutes=new Hono<AppEnv>()
helpCenterRoutes.get('/api/public-site/projects/:projectId/alias',async c=>{
 const actor=await requireProject(c,c.req.param('projectId'))
 const row=await c.env.DB.prepare('SELECT p.name,(SELECT slug FROM public_project_aliases WHERE project_id=p.id ORDER BY slug LIMIT 1) slug FROM projects p WHERE p.id=?').bind(actor.projectId).first<{name:string;slug:string|null}>()
 const suggested=(row?.name||'support').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)||'support'
 return c.json({slug:row?.slug||null,suggested:suggested.length<2||reserved.has(suggested)?suggested+'-support':suggested,canManage:['owner','admin'].includes(actor.role)})
})
helpCenterRoutes.put('/api/public-site/projects/:projectId/alias',async c=>{const actor=await requireProject(c,c.req.param('projectId'),true);if(!['owner','admin'].includes(actor.role))return c.json({error:'Project administration required'},403);const b=await c.req.json(),slug=String(b.slug||'').toLowerCase();if(!/^[a-z0-9][a-z0-9-]{1,99}$/.test(slug)||reserved.has(slug))return c.json({error:'Invalid or reserved public slug'},422);if(await c.env.DB.prepare('SELECT id FROM projects WHERE id=? AND id<>?').bind(slug,c.req.param('projectId')).first())return c.json({error:'Slug already in use'},409);const result=await c.env.DB.prepare('INSERT INTO public_project_aliases(slug,project_id) VALUES(?,?) ON CONFLICT(slug) DO UPDATE SET project_id=excluded.project_id WHERE public_project_aliases.project_id=excluded.project_id').bind(slug,c.req.param('projectId')).run();return result.meta.changes?c.json({slug}):c.json({error:'Slug already in use'},409)})
// Match the language picker and let readers recognize a fallback in its own language.
function articleDisplay(requested:string,multilingual:boolean){
 const labels=new Map<string,string>()
 function language(locale:string){
  const cached=labels.get(locale)
  if(cached)return cached
  const name=(inLocale:string)=>new Intl.DisplayNames([inLocale],{type:'language'}).of(locale)||locale
  const local=name(requested),native=locale===requested?local:name(locale)
  const label=local===native?e(local):`${e(local)} / <span lang="${e(locale)}">${e(native)}</span>`
  labels.set(locale,label)
  return label
 }
 function title({title,locale}:{title:string;locale:string}){
  if(!multilingual&&locale===requested)return e(title)
  return `<span lang="${e(locale)}">${e(title)}</span> <small>(${language(locale)})</small>`
 }
 return {title,language}
}
export async function renderHelpCenter(c:any,key:string,base:string,tail?:string){
 const project=await resolvePublicProject(c.env,key)
 if(!project)return c.html(missingHelpCenterPage(),404)
 // Every page reads the catalog or an article: the shared read allowance is taken before any of it.
 await admitHelpRead(c,project.id)
 // Personalized help and feedback never enter shared caches.
 c.header('Cache-Control','private, no-store');c.header('Vary','Cookie, Authorization');c.header('Referrer-Policy','same-origin')
 // Help filled only by an import stays out of search indexes until a member publishes.
 const noindex=await importedHelpOnly(c.env,project.id);if(noindex)c.header('X-Robots-Tag','noindex')
 const access=await resolveHelpAccess(c.env,project.id,c.req.raw)
 const settings=await getKnowledgeExperience(c.env,project.id)
 if(settings.linkColor&&project.brand)Object.assign(project.brand,{linkColor:settings.linkColor})
 const locale=await selectKnowledgeLocale(c.env,project.id,c.req.query('locale'))
 const suffix=localeQuery(locale,settings.defaultLocale)
 const display=articleDisplay(locale,settings.locales.length>1)
 const keyword=String(c.req.query('keyword')||c.req.query('q')||'').trim().slice(0,200)
 const visitorHash=await knowledgeVisitorHash(project.id,c.req.raw,access)
 const restrictedCollections=await hasRestrictedCollections(c.env,project.id)
 let tools=helpControls(base,tail,locale,{...settings,projectId:project.id,restrictedCollections},access,keyword)
 let content=''
 if(c.req.query('access')==='signin')content=signInContent(project.id,base,c.req.query('sent')==='1')
 else if(tail==='search'){
  if(!keyword)content=`<p>What information would you like to find in the ${e(project.name)} Help Center?</p><p>Please enter your search query above.</p>`
  else{
   const page=Math.max(1,Math.min(100000,Number.parseInt(c.req.query('page')||'1',10)||1))
   const matches=await listAccessibleArticles(c.env,project.id,{access,locale,query:keyword})
   const rows=matches.slice((page-1)*15,page*15)
   await recordReadEvent(c,project.id,{kind:'search',locale,query:keyword,resultCount:matches.length,visitorHash,access})
   content=`<h1>Search results</h1><p>${matches.length} results found</p>`+(matches.length===0?`<p class="help-center-notice">Try a shorter phrase or different words, or <a href="${base || '/'}${suffix}">browse all articles</a>.</p>`:'')+rows.map(a=>`<h4><a href="${base}/${encodeURIComponent(a.slug)}${suffix}">${display.title(a)}</a></h4><p lang="${e(a.locale)}">${e(a.summary)}</p>`).join('')
   const query=`keyword=${encodeURIComponent(keyword)}${locale===settings.defaultLocale?'':`&amp;locale=${encodeURIComponent(locale)}`}`
   content+=`<nav aria-label="Search pages">${page>1?`<a href="${base}/search?${query}&amp;page=${page-1}">Previous</a>`:''} ${matches.length>page*15?`<a href="${base}/search?${query}&amp;page=${page+1}">Next</a>`:''}</nav>`
  }
  content=helpTemplate(settings.templates.search,content,'Search results',keyword)
 }else if(tail){
  const found=await lookupAccessibleArticle(c.env,project.id,tail,{access,locale})
  if(!found)return c.html(await renderPublicKnowledgeHtml(c.env,project.id,c.req.raw,missingArticlePage(project,base)),404)
  if(found.redirectSlug)return c.redirect(`${base}/${encodeURIComponent(found.redirectSlug)}${suffix}`,308)
  const article=found.article
  const view=await recordReadEvent(c,project.id,{kind:'view',slug:article.slug,locale,visitorHash,access})
  tools=tools.replace('/requests\"',`/requests?afterReading=${encodeURIComponent(view.eventId)}&amp;locale=${encodeURIComponent(locale)}\"`)
  const note=article.locale!==locale?`<p class="help-center-translation-note"><span lang="en">This article is available in ${e(article.locale)}</span> (${display.language(article.locale)}).</p>`:''
  content=note+`<article lang="${e(article.locale)}"><h1>${e(article.title)}</h1>`+renderToStaticMarkup(<Markdown remarkPlugins={[remarkGfm,remarkNativeFileLinks]} components={articleComponents}>{String(article.content)}</Markdown>)+'</article>'
  content=helpTemplate(settings.templates.article,content,article.title,article.summary)
  if((await listForms(c.env,project.id,article.locale)).length){
   const read=await createReadReceipt(c,project.id,article.id,article.locale,new URL(c.req.url).hostname,access)
   content+=`<p class="help-center-request-link"><a href="/help/${encodeURIComponent(project.id)}/requests?read=${encodeURIComponent(read)}&amp;locale=${encodeURIComponent(article.locale)}">Contact support about this article</a></p>`
  }
  content+=helpfulContent(project.id,article.slug,article.locale,`${base}/${encodeURIComponent(article.slug)}${suffix}`,c.req.query('feedback')==='1')
 }else{
  const [categories,articles]=await Promise.all([listAccessibleCategories(c.env,project.id,access,locale),listAccessibleArticles(c.env,project.id,{access,locale})])
  content=categoryTree(categories,articles,base,display.title,suffix,settings.templates)||'<h1>How can we help?</h1><p class="help-center-notice">There are no published articles yet. Please contact the support team through the website chat.</p>'
  content=helpTemplate(settings.templates.home,content,project.name)+project.contactHtml
 }
 return c.html(await renderPublicKnowledgeHtml(c.env,project.id,c.req.raw,shell(project,base,content,{noindex,keyword,greeting:!tail,locale,defaultLocale:settings.defaultLocale,tools})))
}
function render(c:any){const key=c.req.param('project'),base=c.req.path.startsWith('/help/')?`/help/${encodeURIComponent(key)}`:`/${encodeURIComponent(key)}`;return renderHelpCenter(c,key,base,c.req.param('article'))}
helpCenterRoutes.get('/help/:project',render)
helpCenterRoutes.get('/help/:project/',render)
helpCenterRoutes.get('/help/:project/:article',render)
helpCenterRoutes.get('/:project',render)
helpCenterRoutes.get('/:project/',render)
helpCenterRoutes.get('/:project/:article',render)
