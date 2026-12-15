import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
await page.goto('http://127.0.0.1:4177/', { waitUntil: 'networkidle' });
await page.addScriptTag({ path: '/tmp/slicer.js' });
const info = await page.evaluate(async () => {
  await document.fonts.ready;
  const S=420;
  const load=async (src)=>{ const im=new Image(); im.src=src; await im.decode(); const c=document.createElement('canvas'); c.width=S;c.height=S; const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(im,0,0); return g.getImageData(0,0,S,S); };
  const box=(im)=>{ let x0=S,x1=0,y0=S,y1=0,n=0; for(let y=0;y<S;y++) for(let x=0;x<S;x++) if(im.data[(y*S+x)*4+3]>0){ n++; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;} return {x0,x1,y0,y1,n}; };
  const chars=[['樹','LMR'],['做','LMR'],['街','LMR'],['謝','LMR'],['高','TMB'],['意','TMB'],['愛','TMB'],['藍','TMB'],['品','PIN']];
  const rows=[];
  const out=document.createElement('canvas'); out.width=1080; out.height=980; out.id='d';
  out.style.cssText='position:fixed;left:0;top:0;z-index:99999;background:#f5f0e6';
  const g=out.getContext('2d'); g.fillStyle='#f5f0e6'; g.fillRect(0,0,1080,980);
  for(let i=0;i<chars.length;i++){
    const [ch,st]=chars[i];
    const r=window.Slicer.createSlicedCharacterImages({char:ch,structure:st,parts:[],tasks:[],bounds:[0,0,1000,1000]});
    const A=box(await load(r.partAImg)), B=box(await load(r.partBImg)), C=r.partCImg?box(await load(r.partCImg)):null;
    const parts=1+(B.n>0?1:0)+(C&&C.n>0?1:0);
    rows.push({ch,st,cuts:r.cuts,parts,An:A.n,Bn:B.n,Cn:C?C.n:0,A,B,C});
    const ox=(i%2)*540, oy=Math.floor(i/2)*210;
    g.fillStyle='#222'; g.font='bold 13px sans-serif';
    g.fillText(ch+' '+st+' cuts '+r.cuts.join(',')+' parts='+parts, ox+8, oy+16);
    const imgs=[r.fullImg,r.partAImg,r.partBImg,r.partCImg].filter(Boolean);
    for(let k=0;k<imgs.length;k++){
      const im=new Image(); im.src=imgs[k]; await im.decode();
      g.strokeStyle='#c33'; g.strokeRect(ox+8+k*110, oy+28, 100, 100);
      g.drawImage(im, ox+10+k*110, oy+30, 96, 96);
      g.fillStyle='#444'; g.font='11px sans-serif';
      g.fillText(['full','A','B','C'][k], ox+8+k*110, oy+142);
    }
  }
  document.body.appendChild(out);
  return rows;
});
await page.locator('#d').screenshot({ path: '/workspace/structure-island-preview/dump-slices-t425.png' });
console.log(JSON.stringify(info,null,2));
await browser.close();
