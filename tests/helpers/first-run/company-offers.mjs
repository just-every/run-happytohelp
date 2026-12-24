import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {resolveConfig} from 'vite'
import {build} from 'esbuild'

test('the production build rejects invalid company content before starting the Worker', async () => {
 const entry = new URL('../../../scripts/delivery/build-inputs.ts',import.meta.url)
 const built = await build({entryPoints:[entry.pathname],bundle:true,write:false,format:'esm',platform:'node',define:{'import.meta.url':JSON.stringify(entry.href)}})
 const {buildInputs} = await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'))
 const root = await mkdtemp(join(tmpdir(),'h2h-company-build-'))
 try {
  await mkdir(join(root,'src'))
  await writeFile(join(root,'src/first-run.json'),JSON.stringify({content:{currency:'GBP',offers:[{name:'Service',price:null}]}}))
  await assert.rejects(resolveConfig({root,configFile:false,plugins:[buildInputs(false)]},'build'),/offer price/i)
 } finally {await rm(root,{recursive:true,force:true})}
})
