import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
await page.goto('http://127.0.0.1:4177/', { waitUntil: 'networkidle' });
await page.addScriptTag({ path: '/tmp/slicer.js' });
const info = await page.evaluate(async () => {
  await document.fonts.ready;
  const chars = [['樹','LMR'],['做','LMR'],['街','LMR'],['謝','LMR'],['他','LR'],['早','TB'],['高','TMB'],['同','SEMI'],['國','ENCLOSED'],['品','PIN']];
  const meta=[];
  const c=document.createElement('canvas');
  c.width=940; c.height=Math.ceil(chars.length/2)*230;
  c.id='dump'; c.style.cssText='position:fixed;left:0;top:0;z-index:99999;background:#fff';
  const g=c.getContext('2d');
  g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
  for (let i=0;i<chars.length;i++){
    const [ch,st]=chars[i];
    const t0=performance.now();
    const r=window.Slicer.createSlicedCharacterImages({char:ch,structure:st,parts:[],tasks:[],bounds:[0,0,1000,1000]});
    const ms=+(performance.now()-t0).toFixed(1);
    meta.push({ch,st,cuts:r.cuts,ms});
    const ox=(i%2)*470, oy=Math.floor(i/2)*230;
    const imgs=[r.fullImg,r.partAImg,r.partBImg,r.partCImg].filter(Boolean);
    for(let k=0;k<imgs.length;k++){
      const im=new Image(); im.src=imgs[k]; await im.decode();
      g.drawImage(im, ox+10+k*110, oy+10, 100, 100);
      g.strokeStyle='#c33'; g.strokeRect(ox+10+k*110, oy+10, 100, 100);
    }
    g.fillStyle='#000'; g.font='14px sans-serif';
    g.fillText(ch+' '+st+' cuts '+r.cuts.join(',')+' '+ms+'ms', ox+10, oy+130);
  }
  // big 樹 row
  const shu=window.Slicer.createSlicedCharacterImages({char:'樹',structure:'LMR',parts:[],tasks:[],bounds:[0,0,1000,1000]});
  const y0 = Math.ceil(chars.length/2)*230 + 10;
  // extend canvas? redraw on new
  document.body.appendChild(c);
  // second canvas for large shu
  const c2=document.createElement('canvas');
  c2.width=900; c2.height=320; c2.id='shu'; c2.style.cssText='position:fixed;left:0;top:0;z-index:100000;background:#faf6ea';
  const g2=c2.getContext('2d');
  g2.fillStyle='#faf6ea'; g2.fillRect(0,0,900,320);
  const imgs=[shu.fullImg,shu.partAImg,shu.partBImg];
  const labels=['full','partA','partB'];
  for(let k=0;k<3;k++){
    const im=new Image(); im.src=imgs[k]; await im.decode();
    g2.drawImage(im, 20+k*290, 20, 260, 260);
    g2.strokeStyle='#c33'; g2.lineWidth=2; g2.strokeRect(20+k*290,20,260,260);
    g2.fillStyle='#000'; g2.font='18px sans-serif'; g2.fillText(labels[k], 20+k*290, 300);
  }
  g2.fillText('樹 cuts '+shu.cuts.join(','), 20, 18);
  document.body.appendChild(c2);
  return meta;
});
await page.locator('#dump').screenshot({ path: '/workspace/structure-island-preview/dump-slices-t422.png' });
await page.locator('#shu').screenshot({ path: '/workspace/structure-island-preview/shu-parts-t423.png' });
console.log(JSON.stringify(info));
await browser.close();
