import test from 'node:test';
import assert from 'node:assert/strict';
import {placeInspector} from './trade-preview-placement.mjs';

const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
const view={width:1280,height:720},box=rect(0,0,336,300);
const overlaps=(a,b)=>a.left<b.right&&a.left+box.width>b.left&&a.top<b.bottom&&a.top+box.height>b.top;

test('preview card goes right of the inventory column, below the offers panel',()=>{
  const inventory=rect(20,300,420,400),review=rect(460,120,800,200),tile=rect(40,420,100,120);
  const at=placeInspector(tile,box,inventory,review,view);
  assert.ok(at.left>=inventory.right);assert.ok(at.top>=review.bottom);
  assert.ok(at.left+box.width<=view.width&&at.top+box.height<=view.height);
});
test('with no room on the right the card falls back beside the tile and never covers it',()=>{
  const inventory=rect(20,300,1200,400),review=rect(460,120,800,100),tile=rect(600,420,100,120);
  const at=placeInspector(tile,box,inventory,review,view);
  assert.equal(overlaps(at,tile),false);
  assert.ok(at.left>=8&&at.left+box.width<=view.width-8&&at.top>=8&&at.top+box.height<=view.height-8);
});
test('offer tiles in the offers panel put the card below the panel',()=>{
  const review=rect(460,60,800,220),tile=rect(480,100,100,120);
  const at=placeInspector(tile,box,undefined,review,view);
  assert.ok(at.top>=review.bottom);assert.equal(overlaps(at,tile),false);
});
