import type {ClassAndFacts} from '../../vendor/agent-base/modules/agent-door/index'

/** HappyToHelp's customer-reaching kinds, each with what the owner's first yes means, shown on that first ask. */
export const REPLY='happytohelp.conversations.reply.customer'
export const ARTICLE='happytohelp.articles.publish.public'
export const WORKFLOW_NOTICE='happytohelp.workflows.notice.customer'
export const CUSTOMER_KINDS:Readonly<Record<string,string>>={
 [REPLY]:'Your yes sends this reply and lets your manager send replies to customers from now on without asking you. You can take it back at any time.',
 [ARTICLE]:'If this exact draft publishes successfully, your yes lets your manager publish help articles from now on without asking you. Your policy still applies. You can take this permission back at any time.',
 [WORKFLOW_NOTICE]:'Your yes makes this change and lets the workflow mail the customer, and lets your manager’s changes trigger customer notices from now on without asking you. You can take it back at any time.',
}

/** A reply or an article reaches a customer whenever the tool classes the call external. */
export const externalKind=(kind:string)=>({words:{[kind]:CUSTOMER_KINDS[kind]!},
 kind:(_args:Record<string,unknown>,_ctx:unknown,classes:readonly ClassAndFacts[])=>classes.some(item=>item.class==='external')?kind:null})
