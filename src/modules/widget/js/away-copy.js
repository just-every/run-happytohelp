import {backAt, humanResponseTime} from '../availability-text.js';
import {defaultText} from './context/defaults.js';

// Human response time is free text. A clock inside a sentence about the
// workshop (e.g. "The studio closes at 7 PM") doesn't make it a reply time.
const clock = /\d+:\d|\d+\s*(?:[ap]\.?m|h|hrs?|mins?)\b|\b(?:around|at|by|between|a las)\s+\d/i;
const dayOrTime = /\b(?:today|tomorrow|morning|noon|lunch(?:time)?|afternoon|evening|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)day|mañana)\b/i;
const duration = /\b(?:\S+\s+)?(?:(?:business|working)\s+)?(?:minutes?|hours?|days?|weeks?|minutos?|horas?|días?)\b/i;
const timingLead = /^(?:(?:usually|typically|normally|approx(?:imately)?|about|around|after|before|by|in|within|under|up to|next|early|late|a|normalmente|sobre|las|en|unas?|dentro de)\.?\s+)*[~≈<>]?$/i;
const namesReply = /\b(?:repl(?:y|ies)|respond\w*|responses?|answers?|respuestas?|contestamos|contestar\w*)\b/i;
const sentenceOrStatus = /\b(?:i|we|you|will|back|away|(?:re)?open(?:s|ing)?|closed|available|offline|volvemos|abrimos|cerrado)\b/i;

function isTimingFragment(value) {
    if (sentenceOrStatus.test(value) || namesReply.test(value)) return false;
    return [clock, dayOrTime, duration].some(pattern => {
        const start = value.search(pattern);
        // Only timing qualifiers may precede the time, as in "Usually within two hours".
        return start >= 0 && timingLead.test(value.slice(0, start));
    });
}

export function awayTiming(text, opensAt) {
    const {away} = text;
    const back = backAt(opensAt);
    if (back) {
        return {
            header: away.header_back.replace('{when}', back),
            notice: away.back.replace('{when}', back),
        };
    }

    const estimate = humanResponseTime(text).trim();
    const question = away.reply_estimate?.trim() || defaultText.away.reply_estimate;
    const needsLabel = isTimingFragment(estimate);
    const forHeading = heading => needsLabel && !namesReply.test(heading) && !heading?.includes(question)
        ? `${question} ${estimate}` : estimate;
    return {
        header: [away.header, forHeading(away.header)].filter(Boolean).join(' · '),
        notice: forHeading(away.title),
    };
}
