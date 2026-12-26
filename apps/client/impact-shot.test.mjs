import test from 'node:test';
import assert from 'node:assert/strict';
import {corianaFront,intoTheFire} from '../../content/missions/coriana.mjs';
import {hullRadius} from '../../packages/sim/formations.mjs';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';
import {impactShot} from './impact-shot.mjs';
import {normalizeBeat,beatKeyAction} from './mission-beat-queue.mjs';
const row={from:[100,200,0],to:[0,10,0],radius:50,victim:'reserve'};
test('impact tracks only the actual interceptor, then stays on the blast when the ship disappears',()=>{
  const live={x:40,y:10,z:5};
  assert.equal(impactShot([row],['other'],live),null);
  assert.equal(impactShot([row],['reserve'],live).aim,live);
  const lost={...row,impact:true,impactAge:1};
  const shot=impactShot([lost],['reserve'],live);
  assert.deepEqual(shot.aim,{x:0,y:10,z:0});
  assert.ok(shot.eye.z>row.radius);
});
test('known missile launchers open on the source then cut wide to the moving interceptor',()=>{
  const live={x:1200,y:40,z:5},flight={...row,from:[12000,0,0],kind:'missile',cloud:'ship'};
  const shot=progress=>impactShot([{...flight,progress}],['reserve'],live);
  assert.ok(shot(.3).aim.x>9000);
  const {aim,eye}=shot(.6);
  assert.ok(aim.x>live.x,'the incoming missile is in the interceptor shot');
  assert.ok(Math.hypot(eye.x-aim.x,eye.y-aim.y,eye.z-aim.z)>9*flight.radius);
  assert.equal(impactShot([{...flight,progress:.1,cloud:undefined}],['reserve'],live).aim,live);
  assert.equal(impactShot([{...flight,progress:1,impact:true}],['reserve'],null).aim.x,0);
});
test('Coriana keeps the source in the upper left and separates the planet from the victim through breakup',()=>{
  const from=intoTheFire.nodes.challenge.events.find(event=>event.id==='killer-strike').effects[0].from;
  const to=corianaFront.points['vorlon-killer'],planet=systemBodies('coriana')[0];
  const strike={...row,kind:'beam',ancient:true,preparing:true,progress:0,from,to,radius:hullRadius('vorlon-planet-killer')};
  const shot=impactShot([strike],['reserve'],null,{planet});
  assert.deepEqual(impactShot([{...strike,preparing:false,impact:true,impactAge:6}],['reserve'],null,{planet}),shot);
  const delta=(a,b)=>a.map((value,i)=>value-b[i]);
  const unit=v=>v.map(value=>value/Math.hypot(...v));
  const dot=(a,b)=>a.reduce((n,value,i)=>n+value*b[i],0);
  const eye=Object.values(shot.eye),forward=unit(delta(Object.values(shot.aim),eye));
  const right=unit([forward[2],0,-forward[0]]);
  const up=[forward[1]*right[2],forward[2]*right[0]-forward[0]*right[2],-forward[1]*right[0]];
  function screen(position){
    const d=delta(position,eye),height=dot(d,forward)*Math.tan(.44);
    return {x:dot(d,right)/height/(16/9),y:dot(d,up)/height,height};
  }
  const source=screen(from),victim=screen(to),body=screen([planet.x,planet.y,planet.z]);
  assert.ok(source.x>-.9&&source.x<-.3&&source.y>.12&&source.y<.8,'source is visible in the upper left');
  assert.ok(body.x<1&&body.x-victim.x>(planet.radius/body.height+strike.radius/victim.height)/(16/9),'planet and hull never overlap');
});
test('ordinary flight input preserves the impact shot, Escape skips',()=>{
  const {camera}=normalizeBeat({id:'hit',focus:{x:1,y:1,z:1},expiresAt:9000,camera:'impact'},0);
  assert.equal(camera,'impact');
  const input={live:true,camera,flightKey:true,validFlight:true};
  assert.equal(beatKeyAction({...input,code:'KeyW'}),null);
  assert.equal(beatKeyAction({...input,code:'Escape'}),'skip-consume');
});
test('a ship lost from within is seen with the planet behind her, and the view draws back as she breaks',()=>{
  const planet={x:-2312,y:-1709,z:6868,radius:3800},at=[-500,420,2700];
  const lost={kind:'internal',victim:'liner',from:at,to:at,radius:140};
  const early=impactShot([lost],['liner'],null,{planet}),late=impactShot([{...lost,impact:true,impactAge:6}],['liner'],null,{planet});
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),ship={x:at[0],y:at[1],z:at[2]};
  assert.deepEqual(early.aim,ship);
  assert.ok(gap(early.eye,planet)>gap(ship,planet),'the camera stands on the far side from the planet');
  assert.ok(gap(late.eye,ship)>gap(early.eye,ship)&&gap(early.eye,ship)>lost.radius*2);
  assert.ok([early,late].every(shot=>Object.values(shot.eye).every(Number.isFinite)));
  assert.ok(Object.values(impactShot([lost],['liner'],null,{}).eye).every(Number.isFinite),'and works with no planet');
});
