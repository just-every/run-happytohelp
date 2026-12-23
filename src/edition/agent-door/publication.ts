import {confirmedPublication} from './publication-standing'
import type {Actor,Env} from '../../platform/env'
import {agentOperation,authorityAssertions,nativeAgentAuthority} from '../../platform/agent-authority'
import {ToolRefusal} from '../../vendor/agent-base/modules/agent-door/index'
import {connectedArticlePublic,connectedArticleSnapshot} from '../../modules/knowledge/connected-articles'
import {writeArticle} from '../../modules/knowledge/article-write'
import type {ExternalAction} from './external-tools'
import {askOwnerItems,requireOwnerYes} from './ask-owner'
import {moneyInput} from './money-hold'
import {targetId} from './input'
import {hashToken} from '../../platform/auth'
import {canonical} from '../../vendor/agent-base/modules/agent-door/policy/document'
import {readableText,writtenAsHtml} from '../../modules/knowledge/plain-text'

interface Article {
 id:string
 slug:string
 title:string
 content:string
 summary:string
 status:string
 source_revision:number
 publication_version:string
}

type Publication=Article&{wordsDigest:string}

const tool='happytohelp.articles.publish'
const digest=(article:Article)=>hashToken(canonical([article.slug,article.title,article.summary,article.content]))
const asHtml='This draft is written in HTML and is shown here as plain text. The help center reads Markdown, so its visitors see the HTML tags as text. Your yes publishes the draft exactly as it is stored.'
export function publicationAction(env:Env):ExternalAction<Publication>{
 async function target(actor:Actor,id:string):Promise<Article>{
  const snapshot=await connectedArticleSnapshot(env,actor.projectId,id,actor.id).catch(error=>{
   if(error?.status===403)throw new ToolRefusal('not_found')
   throw error
  })
  if(!snapshot)throw new ToolRefusal('not_found')
  return snapshot.row
 }

 return {
  name:'articles.publish',title:'Publish a help article',
  description:'Publish the current draft to the public help center under its existing collection settings. HappyToHelp holds an article that gives, refuses or changes money, or names a price that is not in the published articles yet, for the owner\'s own yes.',
  kind:'article',permission:'knowledge.publish',clauses:['KNOWLEDGE-001','SURFACE-001','SURFACE-002'],
  input:{id:targetId,source_revision:{type:'integer',minimum:1},money:{...moneyInput.money,description:'decides: this article gives, refuses or changes money, or names a price that is not published yet, so the owner is asked. HappyToHelp also reads the words itself.'}},required:['id','source_revision'],
  output:{article:{type:'object',properties:{id:targetId,status:{const:'published'}},required:['id','status'],additionalProperties:false}},
  target,
  async words(actor,args){
   const article=await target(actor,String(args.id))
   // Another revision than the one named is refused below, so only the words that can go out are read.
   return article.source_revision===args.source_revision?[article.title,article.summary,article.content].join('\n'):null
  },
  async amend(actor,args){
   const article=await target(actor,String(args.id))
   return article.source_revision===args.source_revision?{...args,words_sha256:await digest(article)}:args
  },
  async prepare(actor,args){
   const article=await target(actor,String(args.id))
   if(article.status!=='draft'||article.source_revision!==args.source_revision)throw new ToolRefusal('revision_conflict')
   if(!await connectedArticlePublic(env,actor.projectId,article.id))throw new ToolRefusal('article_not_public')
   const wordsDigest=await digest(article)
   // The request shows the article as a person reads it, so it names the exact draft it was made from. One opened before that was
   // done shows the draft as it is stored, and its answer still counts.
   const named=args.words_sha256!==undefined
   if(named&&args.words_sha256!==wordsDigest)throw new ToolRefusal('revision_conflict')
   return {state:{...article,wordsDigest},counterparty:'public',measure:1,content:[article.title,article.summary,article.content],
    summary:{target:{id:article.id,name:article.title},items:[...askOwnerItems(tool,args),`Public help article at /help/${actor.projectId}/${article.slug}`,article.summary,
     ...(named&&writtenAsHtml(article.content)?[asHtml]:[]),named?readableText(article.content):article.content].filter(item=>item.trim())}}
  },
  delivery(actor,article){
   // A public page reaches every customer who opens it; the plan counts it as one public delivery.
   return {audience:'public-help-center',recipients:1,evidence:{project:actor.projectId,article:article.id,slug:article.slug,
    sourceRevision:article.source_revision,publicationVersion:article.publication_version,wordsDigest:article.wordsDigest}}
  },
  async execute(actor,args,authority,article){
   const grant=authority[nativeAgentAuthority],{sql,params,ctx}=grant
   requireOwnerYes(tool,args,ctx)
   if(ctx.standing)(grant.assertions??=[]).push({sql:confirmedPublication,params:[ctx.standing.standing]})
   const guard={sql:`SELECT 1 WHERE EXISTS(${sql}) AND EXISTS(SELECT 1 FROM knowledge_articles
    WHERE id=? AND project_id=? AND status='draft' AND publication_version=?)`,
    params:[...params,article.id,actor.projectId,article.publication_version]}
   const {wordsDigest:_words,...row}=article
   const {id}=await writeArticle(env,actor.projectId,{...row,status:'published'},guard,true,actor.id,
    id=>agentOperation(env,authority,'article',id,{sql:'changes()=1',params:[]},{
     decision_id:ctx.operationId,source_revision:String(article.source_revision),publication_version:article.publication_version,
     words_sha256:article.wordsDigest,
    }),authorityAssertions(env,authority))
   return {article:{id,status:'published'}}
  },
 }
}
