// Rebuild orbital WebPs with the project's Edge CDP harness, no network.
// Usage: node tools/validation/bake-orbital-native.mjs [desert|basalt|ice|ocean ...]
import {readFile,writeFile} from 'node:fs/promises';
import {launchEdge} from './lib/edge.mjs';
const src=new URL('../../assets/source/terrain/',import.meta.url);
const dst=new URL('../../apps/client/terrain/',import.meta.url);
const names=process.argv.slice(2);if(!names.length)names.push('desert','basalt','ocean','ice');
const recipe=await readFile(new URL('orbital-native.mjs',src),'base64');
const page=await launchEdge({name:'orbital-bake',outDir:'.tmp/orbital-bake'});
try {
  for(const biome of names) {
    if(!['desert','basalt','ocean','ice'].includes(biome))throw Error('Unknown biome '+biome);
    const input=await readFile(new URL(biome+'.jpg',src),'base64');
    const maps=await page.js(`(async()=>{
      const {makeOrbit,makeDataMaps}=await import('data:text/javascript;base64,${recipe}');
      const image=new Image();image.src='data:image/jpeg;base64,${input}';await image.decode();
      const {canvas,heights}=makeOrbit(image,${JSON.stringify(biome)});
      const big=canvas.toDataURL('image/webp',.94);
      const small=document.createElement('canvas');small.width=2048;small.height=1024;
      const ctx=small.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(canvas,0,0,2048,1024);
      return {big,small:small.toDataURL('image/webp',.94),...makeDataMaps(canvas,heights,${JSON.stringify(biome)})};
    })()`);
    for(const [suffix,url] of Object.entries({ 'orbit-4k.webp':maps.big,'orbit-2k.webp':maps.small,'relief-2k.png':maps.relief,...(maps.gloss?{'reflectance-2k.png':maps.gloss}:{}) })) {
      if(!url?.startsWith('data:image/'+(suffix.endsWith('.png')?'png':'webp')+';base64,'))throw Error('Image encoding failed: '+biome+' '+suffix);
      const bytes=Buffer.from(url.split(',')[1],'base64');await writeFile(new URL(`${biome}-${suffix}`,dst),bytes);
      console.log(`${biome}-${suffix} ${bytes.length} bytes`);
    }
  }
} finally {await page.close();}
