#!/usr/bin/env node
import {spawn} from 'node:child_process';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';
import {readDeployEnvFile} from '@runeditrun/rer/internal/modules/deploy-kit/env-file.mjs';
import {BUSINESS_ACCESS,BUSINESS_ASK,accessSecret,businessAccessValues} from '../src/vendor/agent-base/modules/business-access/setting.mjs';
import {SigninRefusal as Refusal} from './hosted-signin/grant.mjs';
import {deployedEnvironment,openDeployment} from './hosted-signin/deployment.mjs';
import {checkBeforeAsking,endAgain,standingSince} from './business-access/checks.mjs';

// What the owner lets their Business do in this HappyToHelp, with the Cloudflare credentials that deployed it and the rer this
// checkout pins. The choice is a secret of the Worker, which every later deploy keeps. Nothing the Business sends can change it.
const usage='usage: pnpm run business-access ask|ask-with-words|enter [--environment <env>] [--env-file <file>]';
const root=fileURLToPath(new URL('..',import.meta.url));
const say=line=>process.stdout.write(`${line}\n`),fail=(message,code=1)=>{process.stderr.write(`${message}\n`);process.exit(code);};

let access,options;
try{
 const {values,positionals}=parseArgs({args:process.argv.slice(2),strict:true,allowPositionals:true,options:{environment:{type:'string'},'env-file':{type:'string'}}});
 if(positionals.length!==1||!businessAccessValues.includes(positionals[0]))fail(usage,2);
 [access]=positionals;options=values;
}catch{fail(usage,2);}

const answers=async origin=>{
 try{const response=await fetch(new URL('/.well-known/oauth-protected-resource',origin),{redirect:'error',signal:AbortSignal.timeout(15_000)});return response.ok?await response.json():null;}catch{return null;}
};
const rer=(args,env)=>new Promise((done,failed)=>{
 const child=spawn(process.execPath,[fileURLToPath(import.meta.resolve('@runeditrun/rer/internal/bin/rer.mjs')),'deploy',...args],{cwd:root,env,stdio:'inherit'});
 child.once('error',failed);child.once('close',done);
});

try{
 const env={...process.env};
 if(options['env-file'])Object.assign(env,await readDeployEnvFile(root,resolve(options['env-file'])).catch(error=>{throw new Refusal(`The --env-file could not be used: ${error.code==='ENOENT'?'no such file':error.message}.`);}));
 const environment=options.environment??await deployedEnvironment(root),{db,origin,bindings}=await openDeployment({root,environment,env});
 const chosen=bindings.some(row=>row.name===BUSINESS_ACCESS),entering=access==='enter';
 if(bindings.some(row=>row.name===BUSINESS_ASK))throw new Refusal(`Nothing was changed: this choice was made with rer itself. Change it the same way, with rer deploy --business ${access} --environment ${environment}.`);
 if(entering&&!chosen){say('Your Business may already enter HappyToHelp. Nothing was changed.');process.exit();}
 const owner=chosen?null:await checkBeforeAsking({db,bindings,known:await answers(origin)});
 const since=chosen&&await standingSince(db)||Date.now();
 const flags=['--environment',environment,...(options['env-file']?['--env-file',resolve(options['env-file'])]:[])];
 const code=await rer([entering?'--unset-secret':'--set-secret',BUSINESS_ACCESS,...flags],{...process.env,...(entering?{}:{[BUSINESS_ACCESS]:accessSecret(access,since)})});
 if(code!==0)fail('rer did not finish, so the choice may or may not stand. Read what it said above, then run this command again.',code??1);
 let now;
 for(const end=Date.now()+90_000;Date.now()<end;await pause(2000))if((now=(await answers(origin))?.rer_business_access)===access)break;
 if(now!==access)fail(`The choice is on the Worker, but HappyToHelp does not say so yet: it answers ${now??'nothing'}. Open ${origin}/agents and look, or run this command again.`);
 if(entering)say('Your Business may enter HappyToHelp again, as before. Its next signed rules apply as soon as it sends them, also to your own agent.');
 else{
  if(!chosen){await endAgain(db,since);await answers(origin);}
  say(`Your Business may now ask in HappyToHelp, and not enter. ${access==='ask'?'No words of a request leave it.':'The words of a waiting request, which can quote a customer, go to your Business through your own computer.'}`);
  if(!chosen)say(`Everybody was signed out, and every agent key, pass, connected app, paired computer, open request, lasting yes and rule from before has ended. Replies that were scheduled are taken back.
Next: sign in at ${origin}/login${owner?` as ${owner}`:''}, set your rules and make your own agent's key at ${origin}/agents, and look through what stays as it was: your team, your password and passkeys, API tokens, webhooks, connections, workflows and AI instructions. The page Agents links to them.
If your website signs your customers in to the chat, give it the new secret now, from ${origin} under Settings, Chat widget. The old one has stopped.`);
  say('This is about what your Business signs. While it can still use your Cloudflare account, Run Edit Run can read what HappyToHelp stores there, and undo this choice.');
  say('Later deploys of this version or a newer one keep this. A version older than 0.4.133 does not know it and lets your Business in again. To end it: pnpm run business-access enter');
 }
}catch(error){
 if(error instanceof Refusal)fail(error.message);
 // Provider and transport failures print their code only: a message could quote a credential.
 fail(`Stopped: ${/^[a-z0-9-]{1,80}$/.test(error?.message)?error.message:'unexpected error'}. Run the command again to see how it stands.`);
}
