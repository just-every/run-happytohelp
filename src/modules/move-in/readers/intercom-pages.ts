import type {SourceLocation} from '../../import-kit/src/types'
import {object} from './common'

const collections: Record<string,string> = {contacts:'contact', conversations:'conversation', companies:'company', admins:'admin', articles:'article', macros:'macro'}
type Listing = {
 kind:string; location:SourceLocation; ids:Set<string>; totals:Set<number>
 pages:Set<number>; expectedPages:number; inconsistent:boolean
}
const nonnegative = (n:unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

/** A list response describes the collection at export time. Count distinct IDs on
 * supplied pages so a repeated page cannot stand in for a missing one. Keep only
 * counts and locations in the review, never continuation cursors. */
export class IntercomPages {
 private listings = new Map<string, Listing>()

 readFile(name:string, bytes:Uint8Array) {
  const text = new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  if (!name.toLowerCase().endsWith('.jsonl')) {
   if (text.trim()) this.observe(name,1,JSON.parse(text))
   return
  }
  let row = 1, start = 0
  while (start < text.length) {
   const newline = text.indexOf('\n',start)
   const end = newline < 0 ? text.length : newline
   const line = text.slice(start,end)
   if (line.trim()) this.observe(name,row,JSON.parse(line))
   start = end+1
   row++
  }
 }

 private observe(name:string, row:number, doc:unknown) {
  if (!object(doc) || (!nonnegative(doc.total_count) && !object(doc.pages))) return
  if (doc.type && doc.type !== 'list' && !(typeof doc.type === 'string' && doc.type.endsWith('.list'))) return
  const fields = Object.entries(doc).filter(([key,value]) => (key === 'data' || Object.hasOwn(collections,key)) && Array.isArray(value))
  if (fields.length !== 1) return
  const [key, items] = fields[0]
  const types = new Set<string>()
  for (const item of items) if (object(item) && typeof item.type === 'string') types.add(item.type)
  const kind = collections[key] ?? (types.size===1 ? [...types][0] : typeof doc.type==='string' && doc.type.endsWith('.list') ? doc.type.slice(0,-5) : key)
  let listing = this.listings.get(kind)
  if (!listing) {
   listing = {kind,location:{artifact:name,row,pointer:nonnegative(doc.total_count)?'/total_count':'/pages'},
    totals:new Set(),ids:new Set(),pages:new Set(),expectedPages:0,inconsistent:false}
   this.listings.set(kind,listing)
  }
  for (const item of items) if (object(item) && (typeof item.id==='string' || nonnegative(item.id))) listing.ids.add(String(item.id))
  if (nonnegative(doc.total_count)) listing.totals.add(doc.total_count)
  if (!object(doc.pages)) return
  const {page,total_pages,next} = doc.pages
  if (nonnegative(page) && page>0) {
   listing.pages.add(page)
   listing.expectedPages = Math.max(listing.expectedPages,page)
  }
  if (nonnegative(total_pages)) listing.expectedPages = Math.max(listing.expectedPages,total_pages)
  if (next != null) {
   if (nonnegative(next.page)) listing.expectedPages = Math.max(listing.expectedPages,next.page)
   else if (nonnegative(page)) listing.expectedPages = Math.max(listing.expectedPages,page+1)
   else listing.inconsistent = true
  }
 }

 gaps() {
  return Array.from(this.listings.values()).flatMap(listing => {
   const expected = listing.totals.size ? Math.max(...listing.totals) : null
   const supplied = listing.ids.size
   const suppliedPages = [...listing.pages].filter(page=>page<=listing.expectedPages).length
   if (!listing.inconsistent && listing.totals.size <= 1 && (expected===null || expected===supplied) && suppliedPages===listing.expectedPages) return []
   return [{kind:listing.kind, location:listing.location, expected, supplied, expectedPages:listing.expectedPages,
    suppliedPages, reason:'intercom_collection_pages_or_totals_incomplete'}]
  })
 }
}
