// What the strike on a planet costs to draw, on this PC's own graphics cards, for two builds of the client side by side (body-strike-edge.mjs has the pictures).
//   node tools/validation/strike-cost-edge.mjs <port> <old client> <old break> <new client> <new break> [igpu] [quality] [moments] [order] [parts]     (Windows Node)
// A client is a built folder (lib/host.mjs buildClient); its break is the seconds from the end of the charge to the moment its planet breaks.
// moments: a comma list of the names below (all when absent or `all`); `run` is one of them. order: which builds, as `old,new,new,old`. With `parts` the time
// of every kind of drawing is told apart (frame-cost-hook.js), which slows the whole down a little: compare parts, not totals.
// The ship, the camera and the strike's age are held still for each moment, so both builds draw the same scene. Each build is measured twice, in the
// order old, new, new, old. `run` lets the strike run from a second before the break to six after it: its worst frames are the hitches. Run nothing else heavy.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {launchEdge,sleep} from './lib/edge.mjs';
import {joinAsPilot,startStagingHost} from './lib/host.mjs';
const [port,oldClient,oldBreak,newClient,newBreak,card='rtx',quality='high',wanted='all',order='old,new,new,old',parts]=process.argv.slice(2);
const wants=name=>wanted==='all'||wanted.split(',').includes(name);
const builds={old:{client:resolve(oldClient),breaks:+oldBreak},new:{client:resolve(newClient),breaks:+newBreak}},dir=resolve('.tmp/strike-cost');mkdirSync(dir,{recursive:true});
const CHARGE=10,STATION=[-1852,2182,-1456],C=[-2312,-1709,6868],lane={at:[3500,740,3250],toward:[-2210,850,1036]},gate={at:[2098,800,2401],toward:[-2224,520,1662]},far={at:C.map((v,i)=>Math.round(v+[-.5052,.3031,.8083][i]*3800*3.2)),toward:C};
const d=C.map((v,i)=>v-STATION[i]),pose={yaw:Math.atan2(d[0],d[2]),pitch:Math.atan2(d[1],Math.hypot(d[0],d[2])),roll:1.56};
const moments=b=>[['quiet',null,lane],['charge',-1.2,lane],['beam',1.5,lane],['break +0.1',b+.1,lane],['break +1',b+1,lane],['break +4',b+4,lane],['gate +1',b+1,gate],['gate +8',b+8,gate]];
const sorted=a=>[...a].sort((x,y)=>x-y),mid=a=>a.length?sorted(a)[a.length>>1]:null,at=(a,q)=>a.length?sorted(a)[Math.floor(a.length*q)]:null,round=v=>v===null?null:+v.toFixed(2);
const rows={},runs=[];let chip='';
async function once(which,turn){
  const {client,breaks}=builds[which];let staging,page;
  try{
    staging=await startStagingHost({script:'tools/validation/fx-staging-host.mjs',port:+port,staticRoot:client,controlDir:resolve(dir,'control')});
    page=await launchEdge({name:'cost',outDir:dir,width:1920,height:1080,reducedMotion:false,hooks:[readFileSync('tools/validation/frame-cost-hook.js','utf8')],
      extraArgs:['--use-angle=d3d11','--ignore-gpu-blocklist',card==='igpu'?'--force_low_power_gpu':'--force_high_performance_gpu','--disable-gpu-vsync','--disable-frame-rate-limit']});
    if(!await joinAsPilot(page,staging.url,'Cost check',{focus:false}))throw Error('no join');
    chip=await page.js(`(()=>{const g=document.createElement('canvas').getContext('webgl2');return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);})()`);
    await page.js(`(()=>{const v=document.querySelector('#vfxQuality');v.value='${quality}';v.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    const cmd=async(name,more)=>{const {outcome}=await staging.command(name,more);if(!outcome.ok)throw Error(name+': '+JSON.stringify(outcome));};
    await cmd('stage',{scenario:'shatter',at:STATION,faces:C,charge:CHARGE});await cmd('pin',{at:STATION,...pose});await cmd('look',lane);await sleep(5000);
    const measure=async ms=>{await page.js(`__g.start('total')`);await sleep(ms);const {f,gpu}=JSON.parse(await page.js('__g.stop()'));return {gaps:f.slice(1).map((x,i)=>x[0]-f[i][0]),cpu:f.map(x=>x[1]),gpu,draws:mid(f.map(x=>x[2])),links:f.reduce((a,x)=>a+x[3],0)};};
    const note=(name,m)=>{((rows[name]??={})[which]??=[]).push({frame:round(mid(m.gaps)),gpu:round(mid(m.gpu)),cpu:round(mid(m.cpu)),draws:m.draws});console.log(which,turn,name,JSON.stringify(rows[name][which].at(-1)));};
    // Milliseconds of a frame in each kind of drawing, the dearest first.
    const partsOf=async()=>{await page.js(`__g.start('seg')`);await sleep(2500);const {seg}=JSON.parse(await page.js('__g.stop()'));return Object.entries(seg).sort((a,b)=>b[1][0]-a[1][0]).slice(0,14).map(([k,[ms,n]])=>`${k} ${ms} (${n})`).join(' | ');};
    const tell=async name=>{note(name,await measure(3000));if(parts)console.log('   parts:',await partsOf());};
    for(let t=Date.now();Date.now()-t<30000;await sleep(250))if((await staging.command('report')).state?.strikes===1)break;
    for(const [name,after,view] of moments(breaks).filter(([name])=>wants(name))){
      await cmd('age',{seconds:after===null?0:CHARGE+after});await cmd('look',view);await sleep(3000);await tell(name);
    }
    if(wants('run')){
    // The break as it happens. The clock is let go, so the age goes on from where it was held.
    await cmd('look',lane);await cmd('age',{seconds:CHARGE+breaks-1});await sleep(3000);await page.js(`__g.start('none')`);await cmd('age',{});await sleep(7000);
    const {f}=JSON.parse(await page.js('__g.stop()')),gaps=f.slice(1).map((x,i)=>x[0]-f[i][0]);
    runs.push({which,frames:gaps.length,median:round(mid(gaps)),p99:round(at(gaps,.99)),worst:sorted(gaps).slice(-4).reverse().map(round),shadersBuilt:f.reduce((a,x)=>a+x[3],0)});console.log('run',JSON.stringify(runs.at(-1)));
    }
    // The field that stays, for a pilot who comes later.
    if(wants('field gate')||wants('field far')){
      await cmd('end');await sleep(1500);
      for(const [name,view] of [['field gate',gate],['field far',far]])if(wants(name)){await cmd('look',view);await sleep(3000);await tell(name);}
    }
  }finally{await page?.close();staging?.stop();}
}
try{for(const [turn,which] of order.split(',').entries())await once(which,turn+1);}
catch(error){console.log('FAILED',error.stack);process.exitCode=1;}
const mean=(name,which,key)=>{const v=(rows[name]?.[which]??[]).map(row=>row[key]).filter(x=>x!==null);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;};
console.log('\n'+chip+' 1920x1080 '+quality+'\nmoment | card ms old -> new | frame ms old -> new | change');
for(const name of Object.keys(rows)){const g=['old','new'].map(w=>mean(name,w,'gpu')),t=['old','new'].map(w=>mean(name,w,'frame'));console.log([name,g.map(round).join(' -> '),t.map(round).join(' -> '),t.every(Boolean)?Math.round((t[1]/t[0]-1)*100)+'%':'?'].join(' | '));}
writeFileSync(`${dir}/${card}-${quality}.json`,JSON.stringify({chip,rows,runs},null,1));
