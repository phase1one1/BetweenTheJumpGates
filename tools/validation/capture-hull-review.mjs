import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {build} from 'vite';
import {chromium} from '@playwright/test';
export async function captureHull(id,label,directory){
  if(!label)throw new Error('Choose a hull from the review set.');
  const out=resolve('docs/reviews/evidence',directory);
  await mkdir(out,{recursive:true});
  const [{output}]=await build({configFile:false,logLevel:'warn',build:{write:false,minify:true,
    lib:{entry:resolve('tools/validation/fleet-art-review.js'),formats:['iife'],name:'fleetReview'}}});
  const browser=await chromium.launch({executablePath:process.env.B5_BROWSER_EXECUTABLE,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:680,height:400}});
    await page.setContent('<style>*{margin:0}canvas{width:680px;height:400px;display:block}</style><canvas width="680" height="400"></canvas>');
    await page.addScriptTag({content:output.find(f=>f.type==='chunk').code});
    const cards=[];
    for(const angle of ['top','three-quarter','front','aft','side','rear']){
      const info=await page.evaluate(([id,angle])=>window.renderHull(id,true,angle),[id,angle]);
      if(angle==='top')console.log(id,info);
      const bytes=await page.screenshot();
      cards.push('<figure><img src="data:image/png;base64,'+bytes.toString('base64')+'"><figcaption>'+label+' · '+angle+'</figcaption></figure>');
    }
    if(id==='shadow-vessel'){
      await page.evaluate(()=>window.reviewBattlecrabOrbit());
      await page.screenshot({path:resolve(out,'orbital-slicer.png')});
    }
    const study=await browser.newPage({viewport:{width:1360,height:1300}});
    await study.setContent('<style>*{box-sizing:border-box}body{margin:0;background:#101722;color:#dce7f4;font:18px system-ui}main{display:grid;grid-template-columns:1fr 1fr;gap:6px}figure{margin:0;background:#17222d}img{display:block;width:100%}figcaption{padding:4px 12px}</style><main>'+cards.join('')+'</main>');
    await study.locator('main').screenshot({path:resolve(out,id+'.png')});
  }finally{await browser.close();}
}
