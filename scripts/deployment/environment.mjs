import {mailgunConfiguration} from '../../src/modules/integrations/mailgun-configuration.mjs'

/** Runtime bindings selected by native modules. Values never appear in describe/plan output. */
export const secretNames = [
 'OPENAI_API_KEY','ANTHROPIC_API_KEY','GOOGLE_API_KEY','GEMINI_API_KEY',
 'DEEPSEEK_API_KEY','XAI_API_KEY','OPENROUTER_API_KEY','APIFY_TOKEN','QDRANT_API_KEY',
 'INTERCOM_TOKEN','FRESHDESK_TOKEN',
 'EMAIL_API_KEY','MAILGUN_SENDING_KEY','MAILGUN_WEBHOOK_SIGNING_KEY','RESEND_WEBHOOK_SECRET','LEGACY_AWS_ACCESS_KEY_ID','LEGACY_AWS_SECRET_ACCESS_KEY','EMAIL_FROM','INBOUND_EMAIL_TOKEN','MAIL_API_KEY','RER_MAIL_INGRESS_KEY',
 'INTEGRATION_ENCRYPTION_KEY','H2H_SETUP_TOKEN','SESSION_SECRET','H2H_OWNER_RECOVERY_KEY','OWNER_EMAIL',
 'GITHUB_CLIENT_SECRET','GITHUB_TOKEN','GITHUB_TOKENS','TURNSTILE_SECRET','FORMS_TURNSTILE_SECRET_KEY',
]
export const firstRunVariables = ['WORKSPACE_NAME','OWNER_NAME','WIDGET_ORIGIN','PRIMARY_COLOR','WELCOME_MESSAGE','AUTOMATIC_MESSAGES']
export const variableNames = [
 'EMAIL_PROVIDER','EMAIL_API_KEY_NAME','MAILGUN_DOMAIN','MAILGUN_REGION','EMAIL_ACCOUNT_ID','INBOUND_EMAIL_DOMAIN',
 'LEGACY_MAIL_S3_BUCKET','LEGACY_MAIL_S3_PREFIX','LEGACY_MAIL_S3_REPLAY_PREFIX','LEGACY_MAIL_S3_MAILBOX','LEGACY_AWS_REGION',
 'MAIL_MODE','MAIL_PROVIDER','MAIL_RECIPIENTS','MAIL_FROM','MAIL_RELAY_URL','H2H_RER_MAIL_VERSION','RER_MAILBOX_ID','RER_MAIL_ADDRESS','RER_MAIL_CONTROL_URL',
 'RER_OWNER_CLAIM_ISSUER','RER_OWNER_CLAIM_INSTALLATION_ID','RER_OWNER_CLAIM_APP_ORIGIN','RER_OWNER_CLAIM_PUBLIC_KEYS','RER_BUSINESS_TRUST','RER_BUSINESS_GRANT','RER_IMPORT_DOOR',
 'RER_INSTALLATION_ID','RER_MANAGEMENT_ORIGIN','H2H_SETUP_OWNER_EMAIL',...firstRunVariables,'REGISTRATION_ENABLED','LEAD_MODEL','CONTEXT_MODEL','KNOWLEDGE_EMBEDDING_MODEL','QDRANT_URL',
 'APIFY_CRAWLER_ACTOR_ID','GITHUB_CLIENT_ID','GITHUB_PROJECT_ID','PREVIEW_ORIGIN',
 'BRAND_IMAGE_MODEL','BRAND_IMAGE_SIZE',
 'BRAND_IMAGE_QUALITY','TRAINING_PRICE_CEILINGS','ENABLE_SYNTHETIC_EVALUATION',
 'RATE_LIMITS','AI_DAILY_CEILINGS','PUBLIC_HELP_HOSTS','FORMS_TURNSTILE_SITE_KEY',
]
/** Native bindings other than the standard database, storage and queue bindings. */
export const serviceBindingNames = []
/** Overridable limit names; defaults live in src/platform/limit-config.ts (tests keep both lists equal). */
export const rateLimitNames=['apiRequestsPerTokenMinute','outboundNoticesPerProjectMinute','widgetSessionsPerIpHour','widgetSessionsPerProjectHour','conversationsPerContactHour','conversationsPerIpHour','conversationsPerProjectHour','messagesPerContactHour','messagesPerConversationMinute','widgetEventsPerContactMinute','uploadsPerContactDay','uploadBytesPerContactDay','uploadsPerProjectDay','uploadBytesPerProjectDay','registrationsPerIpDay','projectsPerIpDay','projectsPerAccountDay','helpReadsPerIpMinute','helpReadsPerProjectMinute','deviceAuthorizationsPerIpHour','deviceAuthorizationsPerInstallationHour','verificationMailsPerIpHour','verificationMailsPerRecipientHour','verificationMailsPerProjectHour','verificationMailsPerInstallationHour','channelAutoRepliesPerConnectionHour','channelAutoRepliesPerInstallationHour','voiceCallsPerNumberHour','voiceCallsPerInstallationHour','brandImagesPerProjectDay','brandImagesPerInstallationDay','setupModelChecksPerProjectDay','setupModelChecksPerInstallationDay']
export const aiCeilingNames=['repliesPerProject','spendUsdPerProject','repliesPerInstallation','contextRunsPerProject']
function validateLimitMap(env,name,keys,fractional=[]){
 if(!configured(env,name))return
 const values=JSON.parse(env[name]);if(!values||Array.isArray(values)||typeof values!=='object')throw new Error(`${name} must be a JSON object`)
 for(const [key,value]of Object.entries(values)){if(!keys.includes(key))throw new Error(`${name} has unknown limit ${key}`);if(typeof value!=='number'||!Number.isFinite(value)||value<=0||!fractional.includes(key)&&!Number.isSafeInteger(value))throw new Error(`${name}.${key} must be a positive ${fractional.includes(key)?'number':'integer'}`)}
}
const configured=(env,name)=>typeof env[name]==='string'&&env[name].trim()!==''
/** Every input that could bind a way to send. Outbound email off accepts none of them. */
export const mailInputNames=[
 'EMAIL_PROVIDER','EMAIL_FROM','EMAIL_API_KEY','EMAIL_API_KEY_NAME','EMAIL_ACCOUNT_ID','MAILGUN_DOMAIN','MAILGUN_REGION','MAILGUN_SENDING_KEY','MAILGUN_WEBHOOK_SIGNING_KEY','RESEND_WEBHOOK_SECRET',
 'MAIL_FROM','MAIL_API_KEY','MAIL_RELAY_URL','H2H_RER_MAIL_VERSION','RER_MAILBOX_ID','RER_MAIL_ADDRESS','RER_MAIL_CONTROL_URL','RER_MAIL_INGRESS_KEY',
 'GOOGLE_MAIL_CLIENT_ID','GOOGLE_MAIL_CLIENT_SECRET','MICROSOFT_MAIL_CLIENT_ID','MICROSOFT_MAIL_CLIENT_SECRET','MAILBOX_SOCKET_HOSTS','MAILBOX_SOCKET_PORTS','MAILBOX_IMAP_AUTHSERV',
]
/** Either explicit off switch wins, even with a saved mode and credentials. */
export const outboundEmailOff=env=>env.MAIL_MODE==='off'||['off','none','disabled'].includes(env.MAIL_PROVIDER)
function withoutMailInputs(env){
 const result={...env,MAIL_MODE:'off',MAIL_PROVIDER:'none'}
 for(const name of mailInputNames)delete result[name]
 return result
}
/** The setup's direct choice selects the native adapter, not a mail provider. */
export function deploymentMailEnvironment(env){
 if(configured(env,'MAIL_MODE')&&!['off','own','rer'].includes(env.MAIL_MODE))throw new Error('MAIL_MODE must be off, own or rer')
 if(outboundEmailOff(env))return withoutMailInputs(env)
 if(env.MAIL_MODE==='own')env={...env,MAIL_PROVIDER:'own'}
 if(env.MAIL_MODE==='rer')env={...env,MAIL_PROVIDER:'rer'}
 if(env.MAIL_PROVIDER==='rer')return {...env}
 const nativeProviders=['resend','cloudflare','sendgrid','mailgun']
 if(configured(env,'MAIL_PROVIDER')&&!['direct','own'].includes(env.MAIL_PROVIDER)&&!nativeProviders.includes(env.MAIL_PROVIDER))throw new Error('MAIL_PROVIDER must be off, own, rer, none, disabled, direct, resend, cloudflare, sendgrid or mailgun')
 if(nativeProviders.includes(env.MAIL_PROVIDER)&&configured(env,'EMAIL_PROVIDER')&&env.MAIL_PROVIDER!==env.EMAIL_PROVIDER)throw new Error('Native MAIL_PROVIDER must match EMAIL_PROVIDER')
 const provider=nativeProviders.includes(env.MAIL_PROVIDER)?env.MAIL_PROVIDER:env.EMAIL_PROVIDER
 if(!provider||provider==='later')return {...env,EMAIL_PROVIDER:undefined,MAIL_PROVIDER:['direct','own'].includes(env.MAIL_PROVIDER)?'':env.MAIL_PROVIDER}
 const paired=(publicName,nativeName)=>{
  if(configured(env,publicName)&&configured(env,nativeName)&&env[publicName]!==env[nativeName])throw new Error(`${publicName} must match ${nativeName}`)
  return configured(env,publicName)?env[publicName]:env[nativeName]
 }
 const sender=paired('MAIL_FROM','EMAIL_FROM')
 if(provider==='mailgun')return {...env,EMAIL_PROVIDER:provider,EMAIL_FROM:sender,MAIL_PROVIDER:provider,MAIL_FROM:sender}
 const key=paired('MAIL_API_KEY','EMAIL_API_KEY')
 return {...env,EMAIL_PROVIDER:provider,EMAIL_FROM:sender,EMAIL_API_KEY:key,MAIL_PROVIDER:provider,MAIL_FROM:sender,MAIL_API_KEY:key}
}
// The explicit switch is public; an off installation binds no mail credentials.
export function runtimeVariables(env){validateRuntimeEnvironment(env);env=deploymentMailEnvironment(env);return Object.fromEntries(variableNames.filter(name=>configured(env,name)).map(name=>[name,env[name]]))}
export function runtimeSecrets(env){env=deploymentMailEnvironment(env);return Object.fromEntries(secretNames.filter(name=>configured(env,name)).map(name=>[name,env[name]]))}
/** Conversation mail (MAIL_PROVIDER=rer for any recipient) runs only on what the platform issued for one mailbox:
 * the settings and both keys from a Business's mail.mailbox or a platform installation. None of them can be made up. */
