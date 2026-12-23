import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.RIGO_CHROMIUM||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try {
 const p=await browser.newPage({viewport:{width:1280,height:840}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message.slice(0,160)))
 await p.goto(new URL('Wazapin.html',import.meta.url).href)
 await p.click('button')
 await p.waitForFunction(()=>document.querySelector('audio').currentTime>.3)
 await p.click('button')
 const data=await p.evaluate(()=>{
  const slider=document.querySelector('input'),a=document.querySelector('audio')
  slider.value='1550'
  slider.dispatchEvent(new Event('input'))
  function snapshot(t){
   window.renderAt(t)
   return document.querySelector('canvas').toDataURL()+Array.from(document.querySelectorAll('main *'),el=>el.style.cssText).join('|')
  }
  const first=snapshot(15.5),early=snapshot(3.8)
  return [a.paused,a.currentTime,a.duration,first!==early,first===snapshot(15.5)]
 })
 const follows=await p.evaluate(()=>{
  const reply=document.querySelector("#reply")
  const draw=()=>{window.renderAt(15.55);return document.querySelector("canvas").toDataURL()}
  const before=draw()
  reply.style.translate="0 -270px"
  const shifted=draw()
  reply.style.translate=""
  return before!==shifted && before===draw()
 })
 assert.ok(follows,"The paused actor must track a moved DOM reply")
 console.log(data,errors)
 assert.deepEqual(data,[true,15.5,20,true,true])
 assert.deepEqual(errors,[])
}finally{await browser.close()}
