import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {resolveConfig} from 'vite'
import {build} from 'esbuild'

const bundle = await build({entryPoints:['src/edition/first-run/content.ts'],bundle:true,write:false,format:'esm',platform:'browser'})
const {offerArticles} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const guide = (price, currency = 'GBP', locale = 'en-GB') => offerArticles({offers:[{name:'Metered service',price}],currency,locale})[0].body

test('guide prices retain the supplied amount including free offers and small unit rates', () => {
 assert.match(guide(0), /Price: £0\.00\./)
 assert.match(guide(9.875, 'KWD', 'en-US'), /9\.875/)
 assert.match(guide(250, 'JPY', 'en-US'), /¥250\./)
 assert.match(guide(1e-21), /Price: £0\.000000000000000000001\./)
})

test('a price lost during setup serialization cannot be published as a free offer', () => {
 // JSON.parse accepts out-of-range exponents. Writing the setup declaration converts infinity to null.
 const {price} = JSON.parse(JSON.stringify(JSON.parse('{"price":1e400}')))
 assert.throws(() => guide(price), /price/i)
})

test('a combined guide must fit the same body limit as an owner-edited article', () => {
 const offers = ['Weaving','Repairs','Lessons'].map(name => ({name,description:'a'.repeat(34000)}))
 assert.throws(() => offerArticles({offers}), /content|100000/i)
})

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
