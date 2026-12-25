/** The files an agent may send with a mail. The name says the type, and the bytes have to bear it out. */
const starts=(bytes:Uint8Array,...head:number[])=>head.every((byte,index)=>bytes[index]===byte)
const words=(bytes:Uint8Array)=>{
 try{return !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{return false}
}
const pdf=(bytes:Uint8Array)=>starts(bytes,0x25,0x50,0x44,0x46,0x2d)
const jpeg=(bytes:Uint8Array)=>starts(bytes,0xff,0xd8,0xff)
interface Kind {type:string;name:string;is(bytes:Uint8Array):boolean}
const kinds:Readonly<Record<string,Kind>>={
 pdf:{type:'application/pdf',name:'PDF',is:pdf},
 png:{type:'image/png',name:'PNG',is:bytes=>starts(bytes,0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a)},
 jpg:{type:'image/jpeg',name:'JPEG',is:jpeg},jpeg:{type:'image/jpeg',name:'JPEG',is:jpeg},
 txt:{type:'text/plain',name:'TXT',is:words},csv:{type:'text/csv',name:'CSV',is:words},
}
export const acceptedKinds='PDF, PNG, JPEG, TXT or CSV'
export const kindOfName=(filename:string):Kind|null=>{
 const ending=/\.([a-z0-9]+)$/i.exec(filename)?.[1]?.toLowerCase()
 return ending&&Object.hasOwn(kinds,ending)?kinds[ending]!:null
}
/** One plain name, on every computer the same: nothing that hides, turns round or leads into a folder. */
export const plainName=(filename:string)=>filename===filename.trim()&&!filename.startsWith('.')&&!/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}<>:"/\\|?*]/u.test(filename)

export const megabyte=1024*1024
/** What every way out carries in one mail (integrations/email-content.ts): a larger file would leave as a link the owner was not shown. */
export const maxFileBytes=8*megabyte,maxMailBytes=14*megabyte
export const sizeWords=(size:number)=>size>=megabyte?`${(size/megabyte).toFixed(1)} MB`:size>=1024?`${Math.round(size/1024)} KB`:`${size} bytes`
