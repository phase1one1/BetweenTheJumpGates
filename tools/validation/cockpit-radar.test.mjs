import test from 'node:test';
import assert from 'node:assert/strict';
import {drawRadarScope,radarContact,radarRange} from '../../apps/client/cockpit-radar.mjs';
import {recordingContext} from '../../apps/client/radar-test-context.mjs';

const pilot={x:10,y:20,z:30,yaw:0,pitch:0,roll:0};
const near=(number,target)=>assert.ok(Math.abs(number-target)<1e-8,number+' is not '+target);
const at=(dx,dy,dz,extra)=>({x:pilot.x+dx,y:pilot.y+dy,z:pilot.z+dz,...extra});
const radius=point=>Math.hypot(point.x,point.y,point.z);
const scope=(tracks,from=pilot)=>{const rec=recordingContext();drawRadarScope(rec.c,from,tracks);return rec;};
const colorOps=(rec,color,op)=>rec.log.filter(entry=>entry.style===color && (!op || entry.op===op));

test('a contact is a point in a unit sphere: starboard is +x, above is +y, ahead is +z',()=>{
  const ahead=radarContact(pilot,at(0,0,1000));
  assert.ok(ahead.z>0 && ahead.ahead);near(ahead.x,0);near(ahead.y,0);
  const behind=radarContact(pilot,at(0,0,-1000));
  assert.ok(behind.z<0 && !behind.ahead);near(behind.z,-ahead.z);
  const starboard=radarContact(pilot,at(1000,0,0));
  assert.ok(starboard.x>0);near(starboard.z,0);
  const above=radarContact(pilot,at(0,1000,0));
  assert.ok(above.y>0);near(above.x,0);
  for(const point of [ahead,behind,starboard,above]) assert.ok(radius(point)<=1+1e-9);
});

test('radar rotates with the pilot: yaw, pitch and bank change which side a contact is on',()=>{
  const turned=radarContact({...pilot,yaw:Math.PI/2},at(0,0,1000));
  assert.ok(turned.x<0,'a contact that was ahead is now to port after turning right');near(turned.z,0);
  const nosedUp=radarContact({...pilot,pitch:Math.PI/2},at(0,0,1000));
  assert.ok(nosedUp.y<0,'a contact level with the horizon sits below a ship pitched up');near(nosedUp.z,0);
  const banked=radarContact({...pilot,roll:Math.PI/2},at(1000,0,0));
  assert.ok(banked.y>0);near(banked.x,0);near(banked.z,0);
});

test('a nearer contact is closer to the centre, and the pilot\'s own position is the centre',()=>{
  const radii=[100,500,2000,5900].map(distance=>radius(radarContact(pilot,at(0,0,distance))));
  for(let i=1;i<radii.length;i++) assert.ok(radii[i]>radii[i-1]);
  const centre=radarContact(pilot,{x:pilot.x,y:pilot.y,z:pilot.z});
  assert.deepEqual([centre.x,centre.y,centre.z],[0,0,0]);
  assert.ok(Number.isFinite(radius(radarContact(pilot,at(0,0,1e-12)))));
});

test('the position moves continuously when a contact crosses the ship\'s level, its centre or the nose',()=>{
  let last;
  for(let height=-3;height<=3;height+=.25) {
    const point=radarContact(pilot,at(300,height,400));
    if(last) assert.ok(Math.hypot(point.x-last.x,point.y-last.y,point.z-last.z)<.01);
    last=point;
  }
  last=undefined;
  for(let offset=-2;offset<=2;offset+=.1) {
    const point=radarContact(pilot,at(offset,offset/2,-offset));
    if(last) assert.ok(Math.hypot(point.x-last.x,point.y-last.y,point.z-last.z)<.05);
    last=point;
  }
});

test('selected and fixed contacts stay on the shell beyond range; others drop; bad input is dropped',()=>{
  const distant=at(0,0,radarRange*2);
  assert.equal(radarContact(pilot,distant),undefined);
  for(const track of [{...distant,fixed:true},{...distant,selected:true}]) {
    const point=radarContact(pilot,track);
    assert.equal(point.far,true);
    near(radius(point),1);near(point.z,1);
  }
  const shortRange=radarContact(pilot,at(0,0,2000),1000);
  assert.equal(shortRange,undefined);
  assert.equal(radarContact(pilot,{x:Infinity,y:0,z:0}),undefined);
  assert.equal(radarContact(pilot,{x:0,y:NaN,z:0,fixed:true}),undefined);
});

