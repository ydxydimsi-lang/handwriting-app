import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
await page.goto('http://127.0.0.1:4177/', { waitUntil: 'networkidle' });
await page.addScriptTag({ path: '/tmp/slicer.js' });
const info = await page.evaluate(async () => {
  await document.fonts.ready;
  const chars = [['樹','LMR'],['做','LMR'],['街','LMR'],['高','TMB'],['意','TMB'],['藍','TMB'],['他','LR'],['思','TB'],['早','TB'],['同','SEMI'],['國','ENCLOSED'],['品','PIN']];
  const meta=[];
  const c=document.createElement('canvas');
  c.width=1080; c.height=Math.ceil(chars.length/2)*210;
  c.id='dump'; c.style.cssText='position:fixed;left:0;top:0;z-index:99999;background:#fff';
  const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
  for(let i=0;i<chars.length;i++){
    const [ch,st]=chars[i];
    const t0=performance.now();
    const r=window.Slicer.createSlicedCharacterImages({char:ch,structure:st,parts:[],tasks:[],bounds:[0,0,1000,1000]});
    meta.push({ch,st,cuts:r.cuts,hasC:!!r.partCImg,ms:+(performance.now()-t0).toFixed(1)});
    const ox=(i%2)*540, oy=Math.floor(i/2)*210;
    const imgs=[r.fullImg,r.partAImg,r.partBImg,r.partCImg].filter(Boolean);
    for(let k=0;k<imgs.length;k++){
      const im=new Image(); im.src=imgs[k]; await im.decode();
      g.drawImage(im, ox+8+k*100, oy+8, 92, 92);
      g.strokeStyle='#c33'; g.strokeRect(ox+8+k*100, oy+8, 92, 92);
    }
    g.fillStyle='#000'; g.font='13px sans-serif';
    g.fillText(ch+' '+st+' cuts '+r.cuts.join(',')+(r.partCImg?' C':'')+' '+meta[i].ms+'ms', ox+8, oy+120);
  }
  document.body.appendChild(c);
  // big panels
  const big=document.createElement('canvas');
  big.width=1000; big.height=900; big.id='big'; big.style.cssText='position:fixed;left:0;top:0;z-index:100000;background:#f7f0de';
  const bg=big.getContext('2d'); bg.fillStyle='#f7f0de'; bg.fillRect(0,0,1000,900);
  let row=0;
  for (const [ch,st] of [['樹','LMR'],['高','TMB'],['做','LMR'],['品','PIN']]) {
    const r=window.Slicer.createSlicedCharacterImages({char:ch,structure:st,parts:[],tasks:[],bounds:[0,0,1000,1000]});
    const imgs=[r.fullImg,r.partAImg,r.partBImg,r.partCImg].filter(Boolean);
    bg.fillStyle='#000'; bg.font='16px sans-serif'; bg.fillText(ch+' '+st+' cuts '+r.cuts.join(','), 20, 20+row*220);
    for(let k=0;k<imgs.length;k++){
      const im=new Image(); im.src=imgs[k]; await im.decode();
      bg.drawImage(im, 20+k*240, 30+row*220, 220, 180);
      bg.strokeStyle='#c33'; bg.strokeRect(20+k*240, 30+row*220, 220, 180);
    }
    row++;
  }
  document.body.appendChild(big);
  return meta;
});
await page.locator('#dump').screenshot({ path: '/workspace/structure-island-preview/dump-slices-t422.png' });
await page.locator('#big').screenshot({ path: '/workspace/structure-island-preview/shu-parts-t423.png' });
console.log(JSON.stringify(info));
await browser.close();
