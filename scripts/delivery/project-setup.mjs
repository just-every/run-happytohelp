import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {packagingConfig} from './base/package.mjs';
import {loadSetupManifest} from './base/setup-manifest.mjs';

// The installer translates a local password and a provider-specific token. An
// imported project instead claims its assigned owner and binds Worker names.
function projectSetup(native) {
 const form=structuredClone(native);
 const field=name=>form.fields.find(item=>item.name===name);
 // The service supplies the verified account address on save. Match its optional
 // private deployment binding so the owner is never asked for a public value.
 field('OWNER_EMAIL').required=false;
 // Platform requires the account name. The installer's optional-name hint only applies locally.
 const name=field('OWNER_NAME');
 name.label='Public display name';
 name.required=true;
 delete name.default;
 delete name.help;
 Object.assign(field('EMAIL_FROM'),{kind:'secret',input:'entered',ownerVisible:true});
 field('EMAIL_API_KEY').presentations.push(...field('CLOUDFLARE_EMAIL_API_KEY').presentations);
 field('EMAIL_PROVIDER').options=field('EMAIL_PROVIDER').options.filter(option=>option.value!=='development');
 form.fields=form.fields.filter(item=>!['OWNER_PASSWORD','CLOUDFLARE_EMAIL_API_KEY','RER_MAIL_INGRESS_KEY'].includes(item.name));
 form.steps=form.steps.filter(step=>step.id!=='native-owner-password');
 return form;
}

export async function projectFiles(root=process.cwd(),write=false) {
 const read=file=>readFile(resolve(root,file),'utf8');
 const config=JSON.parse(await read('scripts/delivery/base/packaging.json'));
 const {project,setup}=packagingConfig(config);
 if (setup?.manifestFile!=='project-setup.json')throw Error('Select the generated project setup separately from the native installer');
 const native=await loadSetupManifest(root,{manifestFile:'rer-setup.json'});
 const path=setup.manifestFile;
 const emit=async(file,value)=>{
  const bytes=JSON.stringify(value,null,2)+'\n';
  if(write)await writeFile(resolve(root,file),bytes);
  else if(await read(file)!==bytes)throw Error(`Stale ${file}. Run node scripts/delivery/project-setup.mjs --write`);
 };
 await emit(path,projectSetup(native.manifest));
 const {sha256}=await loadSetupManifest(root,setup);
 await emit('rer-project.json',{...project,setup:{path,sha256}});
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
 await projectFiles(process.cwd(),process.argv.includes('--write'));
