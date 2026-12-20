import test from 'node:test';
import assert from 'node:assert/strict';
import {automationSilent,categoryVolumeGain,createSoundtrackStore,createVolumeStore,defaultVolumes,loadVolumes,normaliseVolumes,percentGain,volumeGroups,volumeStorageKey} from './audio-volume.mjs';
import {categories} from './audio-mix.mjs';

test('soundtrack changes persist independently of existing volumes and mute, and stop notifying on disposal',()=>{
  const data={'epsilon.muted':'true',[volumeStorageKey]:'{"music":0,"master":34}'};
  const storage={getItem:k=>data[k]??null,setItem:(k,v)=>{data[k]=v;}};
  const store=createSoundtrackStore(storage),seen=[];
  assert.equal(store.get(),'cinematic');
  const stop=store.subscribe(value=>seen.push(value));
  store.set('original');store.set('original');store.set('invalid');
  assert.equal(createSoundtrackStore(storage).get(),'original');
  stop();store.set('cinematic');
  assert.deepEqual(seen,['original']);
  assert.equal(createSoundtrackStore(storage).get(),'cinematic');
  assert.equal(data['epsilon.muted'],'true');
  assert.equal(data[volumeStorageKey],'{"music":0,"master":34}');
});

test('invalid or inaccessible soundtrack storage falls back to Cinematic and still allows switching',()=>{
  assert.equal(createSoundtrackStore({getItem:()=>'?'}).get(),'cinematic');
  const blocked=()=>{throw new Error('blocked');};
  const store=createSoundtrackStore({getItem:blocked,setItem:blocked});
  assert.equal(store.get(),'cinematic');
  store.set('original');
  assert.equal(store.get(),'original');
});

test('automated browsers start silent unless the URL has ?sound=1',()=>{
  assert.equal(automationSilent({webdriver:true}),true);
  assert.equal(automationSilent({userAgent:'Mozilla/5.0 HeadlessChrome/140'}),true);
  assert.equal(automationSilent({userAgent:'Mozilla/5.0 Edg/140 HeadlessEdg'}),true);
  assert.equal(automationSilent({webdriver:true,search:'?sound=1'}),false);
  assert.equal(automationSilent({webdriver:true,search:'?x=2&sound=1&y=3'}),false);
  assert.equal(automationSilent({webdriver:true,search:'?sound=10'}),true);
  assert.equal(automationSilent({webdriver:false,userAgent:'Mozilla/5.0 Chrome/140 Safari'}),false);
  assert.equal(automationSilent({}),false);
});

test('every audio category belongs to exactly one volume group',()=>{
  for(const c of categories)assert.equal(volumeGroups.filter(g=>g.categories.includes(c)).length,1,c);
  assert.equal(categoryVolumeGain({...defaultVolumes,weapons:50},'weaponHeavy'),.25);
  assert.equal(categoryVolumeGain(defaultVolumes,'ui'),1);
  assert.equal(percentGain(0),0);assert.equal(percentGain(100),1);
});

test('the Music group carries the score bus and defaults to 33',()=>{
  const music=volumeGroups.find(g=>g.id==='music');
  assert.deepEqual(music.categories,['music']);
  assert.equal(defaultVolumes.music,33);
  assert.ok(Math.abs(categoryVolumeGain(defaultVolumes,'music')-.33**2)<1e-9);
  assert.equal(normaliseVolumes({}).music,33,'a save without the field gets the default');
  assert.equal(normaliseVolumes({music:20}).music,20);
});

test('volumes persist per browser, tolerate bad or missing storage and bad values',()=>{
  const data={};const storage={getItem:k=>data[k]??null,setItem:(k,v)=>{data[k]=v;}};
  const store=createVolumeStore(storage);
  assert.deepEqual(store.get(),defaultVolumes);
  const seen=[];store.subscribe(v=>seen.push(v.master));
  store.set('master',40);store.set('weapons',150);store.set('bogus',5);
  assert.equal(store.get().master,40);assert.equal(store.get().weapons,100);assert.deepEqual(seen,[40,40]);
  assert.equal(loadVolumes(storage).master,40);assert.ok(data[volumeStorageKey]);
  assert.deepEqual(normaliseVolumes({master:'x',interface:-5}),{...defaultVolumes,interface:0});
  assert.deepEqual(loadVolumes({getItem(){throw new Error('blocked');}}),defaultVolumes);
  assert.doesNotThrow(()=>createVolumeStore({getItem:()=>'{bad',setItem(){throw new Error('full');}}).set('master',10));
});
