const {chromium}=require('playwright');const path=require('path');
(async()=>{
 const html=process.argv[2], out=process.argv[3];
 const b=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
 const pg=await b.newPage({viewport:{width:320,height:240}});
 await pg.goto('file://'+path.resolve(html)+'?film');
 const r=await pg.evaluate(()=>{const go=i=>{t=i/24;draw(1/24);return [...blend,...em]};const a=go(160);go(240);const b=go(160);
  const c=go(160); // same frame twice in a row
  mode=2;let calls=0;const o=sleevePose;sleevePose=(...x)=>{calls++;return o(...x)};go(161);sleevePose=o;mode=1;
  return {maxWeightDelta:Math.max(...a.map((x,i)=>Math.abs(x-b[i]))),repeatSameFrameDelta:Math.max(...b.map((x,i)=>Math.abs(x-c[i]))),grandpaSleeveCallsStickOnly:calls}});
 console.log(JSON.stringify({browser:b.version(),...r}));
 const p2=await b.newPage({viewport:{width:900,height:560}});
 await p2.goto('file://'+path.resolve(html)+'?film');
 for(const [name,y] of [['front',-0.18],['side',-1.57],['rear',3.14]]){
  await p2.evaluate(y=>{demo=false;mode=1;select('act',1);select('face',0);yaw=y;t=1.0;for(let i=0;i<60;i++)draw(1/24)},y);
  await p2.screenshot({path:`${out}/poc_${name}.png`});
 }
 await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
