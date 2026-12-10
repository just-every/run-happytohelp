/** Why something failed, for a log line: the error's name, its code when it carries one, and its
 * message with any address in it replaced, so a failed follow-up can be diagnosed without
 * customer data in the log. */
export function errorReason(error:unknown){
 if(!(error instanceof Error))return 'non-error thrown'
 const code=(error as {code?:unknown}).code
 const text=`${error.name}${typeof code==='string'&&/^[A-Za-z0-9_.-]{1,64}$/.test(code)?` [${code}]`:''}: ${error.message}`
 return text.replace(/[^\s@<>"']+@[^\s@<>"']+/g,'<address>').slice(0,300)
}
