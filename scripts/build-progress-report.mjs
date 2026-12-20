import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

// The report template uses paths relative to docs/ so the exported report can
// link to the original reviews. Screenshots are embedded for offline sharing.
const docs=new URL('../docs/',import.meta.url);
const source=await readFile(new URL('../tools/reports/progress.template.html',import.meta.url),'utf8');
const browser=await chromium.launch();
try {
  const page=await browser.newPage();
  let report=source;
  for (const [,path,extension] of source.matchAll(/src="(reviews\/evidence\/sound-library\/[\w-]+\.(ogg|wav))"/g)) {
    const bytes = await readFile(new URL(path, docs));
    report = report.replaceAll('src="'+path+'"', 'src="data:audio/'+extension+';base64,'+bytes.toString('base64')+'"');
  }
  for(const [,path] of source.matchAll(/src="(reviews\/evidence\/[\w./-]+\.jpg)"/g)) {
    const bytes=await readFile(new URL(path,docs));
    report=report.replaceAll('src="'+path+'"','src="data:image/jpeg;base64,'+bytes.toString('base64')+'"');
  }
  for(const path of new Set([...source.matchAll(/src="(reviews\/evidence\/[\w./-]+\.png)"/g)].map(match=>match[1]))) {
    const bytes=await readFile(new URL(path,docs));
    const jpeg=await page.evaluate(async png=>{
      const image=new Image();
      image.src='data:image/png;base64,'+png;
      await image.decode();
      const canvas=document.createElement('canvas');
      canvas.width=image.naturalWidth;
      canvas.height=image.naturalHeight;
      canvas.getContext('2d').drawImage(image,0,0);
      return canvas.toDataURL('image/jpeg',.84);
    },bytes.toString('base64'));
    report=report.replaceAll('src="'+path+'"','src="'+jpeg+'"');
  }
  await writeFile(new URL('progress-report.html',docs),report);
} finally {await browser.close();}
