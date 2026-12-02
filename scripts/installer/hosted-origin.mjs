import {selectedMailDeclaration,publicMailNames} from '../deployment/mail-declaration.mjs';
import {firstRunVariables} from '../deployment/environment.mjs';
import {readSettings} from '@runeditrun/rer/adapter-settings';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {invalid} from '@runeditrun/rer/errors';

/** A custom public address changes application links, never resource identity. */
export async function hostedDeclaration(root,declaration,value,env){
 const hasOrigin=value!==undefined&&value!=='';
 const mail=Object.fromEntries(publicMailNames.filter(name=>typeof env[name]==='string').map(name=>[name,env[name]]));
 const saved=(await readSettings(root,{file:'.dev.vars'})).values;
 // A checkout can also deploy a different installation owner. Only carry the saved profile for its own owner.
 const owner=(env.H2H_SETUP_OWNER_EMAIL||env.OWNER_EMAIL||'').trim().toLowerCase();
 const sameOwner=owner!==''&&owner===saved.OWNER_EMAIL?.trim().toLowerCase();
 const profile={};
 for(const name of firstRunVariables){
  const value=env[name]??(sameOwner?saved[name]:undefined);
  // Local widget origins belong to the checkout. A hosted claim defaults to its own origin.
  if(name==='WIDGET_ORIGIN'&&!env[name]&&value===saved.APP_ORIGIN)continue;
  if(typeof value==='string'&&value.trim())profile[name]=value;
 }
 if(!hasOrigin&&env.MAIL_PROVIDER!=='rer'&&!Object.keys(mail).length&&!Object.keys(profile).length)return null;
 const custom=selectedMailDeclaration(declaration,env);
 // Public inputs belong in vars; credentials keep the declaration's secret path.
 custom.vars={...custom.vars,...mail,...profile};
 if(hasOrigin){
  let url;
  try{url=new URL(value);}catch{}
  if(!url||url.protocol!=='https:'||url.username||url.password||url.port||url.origin!==value)
   throw invalid('H2H_PUBLIC_ORIGIN must be an exact HTTPS origin, without credentials, path, query or fragment.');
  custom.vars={...custom.vars,[custom.originVar||'APP_ORIGIN']:url.origin};
  delete custom.originVar;
 }
 const path='.rer/hosted-deploy.json';
 await mkdir(join(root,'.rer'),{recursive:true,mode:0o700});
 await writeFile(join(root,path),JSON.stringify(custom,null,2)+'\n',{mode:0o600});
 return path;
}