test('solid marks are ahead of the ship and hollow marks behind, for every type',()=>{
  const colors={hostile:'#ff9288',friend:'#5cf2a0',wing:'#98f1ff',station:'#90dcd3',gate:'#ffd48d',site:'#ffcf6e',planet:'#b3bef6',ore:'#e4bd8c',ship:'#c5d7ce'};
  for(const [type,color] of Object.entries(colors)) {
    // A ship with a role is drawn in full; a plain neutral ship is a dimmed dot with the same rule.
    const extra=type==='ship' ? {battle:true} : {};
    const ahead=scope([at(0,300,1500,{type,...extra})]);
    const behind=scope([at(0,300,-1500,{type,...extra})]);
    assert.ok(colorOps(ahead,color,'fill').length>0,type+' ahead is filled');
    assert.equal(colorOps(behind,color,'fill').length,0,type+' behind is hollow');
    assert.ok(colorOps(behind,color,'stroke').length>0,type+' behind is still drawn as an outline');
  }
  // A hollow site or planet keeps its cross and tilted ring (extra line segments), so it stays recognisable.
  const empty=scope([]);
  for(const type of ['site','planet','gate']) {
    const hollow=scope([at(0,0,-1500,{type})]);
    assert.ok(hollow.counts.arc>empty.counts.arc,type+' keeps its circle');
    if(type!=='gate') assert.ok(hollow.counts.lineTo>=empty.counts.lineTo+(type==='site' ? 2 : 1),type+' keeps its lines');
  }
});

test('disabled contacts use the grey and role colours win over the type colour',()=>{
  const disabled=scope([at(0,0,1500,{type:'disabled',role:'target'})]);
  assert.ok(colorOps(disabled,'#a5adb5').length>0);
  assert.equal(colorOps(disabled,'#ff4f4f').length,0);
  const hostile=scope([at(0,0,1500,{type:'hostile',role:'target'})]);
  assert.ok(colorOps(hostile,'#ff4f4f','fill').length>0);
  assert.equal(colorOps(hostile,'#ff9288').length,0);
});

test('neutral ships are dim dots without stems and drawn first; the selected contact is drawn last with a bracket and a line to the ship',()=>{
  const neutral=at(400,200,900,{type:'ship'}),hostile=at(-300,500,1200,{type:'hostile'}),chosen=at(500,-100,-800,{type:'ship',selected:true});
  const baseline=scope([]);
  const withNeutral=scope([neutral]);
  assert.equal(withNeutral.counts.ellipse,baseline.counts.ellipse,'a neutral ship has no foot ring');
  assert.ok(colorOps(withNeutral,'#c5d7ce').every(entry=>entry.alpha<.7),'a neutral ship is dimmed');
  const full=scope([chosen,neutral,hostile]);
  const order=full.log.map(entry=>entry.style);
  const first=color=>order.indexOf(color),last=color=>order.lastIndexOf(color);
  assert.ok(last('#c5d7ce')>=0 && first('#ff9288')>=0 && first('#fff4d4')>=0);
  assert.ok(first('#ff9288')>first('#c5d7ce'),'hostiles are drawn after neutral ships');
  assert.equal(order.at(-1),'#fff4d4','the selection bracket is drawn last');
  assert.ok(full.counts.ellipse>baseline.counts.ellipse,'full-weight contacts have a foot ring');
  const solo=scope([hostile]),selectedSolo=scope([{...hostile,selected:true}]);
  assert.ok(selectedSolo.counts.lineTo>solo.counts.lineTo,'the selected contact adds a bracket and a line');
});

test('a far selected contact is drawn at reduced alpha, and out-of-range ones are not drawn',()=>{
  const far=scope([at(0,0,radarRange*3,{type:'hostile',selected:true})]);
  assert.ok(colorOps(far,'#ff9288','fill').every(entry=>entry.alpha<1));
  const gone=scope([at(0,0,radarRange*3,{type:'hostile'})]);
  assert.equal(colorOps(gone,'#ff9288').length,0);
});
