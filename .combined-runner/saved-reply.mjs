import assert from 'node:assert/strict'
import {strangerFixture} from './helpers/stranger11-browser.mjs'
import {evidence,viewports} from './journeys/kit/browser.mjs'

const fixture=await strangerFixture(),{page,origin,projectId,base,request}=fixture
const screenshot=await evidence('saved-reply-pointer')
let passed=false
try {
 const ticket=await fixture.ticket('Maya')
 const savedText='I can help replace your damaged delivery.'
 const draftText='Checking the delivery details first.'
 await request(`${base}/macros`,{title:'Delivery follow-up',content:savedText,actions:{priority:'high'},scope:{visibility:'shared',roles:[],groups:[],brands:[]}})
 const path=`${origin}/projects/${projectId}/conversations/${ticket.id}`
 await page.goto(path)
 const hidePanel=page.getByRole('button',{name:'Hide conversation panel',exact:true})
 if(await hidePanel.isVisible())await hidePanel.click()
 const composer=page.getByRole('textbox',{name:'Reply to conversation'})
 const actions=page.getByRole('button',{name:'Actions',exact:true})
 const savedReplies=page.getByRole('menuitem',{name:'Saved replies',exact:true})
 const macro=page.getByRole('link',{name:'Delivery follow-up',exact:true})
 const preview=page.getByRole('region',{name:'Saved reply preview',exact:true})
 const cancel=preview.getByRole('button',{name:'Cancel',exact:true})
 const apply=preview.getByRole('button',{name:'Use saved reply',exact:true})
 await composer.fill(draftText)
 await actions.click()
 await savedReplies.click()
 for (const viewport of [viewports.desktop,viewports.mobile]) {
  await page.setViewportSize(viewport)
  await macro.click()
  await preview.waitFor()
  await cancel.scrollIntoViewIfNeeded()
  await page.screenshot({path:screenshot(`${viewport.width}-cancel-ready.png`),fullPage:true})
  await cancel.click()
  await preview.waitFor({state:'hidden'})
  assert.equal(await composer.inputValue(),draftText)
  assert.ok(await macro.isVisible())
  await page.screenshot({path:screenshot(`${viewport.width}-cancelled.png`),fullPage:true})
  console.log(`PASS ${viewport.width}: pointer Cancel closes the preview and preserves the draft`)
 }
 await page.setViewportSize(viewports.desktop)
 await macro.click()
 await apply.click()
 await preview.waitFor({state:'hidden'})
 await page.waitForFunction(text=>document.querySelector('[aria-label="Reply to conversation"]')?.value?.includes(text),savedText)
 assert.ok(await page.getByRole('button',{name:'Send',exact:true}).isEnabled())
 await page.screenshot({path:screenshot('1440-applied.png'),fullPage:true})
 console.log('PASS 1440: pointer Use saved reply populates an unsent draft and leaves Send available')
 passed=true
} finally {
 await fixture.close(passed)
}
