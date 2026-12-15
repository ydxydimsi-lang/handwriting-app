import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 700, height: 520 } });
await page.goto('http://127.0.0.1:4177/', { waitUntil: 'networkidle' });
await page.addScriptTag({ path: '/tmp/slicer.js' });
const info = await page.evaluate(async () => {
  await document.fonts.ready;
  const S=420;
  // draw full 樹
  const c=document.createElement('canvas'); c.width=S;c.height=S;
  const g=c.getContext('2d',{willReadFrequently:true});
  g.fillStyle='#fff'; g.fillRect(0,0,S,S);
  g.fillStyle='#000'; g.font='bold 300px "DFKai-SB","BiauKai","Noto Serif TC",serif';
  g.textAlign='center'; g.textBaseline='middle';
  g.fillText('樹', S/2, S/2+10);
  const d=g.getImageData(0,0,S,S).data;
  const ink=(x,y)=>d[(y*S+x)*4+3]>40 && d[(y*S+x)*4]<200;
  let x0=S,x1=0,y0=S,y1=0;
  for(let y=0;y<S;y++) for(let x=0;x<S;x++) if(ink(x,y)){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
  const prof=[], gaps=[];
  for(let x=0;x<S;x++){
    let n=0; for(let y=y0;y<=y1;y++) if(ink(x,y)) n++;
    prof[x]=n;
  }
  // gap vote: local minima
  const W=x1-x0;
  const r=window.Slicer.createSlicedCharacterImages({char:'樹',structure:'LMR',parts:[],tasks:[],bounds:[0,0,1000,1000]});
  // load part A and measure
  const im=new Image(); im.src=r.partAImg; await im.decode();
  const ca=document.createElement('canvas'); ca.width=S;ca.height=S;
  const ga=ca.getContext('2d',{willReadFrequently:true}); ga.drawImage(im,0,0);
  const da=ga.getImageData(0,0,S,S);
  let aMin=S,aMax=0,aN=0;
  for(let y=0;y<S;y++) for(let x=0;x<S;x++){
    if(da.data[(y*S+x)*4+3]>0){ aN++; if(x<aMin)aMin=x; if(x>aMax)aMax=x; }
  }
  // where is 捺: look at lower-right of left third - ink density by column in lower half
  const lower=[];
  for(let x=x0;x<=x0+Math.floor(W*0.45);x++){
    let n=0; for(let y=Math.floor((y0+y1)/2);y<=y1;y++) if(ink(x,y)) n++;
    lower.push({x,n});
  }
  // visualize profile
  const out=document.createElement('canvas'); out.width=680; out.height=480; out.id='pf';
  out.style.cssText='position:fixed;left:0;top:0;z-index:99999;background:#111';
  document.body.appendChild(out);
  const o=out.getContext('2d');
  o.fillStyle='#fff'; o.font='12px monospace';
  o.fillText('inkBox '+[x0,y0,x1,y1].join(',')+' A=['+aMin+','+aMax+'] n='+aN+' cuts='+JSON.stringify(r.cuts),10,16);
  // draw glyph small
  o.drawImage(c, 10, 30, 200, 200);
  // draw A
  o.drawImage(ca, 230, 30, 200, 200);
  // profile bars
  const maxP=Math.max(...prof);
  for(let x=x0;x<=x1;x++){
    const h=prof[x]/maxP*180;
    const col = (x===r.cuts[0]||x===r.cuts[1]) ? '#f00' : (x>=aMin&&x<=aMax?'#0c0':'#888');
    o.fillStyle=col;
    o.fillRect(450+(x-x0), 220-h, 1, h);
  }
  o.fillStyle='#fff'; o.fillText('profile; red=cuts green=A span', 450, 240);
  // sample prof around cut
  const samples=[];
  for(let x=r.cuts[0]-20;x<=r.cuts[0]+60;x++) samples.push(x+':'+prof[x]);
  o.fillText(samples.slice(0,15).join(' '), 10, 260);
  o.fillText(samples.slice(15).join(' '), 10, 280);
  return {x0,x1,y0,y1,cuts:r.cuts,aMin,aMax,aN,profAround:samples};
});
await page.locator('#pf').screenshot({ path: '/tmp/shu-prof.png' });
console.log(JSON.stringify(info,null,2));
await browser.close();
