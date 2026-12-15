import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
await page.goto('http://127.0.0.1:4177/', { waitUntil: 'networkidle' });
await page.addScriptTag({ path: '/tmp/slicer.js' });
const info = await page.evaluate(async () => {
  await document.fonts.ready;
  const S=420;
  const r=window.Slicer.createSlicedCharacterImages({char:'樹',structure:'LMR',parts:[],tasks:[],bounds:[0,0,1000,1000]});
  const load=async (src)=>{ const im=new Image(); im.src=src; await im.decode(); const c=document.createElement('canvas'); c.width=S;c.height=S; const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(im,0,0); return g.getImageData(0,0,S,S); };
  const full=await load(r.fullImg), A=await load(r.partAImg), B=await load(r.partBImg), C=await load(r.partCImg);
  const out=document.createElement('canvas'); out.width=860; out.height=460; out.id='ov'; out.style.cssText='position:fixed;left:0;top:0;z-index:99999;background:#222';
  const g=out.getContext('2d');
  // left: full gray + A green + missing-from-A-but-should-be? red = in full, not in A, x<190
  const put=(img,x0,y0)=>{
    const c=document.createElement('canvas'); c.width=S;c.height=S; c.getContext('2d').putImageData(img,0,0); g.drawImage(c,x0,y0);
  };
  put(full,20,20);
  // difference view
  const diff=g.createImageData(S,S);
  let miss=0, missMaxX=0;
  for(let y=0;y<S;y++) for(let x=0;x<S;x++){
    const i=(y*S+x)*4;
    const f=full.data[i+3]>0, a=A.data[i+3]>0, b=B.data[i+3]>0, c=C.data[i+3]>0;
    if(a){ diff.data[i+1]=200; diff.data[i+3]=255; }
    else if(f && x<190){ diff.data[i]=255; diff.data[i+3]=255; miss++; if(x>missMaxX) missMaxX=x; }
    else if(b){ diff.data[i]=80; diff.data[i+2]=200; diff.data[i+3]=180; }
    else if(c){ diff.data[i+2]=255; diff.data[i+3]=160; }
  }
  const dc=document.createElement('canvas'); dc.width=S;dc.height=S; dc.getContext('2d').putImageData(diff,0,0);
  g.drawImage(dc, 460, 20);
  g.fillStyle='#fff'; g.font='14px sans-serif';
  g.fillText('full', 20, 15); g.fillText('green=A red=full∩x<190 not A  purple=B', 460, 15);
  g.fillText('missPixels '+miss+' missMaxX '+missMaxX, 460, 450);
  document.body.appendChild(out);
  return {miss, missMaxX, cuts:r.cuts};
});
await page.locator('#ov').screenshot({ path: '/tmp/shu-overlay.png' });
console.log(JSON.stringify(info));
await browser.close();
