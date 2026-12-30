// Every step a pilot flies says what to do in one line (`instruction`, mission-instruction.mjs), and the lines keep to their rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {readableInstruction} from './mission-instruction.mjs';
import {leafObjectives} from './mission-detection.mjs';

const flown=definition=>Object.entries(definition.nodes).filter(([,node])=>node.objective.type!=='choice');
const live=missionDefinitions.filter(row=>!row.retired&&!row.contract);
const missing=definition=>flown(definition).filter(([,node])=>!readableInstruction(node.instruction)).map(([id])=>definition.id+'.'+id);
// Temporary: chapter 5 missions other agents are rewriting on their own branches. Delete the list once those are merged.

test('every flown step of every live mission has an instruction',()=>{
  assert.ok(live.length>40);
  assert.deepEqual(live.flatMap(missing),[]);
});
test('an instruction starts with a verb, ends its sentence, is not the story title, and its distances and times are the objective’s',()=>{
  const verbs=/^(Attack|Board|Buy|Carry|Come|Cut|Destroy|Disable|Dock|Find|Fly|Follow|Get|Go|Hide|Hold|Join|Jump|Keep|Land|Lead|Leave|Listen|Look|Mark|Mine|Move|Protect|Reach|Return|Run|Scan|Select|Shoot|Stay|Stop|Take|Turn|Undock|Wait|Watch|You could)\b/;// "You could": an offer the pilot may leave
  for(const definition of live)for(const [id,node] of flown(definition)){
    const text=node.instruction,at=definition.id+'.'+id;
    if(!text)continue;
    assert.match(text,verbs,at);assert.match(text,/[.]$/,at);
    assert.notEqual(text.replace(/\.$/,''),node.title,at);
    const leaves=leafObjectives(node.objective),numbers=new Set(leaves.flatMap(item=>[item.radius,item.maxSpeed??25,item.seconds,item.duration,item.cover?.radius,item.cover?.within,item.detectionRadius]).filter(Number.isFinite));
    for(const [,digits] of text.matchAll(/([\d,]+) (?:m|m\/s|seconds)\b/g)){
      const value=Number(digits.replace(',',''));
      assert.ok(numbers.has(value)||node.text.replaceAll(',','').includes(String(value))||[6,150].includes(value),at+': '+value+' is not in the objective');
    }
  }
});
