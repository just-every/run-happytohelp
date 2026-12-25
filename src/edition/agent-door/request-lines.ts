/** A file's own line names where its bytes are (files-with-mail.ts). Only this tool's own path becomes the link. */
const fileLine=/<li>File that goes with it: ([^<]*) (\([^()<]*\))\. Open it: https?:\/\/[^\s<\/]+(\/agents\/files\/[0-9a-f-]{36})<\/li>/g
export const fileLinks=(html:string)=>html.replace(fileLine,(_,name:string,what:string,path:string)=>`<li data-mail-file>File that goes with it: <a href="${path}" target="_blank" rel="noopener">${name}</a> ${what}. Open it before you answer.</li>`)
/** The approval page puts each item of a request in one list entry, where line breaks fold away. An article's paragraphs and its
 * numbered steps keep their own lines here. The text itself is not touched: only how its breaks and indents are shown.
 * The page also names HappyToHelp's icon, because a browser asks for /favicon.ico otherwise and finds nothing there. */
export async function withOwnLines(response:Response){
 if(!response.ok||!response.headers.get('content-type')?.startsWith('text/html'))return response
 const page=await response.text()
 return new Response(page.replace('</head>','<link rel="icon" type="image/svg+xml" href="/homepage/media/brands/happytohelp-favicon.svg"></head>').replace(/<ul class="items">[\s\S]*?<\/ul>/g,list=>fileLinks(list).replace(/<li>([^<]*\n[^<]*)<\/li>/g,(_,item:string)=>
  `<li>${item.replace(/\r?\n( *)/g,(_,indent:string)=>'<br>'+'&nbsp;'.repeat(indent.length))}</li>`)),response)
}
