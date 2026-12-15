import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto('http://127.0.0.1:4177/', { waitUntil: 'networkidle' });
await page.addScriptTag({ path: '/tmp/slicer.js' });
const info = await page.evaluate(async () => {
  await document.fonts.ready;
  const S=420;
  // inline recreate assign to inspect - call create and analyze images
  const r = window.Slicer.createSlicedCharacterImages({char:'樹',structure:'LMR',parts:[],tasks:[],bounds:[0,0,1000,1000]});
  async function box(src){
    const im=new Image(); im.src=src; await im.decode();
    const c=document.createElement('canvas'); c.width=S; c.height=S;
    const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(im,0,0);
    const d=g.getImageData(0,0,S,S).data;
    let minX=S,maxX=-1,minY=S,maxY=-1,n=0;
    const col=new Array(S).fill(0);
    for(let y=0;y<S;y++) for(let x=0;x<S;x++) if(d[(y*S+x)*4+3]>0){
      n++; col[x]++; if(x<minX)minX=x; if(x>maxX)maxX=x; if(y<minY)minY=y; if(y>maxY)maxY=y;
    }
    return {n,minX,maxX,minY,maxY,colPeak: col.map((v,x)=>({x,v})).filter(o=>o.v>0).slice(0,5).concat(col.map((v,x)=>({x,v})).filter(o=>o.v>0).slice(-5))};
  }
  return {cuts:r.cuts, A: await box(r.partAImg), B: await box(r.partBImg), C: await box(r.partCImg)};
});
console.log(JSON.stringify(info,null,1));
await browser.close();
