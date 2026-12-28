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

// The view from the pilot's own ship, with its zoom over.
const settled=(camera,args)=>{let shot;for(let i=0;i<120;i++)shot=camera.frame({...args,...lens});return shot;};
const angle=(shot,ship)=>{const into=unit(sub(shot.aim,shot.eye)),p=sub(ship,shot.eye);return Math.acos(Math.min(1,dot(unit(p),into)))+Math.asin(ship.r/length(p));};
test('a shot is seen from the pilot’s own ship and zooms in until the subject fills the picture',()=>{
  const pilot={x:0,y:0,z:0},ships=column().map(ship=>({...ship,z:ship.z-4000})),camera=createFrameShot();
  const first=camera.frame({id:'a',ships,pilot,from:'front',...lens}),last=settled(camera,{id:'a',ships,pilot,from:'front'});
  for(const shot of [first,last])assert.deepEqual(shot.eye,pilot);
  assert.ok(first.fov>fov*.95,'it begins with what he sees anyway');assert.ok(last.fov<first.fov*.7,'and zooms: '+last.fov);
  for(const ship of ships)assert.ok(angle(last,ship)<Math.atan(Math.tan(last.fov/2)*Math.hypot(1,aspect)),'whole in the picture');
  const one={id:'one',x:300,y:200,z:3000,r:120,yaw:0},near=settled(createFrameShot(),{id:'b',ships:[one],pilot,talk:true});
  assert.ok(one.r/length(one)/Math.tan(near.fov/2)>.4,'one ship is large');
  assert.ok(near.aim.y/length(near.aim)>one.y/length(one),'and stands below the middle, clear of the radio box');
});
test('a shot that follows another at once is a cut to its whole picture, without the zoom',()=>{
  const pilot={x:0,y:0,z:0},ships=column().map(ship=>({...ship,z:ship.z-4000})),args={ships,pilot,from:'front'};
  const cut=createFrameShot().frame({id:'a',...args,joined:true,...lens}),end=settled(createFrameShot(),{id:'b',...args});
  assert.ok(Math.abs(cut.fov-end.fov)<.01,cut.fov+' '+end.fov);
});
test('the camera leaves the pilot’s ship when that view shows nothing, or the author chose the side',()=>{
  const pilot={x:0,y:0,z:0},ship={id:'one',x:0,y:0,z:6000,r:120,yaw:0},own=args=>length(createFrameShot().frame({id:'a',ships:[ship],pilot,...lens,...args}).eye)<1;
  assert.ok(own());
  assert.ok(!own({bodies:[{x:0,y:0,z:3000,radius:900}]}),'behind a planet');assert.ok(!own({stations:[{x:0,y:20,z:3000,radius:80}]}),'behind a station');
  assert.ok(own({bodies:[{x:0,y:-1500,z:6300,radius:1500}]}),'low over a planet, on this side');assert.ok(!own({bodies:[{x:0,y:0,z:4400,radius:1500}]}),'on the far side of it');
  assert.ok(!own({ships:[{...ship,z:90000}]}),'too far for the lens');assert.ok(!own({ships:[{...ship,z:130}]}),'too near for the picture');
  assert.ok(!own({ships:[ship,{...ship,id:'two',z:-6000}]}),'ships on both sides of him');
  assert.ok(!own({from:[1,.2,0]}),'the picture is about one side of the subject');
});
test('from the pilot’s ship too, a ship that joins or a line that starts never makes the picture jump',()=>{
  const pilot={x:0,y:0,z:0},ship={id:'one',x:0,y:0,z:4000,r:120,yaw:0},late={...ship,id:'two',x:900},camera=createFrameShot();
  let last=settled(camera,{id:'a',ships:[ship],pilot});
  for(const args of [{ships:[ship],talk:true},{ships:[ship,late],talk:true},{ships:[ship,late]}])for(let i=0;i<60;i++){
    const shot=camera.frame({id:'a',pilot,...lens,...args});
    assert.ok(Math.abs(shot.fov-last.fov)<.02&&length(sub(shot.aim,last.aim))<25,'step '+i);last=shot;
  }
});

test('a pilot close to a fleet over a station sees all of it from his own side, with his ship in the picture',()=>{
  const pilot={x:0,y:0,z:0},ships=Array.from({length:6},(_,i)=>({id:'m'+i,x:400*Math.cos(i),y:300*Math.sin(i),z:1300,r:90,yaw:Math.PI})),place={x:0,y:0,z:1300,r:750};
  const shot=settled(createFrameShot(),{id:'a',ships,place,pilot,from:'front',talk:true});
  inside(shot,ships);assert.equal(shot.withPilot,true);assert.equal(shot.fov,undefined,'no zoom');
  const mine={...pilot,r:10};assert.ok(shot.eye.z<-100,'behind him');inside(shot,[mine]);
  assert.ok(Math.hypot(shot.eye.x,shot.eye.y-shot.aim.y)<Math.abs(shot.eye.z-shot.aim.z)*.35,'on the line through his ship, a little above it');
});

test('a ship that flies too wide for the view from the pilot takes the camera smoothly back behind him, and stays in the picture',()=>{
  const pilot={x:0,y:0,z:0},shot=createFrameShot(),gate={id:'g',x:-150,y:0,z:900,r:120,yaw:0};
  const at=t=>[gate,{id:'m',x:60+t*60,y:0,z:300,r:30,yaw:0}];let last,left=0;
  for(let t=0;t<12;t+=1/30){
    const now=shot.frame({id:'a',ships:at(t),pilot,aspect,fov,talk:false,dt:1/30});
    if(last)assert.ok(Math.hypot(now.eye.x-last.eye.x,now.eye.y-last.eye.y,now.eye.z-last.eye.z)<60,'no cut at '+t.toFixed(2));
    if(!left&&now.eye.z!==0)left=t;last=now;
  }
  assert.ok(left>0&&left<12,'he leaves the ship when it no longer fits');assert.equal(last.fov,undefined);assert.equal(last.withPilot,true);
  inside(last,at(12-1/30));
});

test('a ship that flies away from the pilot grows small in his view; the camera does not chase it',()=>{
  const pilot={x:0,y:0,z:0},shot=createFrameShot();
  for(let t=0;t<20;t+=1/10)assert.deepEqual(shot.frame({id:'a',ships:[{id:'m',x:0,y:0,z:2000+t*1500,r:60,yaw:0}],pilot,aspect,fov,dt:1/10}).eye,pilot);
});
