import test from 'node:test';
import assert from 'node:assert/strict';
import {isOffscreen, selectOffscreenCues, offscreenCountText, OFFSCREEN_HOSTILE_CAP, secondaryRoleIds} from './offscreen-cap.mjs';

const ship = (id, meters, over = {}) => ({id, offscreen: true, hostile: true, meters, ...over});

test('few off-screen contacts are all kept (ordinary flights unchanged)', () => {
  const items = [ship('a', 900), ship('b', 100, {hostile: false}), ship('c', 5000)];
  const pick = selectOffscreenCues(items);
  assert.equal(pick.hidden, 0);
  assert.deepEqual([...pick.show].sort(), ['a', 'b', 'c']);
});

test('a fleet battle keeps the 3 nearest hostiles plus priority ships, and counts the rest', () => {
  const items = Array.from({length: 20}, (_, i) => ship('h' + i, 1000 + i * 100));
  items.push(ship('objective', 99999), ship('marked', 88888), ship('friend', 50, {hostile: false}));
  const pick = selectOffscreenCues(items, ['objective', 'marked']);
  assert.deepEqual([...pick.show].sort(), ['h0', 'h1', 'h2', 'marked', 'objective']);
  assert.equal(pick.hidden, 20 - OFFSCREEN_HOSTILE_CAP + 1); // 17 hostiles and the far-closer friendly are folded away
  assert.equal(pick.hiddenIds.has('friend'), true);
  assert.equal(offscreenCountText(pick.hidden), '+18 off-screen');
});

test('on-screen ships always keep their bracket and are never counted', () => {
  const items = [...Array.from({length: 10}, (_, i) => ship('h' + i, 500 + i)), ship('near', 10, {offscreen: false})];
  const pick = selectOffscreenCues(items);
  assert.equal(pick.show.has('near'), true);
  assert.equal(pick.hidden, 7);
});

test('count label is empty when nothing is hidden', () => {
  assert.equal(offscreenCountText(0), '');
});

test('isOffscreen follows the HUD safe area', () => {
  assert.equal(isOffscreen({x: 640, y: 360}, 1280, 720), false);
  assert.equal(isOffscreen({x: 640, y: 360, behind: true}, 1280, 720), true);
  assert.equal(isOffscreen({x: 10, y: 360}, 1280, 720), true);
  assert.equal(isOffscreen(null, 1280, 720), false);
});

const roleShip = (id, meters, role = {}, offscreen = false) => ship(id, meters, {
  point: {x: 640, y: 360}, offscreen, ship: {name: 'Fighter', missionRole: 'target', ...role},
});

test('an entire defense wing can share one visible target caption',()=>{
  const items=Array.from({length:12},(_,i)=>roleShip(i,100+i,{missionAction:'Drive off'}));
  const {show}=selectOffscreenCues(items);
  const secondary=secondaryRoleIds(items,show,[],items.length);
  assert.equal(show.size,12);
  assert.deepEqual([...show].filter(id=>!secondary.has(id)),[0]);
});

test('small fights keep full labels, larger fights prefer the nearest visible ship to a closer edge arrow', () => {
  const items = [roleShip('edge', 50, {}, true), roleShip('far', 800), roleShip('near', 500), roleShip('last', 900)];
  const {show} = selectOffscreenCues(items);
  assert.deepEqual(secondaryRoleIds(items, show, [], 5), new Set());
  assert.deepEqual(secondaryRoleIds(items, show, [], 6), new Set(['edge', 'far', 'last']));
});

test('priority ships, wards, distinct names, roles and objective tags retain full labels', () => {
  const items = [
    roleShip('lead', 100), roleShip('marked', 200), roleShip('other', 300), roleShip('unique', 400, {name: 'Cruiser'}),
    roleShip('board', 500, {missionAction: 'Board'}), roleShip('ally', 600, {missionRole: 'protect'}),
    roleShip('ward', 700, {missionRole: 'protect', wardState: 'near'}),
  ];
  assert.deepEqual(secondaryRoleIds(items, selectOffscreenCues(items).show, ['marked'], items.length), new Set(['other']));
});

test('unprojected and folded contacts cannot take the full label from a visible edge arrow', () => {
  const items = [roleShip('far', 600, {}, true), roleShip('near', 500, {}, true), roleShip('hidden', 50, {}, true),
    {...roleShip('missing', 30), point: null}];
  assert.deepEqual(secondaryRoleIds(items, new Set(['missing', 'near', 'far']), [], 8), new Set(['far']));
});
