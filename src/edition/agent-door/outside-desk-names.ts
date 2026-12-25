const deskTool=(verb:string)=>'happytohelp.outside_desk.'+verb
export const LIST=deskTool('list'),READ=deskTool('read'),EARLIER=deskTool('earlier'),DRAFT=deskTool('draft'),LEARN=deskTool('learn'),REPORT=deskTool('report')
/** The public answer to a customer in another desk. Its own kind: a yes to replies here does not cover it, nor the other way round. */
export const ANSWER_TOOL=deskTool('answer')
export const OUTSIDE_ANSWER=ANSWER_TOOL+'.customer'
export const WITHDRAW=deskTool('withdraw')
