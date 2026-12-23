import {amounts,namesCurrency,said,same,type Amount} from './amounts'
import {articleLanguages,measured,numbers,type ArticleLanguage} from './article-words'
import {plain} from './text'
import {answersNow,foreign,languagesOf,withoutRules,type Reading} from './words'

/** What a help article states about money: a sum, a refund, a credit, a price or its change, a promise about a payment. That a page
 * explains invoices, refunds or discounts as things the product does states nothing. `why` names the sentence it rests on. */
export type ArticleMoney={states:false}|{states:true;why:string}

const start='(?<![\\p{L}\\p{N}])',end='(?![\\p{L}])'
const at=(words:string,flags='u',close='')=>new RegExp(`${start}(?:${words})${close}`,flags)
const frames=new Map(Object.entries(articleLanguages).map(([language,one])=>[language,{
 papers:at(one.papers,'gu',end),does:new RegExp(`(?<![\\p{L}\\p{N}])(?:${one.does})`,'u'),theirs:at(one.theirs,'u',end),names:at(one.names,'gu',end),
 ours:at(one.ours),money:at(one.money),tells:at(one.tells,'u',end),owed:at(one.owed),moves:at(one.moves)} satisfies Record<keyof ArticleLanguage,RegExp>]))
const spelled=at(numbers,'gu'),exact=at(measured)

/** A line broken at the margin goes on in the next one: that one starts small, or this one is long. A list, a heading, a table row and
 * an empty line begin anew. */
const block=/^\s*(?:$|[-*+•] |\d+[.)] |#|>|\||```|:?-{3,})/
const lines=(text:string)=>text.split('\n').reduce<string[]>((all,line,index,every)=>{
 const before=every[index-1]??''
 if(index&&!block.test(line)&&!/^\s*(?:$|#|\|)/.test(before)&&(/^\s*[^\p{Lu}]/u.test(line)||before.length>=50))all[all.length-1]+=' '+line.trim()
 else all.push(line)
 return all
},[])
/** The sentences as they were written, so that the hold can show one. */
const written=(text:string)=>lines(text).flatMap(line=>line.replace(/^\s*(?:(?:[-*+•>]|#+|\d+[.)])\s+)+/,'').split(/(?<=[.!?][)"”»*_]{0,3})(?=\s)|(?<=[。！？])/))
 .map(part=>part.replace(/\s+/g,' ').trim()).filter(part=>/[\p{L}\p{N}]/u.test(part))
const folded=(sentence:string)=>plain(sentence).replace(/\]\([^)\s]*\)|\((?:\/|#)[^)\s]*\)/g,' ').replace(/[*_`#|[\]\\]+/g,' ').replace(/\s+/g,' ').trim()

/** "Thirty euros" is a sum; "choose euros or dollars" is none. */
const spelledSum=(sentence:string)=>[...sentence.matchAll(spelled)].some(match=>{
 const next=sentence.slice(match.index!+match[0].length).split(/[\s-]+/).filter(Boolean).slice(0,2).join(' ')
 return namesCurrency(next)
})
const single=(text:string)=>text.replace(/ {2,}/g,' ')
/** A heading or the cells of a table row: a few words that say nothing about what they name. */
const labels=(sentence:string)=>sentence.split('|').every(cell=>cell.trim().split(/\s+/).length<=6&&!/[.!?:]$/.test(cell.trim()))
function statesMoney(sentence:string,reading:Reading,label:boolean,question:boolean){
 return reading.some(one=>{
  const frame=frames.get(one.language)!,whole=single(withoutRules(one,sentence)),text=single(whole.replace(frame.papers,' '))
  if(question&&!exact.test(text))return false
  if(frame.moves.test(text))return true
  const theirs=frame.theirs.test(sentence),ours=frame.ours.test(text),works=frame.does.test(text),onPaper=text!==whole
  if(frame.owed.test(text)&&!theirs)return true
  // The company's own share, or a price or charge that no step, document or customer of the reader explains: "there is a fee of 2 %".
  if(ours&&!theirs&&/\d ?%/.test(text))return true
  if(!theirs&&(one.price.test(text)||frame.money.test(text))&&!works&&(ours||frame.tells.test(text)&&!label&&!onPaper))return true
  if(ours)return one.gives.test(text)||one.price.test(text)&&one.change.test(text)
  if(!one.gives.test(text)||theirs||label&&!one.gives.test(text.replace(frame.names,' ')))return false
  return exact.test(text)?!onPaper||!works:!works&&!onPaper
 })
}
const everyLanguage=languagesOf('')
/** An article is read in its own language. Only a sentence that is clearly in another one is read in that as well. */
function readIn(sentence:string,article:Reading){
 const own=languagesOf(sentence)
 if(!article.length)return own.length?own:everyLanguage
 const words=new Set(sentence.match(/\p{L}+/gu)),known=own.length?[...words].filter(word=>own[0]!.common.has(word)).length:0
 return own.some(one=>article.includes(one))||known<3?article:[...article,...own]
}

/** The sentence as the owner reads it in the hold, without the marks of its layout. */
const quoted=(sentence:string)=>{
 const words=sentence.replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/\*\*|__|`/g,'').replace(/^\|\s*|\s*\|$|\.$/g,'')
 return `“${words.length>200?words.slice(0,199).trimEnd()+'…':words}”`
}
export function readArticle(parts:readonly string[],published:readonly Amount[]=[]):ArticleMoney{
 const text=parts.join('\n\n'),article=languagesOf(folded(text)),sentences=written(text)
 for(const [index,sentence] of sentences.entries()){
  const words=folded(sentence),sums=amounts(words),fresh=sums.find(one=>!published.some(price=>same(price,one)))
  const unread=!languagesOf(words).length||/[^\p{Script=Latin}\P{L}]/u.test(words)
  // A question states nothing by itself. The yes or no after it does.
  const question=/[?？][)"”»*_]*$/.test(sentence)&&!answersNow(folded(sentences[index+1]??''))
  const states=!!fresh||!sums.length&&spelledSum(words)||statesMoney(words,readIn(words,article),labels(sentence),question)||unread&&foreign.test(words)
  if(states)return {states:true,why:(fresh?`it names ${said(fresh)}, which is not in your published help articles,`:'it states something about money')+` in the sentence ${quoted(sentence)}`}
 }
 return {states:false}
}
