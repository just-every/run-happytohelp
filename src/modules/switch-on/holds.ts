/** Only needs identifies the owner. An action can accompany it, and either can come with a draft. */
export interface HoldFlags {hold_owner:number;hold_action:number;hold_draft:number}
export interface HoldCounts {hold_owner:number;hold_both:number;hold_action_only:number;hold_unspecified:number;hold_draft:number}

/** Use only the presence of each field here. The replay must not repeat any of the proposal. */
export function holdWords({owner,action,draft}:{owner:boolean;action:boolean;draft:boolean}){
 const reason=owner?action?'for owner input, with an action or reason also recorded':'for owner input'
  :action?'with an action or reason recorded':'with no reason recorded'
 return `Would have held the message ${reason}. ${draft?'Proposed reply included':'No reply drafted'}.`
}

export const holdMeasures=(counts:HoldCounts):[string,number][]=>[
 ['Holds needing owner input',counts.hold_owner],
 ['Of those, also with an action or reason',counts.hold_both],
 ['Holds with an action or reason but no recorded owner need',counts.hold_action_only],
 ['Holds with no reason recorded',counts.hold_unspecified],
 ['Holds with a proposed reply',counts.hold_draft],
]
