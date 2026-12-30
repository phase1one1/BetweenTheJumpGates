import test from 'node:test';
import strikeBodies from '../../content/systems/body-strikes.json' with {type:'json'};
import assert from 'node:assert/strict';
import {strikeMuzzle} from './strike-presentation.mjs';
import {planetKillerFocus} from '../../packages/sim/vorlon-ships.mjs';
import {chapterFourMissions} from '../../content/missions/chapter4.mjs';
import {readFileSync} from 'node:fs';
import bodies from '../../content/systems/system-bodies.json' with {type:'json'};

test('the Vorlon emitter follows its hull and stays outside the planet',()=>{
  const from=[0,0,-10000],body={x:0,y:0,z:0,radius:3800};
  const ship={hullId:'vorlon-planet-killer',x:0,y:0,z:-10000,yaw:0,pitch:0};
  assert.deepEqual(strikeMuzzle(from,[ship],body,planetKillerFocus[2]),[0,0,-10000+planetKillerFocus[2]]);
  const near=[0,0,-4000],nearShip={...ship,z:-4000};
  assert.ok(strikeMuzzle(near,[nearShip],body,planetKillerFocus[2])[2]<-3800);
  assert.equal(strikeMuzzle(from,[],body,planetKillerFocus[2]),from);
});

test('the Ventari strike has room to start at the scaled weapon focus',()=>{
  const mission=chapterFourMissions.find(mission=>mission.id==='ch4-apotheosis');
  const spawn=mission.nodes.eclipse.events.find(event=>event.id==='pk-comes').effects.find(effect=>effect.group==='pk');
  const body=bodies.systems.find(system=>system.id===spawn.systemId).bodies.find(body=>body.primary);
  const order=mission.nodes.eclipse.events.find(event=>event.id==='pk-comes').effects.find(effect=>effect.group==='pk'&&effect.type==='maneuver'),[x,y,z]=order.destination,[a,b,c]=order.facing;
  const ship={hullId:spawn.ships[0].hullId,x,y,z,yaw:Math.atan2(a,c),pitch:Math.atan2(b,Math.hypot(a,c))};
  const [mx,my,mz]=strikeMuzzle([x,y,z],[ship],body,planetKillerFocus[2]);
  assert.ok(Math.abs(Math.hypot(mx-x,my-y,mz-z)-planetKillerFocus[2])<1e-6);
  assert.ok(Math.hypot(mx-body.x,my-body.y,mz-body.z)>body.radius+body.clearance);
  // The beam leaves along the ship's own axis: its nose is on the planet's middle, and the beam strikes where the field's record says.
  const way=[body.x-x,body.y-y,body.z-z],far=Math.hypot(...way),off=Math.acos((way[0]*a+way[1]*b+way[2]*c)/far/Math.hypot(a,b,c));
  assert.ok(off<.01,'aimed at the planet: '+off);
  assert.ok(strikeBodies.find(row=>row.systemId===spawn.systemId).wound.every((v,i)=>Math.abs(v+way[i]/far)<.01));
});

test('the strike alert stands in the warning row, which keeps the comms card below it',()=>{
  const read=name=>readFileSync(new URL(name,import.meta.url),'utf8'),view=read('./body-strike-view.js'),css=read('./flight.css'),radio=read('./operations.css');
  assert.match(view,/alertElement\.id='strikeWarning'/);assert.match(view,/querySelector\('#flightWarnings'\)/);
  assert.match(view,/alertElement\.hidden=true/,'the row counts a warning by its hidden attribute');assert.doesNotMatch(view,/alertElement\.style\.(display|top)/);
  assert.match(css,/#flightWarnings>:not\(\[hidden\]\)\)\{--flight-warning-shift:/,'any warning that shows moves the card down');
  assert.match(radio,/--radio-top:calc\([^;]*var\(--flight-warning-shift/);
});
