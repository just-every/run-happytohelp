/** How long a customer waits before the owner is mailed about a ticket an agent looks after, and the words that
 * say so. The settings pages read this file, so it imports nothing. One hour for a message no agent has opened. Eight
 * for one it has opened, which leaves room for its work and for the owner's own yes, but never lets a customer be forgotten. */
export const agentLookHours=1
export const agentAnswerHours=8
export const agentAnswerRule=`While an AI agent answers customers, this email comes when no agent has opened a message within ${agentLookHours} hour, or when it has waited ${agentAnswerHours} hours without an answer.`
/** What that email says first, so its reader knows whether to act. */
export const agentWaitWords={
 unopened:'No AI agent has opened this conversation since the customer last wrote.',
 unanswered:'An AI agent has opened this conversation, but the customer has no answer yet.',
}
