import {compile} from 'html-to-text'

const headings=['h1','h2','h3','h4','h5','h6'].map(selector=>({selector,options:{uppercase:false,leadingLineBreaks:2,trailingLineBreaks:2}}))
const selectors=[{selector:'a',options:{linkBrackets:['(',')'],hideLinkHrefIfSameAsText:true}},...headings,{selector:'ul',options:{itemPrefix:'- '}},
 {selector:'table',format:'dataTable',options:{uppercaseHeaderCells:false,maxColumnWidth:1000}}]
const limits={maxDepth:100}
const page=compile({wordwrap:false,selectors,limits}),mixed=compile({wordwrap:false,preserveNewlines:true,selectors,limits})
const code=/```[\s\S]*?(?:```|$)|`[^`\n]*`/g
const closed=/<\/(?:p|div|ol|ul|li|h[1-6]|table|section|article|blockquote|pre)\s*>/i
const opens=/^\s*<(?:p|div|ol|ul|h[1-6]|table|section|article|blockquote|pre|html|body|!doctype)\b/i
/** A list or a heading in Markdown beside the tags: its lines have to stay lines. */
const marks=/\n[ \t]*(?:[-*+•]|\d+[.)]|#{1,6}) /
const spans=/\s(?:col|row)span\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+)/gi

/** Written as HTML rather than Markdown. A tag inside a code sample is an example and makes no page. */
export const writtenAsHtml=(content:string)=>closed.test(content.replace(code,' '))

/** The tags that only lay a page out, with the attributes that say nothing to a reader. */
const layout=/<\/?(p|div|span|ol|ul|li|h[1-6]|table|thead|tbody|tfoot|tr|td|th|section|article|blockquote|pre|code|strong|em|b|i|u|s|small|sub|sup|mark|br|hr|a|img|html|body)((?:\s+(?:href|src|alt|class|id|style|target|rel|width|height|align|dir|lang|start|type|(?:col|row)span)\s*=\s*(?:"[^"<>]*"|'[^'<>]*'|[^\s"'<>=]+))*)\s*\/?>/gi
const attribute=/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/g
const inline=/^(?:span|code|strong|em|b|i|u|s|small|sub|sup|mark|a)$/i
const sentence=/(?:^|\s)\p{L}+\s+[\p{L}\p{N}]+\s+[\p{L}\p{N}]+/u
const count=(text:string)=>{
 const words=new Map<string,number>()
 for(const [word] of text.matchAll(/[\p{L}\p{N}]+/gu))words.set(word,(words.get(word)??0)+1)
 return words
}
const escaped=(text:string)=>text.replace(/</g,'&lt;').replace(/>/g,'&gt;')
/** A whole comment is named, for the visitors see it. */
const named=(content:string)=>content.replace(/<!--([\s\S]*?)-->/g,(_,text:string)=>`<p>[comment: ${escaped(text.trim())}]</p>`)
/** The words of a page once its tags are off, with every other angle bracket left in as text. */
const decoded=(text:string)=>count(mixed(escaped(text)))
/** Whether the text shows every word of the page. All that is not plain layout counts as words: a script, a title, a tag without its
 * end. */
function showsAll(content:string,text:string){
 const addresses:string[]=[]
 let hidden=false
 const rest=content.replace(layout,(_,tag:string,attributes:string)=>{
  let alt=''
  for(const [,name,...values] of attributes.matchAll(attribute)){
   const value=values.find(one=>one!==undefined)??'',key=name!.toLowerCase()
   if(key==='href'||key==='src')addresses.push(value.replace(/^mailto:/i,''))
   else if(key==='alt')alt+=' '+value
   else if(key!=='style'&&sentence.test(value))hidden=true
  }
  return inline.test(tag)?alt:alt+' '
 })
 if(hidden)return false
 const shown=count(text)
 return [...decoded(rest)].every(([word,times])=>(shown.get(word)??0)>=times)&&[...decoded(addresses.join(' ')).keys()].every(word=>shown.has(word))
}
/** An article as a person reads it: paragraphs, numbered and bulleted lists, links with their address. Markdown is readable as it is, and
 * a page that would lose a word this way is shown as it is stored, so that nobody approves what they were not shown. */
export function readableText(content:string){
 if(!writtenAsHtml(content))return content
 const text=(opens.test(content)&&!marks.test(content)?page:mixed)(named(content.replace(spans,''))).trim()
 return showsAll(content,text)?text:content
}
