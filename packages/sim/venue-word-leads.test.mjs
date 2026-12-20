// Word of mouth, who to ask next: real regulars, real ports and real word, through the real view (missionSystemView).
import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {portById} from './port-services.mjs';
import {venueRegular} from './venue-cast.mjs';
import {defaultWordCatalogue} from './venue-word-core.mjs';
import {checkVenueWord} from './venue-word-validation.mjs';

function setup({year=2258}={}){
  const region=createRegion(),first=region.get('epsilon');attachMissionRewardAdapter(region);region.missionOnline=new Set(['seat-p']);
  addPilot(first,'p','Pilot');const pilot=first.pilots.get('p');pilot.legalId='seat-p';
  initializeMissionSystem(region,missionDefinitions);region.missionGraph.year=year;
  const dock=portId=>{const port=portById.get(portId);for(const world of region.values())world.pilots.delete('p');region.get(port.systemId).pilots.set('p',pilot);Object.assign(pilot,{docked:true,portId,systemId:port.systemId});};
  return {region,pilot,dock,order:fields=>missionOrder(region,pilot,fields,missionDefinitions),word:()=>missionSystemView(region,pilot,missionDefinitions).venue.word};
}
const bars=[...portById.values()].filter(port=>port.services?.bar?.venue&&venueRegular(port.services.bar.venue));

test('no bar is empty: in every season each regular has word of their own or names somebody who does',()=>{
  for(const year of [2258,2259,2260,2261,2262]){
    const env=setup({year});
    for(const port of bars){
      env.dock(port.id);
      const regular=venueRegular(port.services.bar.venue).name,word=env.word();
      const own=word.pieces?.some(piece=>piece.from===regular&&!piece.heard);
      assert.ok(own||word.lead?.from===regular,year+' '+regular);
      assert.ok(!(own&&word.lead),regular+' talks about their own news first');
      for(const row of [word.lead,...word.seeks??[]].filter(Boolean)){
        assert.notEqual(row.portId,port.id);assert.ok(row.system&&Number.isInteger(row.hops));assert.doesNotMatch(row.line??'',/[{}]|undefined/);
      }
    }
  }
});

test('the person a regular names really has that word to tell; once heard, the regular sends you somewhere else; looking saves nothing',()=>{
  const env=setup(),home='farpoint_relay-port';
  env.dock(home);
  const before=JSON.stringify(env.pilot.account),lead=env.word().lead;
  assert.equal(JSON.stringify(env.pilot.account),before);
  assert.ok(lead.line.includes(lead.name)&&lead.line.includes(lead.place));
  env.dock(lead.portId);
  const fresh=env.word().pieces.filter(piece=>piece.from===lead.name&&!piece.heard);
  assert.ok(fresh.length,'there is something to hear');
  for(const piece of fresh)assert.equal(env.order({action:'wordHear',piece:piece.id}),true);
  env.dock(home);
  assert.notEqual(env.word().lead?.name,lead.name);
});

test('a buyer says what they want: first who to ask, then the other side, then where it is settled, then the card replaces it',()=>{
  const env=setup(),mirello=()=>{env.dock('selari_crossing-port');return env.word();},seek=()=>mirello().seeks?.find(row=>/Ragesh/.test(row.about));
  const first=seek();
  assert.ok(first.credits>0&&first.name);
  assert.doesNotMatch(mirello().lead.line,/Ragesh/,'the two cards never name the same story');
  const ids=['ragesh-seized','ragesh-invited'],speakerOf=id=>defaultWordCatalogue.venueWord.find(piece=>piece.id===id).from;
  for(const id of ids){
    const row=seek();assert.ok(ids.some(other=>speakerOf(other)===row.name),'still somebody to hear');
    env.dock(bars.find(port=>port.services.bar.venue.contacts.some(contact=>contact.name===speakerOf(id))).id);
    assert.equal(env.order({action:'wordHear',piece:id}),true);
  }
  const proof=seek();
  assert.equal(proof.settle,true);assert.equal(proof.systemId,'vesari_gate');assert.equal(proof.name,undefined);
  for(const id of ids)env.pilot.account.word.held[id].settled=true;
  assert.equal(seek(),undefined);
  assert.ok(mirello().tells.some(row=>row.piece==='ragesh-seized'),'now it can be sold');
});

test('content: a new piece without a subject, or a line that names nobody, is reported',()=>{
  const broken=change=>{const cat={...defaultWordCatalogue,leadLines:{...defaultWordCatalogue.leadLines},wordAbout:{...defaultWordCatalogue.wordAbout}};change(cat);return checkVenueWord(cat,{missions:missionDefinitions}).map(row=>typeof row==='string'?row:JSON.stringify(row)).join('\n');};
  assert.equal(broken(()=>{}),'');
  assert.match(broken(cat=>{delete cat.wordAbout['sealed-crates'];}),/sealed-crates/);
  assert.match(broken(cat=>{cat.leadLines['Sera Imani']='Go somewhere.';}),/Sera Imani/);
  assert.match(broken(cat=>{cat.leadLines['Sera Imani']='{person} {about} {planet}';}),/planet/);
});
