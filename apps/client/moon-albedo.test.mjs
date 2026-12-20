import test from 'node:test';
import assert from 'node:assert/strict';
import {paintMoon} from './moon-albedo.mjs';

// Record the stamps before rasterisation. The real canvas is checked in Edge.
function stamps(random){
  const marks=[];
  let mark;
  paintMoon({
    canvas:{width:1024,height:512},
    createRadialGradient:()=>({addColorStop(){}}),
    save(){mark={};},
    translate(x,y){Object.assign(mark,{x,y});},
    scale(rx,ry){Object.assign(mark,{rx,ry});},
    fillRect(){marks.push({...mark,opacity:this.globalAlpha});},
    restore(){mark=null;},
  },random);
  return marks;
}

test('surface features crossing either longitude seam repeat without clipping at the poles',()=>{
  for(const sample of [0,.99999]){
    const marks=stamps(()=>sample);
    for(let i=0;i<marks.length;i+=2){
      const {x,y,rx,ry,opacity}=marks[i];
      assert.ok(y>ry&&y+ry<512);
      assert.deepEqual(marks[i+1],{x:x+(sample===0?1024:-1024),y,rx,ry,opacity});
    }
  }
});

test('small craters outnumber broad basins and account for longitude compression',()=>{
  const marks=stamps(()=>.25);
  const small=marks.filter(m=>m.ry<10);
  assert.ok(small.length>marks.length/2&&marks.some(m=>m.ry>25));
  for(const {rx,ry,y} of small)assert.ok(Math.abs(rx*Math.sin(Math.PI*y/512)-ry)<1e-6);
});
