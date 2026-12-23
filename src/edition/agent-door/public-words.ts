import type {Env} from '../../platform/env'
import {shownMoney} from '../../modules/conversations/money/shown'
import type {ToolContext} from '../../vendor/agent-base/modules/agent-door/index'
import {lookAgain} from './money-look'
import {mentionWhy,ruleForMentions} from './money-rule'
import {invalidArgument} from './refusals'

export const publicMoneyInput={money:{type:'string',enum:['none','decides'],description:'What these words do about money. decides: they give, promise, refuse or change money. Nothing is then saved, because a person sets such words in Settings. none: they do none of that. A sum that no published help article names is refused whatever you say. When HappyToHelp doubts a none, it saves nothing and quotes the sentence, once: look again and repeat the call with your answer.'}} as const

const byPerson='A person can write this in Settings'
/** Decides about words that every visitor reads and nobody checks first, once as the call arrives: the manager says what they do about
 * money, and is asked once more where they look like it. What decides about money, or names a new sum, is left to a person. */
export async function decidePublicWords(env:Env,tool:string,args:Record<string,unknown>,ctx:ToolContext,projectId:string,fields:readonly string[]):Promise<Record<string,unknown>>{
 const texts=fields.flatMap(field=>typeof args[field]==='string'&&args[field].trim()?[{field,text:args[field]}]:[])
 if(!texts.length)return args
 if(args.money==='decides')throw invalidArgument('money',`words that give, promise, refuse or change no money. Nothing was saved. ${byPerson}`,'none')
 const read=await Promise.all(texts.map(async item=>({...item,shown:await shownMoney(env,projectId,null,item.text)})))
 for(const {field,shown} of read)if(shown.sum)throw invalidArgument(field,`words that name no sum outside your published help articles. Nothing was saved, because ${shown.sum}. ${byPerson}`)
 const mention=read.find(({shown})=>shown.mentions),every=mention&&await ruleForMentions(env,ctx,'public')
 if(every)throw invalidArgument(mention.field,`words that do not mention money. Nothing was saved, because ${mentionWhy(every)}. ${byPerson}`)
 const doubt=read.find(({shown})=>shown.reading.gives)?.shown.reading
 return doubt?.gives?{...args,...await lookAgain(env,ctx,{projectId,tool,target:{type:'project',id:projectId},words:texts.map(({field,text})=>[field,text])},args,doubt)}:args
}
