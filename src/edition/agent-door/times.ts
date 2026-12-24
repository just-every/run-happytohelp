import {ToolRefusal,type JsonSchema,type ResourceDefinition,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'

/** An agent that turns milliseconds into a time of day in its head gets it wrong. So every time in every answer an
 * agent reads stands there twice: the number, and beside it the same instant as an ISO time in UTC. This is the one
 * place that adds it, before the answer is stored, so a repeated call reads exactly what the first one did. */

/** A field that holds a time says so in its name: at, created_at, waiting_since, through, startAt. */
const timeName=/(?:^|_)(?:at|since|until|through|timestamp)$|[a-z](?:At|Since|Until)$/
/** From September 2001 to the year 2100. Seconds, counts and durations fall outside. */
const plausible=(value:unknown):value is number=>Number.isInteger(value)&&(value as number)>=1e12&&(value as number)<4.1e12
const isoName=(name:string)=>/[a-z][A-Z][a-z]*$/.test(name)?name+'Iso':name+'_iso'
const object=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const plain=(value:unknown):value is Record<string,unknown>=>object(value)&&[Object.prototype,null].includes(Object.getPrototypeOf(value))

/** The same record with each time beside its number. `changed` is set where a ticket's history says from and to. */
export function withTimes<T>(input:T,changed=false):T{
 if(Array.isArray(input))return input.map(item=>withTimes(item)) as T
 if(!plain(input))return input
 const out:Record<string,unknown>={}
 for(const [name,value] of Object.entries(input)){
  const time=timeName.test(name)
  out[name]=withTimes(value,time)
  const iso=isoName(name)
  if((time||changed&&(name==='from'||name==='to'))&&plausible(value)&&!Object.hasOwn(input,iso))out[iso]=new Date(value).toISOString()
 }
 return out as T
}

const numeric=(schema:unknown)=>object(schema)&&[schema.type].flat().some(type=>type==='integer'||type==='number')
/** The published schema says the same, also where it allows no other field. */
export function timesSchema<T extends JsonSchema>(schema:T):T{
 if(!object(schema))return schema
 const out:Record<string,unknown>={...schema}
 if(object(schema.properties)){
  const properties:Record<string,unknown>={}
  for(const [name,node] of Object.entries(schema.properties)){
   properties[name]=timesSchema(node as JsonSchema)
   if(timeName.test(name)&&numeric(node)&&!Object.hasOwn(schema.properties,isoName(name)))
    properties[isoName(name)]={type:'string',format:'date-time',description:`${name} as an ISO time in UTC. Absent when ${name} is null.`}
  }
  out.properties=properties
 }
 for(const key of ['items','additionalProperties'])if(object(schema[key]))out[key]=timesSchema(schema[key] as JsonSchema)
 for(const key of ['anyOf','oneOf','allOf'])if(Array.isArray(schema[key]))out[key]=(schema[key] as JsonSchema[]).map(timesSchema)
 return out as T
}

/** A refusal is an answer too. */
async function answering<T>(run:()=>T|Promise<T>):Promise<T>{
 try{return await run()}catch(error){
  if(error instanceof ToolRefusal)error.details=withTimes(error.details)
  throw error
 }
}
export function toolWithTimes(tool:ToolDefinition):ToolDefinition{
 const {effectPolicy,committedResult,reconcile}=tool
 const timed=async(run:()=>ReturnType<ToolDefinition['run']>)=>{const value=await answering(run);return {...value,result:withTimes(value.result)}}
 return {...tool,outputSchema:timesSchema(tool.outputSchema),
  classify:(args,ctx,completed)=>answering(()=>tool.classify(args,ctx,completed)),
  run:(args,ctx)=>timed(()=>tool.run(args,ctx)),
  ...(committedResult?{committedResult:async(args,ctx)=>withTimes(await committedResult.call(tool,args,ctx))}:{}),
  ...(reconcile?{reconcile:async(args,ctx,since)=>{
   const found=await reconcile.call(tool,args,ctx,since)
   return found&&found!=='nothing'&&'result' in found?{...found,result:withTimes(found.result)}:found
  }}:{}),
  ...(effectPolicy?{effectPolicy:{...effectPolicy,execute:(args,ctx,fence)=>timed(()=>effectPolicy.execute(args,ctx,fence))}}:{}),
 }
}
export const resourceWithTimes=(resource:ResourceDefinition):ResourceDefinition=>({...resource,async read(uri,ctx){
 const record=await resource.read(uri,ctx)
 return record&&'json' in record?{...record,json:withTimes(record.json)}:record
}})
