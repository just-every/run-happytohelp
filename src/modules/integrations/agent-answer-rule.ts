/** How long a customer waits before the owner is mailed about a ticket an agent looks after, and the words that
 * say so. The settings pages read this file, so it imports nothing. Eight hours leave room for an agent that looks
 * in a few times a day and for the owner's own yes. */
export const agentAnswerHours=8
export const agentAnswerRule=`While an AI agent answers customers, this email comes only when a message has waited ${agentAnswerHours} hours without an answer.`
