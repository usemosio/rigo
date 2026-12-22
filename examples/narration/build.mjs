import {buildSync} from 'esbuild'
import fs from 'node:fs'
import {chromium} from 'playwright'
const code=buildSync({entryPoints:['demo.ts'],bundle:true,minify:true,conditions:['source'],write:false}).outputFiles[0].text
const audio=fs.readFileSync('voice.wav').toString('base64')
const html=`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Rigo · Acting Test</title><style>body{background:#191824;color:white;font:16px system-ui;margin:auto;width:min(100%,1200px)}canvas{width:100%;display:block}footer{display:flex;align-items:center;gap:20px;padding:20px}input{flex:1;accent-color:#ffbf56}button{background:#ffbf56;color:#191824;padding:9px 22px;border:none;border-radius:9px;font:inherit;cursor:pointer}</style><canvas></canvas><audio preload="auto" src="data:audio/wav;base64,${audio}"></audio><footer><button>Putar + suara</button><input type=range min=0 max=1499 value=0><output>0 s</output></footer><script>${code.replaceAll('</script','<\\/script')}</script><script>
const slider=document.querySelector('input'),btn=document.querySelector('button'),out=document.querySelector('output')
const audio=document.querySelector('audio')
function seek(t){renderAt(t);slider.value=Math.round(t*100);out.textContent=t.toFixed(2)+' s'}
function tick(){if(!audio.paused){seek(audio.currentTime);requestAnimationFrame(tick)}}
btn.onclick=()=>audio.paused?audio.play():audio.pause()
audio.onplay=()=>{btn.textContent='Jeda';tick()}
audio.onpause=()=>{btn.textContent='Putar + suara';seek(audio.currentTime)}
slider.oninput=()=>{audio.pause();audio.currentTime=+slider.value/100;seek(audio.currentTime)}
if(location.search.includes('host'))document.querySelector('footer').style.display='none'
</script>`
fs.writeFileSync('Rigo-Narasi.html',html)
if(process.argv.includes('--html-only')) process.exit(0)
const b=await chromium.launch({executablePath:process.env.RIGO_CHROMIUM||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
const page=await b.newPage();page.setDefaultNavigationTimeout(120000)
page.on('pageerror',console.error)
await page.goto(new URL('Rigo-Narasi.html?host',import.meta.url).href)
fs.mkdirSync('frames',{recursive:true})
let test=process.argv.includes('test')
for(let i of test?[25,100,185,263,363]:Array.from({length:450},(_,i)=>i)){
 const s=await page.evaluate(([i])=>{window.renderAt(i/30);return document.querySelector('canvas').toDataURL('image/jpeg',.96).split(',')[1]},[i])
 fs.writeFileSync('frames/'+String(i).padStart(3,'0')+'.jpg',Buffer.from(s,'base64'))
}
}finally{await b.close()}
