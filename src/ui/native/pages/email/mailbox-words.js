/** What stopped a mailbox and what helps, for each code a sync leaves. The buttons named here stand below the words. */
const problems = {
 provider_authorization_rejected: 'The mailbox no longer lets HappyToHelp in. Its password changed, or somebody took the permission back. Press Reconnect: mail that arrived in the meantime then comes in.',
 sign_in_refused: 'The mail server refused the sign-in at the last try. HappyToHelp tries once more. If the password has changed, press Reconnect.',
 cursor_expired: 'The mailbox no longer remembers how far HappyToHelp had read. Press Backfill history: mail that is already here does not come in twice.',
 sync_failed: 'The mail provider did not hand over new mail at the last try. HappyToHelp tries again by itself, and the mail stays safe in the mailbox.',
};
export const mailboxProblem = code => problems[code] || code;

/** The owner is back from Google or Microsoft: what the connection now does. */
export function connectedWords({address,mode}) {
 if(mode==='history')return `${address} is connected. Nothing is read yet: choose the folders to bring in below.`;
 if(mode==='follow')return `${address} is connected. HappyToHelp now reads it and shows who still waits. You keep answering in the mailbox.`;
 return `${address} is connected. Mail in its Inbox now comes in as tickets by itself, and answers to it leave from this address.`;
}
