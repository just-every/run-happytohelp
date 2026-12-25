import {linkNames} from '../../src/vendor/agent-base/modules/business-access/setting.mjs';
import {SigninRefusal as Refusal} from '../hosted-signin/grant.mjs';

const refuse=message=>new Refusal(`Nothing was changed: ${message}`);
const ownProviders=['resend','sendgrid','cloudflare','mailgun'];

/** What must be true before the owner's Business is kept out, read from the Worker that serves and its database. Whoever cannot get in
 * without the Business would be locked out, and mail that runs through Run Edit Run would stop. */
export async function checkBeforeAsking({db,bindings,known}){
 const held=name=>bindings.find(row=>row.name===name),text=name=>held(name)?.text?.trim()??'';
 if(!linkNames.some(held))throw refuse('this HappyToHelp is linked to no Business, so nothing a Business signs works here already.');
 if(!known?.rer_business_access)throw refuse('the version that runs now does not know this setting, or did not answer. Update HappyToHelp first, then run this again.');
 if(held('RER_MAILBOX_ID')&&(held('RER_MAILBOX_ID').type!=='plain_text'||text('RER_MAILBOX_ID')))
  throw refuse('your customers\' mail comes in and goes out through Run Edit Run, and that would stop. Connect your own mailbox or mail provider first.');
 const mode=text('MAIL_MODE'),provider=text('EMAIL_PROVIDER')||text('MAIL_PROVIDER');
 const mails=!['off','rer'].includes(mode)&&!['rer','none','off','disabled'].includes(text('MAIL_PROVIDER'))&&ownProviders.includes(provider)&&['EMAIL_FROM','MAIL_FROM'].some(held)&&['EMAIL_API_KEY','MAIL_API_KEY'].some(held);
 const owner=await db.prepare('SELECT email,EXISTS(SELECT 1 FROM credentials WHERE user_id=owner.id) has_password FROM h2h_first_owner owner LIMIT 1').first();
 if(!owner)throw refuse('nobody owns this HappyToHelp yet, so nobody could sign in to answer.');
 if(!owner.has_password&&!mails)throw refuse(`${owner.email} has no password here, and sign-in links come through Run Edit Run, which ends with this setting. Sign in now, set a password under Profile → Security, then run this again.`);
 return owner.email;
}

/** When the choice that stands now was made, or null. Another way of asking keeps that time, so nobody is signed out again. */
export async function standingSince(db){
 const table=await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='agent_door_business_asks'").first();
 return table?(await db.prepare('SELECT since FROM agent_door_business_asks WHERE id=1').first())?.since||null:null;
}
/** While the new version spread, one that still trusted the Business could let somebody in once more. The tool ends all that was given
 * out at its first request after this. */
export const endAgain=(db,since)=>db.prepare('UPDATE agent_door_business_asks SET since=0 WHERE id=1 AND since=?').bind(since).run();
