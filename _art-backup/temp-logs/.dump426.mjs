import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 900, height: 800 } });
await page.goto('http://127.0.0.1:4177/', { waitUntil: 'networkidle' });
await page.addScriptTag({ path: '/tmp/slicer.js' });
await page.evaluate(async () => {
  await document.fonts.ready;
  const chars=[['同','SEMI'],['國','ENCLOSED'],['他','LR'],['思','TB'],['品','PIN']];
  const c=document.createElement('canvas'); c.width=880; c.height=chars.length*180; c.id='d';
  c.style.cssText='position:fixed;left:0;top:0;z-index:99999;background:#fff';
  const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
  for(let i=0;i<chars.length;i++){ const [ch,st]=chars[i];
    const r=window.Slicer.createSlicedCharacterImages({char:ch,structure:st,parts:[],tasks:[],bounds:[0,0,1000,1000]});
    g.fillStyle='#000'; g.font='14px sans-serif'; g.fillText(ch+' '+st+' cuts '+r.cuts.join(',')+' inner '+JSON.stringify(r.innerRect||null)+' C='+!!r.partCImg, 8, i*180+16);
    const imgs=[r.fullImg,r.partAImg,r.partBImg,r.partCImg].filter(Boolean);
    for(let k=0;k<imgs.length;k++){ const im=new Image(); im.src=imgs[k]; await im.decode(); g.strokeStyle='#c33'; g.strokeRect(8+k*170,i*180+24,160,150); g.drawImage(im,8+k*170,i*180+24,160,150);} }
  document.body.appendChild(c);
});
await page.locator('#d').screenshot({ path: '/tmp/dump426.png' });
await browser.close();
