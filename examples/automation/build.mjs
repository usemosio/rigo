import {buildSync} from 'esbuild'
import fs from 'node:fs'
import {chromium} from 'playwright'
const code=buildSync({entryPoints:['demo.ts'],bundle:true,minify:true,conditions:['source'],write:false}).outputFiles[0].text
const b64=p=>fs.readFileSync(p).toString('base64')
const html=fs.readFileSync('page.html','utf8').replace('FONTDATA',b64('DMSans_700Bold.ttf')).replace('AUDIODATA',b64('mix.wav'))+'<script>'+code.replaceAll('</script','<\\/script')+'</script></html>'
fs.writeFileSync('Wazapin.html',html)
if(process.argv.includes('--html-only'))process.exit()
const browser=await chromium.launch({executablePath:process.env.RIGO_CHROMIUM||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 page.on('pageerror',e=>console.error(e.message.slice(0,250)))
 await page.goto(new URL('Wazapin.html?host',import.meta.url).href)
 await page.evaluate(()=>document.fonts.ready.then(()=>true))
 fs.mkdirSync('frames',{recursive:true})
 const frames=process.argv.includes('test')?[2,34,74,149,227,240,276,389,460]:Array.from({length:480},(_,i)=>i)
 for(const i of frames){
  await page.evaluate(i=>window.renderAt(i/24),i)
  await page.screenshot({path:'frames/'+String(i).padStart(3,'0')+'.jpg',quality:96})
 }
}finally{await browser.close()}
