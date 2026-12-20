import assert from 'node:assert/strict';
import test from 'node:test';
import {LONG_ROW_CHARS,markLongRows} from './equipment-browser.js';

const row=(label,value)=>{
  const classes=new Set();
  return {classes,classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name)},
    querySelector:selector=>({textContent:selector==='dt'?label:value})};
};

test('sentence-valued stat rows are marked long, short numeric rows are not',()=>{
  const rows=[row('Base','400 m'),row('Mass','345 kg'),row('Intercept response','Tracks one inbound at a time. Switching across the ship takes longer.'),
    row('Ship fire','Automatically tracks ships attacking you and duel opponents.'),row('Damage to ships','8 HP'),
    row('Final Interception envelope','400 m')];
  markLongRows({querySelectorAll:()=>rows});
  assert.deepEqual(rows.map(entry=>entry.classes.has('is-long')),[false,false,true,true,false,false]);
  assert.ok(LONG_ROW_CHARS>10);
});

test('markLongRows tolerates a missing root and rows without cells',()=>{
  markLongRows(undefined);
  markLongRows({querySelectorAll:()=>[{classList:{toggle(){}},querySelector:()=>null}]});
});
