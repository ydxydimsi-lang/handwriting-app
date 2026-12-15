import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 980, height: 520 } });
await page.goto('http://127.0.0.1:4177/', { waitUntil: 'networkidle' });
await page.addScriptTag({ path: '/tmp/slicer.js' });
const info = await page.evaluate(async () => {
  await document.fonts.ready;
  const S=420;
  const chars=['樹','做','街','謝','高','意','愛','藍','品'];
  const structs={樹:'LMR',做:'LMR',街:'LMR',謝:'LMR',高:'TMB',意:'TMB',愛:'TMB',藍:'TMB',品:'PIN'};
  const load=async (src)=>{ const im=new Image(); im.src=src; await im.decode(); const c=document.createElement('canvas'); c.width=S;c.height=S; const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(im,0,0); return g.getImageData(0,0,S,S); };
  const box=(im)=>{ let x0=S,x1=0,y0=S,y1=0,n=0; for(let y=0;y<S;y++) for(let x=0;x<S;x++) if(im.data[(y*S+x)*4+3]>0){ n++; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;} return {x0,x1,y0,y1,n}; };
  const rows=[];
  const out=document.createElement('canvas'); out.width=960; out.height=500; out.id='d';
  out.style.cssText='position:fixed;left:0;top:0;z-index:99999;background:#f5f0e6';
  const g=out.getContext('2d');
  g.fillStyle='#f5f0e6'; g.fillRect(0,0,960,500);
  let col=0, row=0;
  for (const ch of chars) {
    const st=structs[ch];
    const r=window.Slicer.createSlicedCharacterImages({char:ch,structure:st,parts:[],tasks:[],bounds:[0,0,1000,1000]});
    const A=await load(r.partAImg), B=await load(r.partBImg), C=r.partCImg?await load(r.partCImg):null;
    const bA=box(A), bB=box(B), bC=C?box(C):null;
    const parts = 1 + (bB.n>0?1:0) + (bC && bC.n>0?1:0);
    rows.push({ch,st,cuts:r.cuts,parts,A:bA,B:bB,C:bC});
    // draw A B C
    const cellW=100;
    const draw=async (src, x,y,label)=>{
      const im=new Image(); im.src=src; await im.decode();
      g.strokeStyle='#c44'; g.strokeRect(x,y,cellW,cellW);
      g.drawImage(im, x+2,y+2,cellW-4,cellW-4);
      g.fillStyle='#333'; g.font='11px sans-serif'; g.fillText(label, x, y-2);
    };
    const x0 = 10 + col*420;
    const y0 = 30 + row*230;
    g.fillStyle='#222'; g.font='bold 13px sans-serif';
    g.fillText(ch+' '+st+' cuts '+r.cuts.join(',')+' parts='+parts, x0, y0-8);
    await draw(r.fullImg, x0, y0, 'full');
    await draw(r.partAImg, x0+110, y0, 'A');
    await draw(r.partBImg, x0+220, y0, 'B');
    if (r.partCImg) await draw(r.partCImg, x0+330, y0, 'C');
    col++;
    if (col>=2) { col=0; row++; }
  }
  // also standalone 木 vs 樹's A
  const mu = window.Slicer.createSlicedCharacterImages({char:'木',structure:'LR',parts:[],tasks:[],bounds:[0,0,1000,1000]});
  document.body.appendChild(out);
  return {rows, muCuts: mu.cuts};
});
await page.locator('#d').screenshot({ path: '/workspace/structure-island-preview/dump-slices-t425.png' });
console.log(JSON.stringify(info,null,2));
await browser.close();
