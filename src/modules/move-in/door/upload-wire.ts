import {catchupUploadName,uploadAdmissionName} from './upload-policy'
import {legacyStageName} from '../../legacy-import/agent/stage-tool'

export interface UploadEnvelope {
 id:string|number|null
 params:{name:string;arguments?:Record<string,unknown>;_meta?:unknown;requestState?:unknown}
}

export function uploadEnvelope(value:Record<string,unknown>|null):UploadEnvelope|null{
 if(!value||value.jsonrpc!=='2.0'||value.method!=='tools/call'||!Object.hasOwn(value,'id'))return null
 if(value.id!==null&&typeof value.id!=='string'&&typeof value.id!=='number')return null
 const params=value.params as UploadEnvelope['params']|undefined
 return params?.name===uploadAdmissionName||params?.name===catchupUploadName||params?.name===legacyStageName?{id:value.id,params}:null
}

export function uploadRefusal(code:string,status:number,envelope?:UploadEnvelope){
 const body=envelope?{jsonrpc:'2.0',id:envelope.id,error:{code:-32000,message:'Import upload refused',data:{code}}}:{error:code}
 return Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
}
