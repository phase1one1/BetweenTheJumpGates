import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,statSync} from 'node:fs';
import {soundEvents,eventSpec,explosionClasses,fireSampleEvent} from './audio-mix.mjs';
import {clipFiles} from './sound-clips.js';
import {canPlayOgg,clipUrl,nominalWave} from './sample-player.js';
import {creditLines,mountSoundCredits} from './sound-credits.mjs';

const dir=new URL('./assets/audio/',import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const clips=read('./assets/audio/clips.json');
const provenance=read('./assets/audio/provenance.json');
const credits=read('./sound-credits.json');

test('every recorded clip has an OGG (and an M4A fallback except the station bed), and sound-clips.js lists them all',()=>{
  assert.equal(Object.keys(clipFiles).length,clips.length);
  let bytes=0;
  for(const clip of clips){
    assert.ok(existsSync(new URL(clip.name+'.ogg',dir)),clip.name+' ogg');
    bytes+=statSync(new URL(clip.name+'.ogg',dir)).size+(existsSync(new URL(clip.name+'.m4a',dir))?statSync(new URL(clip.name+'.m4a',dir)).size:0);
    if(clip.name!=='place_station_ambience_loop')assert.ok(existsSync(new URL(clip.name+'.m4a',dir)),clip.name+' m4a');
    assert.equal(clipFiles[clip.name].seconds,clip.nominalSeconds);
    assert.equal(clipFiles[clip.name].loop,clip.loop);
  }
  assert.ok(bytes<6e6,'clips stay a few MB: '+bytes);
});

test('the pulse bolt is one short shot that fits the 0.34 s fire interval; the light missile is one whoosh',()=>{
  const by=Object.fromEntries(clips.map(c=>[c.name,c]));
  assert.ok(by.weapon_pulse_bolt.nominalSeconds<=.35 && by.weapon_pulse_bolt.nominalSeconds>=.25);
  assert.match(by.weapon_pulse_bolt.source,/241827/);
  assert.match(by.weapon_missile_light_launch.source,/51469/);
  assert.ok(by.weapon_missile_light_launch.nominalSeconds>=1.5 && by.weapon_missile_light_launch.nominalSeconds<=3);
});

test('every file source in the registry is a loaded clip or a known older sample',()=>{
  const older=new Set(['alarm','fighter','heavyBlast','pulse','shield','metal','gate','dock','pickup','hail','switch','accepted']);
  const specs=[...Object.values(soundEvents),...explosionClasses.map(c=>eventSpec('explosion.'+c)),
    ...['metal','shield','fracture','ore'].flatMap(m=>['light','medium','heavy'].map(t=>eventSpec(`hit.layer.${m}.${t}.you`)))];
  for(const spec of specs){
    for(const layer of spec.layers??[{source:spec.source}])
      for(const name of [].concat(layer.source.file??[]))assert.ok(clipFiles[name]||older.has(name),'unknown sample '+name);
  }
  for(const cls of ['railgun','coil','pulse','particle'])assert.ok(soundEvents[fireSampleEvent(cls)],cls);
  for(const bucket of [0,1,2,3,4])assert.ok(soundEvents[fireSampleEvent('missile',bucket)],'missile '+bucket);
  assert.equal(fireSampleEvent('laser'),undefined);
});

test('format choice and nominal trimming',()=>{
  const clip={ogg:'a.ogg',m4a:'a.m4a'};
  assert.equal(clipUrl(clip,true),'a.ogg');assert.equal(clipUrl(clip,false),'a.m4a');assert.equal(clipUrl({ogg:'b.ogg',m4a:null},false),'b.ogg');
  assert.equal(canPlayOgg({canPlayType:()=>'probably'}),true);assert.equal(canPlayOgg({canPlayType:()=>''}),false);assert.equal(canPlayOgg(undefined),false);
  assert.equal(nominalWave(new Float32Array(1000),100,4).length,400);
  assert.equal(nominalWave(new Float32Array(100),100,4).length,100);
});

test('Sound credits: every CC-BY clip in the provenance is credited, with title, author, source and licence',()=>{
  const required=provenance.files.filter(f=>/CC-BY/.test(f.licence));
  assert.equal(required.length,credits.required.length);
  for(const file of required){
    const entry=credits.required.find(c=>c.source===file.pageUrl);
    assert.ok(entry,'credit for '+file.pageUrl);
    assert.equal(entry.author,file.author);assert.equal(entry.title,file.title);
    assert.match(entry.licence,/^CC-BY/);assert.match(entry.licenceUrl,/^https:\/\/creativecommons\.org\//);
  }
  for(const file of provenance.files.filter(f=>!/CC-BY/.test(f.licence)))assert.ok(credits.courtesy.authors.includes(file.author),file.author);
  assert.equal(creditLines(credits).length,3);
});

test('the credits list mounts once into Settings',()=>{
  const made=[];
  const el=tag=>{const e={tag,children:[],append(...c){e.children.push(...c);},set textContent(v){e.text=v;}};made.push(e);return e;};
  const page=el('section');
  const doc={getElementById:id=>id==='settingsCredits'?page:page.children.find(child=>child.id===id)??null,createElement:el};
  assert.equal(mountSoundCredits(credits,doc),true);
  assert.deepEqual(page.children.map(child=>child.id),['soundCredits']);
  assert.equal(mountSoundCredits(credits,doc),false);
  assert.equal(mountSoundCredits(credits,{...doc,getElementById:()=>null}),false);
});
