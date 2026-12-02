/// <reference types="vite/client" />
import {renderPublicKnowledgeHtml} from '../knowledge/public-html'
import {portalPages} from './portal-pages'
import {requestFormPages} from './request-pages'
import { Hono } from 'hono'
import type { AppEnv, Env } from '../../platform/env'
import { notFoundResponse, rejectedResponse } from '../../base/rejected-response'
import { helpCenterRoutes, resolvePublicProject } from './help-center'
import { missingHelpCenterPage } from './not-found'
import { answerOverloads } from '../../platform/d1-overload'
import { readEffects } from '../../platform/read-effects'
import {installationContact,withInstallationContact} from './installation-contact'
import {shell} from './shell'
import {configuredHelpProject} from './help-host-config'
export { publicHelpHostResponse } from './help-host'

export const publicSiteRoutes = new Hono<AppEnv>()
// Outermost, so a page's view and search records follow the HTML step's reads below (platform/read-effects.ts).
publicSiteRoutes.use('*',readEffects)
publicSiteRoutes.use('*',async(c,next)=>{
 await next()
 // The busy page (D1 overloaded, platform/d1-overload.ts) reads no D1 and carries no workspace's knowledge to render.
 if(c.res.status===503||!c.res.headers.get('Content-Type')?.includes('text/html'))return
 const parts=c.req.path.split('/').filter(Boolean),key=['help','portal'].includes(parts[0])?parts[1]:parts[0]
 if(!key)return
 const project=await resolvePublicProject(c.env,decodeURIComponent(key))
 if(!project)return
 const body=await renderPublicKnowledgeHtml(c.env,project.id,c.req.raw,await c.res.text()),headers=new Headers(c.res.headers);headers.delete('Content-Length');c.res=await withInstallationContact(c.req.raw,new Response(body,{status:c.res.status,headers}),c.env,true)
})
publicSiteRoutes.get('/help',async c=>{
 c.header('Cache-Control','private, no-store')
 const query=new URL(c.req.url).search
 if(configuredHelpProject(c.req.raw,c.env))return c.redirect('/'+query,303)
 const project=await installationContact(c.env)
 return project?c.redirect(`/help/${encodeURIComponent(project.id)}${query}`,303):c.html(missingHelpCenterPage(),404)
})
publicSiteRoutes.get('/contact',async c=>{
 const mapped=configuredHelpProject(c.req.raw,c.env)
 const contact=mapped?await resolvePublicProject(c.env,mapped):await installationContact(c.env)
 c.header('Cache-Control','private, no-store')
 return contact?c.redirect(`/help/${encodeURIComponent(contact.id)}/requests#launch-chat`,303):c.html(shell({name:'Support'},'','<h1>Contact support unavailable</h1><p>The installation owner has not published a support contact yet.</p>',{search:false,noindex:true}),503)
})
publicSiteRoutes.route('/',requestFormPages)
publicSiteRoutes.route('/',portalPages)
publicSiteRoutes.route('/', helpCenterRoutes)

// A Help Center address no route serves (for example /help/a/b/c) still gets the Help Center frame; API paths keep the plain 404.
publicSiteRoutes.notFound(c => c.req.path.startsWith('/api/')
 ? notFoundResponse(c.req.raw)
 : rejectedResponse(c.req.raw, c.html(missingHelpCenterPage(), 404)))
// The Worker entry dispatches here directly, so D1's overload follows the application's rule: a read is retried, then 503.
answerOverloads(publicSiteRoutes)
