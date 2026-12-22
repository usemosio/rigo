import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.RIGO_CHROMIUM||undefined,args:['--no-sandbox']})
try{
 const page=await browser.newPage()
 page.setDefaultTimeout(120000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(new URL('Rigo-Orbit.html',import.meta.url).href)
 await page.click('button')
 await page.waitForFunction(()=>document.querySelector('audio').currentTime>.35)
 await page.click('button')
 await page.selectOption('#size',{index:3})
 await page.selectOption('#angle',{index:2})
 const status=await page.evaluate(()=>{
  const a=document.querySelector('audio'),s=document.querySelector('input')
  s.value='1230';s.dispatchEvent(new Event('input'))
  const c=document.querySelector('canvas'),v=c.toDataURL()
  window.renderAt(2);window.renderAt(12.3)
  return [a.duration,a.currentTime,a.paused,v===c.toDataURL()]
 })
 console.log(status)
 assert.deepEqual(status,[15,12.3,true,true])
 fs.mkdirSync('matrix',{recursive:true})
 await page.evaluate(()=>{
  window.grid=document.createElement('canvas')
  grid.width=1440;grid.height=1032
 })
 for(let i=0;i<60;i++){
  const frames=await page.evaluate(i=>{
   const input=document.querySelector('canvas'),out=grid.getContext('2d')
   const panels=Array.from({length:6},()=>{const p=document.createElement('canvas');p.width=1440;p.height=1032;return p})
   for(let j=0;j<3;j++)for(let k=0;k<4;k++){
    document.querySelector('#size').selectedIndex=j+1
    document.querySelector('#angle').selectedIndex=k+1
    window.renderAt(11.5+i/24)
    panels.forEach((panel,n)=>{
     panel.getContext('2d').drawImage(input,n%3*480+111,70+Math.floor(n/3)*380+32,356,338,k*344+64,j*312+96,344,312)
    })
   }
   return panels.map((p,n)=>{
    out.fillStyle='#1d1c30';out.fillRect(0,0,1440,1032)
    out.drawImage(p,0,0)
    for(let k=1;k<4;k++)out.fillRect(62+k*344,96,4,936)
    for(let r=1;r<3;r++)out.fillRect(64,94+r*312,1376,4)
    out.fillStyle='white';out.font='bold 28px Arial';out.textAlign='left'
    out.fillText('RIGO    /    '+['Arka','Nina','Bimo','Juno','Rani','Dito'][n],30,39)
    out.textAlign='right';out.font='bold 19px Arial';out.fillText('LEBAR PAKET    /    CM',1414,36)
    out.textAlign='center';out.fillStyle='#dbef85';out.font='bold 22px Arial'
    ;['DEPAN','¾','SAMPING','BELAKANG'].forEach((v,k)=>out.fillText(v,236+k*344,81))
    ;[23,35,49].forEach((v,j)=>out.fillText(String(v),32,260+j*312))
    return grid.toDataURL('image/jpeg',.95).split(',')[1]
   })
  },i)
  frames.forEach((v,n)=>fs.writeFileSync('matrix/'+String(n*60+i).padStart(3,'0')+'.jpg',Buffer.from(v,'base64')))
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
