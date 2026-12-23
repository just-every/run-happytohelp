/** The approval page puts each item of a request in one list entry, where line breaks fold away. An article's paragraphs and its
 * numbered steps keep their own lines here. The text itself is not touched: only how its breaks and indents are shown. */
export async function withOwnLines(response:Response){
 if(!response.ok||!response.headers.get('content-type')?.startsWith('text/html'))return response
 const page=await response.text()
 return new Response(page.replace(/<ul class="items">[\s\S]*?<\/ul>/g,list=>list.replace(/<li>([^<]*\n[^<]*)<\/li>/g,(_,item:string)=>
  `<li>${item.replace(/\r?\n( *)/g,(_,indent:string)=>'<br>'+'&nbsp;'.repeat(indent.length))}</li>`)),response)
}
