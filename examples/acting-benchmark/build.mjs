import {buildSync} from 'esbuild'
import fs from 'node:fs'
import {chromium} from 'playwright'
const code=buildSync({entryPoints:['demo.ts'],bundle:true,minify:true,conditions:['source'],write:false}).outputFiles[0].text
const html=`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Rigo · Acting Test</title><style>body{background:#191824;color:white;font:16px system-ui;margin:auto;width:min(100%,1200px)}canvas{width:100%;display:block}footer{display:flex;align-items:center;gap:20px;padding:20px}input{flex:1;accent-color:#ffbf56}button{background:#ffbf56;color:#191824;padding:9px 22px;border:none;border-radius:9px;font:inherit;cursor:pointer}</style><canvas></canvas><footer><button>Jeda</button><input type=range min=0 max=1499 value=0><output>0 s</output></footer><script>${code.replaceAll('</script','<\\/script')}</script><script>
const slider=document.querySelector('input'),btn=document.querySelector('button'),out=document.querySelector('output')
let time=0,base=performance.now(),playing=!location.search.includes('host')
function seek(t){time=t;renderAt(time);slider.value=Math.round(t*100);out.textContent=time.toFixed(2)+' s'}
function tick(now){if(playing)seek(((now-base)/1000)%15);requestAnimationFrame(tick)}
btn.onclick=()=>{playing=!playing;base=performance.now()-time*1000;btn.textContent=playing?'Jeda':'Putar'}
slider.oninput=()=>{playing=false;btn.textContent='Putar';seek(+slider.value/100)}
if(playing)requestAnimationFrame(tick);else document.querySelector('footer').style.display='none'
</script>`
fs.writeFileSync('Rigo-Acting-15s.html',html)
const b=await chromium.launch({executablePath:process.env.RIGO_CHROMIUM||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
const page=await b.newPage();page.setDefaultNavigationTimeout(120000)
page.on('pageerror',console.error)
await page.goto(new URL('Rigo-Acting-15s.html?host',import.meta.url).href)
fs.mkdirSync('frames',{recursive:true})
let test=process.argv.includes('test')
for(let i of test?[18,92,147,208,249,307,351,375,410]:Array.from({length:450},(_,i)=>i)){
 const s=await page.evaluate(([i])=>{window.renderAt(i/30);return document.querySelector('canvas').toDataURL('image/jpeg',.96).split(',')[1]},[i])
 fs.writeFileSync('frames/'+String(i).padStart(3,'0')+'.jpg',Buffer.from(s,'base64'))
}
}finally{await b.close()}
