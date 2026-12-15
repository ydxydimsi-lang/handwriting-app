import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
await page.goto('http://127.0.0.1:4177/', { waitUntil: 'networkidle' });
await page.addScriptTag({ path: '/tmp/slicer.js' });
const info = await page.evaluate(async () => {
  await document.fonts.ready;
  // Monkey: expose draw by re-running create and reading via canvas trick
  // Rebuild slicer internals by evaluating same draw as module... use part images + full
  const S=420;
  const r=window.Slicer.createSlicedCharacterImages({char:'樹',structure:'LMR',parts:[],tasks:[],bounds:[0,0,1000,1000]});
  const load=async (src)=>{ const im=new Image(); im.src=src; await im.decode(); const c=document.createElement('canvas'); c.width=S;c.height=S; const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(im,0,0); return g.getImageData(0,0,S,S); };
  const full=await load(r.fullImg);
  const A=await load(r.partAImg);
  const ink=(img,x,y)=>img.data[(y*S+x)*4+3]>0;
  let x0=S,x1=0,y0=S,y1=0;
  for(let y=0;y<S;y++) for(let x=0;x<S;x++) if(ink(full,x,y)){ if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y; }
  const prof=[];
  for(let x=0;x<S;x++){ let n=0; for(let y=y0;y<=y1;y++) if(ink(full,x,y)) n++; prof[x]=n; }
  // missing 捺 candidates: in full, not in A, in lower 60%, x between cut1 and cut1+60
  const cut1=r.cuts[0];
  const miss=[];
  let missN=0, missMaxX=0, missMinY=S, missMaxY=0;
  for(let y=y0;y<=y1;y++) for(let x=cut1-5;x<=cut1+70;x++){
    if(ink(full,x,y) && !ink(A,x,y)){
      missN++; if(x>missMaxX)missMaxX=x; if(y<missMinY)missMinY=y; if(y>missMaxY)missMaxY=y;
      if(miss.length<30) miss.push([x,y]);
    }
  }
  // column miss counts
  const missCol={};
  for(let y=y0;y<=y1;y++) for(let x=cut1;x<=cut1+70;x++){
    if(ink(full,x,y) && !ink(A,x,y)) missCol[x]=(missCol[x]||0)+1;
  }
  // visualize A vs missing
  const out=document.createElement('canvas'); out.width=860; out.height=440; out.id='v';
  out.style.cssText='position:fixed;left:0;top:0;z-index:99999;background:#1a1a1a';
  const g=out.getContext('2d');
  const put=(img,x0,y0,tint)=>{
    const c=document.createElement('canvas'); c.width=S;c.height=S; const cg=c.getContext('2d');
    cg.putImageData(img,0,0);
    if(tint){ cg.globalCompositeOperation='source-atop'; cg.fillStyle=tint; cg.fillRect(0,0,S,S); }
    g.drawImage(c,x0,y0,400,400);
  };
  put(full,10,20,null);
  // redraw A green + miss red on right
  const ov=g.createImageData(S,S);
  for(let y=0;y<S;y++) for(let x=0;x<S;x++){
    const i=(y*S+x)*4;
    if(ink(A,x,y)){ ov.data[i+1]=220; ov.data[i+3]=255; }
    else if(ink(full,x,y) && x < cut1+70){ ov.data[i]=255; ov.data[i+3]=255; }
    else if(ink(full,x,y)){ ov.data[i]=ov.data[i+1]=ov.data[i+2]=80; ov.data[i+3]=255; }
  }
  const oc=document.createElement('canvas'); oc.width=S;oc.height=S; oc.getContext('2d').putImageData(ov,0,0);
  g.drawImage(oc,440,20,400,400);
  g.fillStyle='#fff'; g.font='13px monospace';
  g.fillText('cuts='+JSON.stringify(r.cuts)+' ink='+[x0,y0,x1,y1].join(',')+' missN='+missN+' missMaxX='+missMaxX+' y='+missMinY+'-'+missMaxY, 10, 14);
  document.body.appendChild(out);
  const around=[];
  for(let x=cut1-5;x<=cut1+55;x++) around.push(x+':p'+prof[x]+':m'+(missCol[x]||0));
  return {cuts:r.cuts,ink:[x0,y0,x1,y1],missN,missMaxX,missMinY,missMaxY,around,missSample:miss};
});
await page.locator('#v').screenshot({ path: '/tmp/shu-miss.png' });
console.log(JSON.stringify(info,null,2));
await browser.close();
