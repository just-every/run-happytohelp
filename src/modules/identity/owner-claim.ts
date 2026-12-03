import {healImportDoor} from '../move-in/door/authority'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { AppEnv } from '../../platform/env'
import { configuredToken, createNativeOwner, requireSetupOrigin, requireSetupToken, setupAvailable } from './setup'

/** Rer's hosted claim uses installation configuration, never a caller-selected email or password. */
export const ownerClaim = new Hono<AppEnv>()
ownerClaim.post('/bootstrap', async c => {
 requireSetupOrigin(c)
 c.header('Cache-Control', 'no-store')
 // Rer retires the private setup token after this durable claim. Repeats remain closed after retirement.
 if (!await setupAvailable(c.env.DB)){await healImportDoor(c.env);return c.json({error: 'already_initialized'}, 409)}
 if (!configuredToken(c.env)) throw new HTTPException(503, {message: 'Owner setup is awaiting its installation credential'})
 let body: Record<string, unknown>
 try {
  body = await c.req.json()
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error()
 } catch { throw new HTTPException(400, {message: 'Submit a JSON object'}) }
 await requireSetupToken(c, body.token)
 const email = c.env.H2H_SETUP_OWNER_EMAIL || c.env.OWNER_EMAIL
 if (typeof email !== 'string' || !email.trim()) throw new HTTPException(503, {message: 'Configure the installation owner email'})
 if (email.trim().toLowerCase() === 'owner@run-happytohelp.test') throw new HTTPException(503, {message: 'Configure a real OWNER_EMAIL that can receive hosted sign-in mail; the local trial owner has no mailbox'})
 // An explicit return address must belong to the installation.
 let returnTo = '/conversations'
 if (typeof body.returnTo === 'string') {
  try {
   const destination = new URL(body.returnTo, c.req.url)
   if (destination.origin === new URL(c.req.url).origin && !destination.username && !destination.password && !destination.pathname.startsWith('//'))
    returnTo = destination.pathname + destination.search + destination.hash
  } catch { /* Keep the Inbox destination. */ }
 }
 try {
  await createNativeOwner(c, {
   email, allowedOrigin: c.env.WIDGET_ORIGIN || c.env.APP_ORIGIN || new URL(c.req.url).origin,
   ownerName: body.displayName === 'Owner' ? undefined : body.displayName,
  }, {emailClaim:true})
 } catch (error) {
  if (error instanceof HTTPException && error.status === 409){await healImportDoor(c.env);return c.json({error: 'already_initialized'}, 409)}
  throw error
 }
 await healImportDoor(c.env)
 return c.redirect(returnTo, 303)
})
