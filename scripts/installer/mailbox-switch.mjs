import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {main as ownerCommand} from '@runeditrun/rer/internal/modules/deploy-kit/owner-cli.mjs';
import {withMailInputs} from '@runeditrun/rer/internal/modules/deploy-kit/mail-inputs.mjs';
import {withStateLock,writeOwnerState} from '@runeditrun/rer/modules/deploy-kit/owner';
import {missing} from '@runeditrun/rer/errors';
import {conversationMail} from '../deployment/environment.mjs';

// Rer keeps every mail secret a Worker holds when it uploads, so a Worker that already sends through
// Run Edit Run's owner-only relay (or an earlier mailbox key) would keep that relay beside the new mailbox
// settings. These are the held bindings a conversation mailbox replaces, all in one Worker version.
const switched=['MAIL_PROVIDER','MAIL_RECIPIENTS','MAIL_FROM','MAIL_RELAY_URL','MAIL_API_KEY','RER_MAIL_INGRESS_KEY'];
const present=value=>typeof value==='string'&&value.trim()!=='';
const recordPath=(root,environment)=>join(root,'.rer','deploy',environment+'.json');
// One-way, per binding: the record says which supplied values this checkout already applied, never what they are.
const digestOf=(name,value)=>createHash('sha256').update(JSON.stringify(['happytohelp-mailbox-switch-v1',name,value])).digest('hex');

async function readRecord(path){
 try{return JSON.parse(await readFile(path,'utf8'));}
 catch(error){if(error.code==='ENOENT')return;throw missing('The deployment record could not be read. Nothing was built or uploaded.');}
}

/** The secret names this environment's Worker holds; [] without Cloudflare credentials or a Worker. */
export async function heldSecrets(context,path,env){
 if(!present(env.CLOUDFLARE_ACCOUNT_ID)||!present(env.CLOUDFLARE_API_TOKEN))return [];
 const {root,options,localOnlyKeys,signal}=context;
 return (await ownerCommand(['address','--declaration',path,'--environment',options.environment??'production'],env,{cwd:root,localOnlyKeys,signal})).liveSecrets;
}

/** Before the upload: what a conversation-mail deploy must switch afterwards. Returns the step to run once the
 * upload is live; for any other mail choice that step forgets an earlier switch, so a later return switches again. */
export async function prepareMailboxSwitch(context,{path,env,held}){
 const {root,options,store,localOnlyKeys,signal}=context,environment=options.environment??'production',record=recordPath(root,environment);
 const supplied=conversationMail(env)?switched.filter(name=>present(env[name])):[];
 const applied=(await readRecord(record))?.mailboxSwitch??{};
 // A held binding is switched only when its supplied value differs from what this checkout last applied.
 const stale=supplied.filter(name=>held.includes(name)&&applied[name]!==digestOf(name,env[name]));
 const digest=supplied.length?{...applied,...Object.fromEntries(supplied.map(name=>[name,digestOf(name,env[name])]))}:undefined;
 return async()=>{
  if(stale.length){
   // The upload bound the new mailbox settings while the Worker still sent through what it held; switch it whole.
   const declaration=withMailInputs(JSON.parse(await readFile(join(root,path),'utf8')),env),switchPath='.rer/mailbox-switch.json';
   await mkdir(join(root,'.rer'),{recursive:true,mode:0o700});
   await writeFile(join(root,switchPath),JSON.stringify(declaration,null,2)+'\n',{mode:0o600});
   try{await ownerCommand(['secret','--declaration',switchPath,'--environment',environment,...stale.flatMap(name=>['--set',name])],env,{cwd:root,localOnlyKeys,signal});}
   catch{throw missing(`The deploy is live, but switching ${stale.join(', ')} to the conversation mailbox stopped. Run the same deploy command again; no secret values are shown.`);}
   store.report(`deploy: switched mail bindings to the conversation mailbox (${stale.length}): ${stale.join(', ')}`,{names:stale});
  }
  try{
   await withStateLock(record,async()=>{
    const state=await readRecord(record);
    if(!state?.receipt||isDeepStrictEqual(state.mailboxSwitch,digest))return;
    const {mailboxSwitch,...rest}=state;
    await writeOwnerState(record,digest?{...rest,mailboxSwitch:digest}:rest);
   });
  }catch{throw missing('The deploy is live, but the deployment record could not save its mailbox switch.');}
 };
}
