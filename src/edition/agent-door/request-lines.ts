/** The approval page puts each item of a request in one list entry, where line breaks fold away. An article's paragraphs and its
 * numbered steps keep their own lines here. The text itself is not touched: only how its breaks and indents are shown.
 * The page also names HappyToHelp's icon, because a browser asks for /favicon.ico otherwise and finds nothing there. */
export async function withOwnLines(response:Response){
 if(!response.ok||!response.headers.get('content-type')?.startsWith('text/html'))return response
 const page=await response.text()
 return new Response(page.replace('</head>','<link rel="icon" type="image/svg+xml" href="/homepage/media/brands/happytohelp-favicon.svg"></head>').replace(/<ul class="items">[\s\S]*?<\/ul>/g,list=>list.replace(/<li>([^<]*\n[^<]*)<\/li>/g,(_,item:string)=>
  `<li>${item.replace(/\r?\n( *)/g,(_,indent:string)=>'<br>'+'&nbsp;'.repeat(indent.length))}</li>`)),response)
}
