import assert from 'node:assert/strict';
import test from 'node:test';
import registry from '../../content/systems/public-2258.json' with {type:'json'};
import rules from '../../content/systems/npc-traffic.json' with {type:'json'};
import {systemProfiles} from './galaxy-sortie.mjs';
import {trafficProfile} from './traffic-profile.mjs';

test('each charted destination names a real, player-readable traffic profile',()=>{
  for(const {id,traffic} of registry.systems){
    assert.ok(Object.hasOwn(rules.profiles,traffic),'Unknown traffic profile for '+id);
    assert.equal(systemProfiles[id].traffic,traffic);
    const profile=trafficProfile(id);
    assert.equal(profile,rules.profiles[traffic]);
    assert.ok(profile.label.trim() && profile.activity.trim(),'Missing chart guidance for '+id);
    for(const [contract,weight] of Object.entries(profile.contracts)){
      assert.ok(Object.hasOwn(rules.contracts,contract) && Number.isFinite(weight) && weight>0,
        'Invalid '+contract+' contract weight for '+id);
    }
  }
});
