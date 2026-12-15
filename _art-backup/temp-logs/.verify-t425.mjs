import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 800, height: 400 } });
await page.goto('http://127.0.0.1:4177/', { waitUntil: 'networkidle' });
await page.addScriptTag({ path: '/tmp/slicer.js' });
const info = await page.evaluate(async () => {
  await document.fonts.ready;
  const S=420;
  const load=async (src)=>{ const im=new Image(); im.src=src; await im.decode(); const c=document.createElement('canvas'); c.width=S;c.height=S; const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(im,0,0); return g.getImageData(0,0,S,S); };
  const box=(im)=>{ let x0=S,x1=0,y0=S,y1=0,n=0; for(let y=0;y<S;y++) for(let x=0;x<S;x++) if(im.data[(y*S+x)*4+3]>0){ n++; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;} return {x0,x1,y0,y1,n}; };
  const out=[];
  for (const [ch,st] of [['樹','LMR'],['做','LMR'],['街','LMR'],['高','TMB'],['意','TMB'],['品','PIN']]) {
    const r=window.Slicer.createSlicedCharacterImages({char:ch,structure:st,parts:[],tasks:[],bounds:[0,0,1000,1000]});
    const A=box(await load(r.partAImg)), B=box(await load(r.partBImg)), C=r.partCImg?box(await load(r.partCImg)):null;
    out.push({ch,cuts:r.cuts,parts:1+(B.n>0?1:0)+(C&&C.n>0?1:0),A,B,C});
  }
  return out;
});
console.log(JSON.stringify(info,null,2));
await browser.close();
