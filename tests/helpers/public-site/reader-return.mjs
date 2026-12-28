import assert from 'node:assert/strict'
import {viewports} from '../../journeys/kit/browser.mjs'

// Keep an old results page and a shared link open across a publication change.
// The isolated database's normal slug trigger creates the redirect.
export async function readerReturn({runtime,browser}){
 for(const [size,viewport] of Object.entries(viewports)){
  const project='courses-'+size,base=runtime.origin+'/help/'+project
  const keyword='C++ & C# (50%)'
  const courses=Array.from({length:17},(_,i)=>`('${project}-${i}','${project}','course-${i}','Course ${String(i).padStart(2,'0')}','Lesson ${i}.','${keyword}','published',1)`)
  await runtime.execute(`INSERT INTO projects(id,name,widget_key,allowed_origin,created_at) VALUES('${project}','Courses','${project}','https://courses.example.test',1);
   INSERT INTO knowledge_articles(id,project_id,slug,title,content,summary,status,updated_at) VALUES ${courses.join(',')}`)
  const context=await browser.newContext({viewport})
  try{
   const page=await context.newPage(),colleague=await context.newPage()
   const link=name=>page.getByRole('link',{name,exact:true})
   await page.goto(base)
   await page.getByRole('searchbox').fill(keyword)
   await page.getByRole('searchbox').press('Enter')
   await link('Next').click()
   await link('Previous').waitFor()
   const results=page.url()
   assert.equal(new URL(results).searchParams.get('page'),'2')
   assert.equal(await page.getByRole('searchbox').inputValue(),keyword)
   assert.deepEqual(await page.locator('h4 a').allTextContents(),['Course 15','Course 16'])
   await link('Course 16').click()
   await page.getByText('Lesson 16.',{exact:true}).waitFor()
   const shared=page.url()
   assert.equal(shared,base+'/course-16')
   await page.goBack()
   await link('Previous').waitFor()
   await colleague.goto(results)
   await runtime.execute(`UPDATE knowledge_articles SET slug='advanced',title='Updated course',content='Start with the new workbook.',updated_at=2 WHERE id='${project}-16'`)
   const current=async reader=>{
    await reader.getByText('Start with the new workbook.',{exact:true}).waitFor()
    assert.equal(await reader.locator('article h1').innerText(),'Updated course')
    assert.equal(reader.url(),base+'/advanced')
   }
   const retry=async reader=>{
    await context.setOffline(false)
    await reader.getByText(/back online/).waitFor()
    await reader.getByRole('button',{name:'Try again'}).click()
   }
   // A new click from yesterday's results still adds a visit, even across a retry.
   await context.setOffline(true)
   await colleague.getByText(/offline.*last loaded page/).waitFor()
   await colleague.getByRole('link',{name:'Course 16'}).click()
   assert.equal(colleague.url(),results)
   await retry(colleague)
   await current(colleague)
   await colleague.goBack()
   await colleague.getByRole('link',{name:'Updated course'}).waitFor()
   assert.equal(colleague.url(),results)
   await colleague.goto(shared)
   await current(colleague)
   await page.goForward()
   await current(page)

   // A failed traversal keeps the last answer readable. Retrying must not discard Forward.
   await context.setOffline(true)
   await page.goBack()
   await page.waitForURL(results)
   await page.getByText(/offline.*last loaded page/).waitFor()
   assert.equal(await page.locator('article p').innerText(),'Start with the new workbook.')
   await retry(page)
   await link('Updated course').waitFor()
   assert.equal(page.url(),results)
   await page.goForward()
   await current(page)

   await page.goBack()
   await link('Updated course').waitFor()
   await runtime.execute(`DELETE FROM knowledge_articles WHERE id='${project}-16'`)
   await page.goForward()
   await page.getByRole('heading',{name:'Article not found'}).waitFor()
   assert.equal(page.url(),base+'/advanced')
   assert.equal(await page.locator('article').count(),0)
   assert.equal((await colleague.goto(shared)).status(),404)
   await colleague.getByRole('heading',{name:'Article not found'}).waitFor()
   await page.goBack()
   await link('Course 15').click()
   await page.getByText('Lesson 15.',{exact:true}).waitFor()
   assert.equal(page.url(),base+'/course-15')
  }finally{await context.close()}
 }
}
