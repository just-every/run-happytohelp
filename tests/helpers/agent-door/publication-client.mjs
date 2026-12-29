import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

const publish='happytohelp.articles.publish',read='happytohelp.articles.read',operation='happytohelp.operations.read'

/** Real MCP and signed-in operator clients. The fixture can reopen one
 * persistent store with another worker and use the same principals. */
export function publicationClient(f,app,effects=false){
 const {owner,context}=f
 const cookie='h2h_session='+owner.token
 const person=(path,body,headers={})=>app.call(path,{body,headers:{Origin:app.origin,Cookie:cookie,...headers}})
 const request=async(name,args,headers={},{scopes=[publish,read,operation],claims={},stream=false}={})=>{
  const method='tools/call',version=headers['MCP-Protocol-Version']??'2026-07-28'
  const token=effects?await f.boundBearer(scopes,context.consent):await f.bearer(scopes,claims)
  return (stream?app.request:app.call)('/mcp',{token,headers:{'Mcp-Method':method,'Mcp-Name':name,
   'MCP-Protocol-Version':version,Accept:'application/json, text/event-stream',...headers},
   body:{jsonrpc:'2.0',id:randomUUID(),method,params:{name,arguments:args,_meta:{
    'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientCapabilities':{elicitation:{url:{}}}}}}})
 }
 const mcp=async(...args)=>{
  const response=await request(...args)
  assert.ok(response.data.result,`MCP returned ${response.status} ${response.data.error?.data?.code??''}`)
  return response.data.result
 }
 const article=async id=>(await mcp(read,{id})).structuredContent.article
 return {request,mcp,article,person}
}
