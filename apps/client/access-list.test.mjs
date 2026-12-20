import test from 'node:test';
import assert from 'node:assert/strict';
import {statusLabels,mergeAccess,accessStations,zoneDetail,accessSection,usableZoneIds,emptyAccessText,rememberAccess,currentAccess,forgetAccess} from './access-list.mjs';
import {contactRows,contactDetail} from './contacts-list.mjs';

const view=()=>({stations:[
 {stationId:'epsilon',label:'Babylon 5',zones:[
  {id:'downBelow',label:'Down Below',status:'granted',held:true},
  {id:'red',label:'Red Sector',status:'granted',held:true,default:true},
  {id:'blue',label:'Blue Sector',status:'closed',held:true,reason:'local warrant',needs:['Red Sector']},
  {id:'command',label:'Command',status:'locked',held:false,reason:'needs Blue Sector first',needs:['Blue Sector']}]},
 {stationId:'narn',label:'Narn Homeworld',zones:[
  {id:'relief',label:'Relief Anchorage',status:'granted',held:true,default:true},
  {id:'embassy',label:'Embassy Annex',status:'available',held:false,reason:'not yet granted',needs:['Relief Anchorage']}]},
]});

test('every zone states its status in words, so colour is never the only cue',()=>{
 const [eps]=accessStations(view());
 assert.deepEqual(eps.zones.map(z=>zoneDetail(z)),['Granted','Open to every pilot','Closed: local warrant','Locked: needs Blue Sector first']);
 assert.equal(zoneDetail(accessStations(view())[1].zones[1]),'Not yet granted');
 for(const status of Object.keys(statusLabels)){
  const [row]=accessStations({stations:[{stationId:'x',label:'X',zones:[{id:'z',label:'Z',status}]}]})[0].zones;
  assert.ok(zoneDetail(row).includes(statusLabels[status])||row.status==='closed'||row.status==='locked');
 }
 assert.equal(zoneDetail(accessStations({stations:[{stationId:'x',label:'X',zones:[{id:'z',label:'Z',status:'locked',needs:['A','B']}]}]})[0].zones[0]),'Locked: needs A and B first');
});

test('section shape for the pilot screen, with the empty text',()=>{
 const section=accessSection(view());
 assert.deepEqual(section.stations.map(s=>s.title),['Babylon 5','Narn Homeworld']);
 assert.deepEqual(section.stations[0].rows[2],['Blue Sector','Closed: local warrant']);assert.equal(section.empty,'');
 assert.deepEqual(accessSection(undefined),{stations:[],empty:emptyAccessText});
 assert.deepEqual(accessSection({stations:[]}).stations,[]);
});

test('an omitted or malformed packet keeps the last value; an empty list is a real update',()=>{
 const first=view();
 assert.equal(mergeAccess(undefined,first),first);assert.equal(mergeAccess(first,undefined),first);assert.equal(mergeAccess(first,null),first);
 assert.equal(mergeAccess(first,{stations:'nope'}),first);
 const empty={stations:[]};assert.equal(mergeAccess(first,empty),empty);
 // The shared store (read by the port desk) keeps the value across packets that omit it, and forgets on close.
 forgetAccess();assert.equal(currentAccess(),undefined);
 rememberAccess(first);rememberAccess(undefined);assert.equal(currentAccess(),first);
 forgetAccess();assert.equal(currentAccess(),undefined);
});

test('usable zone ids for the port desk: granted, non-default zones at that station only',()=>{
 assert.deepEqual(usableZoneIds(view(),'epsilon'),['downBelow'],'Blue is closed and the default is not listed');
 assert.equal(usableZoneIds(view(),'narn'),null);assert.equal(usableZoneIds(view(),'nowhere'),null);assert.equal(usableZoneIds(undefined,'epsilon'),null);
});

test('malformed and hostile input is safe and cleaned',()=>{
 assert.deepEqual(accessStations(null),[]);assert.deepEqual(accessStations({stations:[null,{stationId:'x'},{stationId:'y',label:'Y',zones:[null,{id:'a',label:'A\u0007\u0000x',status:'weird'},{label:'no id'}]}]})[0].zones.map(z=>[z.label,z.status]),[['A  x','available']]);
});

test('contacts in a zone the pilot cannot use say where they are reachable from',()=>{
 const rows=contactRows({list:[
  {id:'canon_gkar',name:"Ambassador G'Kar",band:'neutral',debt:0,home:{label:'Babylon 5'},available:true,zone:{id:'blue',label:'Blue Sector',usable:false}},
  {id:'canon_gkar2',name:'Closed One',band:'neutral',debt:0,home:{label:'Babylon 5'},available:true,zone:{id:'blue',label:'Blue Sector',usable:false,reason:'local warrant'}},
  {id:'epsilon_dock_chief',name:'Marek Ostrand',band:'neutral',debt:0,home:{label:'Babylon 5'},available:true,zone:{id:'red',label:'Red Sector',usable:true}}]});
 assert.equal(contactDetail(rows[0]),'Babylon 5 · Trust: Neutral · Reachable only from Blue Sector');
 assert.equal(contactDetail(rows[1]),'Babylon 5 · Trust: Neutral · Reachable only from Blue Sector (closed: local warrant)');
 assert.equal(contactDetail(rows[2]),'Babylon 5 · Trust: Neutral','a usable zone adds nothing');
});
