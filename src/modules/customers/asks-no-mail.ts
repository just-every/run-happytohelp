import {asksInEveryLanguage} from './asks-no-mail-words'
/** A customer's own words plainly asking for no more mail. Such a message gets no automatic answer before
 * anybody has marked them (do-not-write.ts); recording the mark stays a person's or an agent's act.
 *
 * Where quoted earlier mail begins, in the same languages: its footers carry unsubscribe words the customer did not write. */
const quoted=/^\s*(?:>|on .{0,200}wrote: ?$|(?:le|el|am|il|em|op) .{0,200}(?:a ecrit|escribio|schrieb.{0,100}|ha scritto|escreveu|schreef.{0,100}) ?: ?$|.{0,200}(?:のメール|写道|寫道)[:：] ?$|-{2,}\s*(?:original|forwarded|mensaje|message|mensagem|ursprungliche|weitergeleitete|messaggio|oorspronkelijk|doorgestuurd|元の|転送|原始|转发|轉寄)|(?:from|de|von|da|van) ?: |(?:差出人|发件人|寄件者)[:：])/

/** Lower case, with Latin letters without their accents. Kana and characters stay as they are. */
const plain=(line:string)=>line.toLowerCase().replace(/[’‘]/g,"'").normalize('NFD').replace(/[̀-ͯ]/g,'').normalize('NFC').replace(/\s+/g,' ')

export function asksForNoMoreMail(text:unknown):boolean{
 if(typeof text!=='string')return false
 const lines=text.slice(0,20000).split('\n').map(plain),end=lines.findIndex(line=>quoted.test(line))
 const own=(end<0?lines:lines.slice(0,end)).join(' ').replace(/ +/g,' ').trim()
 return asksInEveryLanguage.some(pattern=>pattern.test(own))
}
