import { createAuthHandler, createOperatorAuth } from '@runeditrun/rer/modules/operator-auth'
import type { Env } from '../../platform/env'
import { ownerRelayMail, sendRelayMail } from '../integrations/rer-relay-mail'
import { ownerSigninAddress } from './owner-signin-mail'

export function ownerMailProof(request: Request, env: Env) {
 if (!env.RER_DEPLOY_FINGERPRINT || !env.RER_VERSION?.id || env.H2H_LOCAL === 'true') return null
 const owner = ownerSigninAddress(env)
 // HappyToHelp keeps its native sessions. Base owns this one deployment-signed
 // endpoint, using the same owner-only relay as native sign-in.
 const auth = createOperatorAuth({
  db: env.DB,
  config: {
   origin: env.APP_ORIGIN as string, local: env.H2H_LOCAL === 'true',
   OWNER_EMAIL: (env.H2H_SETUP_OWNER_EMAIL || env.OWNER_EMAIL) as string,
   SESSION_SECRET: env.SESSION_SECRET as string, MAIL_FROM: env.MAIL_FROM,
  },
  mailProofDeployment: env,
  clientIp: request => request.headers.get('CF-Connecting-IP') ?? '',
  ...(owner && ownerRelayMail(env) ? { mailSender: { async send(message) {
   if (message.to.length !== 1 || message.to[0] !== owner) throw new Error('recipient_not_owner')
   const messageKey = 'messageKey' in message && typeof message.messageKey === 'string' ? message.messageKey : undefined
   const providerMessageId = await sendRelayMail(env, { to: owner, subject: message.subject,
    text: message.text, idempotencyKey: message.deliveryId, messageKey })
   return { status: 'accepted', provider: 'rer', providerMessageId }
  } } } : {}),
 })
 return createAuthHandler(auth)(request)
}
