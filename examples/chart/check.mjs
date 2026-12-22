import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.RIGO_CHROMIUM||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:960,height:680}})
 const errors=[]
 page.on('pageerror',error=>errors.push(String(error)))
 await page.goto(new URL('Rigo-Chart.html',import.meta.url).href)
 assert.equal(await page.locator('.bar').count(),9)
 await page.click('button')
 await page.waitForFunction(()=>document.querySelector('audio').currentTime>.3)
 await page.click('button')
 for(const width of [960,390,1440]){
  await page.setViewportSize({width,height:960})
  await page.waitForFunction(w=>Math.abs(document.querySelector('main').getBoundingClientRect().width-w)<1,width)
  const result=await page.evaluate(()=>{
   const slider=document.querySelector('input'),audio=document.querySelector('audio')
   slider.value='1005';slider.dispatchEvent(new Event('input'))
   const snapshot=()=>Array.from(document.querySelectorAll('canvas'),c=>c.toDataURL()).join(',')
   const a=snapshot()
   window.renderAt(3);window.renderAt(10.05)
   return {time:audio.currentTime,paused:audio.paused,duration:audio.duration,equal:a===snapshot(),caption:document.querySelector('aside').textContent}
  })
  console.log(width,result)
  assert.deepEqual(result,{time:10.05,paused:true,duration:15,equal:true,caption:'Jumat tembus delapan puluh!'})
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
