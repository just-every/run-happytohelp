import PostalMime from 'postal-mime'
import {htmlToMarkdown} from '../../../knowledge/importers'
import type {Body} from './reader'

/** Words and file names come first in a message. The rest is files, which are not copied. */
export const BODY_BYTES=256*1024
const TEXT=50_000
export async function readBody(raw:Uint8Array):Promise<Body>{
 const mail=await PostalMime.parse(raw),text=mail.text?.trim()||(mail.html?(await htmlToMarkdown(mail.html)).trim():'')
 return {text:text.slice(0,TEXT),files:mail.attachments.filter(file=>file.disposition!=='inline').map(file=>file.filename||'unnamed file'),cut:text.length>TEXT||raw.length>=BODY_BYTES&&!mail.attachments.length}
}
