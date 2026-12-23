// @ts-ignore Pure-JavaScript parser, shared by both MIME gateways.
import {convert} from 'html-to-text'

export function plainEmail(text:string,html=''){
 return text|| (html?convert(html,{wordwrap:false,selectors:[{selector:'script',format:'skip'},{selector:'style',format:'skip'}]}):'')
}

const quoted=(line='')=>/^\s*>/.test(line)
const signature=(line:string)=>/^\s*--\s*$/.test(line)
const device=(line:string)=>/^\s*(?:Sent from my (?:iPhone|iPad|Android|Galaxy)|Get Outlook for (?:iOS|Android))\b/i.test(line)
const split=(raw:string)=>raw.replace(/\r\n?/g,'\n').split('\n')

/** How many lines the header of quoted earlier mail takes at `index`; 0 when none starts there. */
function quoteHeader(lines:string[],index:number):number{
 const line=lines[index]
 if(/^\s*(?:On\s+.{3,500}\s+wrote:|(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b.{3,500}\bwrote:)\s*$/i.test(line))return 1
 if(/^\s*-{2,}\s*(?:Original Message|Forwarded message)\s*-{2,}\s*$/i.test(line))return 1
 if(/^\s*From:\s+\S/i.test(line)&&lines.slice(index+1,index+6).some(next=>/^\s*(?:Sent|Date|To|Subject):/i.test(next))){
  const end=lines.findIndex((next,at)=>at>index&&(!next.trim()||quoted(next)))
  return (end<0?lines.length:end)-index
 }
 // Outlook draws a line above that block.
 if(/^\s*_{10,}\s*$/.test(line)&&/^\s*From:/i.test(lines[index+1]??'')){const block=quoteHeader(lines,index+1);return block&&block+1}
 // Gmail and Apple wrap a long header over the next lines.
 if(/^\s*On\s+\S/i.test(line)&&!line.includes('wrote:'))for(let count=2;count<=4;count++){
  const part=lines.slice(index,index+count)
  if(part.length<count||part.some(next=>!next.trim()||quoted(next)))break
  if(/^\s*On\s+(?=.*\d).{3,1000}\bwrote:\s*$/i.test(part.join(' ')))return count
 }
 return 0
}

function aboveQuote(lines:string[]){
 const end=lines.findIndex((line,index)=>signature(line)||device(line)||quoteHeader(lines,index)>0)
 return (end<0?lines:lines.slice(0,end)).filter(line=>!quoted(line)).join('\n').trim()
}

/** What stands below or between the lines of a quote marked with ">". Null when nothing shows where the
 * quote ends, so nobody can tell old words from an answer. */
function belowQuote(lines:string[]):string|null{
 const own:string[]=[],words=()=>own.join('\n').replace(/\n{3,}/g,'\n\n').trim()
 let signed=false
 for(let index=0;index<lines.length;index++){
  const line=lines[index],header=quoteHeader(lines,index)
  if(header){
   const next=lines.findIndex((text,at)=>at>=index+header&&Boolean(text.trim()))
   if(next<0)break
   // A quote without marks: only what came before it is known to be the customer's.
   if(!quoted(lines[next])&&!quoteHeader(lines,next))return words()||null
   signed=false;index=next-1
  }else if(quoted(line))signed=false
  else if(signature(line))signed=true
  else if(!signed&&!device(line)){
   // Right under a long quoted line that breaks off, this may be its wrapped end or an answer.
   if(line.trim()&&/^\s*>.{60,}[^\s.?!:]\s*$/.test(lines[index-1]??''))return null
   own.push(line)
  }
 }
 return words()
}

/** Retain the original separately. Only conventional quote/signature boundaries are removed; a customer
 * mentioning "wrote" in a sentence is text. With nothing above the quote, the answer stands below it. */
export function visibleEmailReply(raw:string){
 const lines=split(raw)
 return aboveQuote(lines)||belowQuote(lines)||''
}
/** Whether the mail repeats earlier mail. Its subject then belongs to that mail too. */
export function repeatsEarlierMail(raw:string){
 const lines=split(raw)
 return lines.some((line,index)=>quoted(line)||quoteHeader(lines,index)>0)
}
/** Text that may hold an answer which nothing sets apart from the quoted mail: a person has to read it. */
export function unclearEmailReply(raw:string){
 const lines=split(raw)
 return !aboveQuote(lines)&&belowQuote(lines)===null
}
