import {buildSync} from 'esbuild'
import fs from 'node:fs'
import {chromium} from 'playwright'
const code=buildSync({entryPoints:['demo.ts'],bundle:true,minify:true,conditions:['source'],write:false}).outputFiles[0].text
const audio=fs.readFileSync('voice.wav').toString('base64')
const html=fs.readFileSync('page.html','utf8')+`<audio preload="auto" src="data:audio/wav;base64,${audio}"></audio><footer><button>Putar + suara</button><input type=range min=0 max=1499 value=0><output>0 s</output></footer><script>${code.replaceAll('</script','<\\/script')}</script><script>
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
fs.writeFileSync('Rigo-Chart.html',html)
if(process.argv.includes('--html-only')) process.exit(0)
const b=await chromium.launch({executablePath:process.env.RIGO_CHROMIUM||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
const page=await b.newPage({viewport:{width:1440,height:810}});page.setDefaultNavigationTimeout(120000)
page.on('pageerror',console.error)
await page.goto(new URL('Rigo-Chart.html?host',import.meta.url).href)
fs.mkdirSync('final-frames',{recursive:true})
let test=process.argv.includes('test')
for(let i of test?[31,82,116,207,302,386]:Array.from({length:450},(_,i)=>i)){
 await page.evaluate(i=>window.renderAt(i/30),i)
 await page.screenshot({path:'final-frames/'+String(i).padStart(3,'0')+'.jpg',quality:95})
}
}finally{await b.close()}
