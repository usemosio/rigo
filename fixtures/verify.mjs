import fs from 'node:fs'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
const f=JSON.parse(fs.readFileSync(new URL('./fixtures.json',import.meta.url)))
const N=f.durationFrames
assert.equal(N,336)
for(const [verb,a,b] of f.tracks) assert(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<b&&b<=N,verb)
for(const i of f.seek.concat(f.inspectFrames)) assert(Number.isInteger(i)&&i>=0&&i<N)
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'))
function compare(a,b,path='pose'){
 if(typeof a==='number') {assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-5,path);return}
 if(a===null||typeof a!=='object'){assert.equal(a,b,path);return}
 assert(b&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b),path)
 assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),path)
 for(const k of Object.keys(a))compare(a[k],b[k],path+'.'+k)
}
function poses(x){
 assert.deepEqual(Object.keys(x).sort(),[...f.actors].sort())
 for(const id of f.actors){
  const {linear,seek}=x[id];assert.equal(linear.length,N);assert.equal(seek.length,f.seek.length)
  for(const [i,p] of linear.entries()){
   assert.equal(p.frame,i)
   for(const key of ['root','joints','face'])assert(Array.isArray(p[key])&&p[key].length&&p[key].every(Number.isFinite),key)
   assert.equal(p.root.length,3);compare(p,p)
  }
  for(const [j,i] of f.seek.entries())compare(linear[i],seek[j],id+' frame '+i)
  assert(Math.abs(linear[0].root[0]+1.2)<.01)
  assert(Math.hypot(...linear[144].root)<.01)
  for(const key of ['joints','face'])assert(linear.some(p=>JSON.stringify(p[key])!==JSON.stringify(linear[0][key])),id+' constant '+key)
 }
}
const demo=Object.fromEntries(f.actors.map(id=>{
 const linear=Array.from({length:N},(_,frame)=>({frame,root:[frame<144?-1.2:0,0,0],joints:[frame],face:[frame/N]}))
 return [id,{linear,seek:f.seek.map(i=>structuredClone(linear[i]))}]
}))
poses(demo);demo.grandpa.seek[1].face[0]+=.01;assert.throws(()=>poses(demo))
console.log('Fixture and synthetic comparator self-test passed. No SDK pass implied.')
function run(bin,args){
 const a=spawnSync(bin,args,{encoding:'utf8'});if(a.error)throw a.error
 assert.equal(a.status,0,a.stderr);return a.stdout
}
for(const p of process.argv.slice(2)){
 if(p.endsWith('.json')){poses(json(p));console.log('Pose smoke checks passed',p);continue}
 const m=JSON.parse(run('ffprobe',['-v','error','-count_frames','-select_streams','v:0','-show_streams','-of','json',p])).streams[0]
 assert.equal(+m.nb_read_frames,N);assert(Math.abs(+m.duration-14)<1/24)
 const [a,b]=m.avg_frame_rate.split('/').map(Number);assert.equal(a/b,24)
 const out=run('ffmpeg',['-v','error','-i',p,'-vf','scale=96:96,format=gray','-f','framemd5','-'])
 const hashes=out.split('\n').filter(l=>l.startsWith('0,')).map(l=>l.split(',').pop())
 assert(new Set(hashes).size>24,'near-static or blank video')
 console.log('Media smoke passed',p,m.width,m.height,'unique grayscale samples',new Set(hashes).size)
}
