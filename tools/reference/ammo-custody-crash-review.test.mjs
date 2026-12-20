// Counterexample traces only; no database, server, or approved mechanism.
import test from 'node:test';
import assert from 'node:assert/strict';
test('separate commits can orphan a debit or a room shot',()=>{
  const ledgerFirst={ammo:0,roomShot:false};
  const roomFirst={ammo:1,roomShot:true};
  assert.equal(ledgerFirst.ammo===0&&!ledgerFirst.roomShot,true);
  assert.equal(roomFirst.ammo===1&&roomFirst.roomShot,true);
});
test('settling a live reservation before fencing can spend the same round twice',()=>{
  let campaignAvailable=0,oldRoomMagazine=1,spent=0;
  campaignAvailable=oldRoomMagazine; // broken early settlement, old executor still active
  oldRoomMagazine--;spent++; // old shot commits after settlement
  assert.equal(campaignAvailable+oldRoomMagazine+spent,2); // initial total was one
});
test('campaign lock waiting for room which waits for same lock creates a wait cycle',()=>{
  const waits=new Map([['campaign-transaction','room-tick'],['room-tick','campaign-transaction']]);
  assert.equal(waits.get(waits.get('campaign-transaction')),'campaign-transaction');
});
