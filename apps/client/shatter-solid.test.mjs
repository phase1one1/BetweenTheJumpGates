// The solid pieces of a broken planet (packages/sim/broken-planet.mjs) lie where the drawn ones do (shatter-plan.mjs, shatter-view.js, debris-rocks.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {BREAK,PIECES,cutCrust,layoutSlabs,unit,fieldTurn,pieceCourses,piecePose,pieceSites,shatterAt,settled,turnBy} from './shatter-plan.mjs';
import {slabFacets} from './shatter-blast.mjs';
import {brokenField,crustGap,fieldAt} from '../../packages/sim/broken-planet.mjs';
import {createWorld,snapshot} from '../../packages/sim/flight.mjs';
import {addFittedPilot} from '../../packages/sim/benchmark-loadouts.mjs';
import {createFlightMotion} from './flight-motion.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {hullBound} from '../../packages/sim/compound-sweep.mjs';

const SYSTEM='kar_desh_belt',WOUND=[.05,.423,-.905];
const cut=()=>{const steps=cutCrust(WOUND);let step;while(!(step=steps.next()).done);return step.value.crust;};
test('every face of the drawn crust lies on the solid one, at rest and on the way out',()=>{
  const crust=cut(),courses=pieceCourses(pieceSites(WOUND),WOUND);
  for(const [field,state,since] of [[brokenField({systemId:SYSTEM,bodyShattered:{wound:WOUND}}),settled(),Infinity],[fieldAt(SYSTEM,{age:10+BREAK+2,charge:10,wound:WOUND}),shatterAt(10+BREAK+2,10),2]]){
    const half=fieldTurn(since)/2,spin=[0,Math.sin(half),0,Math.cos(half)],off={top:[],under:[],wall:[]};
    for(let i=0;i<crust.positions.length/3;i+=5){
      const piece=crust.data[2*i],v=crust.positions.slice(3*i,3*i+3),n=crust.normals.slice(3*i,3*i+3),r=Math.hypot(...v),{p,q}=piecePose(courses[piece],state);
      const at=turnBy(spin,turnBy(q,v).map((k,axis)=>k+p[axis])),flat=Math.abs(n[0]*v[0]+n[1]*v[1]+n[2]*v[2])/r>.95;
      off[!flat?'wall':r>.999?'top':'under'].push(Math.abs(crustGap(field,{x:field.x+at[0]*field.R,y:field.y+at[1]*field.R,z:field.z+at[2]*field.R},piece)));
    }
    for(const [name,list] of Object.entries(off)){list.sort((a,b)=>a-b);assert.ok(list.length>500);const middle=list[list.length>>1],most=list[Math.floor(list.length*.95)];
      assert.ok(middle<12&&most<(name==='top'?5:60),name+': half within '+middle.toFixed(1)+' m, 95 of 100 within '+most.toFixed(1)+' m');}
  }
});
test('the torn slabs that are drawn lie on the solid ones',()=>{
  const steps=cutCrust(WOUND);let step;while(!(step=steps.next()).done);
  const slabs=layoutSlabs(step.value.seams,unit(WOUND)),field=brokenField({systemId:SYSTEM,bodyShattered:{wound:WOUND}}),spin=[0,Math.sin(fieldTurn(Infinity)/2),0,Math.cos(fieldTurn(Infinity)/2)],off=[];
  assert.equal(field.poses.length,PIECES+slabs.length);
  for(const [i,slab] of slabs.entries()){
    const half=slab.turn/2,q=[...slab.axis.map(v=>v*Math.sin(half)),Math.cos(half)];// shatter-blast-view.js slabVertex, at rest
    for(const facet of slabFacets(slab,slab.size>.055?2:slab.size>.018?1:0)){
      const middle=[0,1,2].map(k=>(facet.corners[0][k]+facet.corners[1][k]+facet.corners[2][k])/3);// the flat of a facet lies deepest under the round skin
      for(const corner of [facet.corners[0],middle]){
        const at=turnBy(spin,turnBy(q,corner).map((v,k)=>v+slab.from[k]+slab.way[k]*slab.far));
        off.push(Math.abs(crustGap(field,{x:field.x+at[0]*field.R,y:field.y+at[1]*field.R,z:field.z+at[2]*field.R},PIECES+i)));
      }
    }
  }
  off.sort((a,b)=>a-b);const middle=off[off.length>>1],most=off[Math.floor(off.length*.95)];
  if(process.env.SHOW)console.log('slabs',middle,most,off.at(-1));
  assert.ok(middle<5&&most<30,'half within '+middle.toFixed(1)+' m, 95 of 100 within '+most.toFixed(1)+' m');
});
test('the client’s own prediction stops a ship at the crust, as the server does',()=>{
  const wound=WOUND,view={systemId:SYSTEM,bodyShattered:{wound}},field=brokenField(view);let spot;
  for(let i=0;!spot&&i<16;i++){const m=field.poses[i].at,way=m.map(v=>v/Math.hypot(...m));for(let far=6600;far>4000;far-=5){const p={x:field.x+way[0]*far,y:field.y+way[1]*far,z:field.z+way[2]*far};if(crustGap(field,p)<0){if(crustGap(field,{x:p.x+way[0]*50,y:p.y+way[1]*50,z:p.z+way[2]*50})>40)spot={p,way};break;}}}
  const {p,way}=spot,reach=hullBound(shipBoxes({hullId:'white-star'}));
  const at=k=>({x:p.x+way[0]*k,y:p.y+way[1]*k,z:p.z+way[2]*k}),fly=extra=>{
    const world=createWorld(),motion=createFlightMotion(),ship=(addFittedPilot(world,'me','Me','white-star-ranger'),world.pilots.get('me'));
    Object.assign(ship,{docked:false,portId:null,...at(reach+15),vx:-way[0]*250,vy:-way[1]*250,vz:-way[2]*250,speed:250,yaw:Math.atan2(-way[0],-way[2]),pitch:Math.atan2(-way[1],Math.hypot(way[0],way[2])),roll:0});
    motion.ingest({...snapshot(world),systemId:SYSTEM,...extra},'me',1000);
    return motion.frame(1290).local;
  };
  const free=fly({}),held=fly({bodyShattered:{wound}});
  assert.ok(Number.isFinite(free.x)&&Number.isFinite(held.x));
  assert.ok(crustGap(field,free)<-5,'with a whole crust ahead unknown to it, it would fly in');assert.ok(crustGap(field,held)>0,'held out of it');
});
