/** Platform-owned declarations. This file and document/decide have no platform dependencies. */
export const CATALOGUE='rer-agent-classes/1'
export const CATALOGUE_V2='rer-agent-classes/2'
export type Catalogue=typeof CATALOGUE|typeof CATALOGUE_V2
export const isCatalogue=(value:unknown):value is Catalogue=>value===CATALOGUE||value===CATALOGUE_V2
export const classes=[
 {id:'standard',when:'Changes internal work without carrying another risk.',measure:'items',facts:[],examples:['Save a cancellation suggestion for a person.']},
 {id:'external',when:'Sends information outside the company.',measure:'recipients',facts:['counterparty'],examples:['Send a message to a new counterparty.']},
 {id:'money',when:'Moves money.',measure:'amount',facts:['currency','counterparty'],examples:['Pay a known supplier.']},
 {id:'commitment',when:'Makes a commitment on the company’s behalf.',measure:'value',facts:['currency','counterparty'],examples:['Agree to a supplier contract.']},
 {id:'accounts',when:'Creates or changes an account with a provider.',measure:'calls',facts:['provider'],examples:['Create a provider account.']},
 {id:'gated',when:'Reaches a step a person must complete.',measure:'calls',facts:['provider','step'],examples:['Hand a provider verification step to a person.']},
 {id:'access',when:'Changes who can access something.',measure:'people',facts:['direction'],examples:['Give a colleague access; remove access.']},
 {id:'security',when:'Changes a security setting.',measure:'calls',facts:['setting'],examples:['Change a security control.']},
 {id:'destructive',when:'Deletes or destroys information or resources.',measure:'items',facts:[],examples:['Delete retained records.']},
 {id:'sensitive',when:'Reads or transfers sensitive information.',measure:'records',facts:['kind'],examples:['Transfer a W-9.']},
 {id:'live',when:'Changes a running service.',measure:'calls',facts:['service'],examples:['Pause a production monitor.']},
] as const
export const classesV2 = [
 ...classes,
 {id:'own-tool-work', when:'Verified work in this Business’s own tool or control plane.', measure:'calls', facts:[], examples:['Apply retained history to the Business installation.']},
 {id:'incumbent-read', when:'Read this Business’s old tool using its authorized read path.', measure:'calls', facts:[], examples:['Read retained issues from Sentry.']},
 {id:'incumbent-cutover', when:'Switch live service or traffic from its incumbent, including dual-routing.', measure:'calls', facts:[], examples:['Add a live error destination beside Sentry.']},
 {id:'customer-send', when:'Send or queue delivery to the Business’s customers, directly or indirectly.', measure:'recipients', facts:[], examples:['Trigger a customer notice through a workflow.']},
 {id:'legal-commitment', when:'Bind this Business to a legal obligation.', measure:'calls', facts:[], examples:['Accept provider terms for the Business.']},
 {id:'last-copy-loss', when:'Remove company data with no surviving independent copy.', measure:'items', facts:[], examples:['Erase unique feedback attached to an imported issue.']},
] as const
export type ClassId=typeof classesV2[number]['id']
export type Measure=typeof classesV2[number]['measure']
export const classIds:readonly ClassId[]=classes.map(entry=>entry.id)
const idsByCatalogue={
 [CATALOGUE]:classIds,
 [CATALOGUE_V2]:classesV2.map(entry=>entry.id),
}
export const classIdsFor=(catalogue:Catalogue):readonly ClassId[]=>idsByCatalogue[catalogue]
export const isClass=(value:unknown,catalogue:Catalogue=CATALOGUE):value is ClassId=>isCatalogue(catalogue)&&classIdsFor(catalogue).includes(value as ClassId)
export const classDefinition=(id:ClassId)=>classesV2.find(entry=>entry.id===id)!
export interface ClassFacts {
 measure:number; currency?:string; counterparty?:'internal'|'known'|'new'|'public'; direction?:'widens'|'narrows'
 provider?:string; step?:string; setting?:string; kind?:string; service?:string
}
