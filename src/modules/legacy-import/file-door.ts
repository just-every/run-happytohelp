import {Hono} from 'hono'
import {HTTPException} from 'hono/http-exception'
import type {AppEnv} from '../../platform/env'
import {requireActor} from '../../platform/auth'
import {accessReaders,activeProjectSql,memberReaders,visibleArticleSql} from '../knowledge/door'
import {memberAccess} from '../access/gate'
import {resolveHelpAccess} from '../knowledge/access'
import {mediaResponseHeaders} from '../conversations/media-response'

/** The native door of imported legacy files that have no conversation (migration 321, media-index.ts):
 * `/api/imported-files/<workspace>/<legacy media id>`. A public file (a logo, an avatar, the widget background) is
 * served to anyone while its workspace is active, so the widget shows it on the customer's own site. An article file
 * is served to the workspace's unrestricted knowledge editors, and to whoever (a member by their current knowledge
 * role) may read a published article whose text holds its URL
 * (knowledge/door.ts readers, as the Help Center and its public JSON read them); a draft's file is not served to anyone
 * else. Its bytes are read from R2 each time: a file an erasure or the seed removed answers 404. */
export const importedFiles=new Hono<AppEnv>()

/** Whether `text` holds `url` as a whole URL: what follows it cannot continue a path segment. */
const holds=(text:string,url:string)=>{for(let at=text.indexOf(url);at>=0;at=text.indexOf(url,at+1))if(!/[A-Za-z0-9%._~-]/.test(text[at+url.length]??''))return true;return false}

async function member(c:any,projectId:string){
 if(!c.req.header('Authorization')&&!/(?:^|;\s*)h2h_session=/.test(c.req.header('Cookie')||''))return null
 try{const actor=await requireActor(c);return actor.role!=='contact'&&actor.projectId===projectId?actor:null}catch{return null}
}

importedFiles.get('/:projectId/:mediaId',async c=>{
 const projectId=c.req.param('projectId'),mediaId=c.req.param('mediaId')
 const file=await c.env.DB.prepare(`SELECT f.* FROM legacy_import_files f WHERE f.project_id=? AND f.media_id=? AND ${activeProjectSql('f.project_id')}`).bind(projectId,mediaId).first<{object_key:string;content_type:string;filename:string;audience:string}>()
 if(!file)throw new HTTPException(404)
 const actor=file.audience==='public'?null:await member(c,projectId),access=actor?await memberAccess(c.env.DB,projectId,actor.id):null
 // An unrestricted knowledge editor previews any article's file (drafts included); every other reader, a member too,
 // needs an article it may read now whose text holds the file's URL.
 if(file.audience!=='public'&&!(access?.permissions.has('knowledge.edit')&&access.knowledgeArticleIds===null)){
  const url=`/api/imported-files/${encodeURIComponent(projectId)}/${encodeURIComponent(mediaId)}`
  const readers=actor?memberReaders(actor.id):accessReaders(await resolveHelpAccess(c.env,projectId,c.req.raw))
  // A knowledge editor with a selection also previews files in its selected articles, drafts included.
  const selected=access?.permissions.has('knowledge.edit')&&access.knowledgeArticleIds!==null?access.knowledgeArticleIds:null
  const articles=(await c.env.DB.prepare(`SELECT a.content FROM knowledge_articles a WHERE a.project_id=? AND instr(a.content,?)>0 AND (${visibleArticleSql('a',readers)}${selected?' OR a.id IN (SELECT value FROM json_each(?))':''})`).bind(projectId,url,...(selected?[JSON.stringify(selected)]:[])).all<{content:string}>()).results
  if(!articles.some(article=>holds(article.content,url)))throw new HTTPException(404)
 }
 const object=await c.env.FILES.get(file.object_key)
 if(!object)throw new HTTPException(404)
 return new Response(object.body,{headers:{...mediaResponseHeaders(file.content_type,file.filename),'Cache-Control':file.audience==='public'?'public,max-age=300':'private,no-store'}})
})
