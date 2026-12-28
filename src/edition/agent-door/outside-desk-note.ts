import type {TicketRow} from '../../modules/outside-desk/store'
import {anyAnswer,wasNote,wasOpen} from '../../modules/outside-desk/shown'
import {lineOf} from '../../modules/outside-desk/words'
import type {Named} from './outside-desk-shared'

/** What a teammate reads at a busy counter: who wrote it, the open question in one line, the reply, and one short line about both. All
 * but the reply and the question are our own words, the agent's name, ticket numbers and words of the owner's rules. Nothing is cut off. */
const unseen='The customer does not see this note.'
/** The desk shows every note under the person who connected it. `agent`: the name the owner or the Business gave whoever called. */
const writer=(agent:string)=>`Written by the agent “${lineOf(agent.replace(/[“”"]/g,''))}”, not by the person whose name is on this note.`
const note=(...parts:(string|false)[])=>parts.filter(Boolean).join('\n\n')
const named=(what:string,all:string[])=>all.length>1?`${what}s ${all.slice(0,-1).join(', ')} and ${all.at(-1)}`:all.length?`${what} ${all[0]}`:''
/** Naming none is not the same as finding none: the reply may still speak of one, so the line says which of the two it is. */
const grounds=({answers,rules}:Named,earlier:string)=>answers.length||rules.length
 ?`Rests on ${[named('ticket',answers.map(answer=>`#${answer}${wasNote(earlier,answer)?' (private note)':wasOpen(earlier,answer)?' (not finished yet)':''}`)),named('the rule',rules.map(rule=>`“${rule.part}”`))].filter(Boolean).join(' and ')}.`
 :!anyAnswer(earlier)?'No earlier answer behind this: check it.':'The agent saw earlier answers and names none: check it.'
export interface Questions {
 /** The one this note asks. */
 asks?:string;
 reference?:string;
 /** How many stand in notes of their own. They are not repeated. */
 elsewhere:number;
 /** Those in notes of their own that need no answer any more. */
 taken:readonly string[]}
const other=({elsewhere,taken,reference}:Questions)=>[
 ...(reference?[`To answer this question, start a new private note with ${reference}: and add the fact. With desk notices on, this asks for a fresh draft.`]:[]),
 ...(elsewhere?[elsewhere===1?'The question in the other note is still open.':'The questions in the other notes are still open.']:[]),
 // Beside one that is still open it has to be said which one is meant.
 ...(!taken.length?[]:elsewhere?taken.map(text=>`No answer is needed any more to “${text}”`):[taken.length===1?'The question in the other note needs no answer any more.':'The questions in the other notes need no answer any more.'])]
export const draftNote=(agent:string,content:string,questions:Questions,named:Named,{earlier_json}:Pick<TicketRow,'earlier_json'>,replaces:boolean)=>
 note(writer(agent),[...(questions.asks?['Open question: '+questions.asks]:[]),...other(questions)].join('\n'),`Draft from HappyToHelp${replaces?', in place of the earlier one':''}:\n${content}`,`---\n${grounds(named,earlier_json)} ${unseen}`)
export const questionNote=(agent:string,question:string,questions:Questions)=>note(writer(agent),'Question to the team from HappyToHelp:\n'+question,other({...questions,elsewhere:0}).join('\n'),`---\nAnswer in a private note here. ${unseen}`)
