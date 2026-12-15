import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 960, height: 420 } });
await page.goto('http://127.0.0.1:4177/', { waitUntil: 'networkidle' });
await page.addScriptTag({ path: '/tmp/slicer.js' });
const info = await page.evaluate(async () => {
  await document.fonts.ready;
  const S=420;
  const r=window.Slicer.createSlicedCharacterImages({char:'樹',structure:'LMR',parts:[],tasks:[],bounds:[0,0,1000,1000]});
  const load=async (src)=>{ const im=new Image(); im.src=src; await im.decode(); const c=document.createElement('canvas'); c.width=S;c.height=S; const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(im,0,0); return {img:g.getImageData(0,0,S,S),c}; };
  const full=await load(r.fullImg); const A=await load(r.partAImg); const B=await load(r.partBImg); const C=await load(r.partCImg);
  const ink=(im,x,y)=>im.data[(y*S+x)*4+3]>0;
  const yMid = Math.round((96+335)/2); // ~215
  // lower miss: y > yMid, in A range extended
  let lowMiss=0, lowMissMaxX=0;
  const lowMissPts=[];
  for(let y=yMid;y<=335;y++) for(let x=140;x<=200;x++){
    if(ink(full.img,x,y) && !ink(A.img,x,y)){
      lowMiss++; if(x>lowMissMaxX)lowMissMaxX=x;
      if(lowMissPts.length<40) lowMissPts.push([x,y]);
    }
  }
  // A extent in lower half
  let aLowMaxX=0,aLowN=0;
  for(let y=yMid;y<=335;y++) for(let x=0;x<S;x++) if(ink(A.img,x,y)){ aLowN++; if(x>aLowMaxX)aLowMaxX=x; }
  // Visual: zoom on 木 region
  const out=document.createElement('canvas'); out.width=940; out.height=400; out.id='z';
  out.style.cssText='position:fixed;left:0;top:0;z-index:99999;background:#222';
  const g=out.getContext('2d');
  // crop 60..220 x 90..340 scaled 2x
  const crop=(src,dx)=>{
    const c=document.createElement('canvas'); c.width=S;c.height=S; c.getContext('2d').putImageData(src,0,0);
    g.drawImage(c, 60, 90, 160, 250, dx, 20, 320, 500);
  };
  // full crop
  crop(full.img, 10);
  // A green + lower-miss red overlay
  const ov=new ImageData(S,S);
  for(let y=0;y<S;y++) for(let x=0;x<S;x++){
    const i=(y*S+x)*4;
    if(ink(A.img,x,y)){ ov.data[i+1]=230; ov.data[i+3]=255; }
    else if(ink(full.img,x,y) && y>=yMid && x<=200){ ov.data[i]=255; ov.data[i+3]=255; }
    else if(ink(B.img,x,y)){ ov.data[i]=100; ov.data[i+2]=200; ov.data[i+3]=200; }
  }
  crop(ov, 350);
  // just A alone large
  crop(A.img, 690);
  g.fillStyle='#fff'; g.font='12px monospace';
  g.fillText('full crop | A=green lowerMiss=red B=purple | A alone', 10, 14);
  g.fillText('lowMiss='+lowMiss+' lowMissMaxX='+lowMissMaxX+' aLowMaxX='+aLowMaxX+' aLowN='+aLowN+' cuts='+r.cuts, 10, 390);
  document.body.appendChild(out);
  return {lowMiss, lowMissMaxX, aLowMaxX, aLowN, lowMissPts, cuts:r.cuts, yMid};
});
await page.locator('#z').screenshot({ path: '/tmp/shu-na.png' });
console.log(JSON.stringify(info,null,2));
await browser.close();
