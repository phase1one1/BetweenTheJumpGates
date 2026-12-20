import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';

const source=key=>new URL('../../assets/source/terrain/'+key,import.meta.url);
const destination=key=>new URL('../../apps/client/terrain/'+key,import.meta.url);
const recipe=(await readFile(source('refine-surfaces.mjs'))).toString('base64');
const browser=await chromium.launch({executablePath:process.env.B5_BROWSER_EXECUTABLE});

try {
  const page=await browser.newPage();
  const maps=new Map();
  for(const biome of ['basalt','desert','ice','ocean']) {
    const filename=biome+'.jpg';
    const original=(await readFile(source(filename))).toString('base64');
    const jpeg=await page.evaluate(async ({recipe,original,biome})=>{
      const {refineSurface}=await import('data:text/javascript;base64,'+recipe);
      const image=new Image();
      image.src='data:image/jpeg;base64,'+original;
      await image.decode();
      const canvas=document.createElement('canvas');
      canvas.width=2048; canvas.height=1024;
      refineSurface(canvas.getContext('2d'),image,biome,canvas.width,canvas.height);
      return canvas.toDataURL('image/jpeg',.92).split(',')[1];
    },{recipe,original,biome});
    const bytes=Buffer.from(jpeg,'base64');
    assert.ok(bytes.length>100_000,filename);
    maps.set(filename,bytes);
  }
  for(const [filename,bytes] of maps) {
    await writeFile(destination(filename),bytes);
    console.log(filename,bytes.length+' bytes');
  }
} finally {
  await browser.close();
}
