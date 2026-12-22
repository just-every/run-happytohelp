import type {DoNotWrite} from '../do-not-write'
import {heldBack} from '../do-not-write-words'

export const scopes=['everything','newsletter'] as const
export type Scope=typeof scopes[number]
/** A wish a person told another tool, kept on their contact as `metadata_json.opt_outs`. Entries are
 * only added. One stays when the mark is taken back here, so the same list brought again cannot put
 * back what somebody here took away. Times are Unix milliseconds. */
export interface OptOut {id:string;tool:string;reference:string;scope:Scope;asked_at:number;at:number}

/** This desk's own name in `source.tool`. A wish that comes back under it changes nothing. */
export const ownTool='happytohelp'

/** What each kind of wish does here, in the words an agent and the owner read. */
export const scopeWords:Record<Scope,string>={
 everything:heldBack,
 newsletter:'Held back here: nothing, because HappyToHelp sends no newsletters. It is a note on the contact. Answers, confirmations and notices about their own requests continue. It is not a wish never to be written to.',
}

export const optOutActions={set:'contact.do_not_write_set',removed:'contact.do_not_write_removed',newsletter:'contact.newsletter_opt_out_set',
 /** Brought for somebody already marked, so nothing new is held back. */
 noted:'contact.opt_out_noted'} as const

/** One identity for a mark, whether it is read from the contact or from the security log. */
export const markId=(mark:Pick<DoNotWrite,'message_id'|'at'|'opt_out'>)=>mark.opt_out??`${mark.message_id}.${mark.at}`
