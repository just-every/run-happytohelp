import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {deployBusiness} from '@runeditrun/rer/internal/cli/deploy-business.mjs';
import {deployMailSender} from '@runeditrun/rer/internal/cli/deploy-mail-sender.mjs';
import {main as ownerCommand} from '@runeditrun/rer/internal/modules/deploy-kit/owner-cli.mjs';
import {withStateLock,writeOwnerState} from '@runeditrun/rer/modules/deploy-kit/owner';
import {missing} from '@runeditrun/rer/errors';
import {mailInputNames} from '../deployment/environment.mjs';

// A deploy where nobody chose mail. With a Business connection the Worker takes Run Edit Run's owner-only relay
// (MAIL_RECIPIENTS=owner: sign-in and owner alerts to the Business owner's verified address, never a customer);
// otherwise mail is off and the owner signs in without it. Conversation mail stays off until a mailbox is provisioned.
// Mail the owner chose, on this run or held by the Worker from an earlier one, is never decided here.
const relayNames=['MAIL_PROVIDER','MAIL_FROM','MAIL_RELAY_URL','MAIL_API_KEY'];
const present=value=>typeof value==='string'&&value.trim()!=='';
const off={MAIL_PROVIDER:'none'};

/** Whether this run's inputs choose anything about mail; any choice keeps the explicit path exactly as it is. */
export const mailChosen=inputs=>['MAIL_MODE','MAIL_PROVIDER','MAIL_RECIPIENTS',...mailInputNames].some(name=>present(inputs[name]));

const recordPath=(root,options)=>join(root,'.rer','deploy',(options.environment??'production')+'.json');
async function readRecord(path){
 try{return JSON.parse(await readFile(path,'utf8'));}
 catch(error){if(error.code==='ENOENT')return;throw missing('The deployment record could not be read. Nothing was built or uploaded.');}
}

/** The mail inputs a deploy with no mail chosen adds, or undefined when the Worker holds mail someone chose (refused as before). */
export async function defaultMail(context,{path,declaration,inputs}){
 const {root,options,store,localOnlyKeys,signal}=context,environment=options.environment??'production';
 const record=await readRecord(recordPath(root,options));
 const mailBindings=new Set((declaration.secrets??[]).filter(item=>mailInputNames.includes(item.binding)||mailInputNames.includes(item.environment)).map(item=>item.binding));
 // Rer's own notice after the deploy says how the owner signs in without mail.
 const offNotice=reason=>{store.report(`Mail is off: ${reason}. To turn it on, deploy again from a computer connected to a Business (Run Edit Run's owner-only relay) or with EMAIL_PROVIDER and its settings.`);return off;};
 if(options.dryRun)return record?.mailDefault??offNotice('no mail was chosen; a real deploy from a computer connected to a Business takes Run Edit Run\'s owner-only relay instead');
 const liveSecrets=async()=>(await ownerCommand(['address','--declaration',path,'--environment',environment],inputs,{cwd:root,localOnlyKeys})).liveSecrets;
 const cloudflare=present(inputs.CLOUDFLARE_ACCOUNT_ID)&&present(inputs.CLOUDFLARE_API_TOKEN);
 const held=cloudflare?(await liveSecrets()).filter(name=>mailBindings.has(name)):[];
 // An earlier default gave this Worker the relay and it holds nothing else that sends: it keeps the settings and its key.
 if(record?.mailDefault&&(!cloudflare||held.length===1&&held[0]==='MAIL_API_KEY'))return record.mailDefault;
 // Mail someone chose, in this computer's record or held by the Worker (whatever the record says), is refused as before.
 if(held.length||!record?.mailDefault&&Object.keys(record?.mailSecretInputs??{}).length)return;
 // The relay's four settings as one declaration lists them, so rer's own acquisition asks the Business for a sender.
 const relay={...declaration,publicOriginSetting:'H2H_PUBLIC_ORIGIN',secrets:[...(declaration.secrets??[]).filter(item=>!relayNames.includes(item.binding)),...relayNames.map(binding=>({binding,environment:binding,optional:true}))]};
 const sender=await deployMailSender({root,declaration:relay,declarationPath:path,env:inputs,options,localOnlyKeys,businessConnection:deployBusiness(signal),
  name:context.adapter?.product??declaration.project.split('/').at(-1),ownerEmail:inputs.OWNER_EMAIL??'',
  credentialNames:async()=>[...mailBindings].filter(name=>!relayNames.includes(name)),
  report:line=>store.report(line),addSecret:value=>store.addSecrets?.([value])});
 if(sender?.values)return {...sender.values,MAIL_RECIPIENTS:'owner'};
 // rer answers nothing when the Worker's mail is not its to decide: leave it, never turn it off.
 if(!sender&&cloudflare)return;
 return offNotice(sender?.off?`no mail was chosen, and Run Edit Run's relay is not available (${sender.off.replace(/[.\s]+$/,'')})`:'no mail was chosen');
}

/** Remember the relay a default gave this Worker (public settings only; the key stays on the Worker), and forget it once mail is chosen. */
export async function rememberMailDefault(context,env,chosen){
 const path=recordPath(context.root,context.options);
 const next=!chosen&&env.MAIL_PROVIDER==='rer'?{MAIL_PROVIDER:'rer',MAIL_RECIPIENTS:'owner',MAIL_FROM:env.MAIL_FROM,MAIL_RELAY_URL:env.MAIL_RELAY_URL}:undefined;
 try{
  await withStateLock(path,async()=>{
   const state=await readRecord(path);
   if(!state?.receipt||isDeepStrictEqual(state.mailDefault,next))return;
   const {mailDefault,...rest}=state;
   await writeOwnerState(path,next?{...rest,mailDefault:next}:rest);
  });
 }catch{throw missing('The deploy is live, but the deployment record could not save its mail default.');}
}
