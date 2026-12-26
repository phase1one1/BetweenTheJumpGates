// The held quiet view keeps the watched place in the picture for a pilot who does nothing (watch-shot.mjs).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {watchShot} from './watch-shot.mjs';
import {rowPlaces,lastLightMissions} from '../../content/missions/last-light.mjs';

const chase={back:26,up:7,aimForward:40,aimUp:2},up={x:0,y:1,z:0},[sx,sy,sz]=rowPlaces.own,ship={x:sx,y:sy,z:sz};
const [x,y,z]=lastLightMissions[0].nodes.dark.quiet.position,focus={x,y,z};
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z}),length=a=>Math.hypot(a.x,a.y,a.z);
const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,(a.x*b.x+a.y*b.y+a.z*b.z)/length(a)/length(b))))*180/Math.PI;
const headings=Array.from({length:24},(_,i)=>({x:Math.sin(i*Math.PI/12),y:0,z:Math.cos(i*Math.PI/12)}));

test('from the pilot’s place the station is in the middle and the ship low in the picture, whichever way it points',()=>{
  for(const forward of headings){
    const {eye,aim}=watchShot({ship,forward,up,focus,chase,weight:1}),look=sub(aim,eye);
    assert.ok(angle(look,sub(focus,eye))<1,'the place is centred');
    const down=angle(look,sub(ship,eye));assert.ok(down>9&&down<27,'the ship is below the middle and inside the frame: '+down);
    assert.ok(sub(ship,eye).y<0,'below, not above');
  }
});
test('it starts from the ordinary view and swings round without a jump or passing through the ship',()=>{
  for(const forward of headings){
    let last;
    for(let w=0;w<=1.0001;w+=.02){
      const {eye,aim}=watchShot({ship,forward,up,focus,chase,weight:w});
      assert.ok(length(sub(eye,ship))>chase.back*.8,'clear of the ship');
      if(last)assert.ok(angle(sub(aim,eye),last)<12,'no jump');else assert.ok(Math.abs(eye.x-(ship.x-forward.x*chase.back))<1e-6&&Math.abs(eye.y-(ship.y+chase.up))<1e-6,'the chase view');
      last=sub(aim,eye);
    }
  }
});
