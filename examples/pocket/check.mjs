import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.RIGO_CHROMIUM||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:960,height:610}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(new URL('Pocket.html',import.meta.url).href)
 await p.evaluate(()=>document.fonts.ready.then(()=>true))
 const result=await p.evaluate(()=>{
  const box=document.querySelector('#hi')
  function snapshot(t){window.draw(t);return document.querySelector('canvas').toDataURL()}
  const a=snapshot(1)
  const clean=window.inspect(1)
  box.style.left='180px'
  const dirty=window.inspect(1)
  box.style.left=''
  const b=snapshot(4.7)
  return {clean,hit:dirty.some(h=>h.id==='hi'&&h.pixels>0),different:a!==b,repeat:a===snapshot(1)}
 })
 console.log(result)
 assert.deepEqual(result,{clean:[],hit:true,different:true,repeat:true})
 await p.click('button')
 await p.waitForFunction(()=>document.querySelector('audio').currentTime>.35)
 await p.click('button')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
