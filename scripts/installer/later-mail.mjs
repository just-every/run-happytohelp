import {refuse} from '@runeditrun/rer/errors';

const modes={rer:'rer',resend:'own',sendgrid:'own',cloudflare:'own',mailgun:'own'};
const option='--set-secret';
let told=false;

/** Set-up with email off binds MAIL_MODE=off, and the Worker obeys that before any MAIL_PROVIDER. The settings a Business
 * hands out for a sender later (`mail.sender`) name the provider and not the mode, so `rer deploy --set-secret` with them
 * used to finish and send nothing. A change that names a provider now gets the mode that goes with it: rer refuses a list
 * that leaves MAIL_MODE out before it touches the Worker, and prints the one command that sets both. A settings file that
 * still says off is refused with the line to change. Every other deploy, an update included, leaves the mode as it is. */
export function nameMailMode(argv=process.argv,env=process.env,say=line=>process.stderr.write(line+'\n')){
 const named=argv.flatMap((item,index)=>item===option?[argv[index+1]??'']:item.startsWith(`${option}=`)?[item.slice(option.length+1)]:[]).flatMap(value=>value.split(','));
 const provider=env.MAIL_PROVIDER?.trim(),mode=modes[provider],held=env.MAIL_MODE?.trim();
 if(!mode)return;
 if(named.some(entry=>entry.split('=',1)[0]==='MAIL_PROVIDER')){
  if(!held)env.MAIL_MODE=mode;
  // MAIL_MODE=off typed into the command itself is somebody's choice.
  else if(held==='off'&&!named.includes('MAIL_MODE=off'))throw refuse(`Nothing was changed: your settings hold MAIL_MODE=off, which keeps email off whatever MAIL_PROVIDER=${provider} says. To send email, change that one line to MAIL_MODE=${mode}, add MAIL_MODE to the --set-secret names and run this again. To keep email off, leave MAIL_PROVIDER out of the names.`);
 }else if(held==='off'&&!named.length&&argv.includes('deploy')&&!told){
  told=true;
  say(`Email stays off: your settings hold MAIL_MODE=off beside MAIL_PROVIDER=${provider}. To send email, change that line to MAIL_MODE=${mode}.`);
 }
}
