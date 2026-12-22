/** The Business tools whose commit writes a customer message: an answer, and the first message of a
 * conversation the agent starts. Readers of a sponsored message, its mail and its erasure name both. */
export const REPLY_TOOL='happytohelp.conversations.reply'
export const START_TOOL='happytohelp.conversations.start'
export const messageToolsSql=`('${REPLY_TOOL}','${START_TOOL}')`
