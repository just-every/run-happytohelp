import { Hono } from 'hono'
import type { AppEnv } from '../../platform/env'
import { recoveryAvailable, registrationAvailable } from './availability'
import { setupAvailable } from './setup'
import {signinMailMode} from './magic-link'
import {installationName} from './installation-name'
import {heldOff} from '../integrations/mail-held-off'

export const options = new Hono<AppEnv>()
// What a signed-out visitor may be offered. It reveals three deployment switches and the installation's own name, which
// its Help Center already shows; no account data and no other workspace.
options.get('/auth-options', async c => {
 c.header('Cache-Control', 'no-store')
 const setupRequired = await setupAvailable(c.env.DB)
 // The first owner is created in setup; sign-up opens only once the installation has been claimed.
 return c.json({setupRequired, registrationAvailable: !setupRequired && registrationAvailable(c.env), recoveryAvailable: recoveryAvailable(c.env), name: await installationName(c.env)})
})
options.get('/sign-in-options',async c=>{c.header('Cache-Control','no-store');const mailMode=await signinMailMode(c.env),why=mailMode==='unavailable'?heldOff(c.env):null;return c.json({mailMode,...(why?{why}:{})})})
