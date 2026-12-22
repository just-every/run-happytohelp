// Network edge only: accepts what the application sends to its mail provider and
// writes it down, so a run can count what each customer would have received.
import {appendFile} from 'node:fs/promises'
export default async request=>{
 const url=new URL(request.url)
 if(url.hostname!=='api.sendgrid.com')throw Error('Unexpected outside request: '+url.hostname)
 await appendFile(process.env.TMPDIR+'/shop-mail.ndjson',JSON.stringify({path:url.pathname,body:await request.json()})+'\n')
 return new Response(null,{status:202,headers:{'X-Message-Id':'invented-'+Date.now()}})
}
