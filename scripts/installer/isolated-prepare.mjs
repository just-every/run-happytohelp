import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ownerDeploy} from '@runeditrun/rer/deploy';
import {selectedMailDeclaration} from '../deployment/mail-declaration.mjs';

const owner={path:'/auth/bootstrap',returnTo:'/conversations',tokenKey:'H2H_SETUP_TOKEN'};
const lifecycle={
 hooks:{owner},
 async run(root,_input,store,_onApp,signal){
  await store.run('Building application','pnpm',['run','build:app'],{cwd:root,signal,step:'build'});
 },
};

export const isolatedPrepare={
 owner,
 async prepare(context){
  if(process.env.MAIL_PROVIDER!=='none')throw Error('Isolated HappyToHelp preparation requires MAIL_PROVIDER=none.');
  const {root}=context;
  const source=JSON.parse(await readFile(join(root,'deploy.json'),'utf8'));
  const declaration=selectedMailDeclaration(source,{MAIL_PROVIDER:'none'});
  const path='.rer/isolated-deploy.json';
  await mkdir(join(root,'.rer'),{recursive:true});
  await writeFile(join(root,path),`${JSON.stringify(declaration,null,2)}\n`);
  return ownerDeploy(path,lifecycle)({...context,adapter:lifecycle});
 },
};
