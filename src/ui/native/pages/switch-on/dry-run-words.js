const day = 86400000;
const date = value => new Date(value).toLocaleDateString(undefined, {timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric'});

/** The period as an owner says it: its last day included. */
export function periodText({from, to}) {
    const last = Date.parse(to) - day;
    return last <= Date.parse(from) ? date(from) : `${date(from)} to ${date(last)}`;
}

export const reasons = {
    not_judged: 'Nobody has judged the two sides.',
    not_answered: 'Nobody answered this customer, and nobody has judged whether that was right.',
    unknown: 'HappyToHelp knows of no answer to this message.',
    no_words: 'It was answered, but nobody recorded the words.',
    own_answer: 'Only HappyToHelp answered this message.',
    repeated: 'This message came twice, or the customer wrote again before the answer.',
    already_here: 'This ticket is already in HappyToHelp, so its messages count from there.',
    outside_period: 'This message lies outside the period.',
};
export const judgements = {new: 'HappyToHelp would have been better here', old: 'Your old service was better here', same: 'As good as each other', unknown: 'Nobody can tell which is better'};
export const wouldLeave = {by_itself: 'Would have gone out by itself', after_first_yes: 'Would have gone out by itself, once you had said yes to a first reply', waits: 'Would have waited for your yes', handed_over: 'Would have handed this to a person', no_reply: 'Would have sent no reply', unseen: 'Would have shown this message to nobody'};
