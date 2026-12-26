// User volume settings (Settings panel and Sound test page) and the automation-silence rule. Pure: storage and
// navigator are passed in, so it runs in Node tests.
export const volumeGroups=[
  {id:'weapons',label:'Weapons',categories:['weaponHeavy','weaponMedium','weaponLight']},
  {id:'explosions',label:'Explosions and impacts',categories:['explosion','impact']},
  {id:'engines',label:'Engines and ambience',categories:['engine','ambience','gate']},
  {id:'interface',label:'Interface',categories:['ui']},
  {id:'alerts',label:'Hails and alarms',categories:['hail','alarm']},
  // The adaptive score (music/), under the effects by default (plan: docs/plans/music-score-plan.md section 3.4).
  {id:'music',label:'Music',categories:['music'],defaultPercent:33},// owner 2026-12-05
];
export const volumeStorageKey='epsilon.volumes';
export const defaultVolumes=Object.freeze({master:100,...Object.fromEntries(volumeGroups.map(g=>[g.id,g.defaultPercent??100]))});
const clampPercent=v=>Math.min(100,Math.max(0,Math.round(Number(v))));
export function normaliseVolumes(value){
  const out={...defaultVolumes};
  for(const key of Object.keys(out)){const v=Number(value?.[key]);if(value?.[key]!==undefined && Number.isFinite(v))out[key]=clampPercent(v);}
  return out;
}
// Percent to linear amplitude: a squared taper, so the lower half of a slider is usable.
export const percentGain=percent=>(clampPercent(percent)/100)**2;
export function categoryVolumeGain(volumes,category){
  const group=volumeGroups.find(g=>g.categories.includes(category));
  return group?percentGain(volumes[group.id]):1;
}
export function loadVolumes(storage=globalThis.localStorage){
  try{return normaliseVolumes(JSON.parse(storage.getItem(volumeStorageKey)));}catch{return {...defaultVolumes};}
}
export function saveVolumes(volumes,storage=globalThis.localStorage){
  try{storage.setItem(volumeStorageKey,JSON.stringify(normaliseVolumes(volumes)));return true;}catch{return false;}
}
// Automated browsers (webdriver flag or a Headless user agent) start silent, so an agent's test run never plays through
// the owner's speakers, unless the page URL asks for sound with ?sound=1.
export function automationSilent({webdriver=false,userAgent='',search=''}={}){
  const automated=webdriver===true || /Headless/i.test(userAgent);
  return automated && !/[?&]sound=1(&|$)/.test(search);
}
export const currentAutomationSilent=()=>automationSilent({
  webdriver:globalThis.navigator?.webdriver,userAgent:globalThis.navigator?.userAgent??'',search:globalThis.location?.search??''});

// One shared store so the Settings sliders, the Sound test page and every audio instance agree.
export function createVolumeStore(storage=globalThis.localStorage){
  let volumes=loadVolumes(storage);const listeners=new Set();
  return {
    get:()=>({...volumes}),
    set(key,percent){
      if(!(key in defaultVolumes))return;
      volumes={...volumes,[key]:clampPercent(percent)};saveVolumes(volumes,storage);
      for(const fn of listeners)fn({...volumes});
    },
    subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  };
}
export const volumeStore=createVolumeStore();

// Keep the score choice independent of the numeric mixer settings and mute.
export function createSoundtrackStore(storage=globalThis.localStorage){
  const key='epsilon.soundtrack',listeners=new Set();
  let selected='cinematic';
  try{if(storage.getItem(key)==='original')selected='original';}catch{/* Use the default. */}
  return {
    get:()=>selected,
    set(value){
      if((value!=='cinematic' && value!=='original') || value===selected)return;
      selected=value;
      try{storage.setItem(key,value);}catch{/* Keep the choice for this session. */}
      for(const fn of listeners)fn(value);
    },
    subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},
  };
}
export const soundtrackStore=createSoundtrackStore();

// Insert the Settings sliders and the soundtrack choice after the mute row (once). Safe to call before audio exists.
export function mountVolumeSettings(doc=globalThis.document,store=volumeStore,soundtrack=soundtrackStore){
  const mute=doc?.getElementById?.('mute')?.closest('.setting');
  if(!mute || doc.getElementById('volumeSettings'))return false;
  const box=doc.createElement('fieldset');box.id='volumeSettings';
  const legend=doc.createElement('legend');legend.textContent='Volume';box.append(legend);
  for(const [id,label] of [['master','Master'],...volumeGroups.map(g=>[g.id,g.label])]){
    const row=doc.createElement('label'),name=doc.createElement('span');name.textContent=label;
    const slider=doc.createElement('input');slider.type='range';slider.min=0;slider.max=100;slider.step=1;slider.value=store.get()[id];
    slider.setAttribute('aria-label',label+' volume');
    const value=doc.createElement('output');value.textContent=slider.value+'%';
    slider.oninput=()=>store.set(id,slider.value);
    store.subscribe(v=>{slider.value=v[id];value.textContent=v[id]+'%';});
    row.append(name,slider,value);box.append(row);
  }
  const row=doc.createElement('div'),label=doc.createElement('label'),select=doc.createElement('select');
  row.className='setting';label.textContent='Soundtrack';
  label.htmlFor=select.id='soundtrack';
  for(const name of ['Cinematic','Original']){
    const option=doc.createElement('option');
    option.value=name.toLowerCase();option.textContent=name;select.append(option);
  }
  select.value=soundtrack.get();
  select.onchange=()=>soundtrack.set(select.value);
  row.append(label,select);
  mute.after(box,row);return true;
}
