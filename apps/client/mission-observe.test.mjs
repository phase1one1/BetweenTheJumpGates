import test from 'node:test';
import assert from 'node:assert/strict';
import {flightObservation} from './mission-observe.mjs';

test('flight observation selects a ready or owned active new scan only for flying members',()=>{
 const ready={action:'interact',flightObserve:true,enabled:true,objectiveId:'optional'},active={action:'interact',flightObserve:true,observing:true,enabled:false,objectiveId:'0.0'};
 const row={joined:true,status:'active',actions:[{action:'interact',enabled:true},ready,active]},pilot={docked:false};
 assert.equal(flightObservation(row,pilot),active);
 assert.equal(flightObservation({...row,actions:[ready]},pilot),ready);
 assert.equal(flightObservation({...row,actions:[{...ready,enabled:false}]},pilot),null);
 assert.equal(flightObservation({...row,joined:false},pilot),null);
 assert.equal(flightObservation(row,{...pilot,docked:true}),null);
 assert.equal(flightObservation(row,{...pilot,jump:{}}),null);
 assert.equal(flightObservation({...row,status:'success'},pilot),null);
 assert.equal(flightObservation({...row,actions:[{action:'interact',enabled:true}]},pilot),null);
});

import {observeReadout,createObserveTracker} from './mission-observe.mjs';
const scanRow={id:'0',kind:'scan',subject:'the contact',duration:5,radius:1000,maxSpeed:100,elapsed:0};
test('the observation readout says what to do, counts down, says why it stopped and when it is done',()=>{
 const near=observeReadout({...scanRow,state:'near',distance:1800,speed:140,blocked:'range'});
 assert.equal(near.state,'obs-near');assert.match(near.text,/move within 1 km and slow to 100 m\/s/);assert.match(near.text,/1\.8 km away · 140 m\/s/);
 assert.match(observeReadout({...scanRow,state:'near',distance:600,speed:140,blocked:'speed'}).text,/^To scan the contact: slow to 100 m\/s/);
 assert.match(observeReadout({...scanRow,optional:true,state:'near',distance:600,speed:140,blocked:'speed'}).text,/^Optional · to scan the contact: /);
 const going=observeReadout({...scanRow,state:'scanning',elapsed:2,mine:true});
 assert.equal(going.text,'Scanning the contact · 3 s left');assert.equal(going.state,'obs-scanning');assert.equal(going.progress,.4);
 assert.equal(observeReadout({...scanRow,state:'stopped',reason:'speed'}).text,'Scan stopped: too fast');
 assert.equal(observeReadout({...scanRow,state:'stopped',reason:'range'}).text,'Scan stopped: too far away');
 assert.equal(observeReadout({...scanRow,state:'complete',elapsed:5}).text,'Scan complete');
 assert.match(observeReadout({...scanRow,state:'near',distance:900,speed:50,blocked:null,optionalFirst:'Make a close pass'}).text,/Press 0 to scan now.*Make a close pass/);
 assert.match(observeReadout({kind:'hold',id:'0',subject:'position',duration:60,radius:300,elapsed:12,state:'scanning',mine:true}).text,/Holding position · 48 s left/);
 assert.equal(observeReadout(null),null);
});
test('a hold for work other than a scan says what is being done, and never the word scan',()=>{
 const row={...scanRow,duration:14,radius:400,maxSpeed:60,task:'Boarding team at work'},texts=[{state:'near',distance:900,speed:90,blocked:'range'},{state:'near',distance:300,speed:20,blocked:null},{state:'scanning',elapsed:4,mine:true},{state:'stopped',reason:'speed'},{state:'complete',elapsed:14}].map(part=>observeReadout({...row,...part}).text);
 assert.match(texts[0],/^Boarding team at work: move within 400 m/);assert.equal(texts[2],'Boarding team at work · 10 s left');
 for(const text of texts)assert.doesNotMatch(text,/scan/i);
 const track=createObserveTracker();track('r',[{...row,state:'scanning',elapsed:13.6,mine:true}],0);assert.equal(track('r',[],100).text,'Done');
});
test('the tracker says a held position was held, not scanned',()=>{
 const track=createObserveTracker(),row={kind:'hold',id:'standoff',subject:'position',duration:6,radius:260,elapsed:5.5,state:'scanning',mine:true};
 track('r',[row],0);assert.equal(track('r',[],100).text,'Position held');
});
test('the tracker shows Scan complete after the last scan ends the mission, but not after a failed one',()=>{
 const track=createObserveTracker(),row=elapsed=>({...scanRow,state:'scanning',elapsed,mine:true});
 assert.equal(track('r',[row(2)],0).state,'obs-scanning');assert.equal(track('r',[row(4.5)],100).state,'obs-scanning');
 assert.equal(track('r',[],200).text,'Scan complete');assert.equal(track('r',undefined,3000).text,'Scan complete');assert.equal(track(undefined,undefined,4300),null);
 const fail=createObserveTracker();fail('r',[row(1)],0);assert.equal(fail('r',[],100),null);
});
test('filming a ship says to get closer, to face it, and never names a speed it does not ask for',()=>{
 const row={id:'optional',kind:'scan',optional:true,view:true,subject:'Planet-killer',task:'Filming the weapon',duration:10,radius:9000,elapsed:0,speed:210},text=extra=>observeReadout({...row,...extra}).text;
 assert.equal(text({state:'near',distance:12000,blocked:'range'}),'Filming the weapon: move within 9 km and keep it in front of you · 12 km away');
 assert.equal(text({state:'near',distance:7000,blocked:'view'}),'Filming the weapon: turn to face it · 7 km away');
 assert.equal(text({state:'scanning',distance:7000,elapsed:4,mine:true}),'Filming the weapon · 6 s left');
 assert.equal(text({state:'stopped',reason:'view'}),'Stopped: keep it in front of you');
});
