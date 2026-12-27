// The framed story shot keeps its whole subject in the picture (frame-shot.mjs).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFrameShot} from './frame-shot.mjs';

const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z}),dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,length=a=>Math.hypot(a.x,a.y,a.z);
const unit=a=>{const n=length(a);return {x:a.x/n,y:a.y/n,z:a.z/n};},cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const fov=.88,aspect=16/9;
// Where a sphere lands: the share of the half-picture its far edge reaches (1 is the border).
function reach(shot,ship){
  const into=unit(sub(shot.aim,shot.eye)),right=unit(cross({x:0,y:1,z:0},into)),up=cross(into,right),p=sub(ship,shot.eye),depth=dot(p,into);
  assert.ok(depth>ship.r,'in front of the lens');
  return {x:(Math.abs(dot(p,right))+ship.r)/(depth*Math.tan(fov/2)*aspect),y:(Math.abs(dot(p,up))+ship.r)/(depth*Math.tan(fov/2)),size:ship.r/(depth*Math.tan(fov/2))};
}
const inside=(shot,ships,note='')=>{for(const ship of ships){const at=reach(shot,ship);assert.ok(at.x<1&&at.y<.86,note+' '+JSON.stringify(at));}};
const column=(yaw=0)=>Array.from({length:7},(_,i)=>({id:'s'+i,x:900+(i%2)*220,y:300+i*15,z:-4000+i*650,r:140,yaw}));
const lens={fov,aspect,dt:1/60};

test('a column of seven is whole in the picture from every side',()=>{
  for(const from of ['behind','front','side','above',[1,.4,-.2]]){
    const ships=column(),shot=createFrameShot().frame({id:'a',ships,from,...lens});
    inside(shot,ships,String(from));
  }
  const ships=column(),behind=createFrameShot().frame({id:'a',ships,...lens});
  assert.ok(behind.eye.z<Math.min(...ships.map(ship=>ship.z)),'by default the camera stands behind them');
  assert.ok(behind.eye.y>behind.aim.y,'and above');
});
test('while somebody speaks the ships stand clear of the radio box at the top',()=>{
  const ships=column(),{eye,aim}=createFrameShot().frame({id:'a',ships,talk:true,...lens});
  const into=unit(sub(aim,eye)),up=cross(into,unit(cross({x:0,y:1,z:0},into)));
  for(const ship of ships){const p=sub(ship,eye);assert.ok((dot(p,up)+ship.r)/(dot(p,into)*Math.tan(fov/2))<.48);}
  inside({eye,aim},ships);
});
test('one ship alone is large',()=>{
  const ship={id:'one',x:0,y:0,z:0,r:120,yaw:1};
  const shot=createFrameShot().frame({id:'a',ships:[ship],from:'side',...lens});
  assert.ok(reach(shot,ship).size>.45);inside(shot,[ship]);
});
test('the ships turn and move, the side the camera looks from does not',()=>{
  const camera=createFrameShot(),first=camera.frame({id:'a',ships:column(),...lens});
  const turned=column(Math.PI).map(ship=>({...ship,x:ship.x+300,z:ship.z+500})),later=camera.frame({id:'a',ships:turned,...lens});
  assert.ok(length(sub(unit(sub(first.eye,first.aim)),unit(sub(later.eye,later.aim))))<1e-9);
  inside(later,turned);
  const other=camera.frame({id:'b',ships:turned,...lens});
  assert.ok(length(sub(unit(sub(first.eye,first.aim)),unit(sub(other.eye,other.aim))))>.5,'the next shot chooses again');
});
test('ships that leave stay in the picture with their jump point, also after the last one is gone',()=>{
  const camera=createFrameShot(),ships=column();
  camera.frame({id:'a',ships,...lens});
  const point={x:900,y:300,z:1500,r:260},leaving=ships.map(ship=>({...ship,extra:[point]}));
  let shot;for(let i=0;i<240;i++)shot=camera.frame({id:'a',ships:leaving,...lens});
  inside(shot,[...ships,point]);
  const gone=camera.frame({id:'a',ships:[],focus:{x:9e4,y:0,z:0},...lens});
  assert.ok(length(sub(gone.eye,shot.eye))<1,'the camera has not moved');
});
test('a ship that joins the picture never makes it jump',()=>{
  const camera=createFrameShot(),ships=column();
  let last=camera.frame({id:'a',ships:ships.slice(0,2),...lens});const start=last;
  for(let i=0;i<300;i++){
    const next=camera.frame({id:'a',ships,...lens});
    assert.ok(length(sub(next.eye,last.eye))<length(sub(start.eye,start.aim))*.2,'smooth');last=next;
  }
  inside(last,ships);
});
test('a place is seen from the pilot’s side, with ships beside it if there are any',()=>{
  const place={x:5000,y:0,z:0,r:200},pilot={x:0,y:0,z:0};
  const shot=createFrameShot().frame({id:'a',ships:[],place,pilot,...lens});
  assert.ok(shot.eye.x<place.x);inside(shot,[place]);
  const ship={id:'s',x:5600,y:100,z:300,r:60,yaw:0},both=createFrameShot().frame({id:'a',ships:[ship],place,pilot,...lens});
  inside(both,[place,ship]);
});
test('a planet between the camera and its subject sends it to another side',()=>{
  const ships=[{id:'s',x:0,y:0,z:0,r:100,yaw:0}],bodies=[{x:0,y:-200,z:-3000,radius:2900}];
  const shot=createFrameShot().frame({id:'a',ships,bodies,...lens});
  assert.ok(length(sub(shot.eye,bodies[0]))>bodies[0].radius);inside(shot,ships);
  assert.equal(createFrameShot().frame({id:'a',ships:[],...lens}),null,'nothing to look at');
});
