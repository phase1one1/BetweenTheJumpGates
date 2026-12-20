import {test} from 'node:test';
import assert from 'node:assert/strict';
import {radioCue,radioIdentity,configureRadio,radioPreference,playRadioCall} from './radio-presentation.mjs';
import {volumeStore} from './audio-volume.mjs';

test('faction marks and tones distinguish fleets and unidentified contacts use the open channel',()=>{
  const a={faction:'narn'},b={faction:'centauri'};
  assert.notEqual(radioIdentity(a).insignia,radioIdentity(b).insignia);
  assert.notDeepEqual(radioCue(a).notes,radioCue(b).notes);
  for(const faction of ['unidentified','shadow','vorlon','constructor',undefined])
    assert.equal(radioIdentity({faction}).faction,'open');
  assert.ok(radioCue({channel:'distress'}).urgent);
});

test('chatter settings persist and radio tones respect visibility, mute and alert volume',t=>{
  const elements={radioChatter:{},mute:{}};
  const audio=[],storage=new Map(),document={hidden:false};
  const priorDocument=Object.getOwnPropertyDescriptor(globalThis,'document');
  const priorVolume=volumeStore.get();
  Object.defineProperty(globalThis,'document',{value:document,configurable:true});
  t.after(()=>{
    if(priorDocument)Object.defineProperty(globalThis,'document',priorDocument);else delete globalThis.document;
    volumeStore.set('alerts',priorVolume.alerts);
  });
  const options={byId:id=>elements[id],recall:key=>storage.get(key),remember:(key,v)=>storage.set(key,v),
    play:cue=>audio.push(cue),portrait:name=>name==='Captain'?'captain.webp':undefined};
  configureRadio(options);
  assert.equal(radioIdentity({speaker:'Captain'}).portrait,'captain.webp');
  assert.equal(radioPreference(),'full');
  elements.radioChatter.value='reduced';elements.radioChatter.onchange();
  assert.equal(radioPreference(),'reduced');
  assert.equal(storage.get('epsilon.radio'),'reduced');
  const hail={channel:'direct',text:'Hold your course.'};
  playRadioCall(hail);
  assert.deepEqual(audio,[radioCue(hail)]);
  volumeStore.set('alerts',0);
  playRadioCall(hail);assert.equal(audio.length,1);
  volumeStore.set('alerts',100);
  elements.mute.checked=true;playRadioCall(hail);
  assert.equal(audio.length,1);
  elements.mute.checked=false;document.hidden=true;playRadioCall(hail);
  assert.equal(audio.length,1);
  document.hidden=false;playRadioCall(hail);
  assert.equal(audio.length,2);
});
