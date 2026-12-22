import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.RIGO_CHROMIUM||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
 const page=await b.newPage();page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(new URL('Rigo-Six.html',import.meta.url).href)
 for(const mode of ['normal','blind']){
  if(mode==='blind'){
   await page.click('a')
   await page.waitForURL('**?blind')
   await page.waitForFunction(()=>typeof window.renderAt==='function')
  }
  await page.click('button')
  await page.waitForFunction(()=>document.querySelector('audio').currentTime>.35)
  await page.click('button')
  const r=await page.evaluate(()=>{
   const a=document.querySelector('audio'),s=document.querySelector('input')
   s.value='871';s.dispatchEvent(new Event('input'))
   const c=document.querySelector('canvas'),v=c.toDataURL()
   window.renderAt(.5);window.renderAt(8.71)
   return [a.duration,a.currentTime,a.paused,v===c.toDataURL()]
  })
  console.log(mode,r)
  assert.deepEqual(r,[15,8.71,true,true])
  await page.locator('canvas').screenshot({path:'/tmp/six-'+mode+'.png'})
 }
 assert.deepEqual(errors,[])
}finally{await b.close()}
