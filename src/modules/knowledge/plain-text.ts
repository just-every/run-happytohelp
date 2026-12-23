import {compile} from 'html-to-text'

const headings=['h1','h2','h3','h4','h5','h6'].map(selector=>({selector,options:{uppercase:false,leadingLineBreaks:2,trailingLineBreaks:2}}))
const selectors=[{selector:'a',options:{linkBrackets:['(',')'],hideLinkHrefIfSameAsText:true}},...headings,{selector:'ul',options:{itemPrefix:'- '}},
 {selector:'table',format:'dataTable',options:{uppercaseHeaderCells:false,maxColumnWidth:1000}}]
const page=compile({wordwrap:false,selectors}),mixed=compile({wordwrap:false,preserveNewlines:true,selectors})
const code=/```[\s\S]*?(?:```|$)|`[^`\n]*`/g
const closed=/<\/(?:p|div|ol|ul|li|h[1-6]|table|section|article|blockquote|pre)\s*>/i
const opens=/^\s*<(?:p|div|ol|ul|h[1-6]|table|section|article|blockquote|pre|html|body|!doctype)\b/i

/** Written as HTML rather than Markdown. A tag inside a code sample is an example and makes no page. */
export const writtenAsHtml=(content:string)=>closed.test(content.replace(code,' '))
const escaped=(text:string)=>text.replace(/[&<>]/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[character]!)
/** What a converter drops in silence is said in words, so that nobody approves what they were not shown. */
const said=(content:string)=>content
 .replace(/<!--([\s\S]*?)(?:-->|$)/g,(_,text:string)=>text.trim()?`<p>[comment: ${escaped(text.trim())}]</p>`:'')
 .replace(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi,(_,name:string,attributes:string,text:string)=>`<p>[${name.toLowerCase()}: ${escaped((attributes+' '+text).trim())}]</p>`)
 .replace(/<(iframe|embed|object|video|audio|source|form|input|button)\b([^>]*)>/gi,(whole,name:string,attributes:string)=>attributes.trim()?`<p>[${name.toLowerCase()}: ${escaped(attributes.trim())}]</p>`+whole:whole)
/** An article as a person reads it: paragraphs, numbered and bulleted lists, links with their address. Markdown is readable as it is. */
export const readableText=(content:string)=>writtenAsHtml(content)?(opens.test(content)?page:mixed)(said(content)).trim():content
