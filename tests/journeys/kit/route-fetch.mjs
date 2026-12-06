import {request as httpRequest} from 'node:http'

// Send an intercepted browser request to the application on its own connection.
// Playwright's route.fetch reuses one keep-alive pool with no idle limit, while
// the emitted workerd server closes an idle connection after 5 s. A request
// written as that close arrives fails with "socket hang up" before the
// application reads it, which is a test transport failure, not an outcome.
const hopHeaders=new Set(['connection','keep-alive','content-length','transfer-encoding','accept-encoding','content-encoding'])

/** The application's real response to the intercepted request, for status, JSON and route.fulfill. */
export async function fetchRoute(route){
 const original=route.request(),url=new URL(original.url())
 if(url.protocol!=='http:')throw new Error(`fetchRoute serves the local http application, not ${url.origin}`)
 const headers={connection:'close'}
 for(const [name,value] of Object.entries(await original.allHeaders()))if(!name.startsWith(':')&&!hopHeaders.has(name))headers[name]=value
 const body=original.postDataBuffer()
 return new Promise((resolve,reject)=>{
  const outgoing=httpRequest(url,{method:original.method(),headers,agent:false},response=>{
   const chunks=[]
   response.on('data',chunk=>chunks.push(chunk))
   response.on('error',reject)
   response.on('end',()=>{
    const bytes=Buffer.concat(chunks),status=response.statusCode,responseHeaders={}
    // Playwright's own responses join repeated Set-Cookie values with newlines.
    for(const [name,value] of Object.entries(response.headers))if(!hopHeaders.has(name))responseHeaders[name]=Array.isArray(value)?value.join('\n'):value
    resolve({status:()=>status,text:async()=>bytes.toString('utf8'),json:async()=>JSON.parse(bytes.toString('utf8')),fulfillment:{status,headers:responseHeaders,body:bytes}})
   })
  })
  outgoing.on('error',reject)
  outgoing.end(body??undefined)
 })
}