export const issuedMailboxSettings=['MAIL_FROM','MAIL_RELAY_URL','H2H_RER_MAIL_VERSION','RER_MAILBOX_ID','RER_MAIL_ADDRESS','RER_MAIL_CONTROL_URL']
export const issuedMailboxKeys=['MAIL_API_KEY','RER_MAIL_INGRESS_KEY']
export const conversationMail=env=>env.MAIL_PROVIDER==='rer'&&env.MAIL_RECIPIENTS!=='owner'
/** Check the issued mailbox inputs present; `held` names keys the Worker already holds, which a deploy keeps. */
export function validateIssuedMailbox(env,held=[]){
 const absent=[...issuedMailboxSettings,...issuedMailboxKeys].filter(name=>!configured(env,name)&&!(issuedMailboxKeys.includes(name)&&held.includes(name)))
 if(absent.length)throw new Error(`Managed conversation mail requires ${absent.join(', ')}`)
 if(env.H2H_RER_MAIL_VERSION!=='1'||env.MAIL_FROM.toLowerCase()!==env.RER_MAIL_ADDRESS.toLowerCase())throw new Error('Managed conversation mail requires version 1 and the assigned address')
 for(const name of ['MAIL_RELAY_URL','RER_MAIL_CONTROL_URL']){const url=runtimeUrl(env[name],name);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw new Error(`${name} must be HTTPS without credentials or query parameters`)}
}
function validateRemoteMailSelection(env){
 env=deploymentMailEnvironment(env)
 if(outboundEmailOff(env))return
 if(conversationMail(env)){
  validateIssuedMailbox(env)
  for(const name of ['INBOUND_EMAIL_TOKEN','INTEGRATION_ENCRYPTION_KEY'])if(!configured(env,name))throw new Error(`Managed email requires ${name}`)
  return
 }
 if(env.MAIL_PROVIDER==='rer'){
  // MAIL_RECIPIENTS=owner uses only the platform's owner-only relay.
  for(const name of ['MAIL_FROM','MAIL_RELAY_URL','MAIL_API_KEY'])if(!configured(env,name))throw new Error(`Managed email requires ${name}`)
  const url=runtimeUrl(env.MAIL_RELAY_URL,'MAIL_RELAY_URL');if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw new Error('MAIL_RELAY_URL must be HTTPS without credentials or query parameters')
  if(url.pathname!=='/api/managed-mail/send')throw new Error('MAIL_RECIPIENTS=owner with managed mail needs the platform relay, MAIL_RELAY_URL ending /api/managed-mail/send')
  return
 }
 env=deploymentMailEnvironment(env)
 if(configured(env,'EMAIL_PROVIDER')&&!['resend','cloudflare','sendgrid','mailgun'].includes(env.EMAIL_PROVIDER))throw new Error('EMAIL_PROVIDER must be resend, cloudflare, sendgrid or mailgun')

 if(configured(env,'EMAIL_PROVIDER')){
  const names=env.EMAIL_PROVIDER==='mailgun'?['MAILGUN_DOMAIN','MAILGUN_SENDING_KEY','EMAIL_FROM']:['EMAIL_API_KEY','EMAIL_FROM',...(env.EMAIL_PROVIDER==='cloudflare'?['EMAIL_ACCOUNT_ID']:[])]
  const missing=names.filter(name=>!configured(env,name))
  if(missing.length)throw new Error(`${env.EMAIL_PROVIDER} email requires ${missing.join(', ')}`)
 }
 if(env.EMAIL_PROVIDER==='mailgun')mailgunConfiguration(env)
 if(env.EMAIL_PROVIDER==='cloudflare'&&!/^[a-f0-9]{32}$/i.test(env.EMAIL_ACCOUNT_ID||''))throw new Error('Cloudflare email requires a valid EMAIL_ACCOUNT_ID')
}
function runtimeUrl(value,name){
 try{return new URL(value)}catch{throw new Error(`${name} must be a valid URL`)}
}
/** The Amazon SES reader is off unless its required inputs are all set; a partial set or a malformed value is refused,
 * so a typo is caught at deploy time rather than leaving the reader quietly off or reading the wrong place. */
