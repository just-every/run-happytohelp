#!/usr/bin/env node
// The manager's half of a Zendesk catch-up order: the zendesk-catchup-manifest/1
// digest of a packed offline upload (scripts/pack-zendesk-offline.mjs output).
// HappyToHelp recomputes it from the reviewed plan and refuses a plan whose
// records differ. Packing provenance is excluded, so a fresh pack of the same
// records matches; any added, missing or changed record does not.
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const sha256=value=>createHash('sha256').update(value).digest('hex')
// Sorted keys, JSON string escapes: the import kit's canonicalJson.
const canonical=value=>Array.isArray(value)?`[${value.map(canonical).join(',')}]`
 :value&&typeof value==='object'?`{${Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key])).join(',')}}`:JSON.stringify(value)
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)

function kindOf(kind,payload){
 const error=Array.isArray(payload.comments)&&payload.comments.length===1&&object(payload.comments[0])&&Object.keys(payload.comments[0]).length===2
  &&payload.comments[0].error==='MaximumCommentsSizeExceeded'&&typeof payload.comments[0].details==='string'&&Object.hasOwn(payload,'id')
 return kind==='ticket'&&error?'ticket-export-error':kind
}
function sourceId(kind,payload){
 if(kind==='tag'&&!Object.hasOwn(payload,'id')&&typeof payload.name==='string'&&payload.name.trim())return payload.name
 const id=payload.id
 if(typeof id==='number'&&Number.isSafeInteger(id)&&id>0||typeof id==='string'&&/^[1-9][0-9]*$/.test(id))return String(id)
 throw Error('record without a Zendesk ID')
}
function withoutProvenance(kind,payload){
 const {_offline_provenance,...record}=payload
 if(kind==='ticket'&&object(record._offline)){const {provenance,redacted_urls,...offline}=record._offline;return {...record,_offline:offline}}
 return record
}

export function zendeskCatchupManifest(packed){
 const rows=new Set()
 for(const line of String(packed).split('\n')){
  if(!line.trim())continue
  const value=JSON.parse(line),keys=Object.keys(value)
  if(!object(value)||keys.length!==1||!object(value[keys[0]]))throw Error('singular Zendesk record wrapper required')
  const kind=kindOf(keys[0],value[keys[0]]),payload=value[keys[0]]
  rows.add(canonical([kind,sourceId(kind,payload),sha256(canonical(withoutProvenance(kind,payload)))]))
 }
 const records=[...rows].sort().map(row=>JSON.parse(row))
 const byKind={};for(const [kind] of records)byKind[kind]=(byKind[kind]??0)+1
 return {digest:sha256(canonical({format:'zendesk-catchup-manifest/1',records})),records:records.length,byKind}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{if(process.argv.length!==3)throw Error('usage: node scripts/zendesk-catchup-manifest.mjs packed.ndjson');console.log(JSON.stringify(zendeskCatchupManifest(await readFile(process.argv[2],'utf8'))))}
 catch(error){console.error(`Manifest refused: ${error.message}`);process.exitCode=1}
}
