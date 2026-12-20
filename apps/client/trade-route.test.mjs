import test from 'node:test';
import assert from 'node:assert/strict';
import {bestRecordedSale} from './trade-route.mjs';

const record=(portId,systemId,bid,ask=30,stock=2)=>({portId,systemId,market:[{id:'seals',bid,ask,stock}]});
const source=record('station','epsilon',18,30);
test('best recorded spread uses the exact berth, remaining stock and an available buyer',()=>{
  const local=record('surface','epsilon',42),remote=record('harbor','new_harbor',42);
  const inaccessible=record('haven','hidden',95),unquoted=record('spur','meridian_spur',null);
  const known=[remote,inaccessible,unquoted,local];
  const sale=bestRecordedSale(source,known,id=>id!=='hidden');
  assert.equal(sale.destination,local);assert.equal(sale.profit,12);
  remote.market[0].bid=43;
  assert.equal(bestRecordedSale(source,known,id=>id!=='hidden').destination,remote);
  assert.equal(bestRecordedSale(record('station','epsilon',18,30,0),known,()=>true),undefined);
  assert.equal(bestRecordedSale(source,[source,record('low','epsilon',30),unquoted],()=>true),undefined);
  assert.equal(bestRecordedSale(source,[{...remote,market:[{id:'different',bid:80}]}],()=>true),undefined);
});
