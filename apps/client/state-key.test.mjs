import test from 'node:test';
import assert from 'node:assert/strict';
import {stateKey,markStable} from './state-key.js';

test('equal values give equal keys, whatever the object identity', () => {
  const make = () => ({a: [1, 2.5, 'x', null, true], b: {c: 'd', e: [], f: {}}, g: -7, h: 2 ** 40});
  assert.equal(stateKey(make()), stateKey(make()));
  assert.equal(stateKey([make(), undefined, 3]), stateKey([make(), undefined, 3]));
});

test('every kind of change moves the key', () => {
  const base = {a: [1, 2, 3], b: {c: 'd'}, n: 1.5, t: true};
  const key = stateKey(base);
  const variants = [
    {...base, a: [1, 2, 4]}, {...base, a: [1, 2]}, {...base, a: [3, 2, 1]}, {...base, b: {c: 'e'}}, {...base, b: {d: 'c'}}, {...base, n: 1.25},
    {...base, t: false}, {...base, extra: 0}, {...base, n: null}, {...base, a: [[1, 2], 3]}, {...base, b: 'c:d'},
  ];
  for (const variant of variants) assert.notEqual(stateKey(variant), key, JSON.stringify(variant));
  assert.notEqual(stateKey('ab'), stateKey(['a', 'b']));
  assert.notEqual(stateKey([['a'], 'b']), stateKey(['a', ['b']]));
});

test('undefined and function members are ignored like JSON.stringify does', () => {
  assert.equal(stateKey({a: 1, b: undefined, c: () => 1}), stateKey({a: 1}));
});

test('a changed item deep inside a long list is noticed', () => {
  const items = Array.from({length: 500}, (_, i) => ({id: 'item-' + i, name: 'Outfit ' + i, stat: i / 3}));
  const key = stateKey(items);
  assert.equal(stateKey(structuredClone(items)), key);
  const edited = structuredClone(items); edited[417].stat += 0.01;
  assert.notEqual(stateKey(edited), key);
});

test('no collisions across many near-identical snapshots', () => {
  const seen = new Set();
  for (let i = 0; i < 20000; i++) seen.add(stateKey({credits: i, items: ['a', 'b'], note: 'n' + (i % 7)}));
  assert.equal(seen.size, 20000);
});

test('a stable object is hashed once and its key still moves when a different object is used', () => {
  const offers = markStable(Array.from({length: 300}, (_, i) => ({id: 'm' + i, brief: 'x'.repeat(200)})));
  const a = stateKey([offers, 1]), b = stateKey([offers, 1]);
  assert.equal(a, b);
  assert.notEqual(stateKey([offers, 2]), a);
  const other = markStable(structuredClone(offers)); other[299].brief += '!';
  assert.notEqual(stateKey([other, 1]), a);
  assert.equal(stateKey([markStable(structuredClone(offers)), 1]), a, 'an equal stable list gives an equal key');
});