const legacyMailS3Required=['LEGACY_MAIL_S3_BUCKET','LEGACY_MAIL_S3_PREFIX','LEGACY_MAIL_S3_MAILBOX','LEGACY_AWS_REGION','LEGACY_AWS_ACCESS_KEY_ID','LEGACY_AWS_SECRET_ACCESS_KEY']
const legacyMailS3Names=[...legacyMailS3Required,'LEGACY_MAIL_S3_REPLAY_PREFIX']
function validateLegacyMailS3(env){
 const set=legacyMailS3Names.filter(name=>configured(env,name))
 if(!set.length)return
 const missing=legacyMailS3Required.filter(name=>!configured(env,name))
 if(missing.length)throw new Error(`The Amazon SES S3 reader needs ${legacyMailS3Required.join(', ')} together; missing ${missing.join(', ')}`)
 if(!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(env.LEGACY_MAIL_S3_BUCKET.trim()))throw new Error('LEGACY_MAIL_S3_BUCKET must be an S3 bucket name')
 if(!/^[a-z]{2}(?:-[a-z]+)+-\d$/.test(env.LEGACY_AWS_REGION.trim()))throw new Error('LEGACY_AWS_REGION must be an AWS region such as us-east-1')
 if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(env.LEGACY_MAIL_S3_MAILBOX.trim())||/\+/.test(env.LEGACY_MAIL_S3_MAILBOX))throw new Error('LEGACY_MAIL_S3_MAILBOX must be one mail address without a +label')
 const prefixes=['LEGACY_MAIL_S3_PREFIX','LEGACY_MAIL_S3_REPLAY_PREFIX'].filter(name=>configured(env,name)).map(name=>[name,env[name].trim()])
 for(const [name,value] of prefixes)if(!value.endsWith('/')||value.startsWith('/')||value.split('/').some(part=>part==='.'||part==='..')||/[\u0000-\u001f\u007f]/.test(value))throw new Error(`${name} must be a key prefix that ends with / and does not start with it`)
 if(prefixes.length===2&&(prefixes[0][1].startsWith(prefixes[1][1])||prefixes[1][1].startsWith(prefixes[0][1])))throw new Error('LEGACY_MAIL_S3_PREFIX and LEGACY_MAIL_S3_REPLAY_PREFIX must not contain each other')
}
export function validateRuntimeEnvironment(env){
 if(env.H2H_LOCAL==='true')throw new Error('Local development mail configuration cannot be deployed')
 validateRemoteMailSelection(env)
 if(configured(env,'MAIL_RECIPIENTS')&&!['any','owner'].includes(env.MAIL_RECIPIENTS))throw new Error('MAIL_RECIPIENTS must be any or owner')
 if(env.MAIL_RECIPIENTS==='owner'&&!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(String(env.H2H_SETUP_OWNER_EMAIL||env.OWNER_EMAIL||'').trim()))throw new Error('MAIL_RECIPIENTS=owner needs the owner address in H2H_SETUP_OWNER_EMAIL or OWNER_EMAIL')
 validateLegacyMailS3(env)
 if(configured(env,'PUBLIC_HELP_HOSTS')){
  const hosts=JSON.parse(env.PUBLIC_HELP_HOSTS)
  if(!hosts||Array.isArray(hosts)||typeof hosts!=='object')throw new Error('PUBLIC_HELP_HOSTS must be an exact hostname/project map')
  for(const [host,project]of Object.entries(hosts)){
   if(host!==host.toLowerCase()||! /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)||typeof project!=='string'||!project||project.trim()!==project||project.length>200)throw new Error('PUBLIC_HELP_HOSTS requires exact lower-case DNS hosts and project ids or slugs')
   if(configured(env,'APP_ORIGIN')&&new URL(env.APP_ORIGIN).hostname===host)throw new Error('The application hostname cannot be a help host')
  }
 }
 if(configured(env,'INBOUND_EMAIL_DOMAIN')&&!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(env.INBOUND_EMAIL_DOMAIN))throw new Error('INBOUND_EMAIL_DOMAIN must be a domain name such as in.example.com')
 for(const name of ['REGISTRATION_ENABLED','ENABLE_SYNTHETIC_EVALUATION'])if(configured(env,name)&&!['true','false'].includes(env[name]))throw new Error(`${name} must be true or false`)
 for(const name of ['APP_ORIGIN','PREVIEW_ORIGIN','RER_MANAGEMENT_ORIGIN','QDRANT_URL'])if(configured(env,name)){const url=runtimeUrl(env[name],name);if(url.protocol!=='https:'||url.username||url.password||url.hash)throw new Error(`${name} must be HTTPS without embedded credentials`);if(name!=='QDRANT_URL'&&(url.pathname!=='/'||url.search||url.port))throw new Error(`${name} must be an origin`)}
 if(configured(env,'PREVIEW_ORIGIN')&&(env.PREVIEW_ORIGIN===env.APP_ORIGIN||env.PREVIEW_ORIGIN===env.H2H_PUBLIC_ORIGIN))throw new Error('Preview must have a separate origin')
 if(configured(env,'TRAINING_PRICE_CEILINGS')){const values=JSON.parse(env.TRAINING_PRICE_CEILINGS);if(!values||Array.isArray(values)||typeof values!=='object')throw new Error('TRAINING_PRICE_CEILINGS must be a model map');for(const value of Object.values(values))if(!value||!Number.isFinite(value.inputPerMillion)||!Number.isFinite(value.outputPerMillion)||value.inputPerMillion<=0||value.outputPerMillion<=0)throw new Error('Training price ceilings require positive per-million input/output rates')}
 validateLimitMap(env,'RATE_LIMITS',rateLimitNames)
 validateLimitMap(env,'AI_DAILY_CEILINGS',aiCeilingNames,['spendUsdPerProject'])
 if(configured(env,'INTEGRATION_ENCRYPTION_KEY')&&Buffer.from(env.INTEGRATION_ENCRYPTION_KEY,'base64').length!==32)throw new Error('INTEGRATION_ENCRYPTION_KEY must encode 32 bytes')
 if(configured(env,'GITHUB_TOKENS')){const values=JSON.parse(env.GITHUB_TOKENS);if(!values||Array.isArray(values)||typeof values!=='object')throw new Error('GITHUB_TOKENS must be a private project/token map')}
}
