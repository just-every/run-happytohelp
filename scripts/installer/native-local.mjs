import {randomBytes} from 'node:crypto';
import {lstat,readdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {selectLocalState} from '@runeditrun/rer/local/state';
import {readSettings} from '@runeditrun/rer/adapter-settings';
import {writePrivateFile} from '@runeditrun/rer/private-files';

const generatedTokens=['INBOUND_EMAIL_TOKEN','H2H_OWNER_RECOVERY_KEY'];
// src/branding.json is the company's committed brand, and what a deploy builds from: setup writes the company name and
// colour there, so the hosted claim (which binds neither) names the workspace from them. rer setup commits the file it
// changed (on a company branch) so rer deploy includes it. Keys setup does not own stay; unchanged answers change no byte.
const brandingFile='src/branding.json';
const brandAnswers={WORKSPACE_NAME:['name',value=>value.trim().slice(0,200)],PRIMARY_COLOR:['primaryColor',value=>/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():undefined]};
async function readBranding(root){
 const text=await readFile(join(root,brandingFile),'utf8').catch(error=>{if(error.code==='ENOENT')return '{}';throw error;});
 let brand;try{brand=JSON.parse(text);}catch{throw Error(`${brandingFile} is not valid JSON. Fix or restore it, then run setup again.`);}
 if(!brand||typeof brand!=='object'||Array.isArray(brand))throw Error(`${brandingFile} must hold a JSON object.`);
 return brand;
}
export async function writeBranding(root,input){
 const brand=await readBranding(root),next={...brand};
 for(const [answer,[key,normal]] of Object.entries(brandAnswers)){
  const value=typeof input[answer]==='string'&&input[answer].trim()?normal(input[answer]):undefined;
  if(value!==undefined)next[key]=value;
 }
 if(Object.keys(next).some(key=>next[key]!==brand[key]))await writeFile(join(root,brandingFile),JSON.stringify(next,null,2)+'\n');
}
export async function localInputDefaults(root){
 const defaults={target:'local',MAIL_MODE:'own',EMAIL_PROVIDER:'later'};
 // A brand already in src/branding.json answers the name and colour, so the next setup offers what the company has.
 const brand=await readBranding(root);
 for(const [answer,[key]] of Object.entries(brandAnswers))if(typeof brand[key]==='string'&&brand[key].trim())defaults[answer]=brand[key];
 // Rer fills localDefault before reading entered secrets from the environment.
 // Preserve that explicit input, while saved settings and private answers keep precedence.
 if(process.env.OWNER_PASSWORD&&!(await readSettings(root,{file:'.dev.vars'})).values.OWNER_PASSWORD)
  defaults.OWNER_PASSWORD=process.env.OWNER_PASSWORD;
 return defaults;
}
// A key answered for a provider other than the chosen one is contradictory; refuse it before any file is written.
function refuseUnchosenAiKeys(context){
 const chosen=context.input.AI_PROVIDER||'later';
 for(const field of context.manifest?.fields??[])
  if(field.kind==='secret'&&field.when?.field==='AI_PROVIDER'&&field.when.equals!==chosen&&context.input[field.name])
   throw Error(`${field.name} was supplied but the AI service answer is ${chosen}. Remove the key or choose its provider.`);
}
// Base keeps an existing .dev.vars as it is, so a checkout set up before a token existed never gets one from the
// manifest. Append only the missing generated tokens; every other byte and secret stays as it was.
async function addMissingTokens(context,saved){
 const missing=saved.text===undefined?[]:generatedTokens.filter(name=>!Object.hasOwn(saved.values,name));
 if(!missing.length)return;
 const lines=missing.map(name=>{
  const field=context.manifest?.fields.find(item=>item.name===name);
  const value=randomBytes(32).toString(field?.generate??'hex');
  context.store?.addSecrets?.([value]);
  return `${name}=${value}\n`;
 });
 await writePrivateFile(saved.path,saved.text.replace(/\n*$/,'\n')+lines.join(''));
}

export async function prepareNativeLocal(context){
 await selectLocalState(context.root);
 const saved=await readSettings(context.root,{file:'.dev.vars'});
 const legacy=await readFile(join(context.root,'.seed/installer/private/local.json'),'utf8').catch(error=>{if(error.code==='ENOENT')return null;throw error;});
 if(legacy){const prior=JSON.parse(legacy);if(prior.origin&&prior.origin!==saved.values.APP_ORIGIN)throw Error('Legacy installer origin differs from private settings. Preserve both and recover the intended origin before setup.');}
 if(saved.values.EMAIL_PROVIDER&&saved.values.EMAIL_PROVIDER!=='development')throw Error('The saved mail provider is retained. Use an isolated local checkout for the local development command journey.');
 if(context.input.EMAIL_PROVIDER&&!['later','development'].includes(context.input.EMAIL_PROVIDER))throw Error('Local command setup suppresses email during development. Configure remote mail in the installed workspace.');
 context.input.EMAIL_PROVIDER='development';
 refuseUnchosenAiKeys(context);
 // Only the local installer creates a password. Both the browser installer and explicit CLI setup
 // pass through here before rer stores entered secrets in the checkout's private settings.
 context.input.OWNER_PASSWORD ||= saved.values.OWNER_PASSWORD || process.env.OWNER_PASSWORD || randomBytes(32).toString('hex');
 context.store.addSecrets([context.input.OWNER_PASSWORD]);
 await addMissingTokens(context,saved);
 await writeBranding(context.root,context.input);
}
export async function nativeOwner(context){
 // Restored owners are already authoritative in canonical local D1. Preserve
 // them before asking a public API that can be fenced by a pending data upgrade.
 // Demo claims its separate throwaway state instead of this checkout's owner.
 if(!context.demo&&(await localOwner(context.root)).length){await context.store.step('Existing owner and workspace preserved');return;}
 const request=(path,body)=>fetch(context.origin+path,{...(body?{method:'POST',headers:{Origin:context.origin,'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),signal:context.signal});
 const response=await request('/api/identity/setup');
 if(!response.ok)throw context.fail('setup');
 if(!(await response.json()).available){await context.store.step('Existing owner and workspace preserved');return;}
 // `rer demo` passes no setup answers: its throwaway copy claims the checkout's saved owner.
 const input=context.demo?{...context.vars,...context.input}:context.input;
 // Optional answers that were not given are left out, so the server derives them. Base fills an unanswered OWNER_NAME with its
 // declared default, which is empty here, so an empty answer means not given.
 const answers={name:input.WORKSPACE_NAME,ownerName:input.OWNER_NAME,email:input.OWNER_EMAIL,password:input.OWNER_PASSWORD,allowedOrigin:input.WIDGET_ORIGIN,primaryColor:input.PRIMARY_COLOR,welcomeMessage:input.WELCOME_MESSAGE,automaticMessages:input.AUTOMATIC_MESSAGES,setupToken:context.vars.H2H_SETUP_TOKEN};
 const supplied=Object.fromEntries(Object.entries(answers).filter(([,value])=>typeof value==='string'&&value!==''));
 const result=await request('/api/identity/bootstrap',{...supplied,useSetupAnswers:true});
 if(result.status!==201)throw context.fail('setup');
 const owner=await result.json();context.store.addSecrets(owner.token);
 await context.artworkBridge?.attach({origin:context.origin,token:owner.token,userId:owner.userId,projectId:owner.projectId});
 await context.store.step('Native owner account and workspace created');
}

// Base's localOwner hook: the owners already recorded in the canonical local D1, read before setup changes
// settings, builds or migrates. Native auth keeps owners as memberships, not in Base's operator table.
export async function localOwner(root){
 let directory=root;
 for(const part of ['.wrangler','state','v3','d1','miniflare-D1DatabaseObject']){
  directory=join(directory,part);let status;
  try{status=await lstat(directory);}catch(error){if(error.code==='ENOENT')return [];throw error;}
  if(status.isSymbolicLink()||!status.isDirectory())throw Error('Canonical local state is unsafe. Preserve it and recover its placement before setup.');
 }
 const owners=new Set();
 for(const file of await readdir(directory,{withFileTypes:true})){
  if(!file.isFile()||!file.name.endsWith('.sqlite'))continue;
  const db=new DatabaseSync(join(directory,file.name),{readOnly:true});
  try{
   const tables=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row=>row.name));
   if(!tables.has('users')||!tables.has('memberships'))continue;
   for(const {email} of db.prepare("SELECT DISTINCT users.email AS email FROM memberships JOIN users ON users.id=memberships.user_id WHERE memberships.role='owner'").all())if(typeof email==='string')owners.add(email);
  }finally{db.close();}
 }
 return [...owners];
}
