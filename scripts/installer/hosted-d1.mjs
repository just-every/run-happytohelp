import assert from 'node:assert/strict';
import {cloudflare} from '@runeditrun/rer/modules/deploy-kit/provider';

// A D1-shaped handle over Cloudflare's REST query API (POST /d1/database/{id}/query), so hosted sign-in and archive
// export need no Wrangler preview connection.
// - One statement (prepare(...).all/first/run) is sent as the API's single-query body {sql, params}. Every account
//   accepts that body. A new company's Workers Free account answered {batch:[...]} with 7500 "No SQL statements were
//   provided" (12ui walk, 2 Dec 2026; a Workers Paid account accepts it), so sign-in, all single statements, never
//   sends it.
// - batch() is sent as {batch:[...]}, which D1 runs atomically: a failing statement, such as an archive guard, rolls
//   back the whole batch (proved on real D1, 3 Dec 2026). Where an account refuses that body, the batch fails before
//   any statement runs. It is never split into one request per statement, since a guard checked mid-way would leave
//   the statements before it applied. Params with more than one statement in one sql are refused by the API (7400).
export function hostedD1({accountId,databaseId,token,fetch}){
 assert.match(databaseId,/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i);
 const api=cloudflare({accountId,token,maxRequests:5000,...(fetch?{fetch}:{})}),path='/d1/database/'+databaseId+'/query';
 const value=input=>input instanceof ArrayBuffer?Array.from(new Uint8Array(input)):ArrayBuffer.isView(input)?Array.from(new Uint8Array(input.buffer,input.byteOffset,input.byteLength)):input;
 const statement=({sql,params})=>({sql,params:params.map(value)});
 const send=async(body,count)=>{
  const result=await api.request(path,{method:'POST',body});
  assert.equal(result.length,count,'D1 must acknowledge every statement');
  return result;
 };
 const one=async query=>(await send(statement(query),1))[0];
 const prepare=(sql,params=[])=>({sql,params,
  bind(...next){return prepare(sql,next)},
  all(){return one({sql,params})},
  run(){return one({sql,params})},
  async first(column){const row=(await one({sql,params})).results[0]??null;return column===undefined?row:row?.[column]??null},
 });
 return {prepare,batch:statements=>send({batch:statements.map(statement)},statements.length)};
}
