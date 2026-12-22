import {ToolRefusal,type JsonSchema,type ToolDefinition} from '../../vendor/agent-base/modules/agent-door/index'
import {validateSchema} from '../../vendor/agent-base/modules/agent-door/json-schema'

/** One argument a call got wrong: its declared name, what is accepted and, where the form is not obvious, an example.
 * Never the value that was given: it can be customer text or a secret. */
export interface ArgumentProblem {argument:string;accepted:string;example?:unknown}

export const argumentFields=(...problems:ArgumentProblem[])=>({reason:problems.map(({argument,accepted})=>`${argument}: ${accepted.replace(/\.$/,'')}`).join('. '),arguments:problems})
export const invalidArgument=(argument:string,accepted:string,example?:unknown)=>
 new ToolRefusal('invalid_arguments',undefined,argumentFields({argument,accepted,...(example===undefined?{}:{example})}))

type Node=Exclude<JsonSchema,boolean>
const typesOf=(node:Node)=>(Array.isArray(node.type)?node.type:node.type===undefined?[]:[node.type]) as string[]
const isObject=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)

function limits(low:unknown,high:unknown,unit:string){
 if(typeof low==='number'&&low>0&&typeof high==='number')return ` of ${low} to ${high} ${unit}`
 if(typeof high==='number')return ` of at most ${high} ${unit}`
 return typeof low==='number'&&low>0?` of at least ${low} ${unit}`:''
}
/** What a schema accepts, in words, from the tool's own published schema. */
function accepts(node:Node):string{
 const description=typeof node.description==='string'?'. '+node.description:''
 if(Array.isArray(node.enum))return 'one of '+node.enum.map(value=>JSON.stringify(value)).join(', ')+description
 const names:Record<string,string>={
  string:'text'+limits(node.minLength,node.maxLength,'characters')+(typeof node.pattern==='string'?` matching ${node.pattern}`:''),
  integer:'a whole number'+(typeof node.minimum==='number'&&typeof node.maximum==='number'?` from ${node.minimum} to ${node.maximum}`:typeof node.minimum==='number'?`, ${node.minimum} or more`:''),
  number:'a number',boolean:'true or false',null:'null',object:'an object',
  array:'a list'+limits(node.minItems,node.maxItems,'items')+(node.uniqueItems===true?' without repeats':'')+(isObject(node.items)?', each '+accepts(node.items as Node):''),
 }
 return (typesOf(node).map(type=>names[type]).join(' or ')||'a value in the documented form')+description
}
/** A valid value where the form is not obvious from the words. Plain text has none. */
function example(name:string,node:Node):unknown{
 if(Array.isArray(node.examples))return node.examples[0]
 if(Array.isArray(node.enum))return node.enum[0]
 if(name==='idempotency_key')return '0b6f3c1e-6d0f-4c53-9a51-6c7e0a1d2f34'
 switch(typesOf(node)[0]){
  case 'integer':return Math.max(1,Number(node.minimum??1))
  case 'boolean':return true
  case 'array':{const item=isObject(node.items)?example('',node.items as Node):undefined;return [item??'text']}
  case 'string':return typeof node.pattern==='string'&&new RegExp(node.pattern).test('2026-03-08')?'2026-03-08':undefined
 }
}
function problem(argument:string,node:Node,missing=false):ArgumentProblem{
 const value=example(argument,node)
 return {argument,accepted:(missing?'required, ':'')+accepts(node),...(value===undefined?{}:{example:value})}
}
function problemsIn(node:Node,value:unknown,path:string):ArgumentProblem[]{
 if(validateSchema(node,value))return []
 if(isObject(value)&&isObject(node.properties)){
  const properties=node.properties as Record<string,Node>,at=(name:string)=>path?`${path}.${name}`:name
  const found=[
   ...((node.required??[]) as string[]).filter(name=>!Object.hasOwn(value,name)).map(name=>problem(at(name),properties[name]??{},true)),
   ...Object.entries(properties).filter(([name])=>Object.hasOwn(value,name)).flatMap(([name,child])=>problemsIn(child,value[name],at(name))),
  ]
  if(found.length)return found
 }
 if(Array.isArray(value)&&isObject(node.items)){
  const items=node.items as Node,index=value.findIndex(item=>!validateSchema(items,item))
  if(index>=0)return problemsIn(items,value[index],`${path}[${index}]`)
 }
 return [problem(path||'arguments',node)]
}

/** Why the door refused these arguments before the tool saw them. Null when they fit the tool's schema. */
export function explainArguments(tool:Pick<ToolDefinition,'inputSchema'>,given:unknown){
 const schema=tool.inputSchema as Node,properties=(schema.properties??{}) as Record<string,JsonSchema>,names=Object.keys(properties)
 if(!isObject(given))return argumentFields({argument:'arguments',accepted:names.length?'an object with '+names.join(', '):'an empty object',...(names.length?{}:{example:{}})})
 // The door sets names it does not know aside. Say so without repeating one, since it can be anything.
 const known=Object.fromEntries(Object.entries(given).filter(([name])=>Object.hasOwn(properties,name)))
 const problems=problemsIn(schema,known,'').slice(0,5),others=Object.keys(known).length<Object.keys(given).length
 const takes=others?`This tool takes only ${names.join(', ')||'no arguments'}; the call used another name`:''
 if(!problems.length)return takes?{reason:takes}:null
 const fields=argumentFields(...problems)
 return {...fields,reason:[fields.reason,takes].filter(Boolean).join('. ')}
}
