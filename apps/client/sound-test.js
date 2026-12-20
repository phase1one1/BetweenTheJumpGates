import {soundTestCatalog} from './sound-test.mjs';
import {busGainDb,categories} from './audio-mix.mjs';
import {volumeGroups,volumeStore} from './audio-volume.mjs';

// Sound test panel: every sound event with Own / Near / Far buttons, so the owner can audition the whole mix in a
// few minutes. Opened with Ctrl+Alt+S while Test mode is on (or with #soundtest in the address). `audio` is the
// object createFlightAudio() returns.
const places={
  own:{label:'Own',distance:0,azimuth:0},
  near:{label:'Near 150 m, right',distance:150,azimuth:.9},
  far:{label:'Far 1500 m, left',distance:1500,azimuth:-.9},
};
export function openSoundTest(audio,doc=globalThis.document){
  const existing=doc.getElementById('soundTestPanel');
  if(existing){existing.remove();return;}
  const panel=doc.createElement('section');panel.id='soundTestPanel';
  panel.style.cssText='position:fixed;inset:2rem auto 2rem 2rem;width:min(44rem,calc(100vw - 4rem));overflow:auto;z-index:9999;background:#0b1118f2;color:#dbe7f3;border:1px solid #38506b;border-radius:6px;padding:1rem;font:13px/1.35 system-ui,sans-serif';
  const head=doc.createElement('div');head.style.cssText='display:flex;justify-content:space-between;align-items:center;gap:1rem';
  const title=doc.createElement('h2');title.textContent='Sound test';title.style.cssText='margin:0;font-size:16px';
  const meter=doc.createElement('span');meter.textContent='limiter 0.0 dB';
  const close=doc.createElement('button');close.textContent='Close';close.onclick=()=>{clearInterval(timer);panel.remove();};
  head.append(title,meter,close);panel.append(head);
  const help=doc.createElement('p');
  help.textContent='Each row plays one game sound at its real level. Own is your ship; Near is 150 m away on your right; Far is 1500 m away on your left. Sliders trim a whole category bus (dB).';
  panel.append(help);
  const vols=doc.createElement('details');vols.open=true;const vsum=doc.createElement('summary');vsum.textContent='Volume (same as Settings, saved in this browser)';vols.append(vsum);
  for(const [id,label] of [['master','Master'],...volumeGroups.map(g=>[g.id,g.label])]){
    const row=doc.createElement('label');row.style.cssText='display:flex;gap:.5rem;align-items:center';
    const slider=doc.createElement('input');slider.type='range';slider.min=0;slider.max=100;slider.value=volumeStore.get()[id];
    const value=doc.createElement('span');value.textContent=slider.value+'%';
    slider.oninput=()=>volumeStore.set(id,slider.value);
    const off=volumeStore.subscribe(v=>{slider.value=v[id];value.textContent=v[id]+'%';});
    close.addEventListener('click',off);
    row.append(label,slider,value);vols.append(row);
  }
  panel.append(vols);
  const buses=doc.createElement('details');const sum=doc.createElement('summary');sum.textContent='Category bus trims';buses.append(sum);
  for(const name of categories){
    const row=doc.createElement('label');row.style.cssText='display:flex;gap:.5rem;align-items:center';
    const slider=doc.createElement('input');slider.type='range';slider.min=-12;slider.max=6;slider.step=.5;slider.value=busGainDb[name];
    const value=doc.createElement('span');value.textContent=slider.value+' dB';
    slider.oninput=()=>{value.textContent=slider.value+' dB';audio.stage?.setBusGainDb(name,Number(slider.value));};
    row.append(name,slider,value);buses.append(row);
  }
  panel.append(buses);
  for(const section of soundTestCatalog()){
    const group=doc.createElement('details');
    const label=doc.createElement('summary');label.textContent=section.title+' ('+section.rows.length+')';group.append(label);
    for(const row of section.rows){
      const line=doc.createElement('div');line.style.cssText='display:flex;gap:.35rem;align-items:center;margin:.15rem 0';
      const text=doc.createElement('span');text.textContent=row.label;text.style.flex='1';line.append(text);
      for(const [key,place] of Object.entries(places)){
        if(key!=='own' && !row.world)continue;
        const button=doc.createElement('button');button.textContent=place.label;
        button.onclick=()=>audio.audition(row.descriptor,{distance:place.distance,azimuth:place.azimuth});
        line.append(button);
      }
      group.append(line);
    }
    panel.append(group);
  }
  doc.body.append(panel);
  const timer=setInterval(()=>{meter.textContent='limiter '+(audio.stage?.limiterReduction??0).toFixed(1)+' dB';},200);
}
