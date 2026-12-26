// The mission node's optional `music` tag (docs/plans/music-score-plan.md 3.3): allowed values only, and the joined
// pilot's mission view carries it so the client's music director can override the mood it infers. Presentation only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionMusicTags,validateMissionDefinitions} from './mission-graph.mjs';
import {missionSystemView} from './mission-system.mjs';
import {definition,lineNode,rig} from './fleet-battle-fixture.mjs';

test('a node may tag its music mood; only the four moods are accepted',()=>{
  assert.deepEqual(missionMusicTags,['critical','tension','battle','calm','silent']);
  for(const music of missionMusicTags)assert.ok(validateMissionDefinitions([definition(lineNode({music}))]),music);
  assert.ok(validateMissionDefinitions([definition(lineNode())]),'the tag is optional');
  for(const music of ['disco','','Critical',3,null,{}])
    assert.throws(()=>validateMissionDefinitions([definition(lineNode({music}))]),/node music/,JSON.stringify(music));
});

test('the joined pilot sees the active node\'s music tag in the mission view; untagged nodes send nothing',()=>{
  const tagged=definition(lineNode({music:'critical'}));
  const {region,p,def}=rig(5,tagged);
  assert.equal(missionSystemView(region,p,[def]).active.music,'critical');
  const plain=rig(5);
  assert.equal('music' in missionSystemView(plain.region,plain.p,[plain.def]).active,false);
});
