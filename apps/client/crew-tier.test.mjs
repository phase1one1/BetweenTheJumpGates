import test from 'node:test';
import assert from 'node:assert/strict';
import {crewBoardingOddsText,crewTierLabel,crewTierShort} from './crew-tier.mjs';
import {createWorld,snapshot} from '../../packages/sim/flight.mjs';
import {member} from '../../packages/sim/faction-fleet.mjs';
import {commissionCaptain} from '../../packages/sim/npc-captains.mjs';

test('every crew tier has a card line and a short label; ships without a tier show nothing',()=>{
  const lines=['green','standard','veteran','elite','champion'].map(captainTier=>crewTierLabel({captainTier}));
  assert.deepEqual(lines,['Green crew','Standard crew','Veteran crew','Elite crew','Champion captain']);
  assert.deepEqual(['green','standard','veteran','elite','champion'].map(captainTier=>crewTierShort({captainTier})),['Green','Standard','Veteran','Elite','Champion']);
  assert.equal(crewTierLabel({championKey:'x'}),'Champion captain');
  assert.equal(crewTierLabel({}),'');assert.equal(crewTierShort({captainTier:'bogus'}),'');
});

test('the flight contact card reads fractional Rare and Unique odds for real crew and named prizes',()=>{
  const world=createWorld('new_harbor');
  for(const tier of ['green','standard','veteran']){
    const ship=member('odds-'+tier,'salt-jackal','Test raider');
    commissionCaptain(ship,'pirate',undefined,tier,world.systemId);
    world.traffic.push(ship);
  }
  const frame=snapshot(world);
  assert.equal(crewBoardingOddsText(frame.traffic.find(row=>row.id==='odds-green')),'Boarding rewards: 8% Rare');
  assert.equal(crewBoardingOddsText(frame.traffic.find(row=>row.id==='odds-standard')),'Boarding rewards: 15.5% Rare · 0.475% Unique · 0.025% Elite Unique');
  assert.equal(crewBoardingOddsText(frame.traffic.find(row=>row.id==='odds-veteran')),'Boarding rewards: 20.5% Rare · 1.425% Unique · 0.075% Elite Unique');
  assert.equal(crewBoardingOddsText(frame.targets.find(row=>row.championKey==='salt-jackal-prize')),'Boarding rewards: 32.5% Rare · 7.125% Unique · 0.375% Elite Unique');
});
