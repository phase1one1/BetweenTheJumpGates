// Mission groups own orders and outcomes. The carrier owns inventory, including
// losses. Only ships that have actually left a bay join world.traffic.
import {beginLaunch,deckFor,launchNext,loseFighter,tickDeck} from './carrier-deck.mjs';
import {shouldJumpOut} from './mission-withdraw.mjs';
import {markMissionDeparted} from './jump-fx.mjs';

const live=ship=>ship&&ship.hull>0&&!ship.destroyed&&!ship.disabled&&!ship.crippled;
const parentOf=(world,run,record)=>{
  const group=run.groups[record.config.carrierGroup];
  return group?.systemId===record.systemId&&world.traffic.find(ship=>ship.id===group.ids[0]);
};
const leaving=parent=>parent.missionRecall||parent.missionDepart||parent.missionRetiring||parent.missionWithdrawing||
  parent.missionDeparted||parent.missionGateRun||parent.missionGateDone||parent.missionVortex?.kind==='depart'||shouldJumpOut(parent);

export function queueWing(region,run,record){
  if(!record?.config?.carrierGroup||record.skipped||record.pendingLaunch?.length)return;
  const parent=parentOf(region.get(record.systemId),run,record);
  if(!live(parent)||leaving(parent))return;
  const deck=deckFor(parent);
  if(!deck||deck.recalling)return;
  const count=record.config.ships.reduce((total,spec)=>total+(spec.count??1),0);
  const pending=deck.slots.flatMap(({state,id},index)=>{
    if(index>=count)return [];
    // A relaunch order may arrive after the first landing while the other
    // fighter is still inbound. Keep that bay queued until it lands or is lost.
    const returning=state==='flying'&&region.get(record.systemId).traffic.some(s=>s.id===id&&live(s)&&s.missionRecoverGroup===parent.missionGroup);
    return state==='ready'||state==='service'||returning?[index]:[];
  });
  if(pending.length){
    run.groups[record.config.carrierGroup].carrierWing=record.config.group;
    record.pendingLaunch=pending;
    record.sortie=(record.sortie??0)+1;
  }
}

// A real exit order has priority over fresh launches. A late survivor that
// cannot reach the bay takes the normal fallback after recoveryTarget's limit.
export function holdForWing(parent,order){
  const deck=parent.carrierDeck;
  if(!deck||!live(parent)||!deck.slots.some(slot=>slot.state==='flying'))return false;
  deck.recalling=true;
  parent.missionRecall??=order;
  Object.assign(parent,{status:'Recovering fighters',aggressor:null,npcTarget:null,alertSeconds:0,speed:0,vx:0,vy:0,vz:0});
  return true;
}

function reconcile(world,parent,deck){
  for(const [index,slot] of deck.slots.entries()){
    if(slot.state!=='flying')continue;
    const fighter=world.traffic.find(ship=>ship.id===slot.id);
    if(!live(fighter)||fighter.missionRetiring&&!fighter.missionRecoverGroup){
      // The wreck may already have been pruned on an ended run.
      loseFighter(parent,{carrierId:parent.id,carrierSlot:index,id:slot.id});
    }else if(deck.recalling&&!fighter.missionRetiring){
      fighter.missionDepart=true;
      fighter.missionRecoverGroup=parent.missionGroup;
    }
  }
}

// Only an embarked wing travels with its carrier. A failed rendezvous stays
// a lost slot. Its retiring craft leaves the scene without earning a crossing.
export function transferWing(source,run,record,parent,systemId){
  const wing=run.groups[record.carrierWing];
  if(!record.carrierWing||!wing)return;
  const deck=deckFor(parent);
  reconcile(source,parent,deck);
  if(deck.slots.some(slot=>slot.state==='flying'))throw Error('Recall the fighters before jumping the carrier.');
  for(const row of Object.values(wing.outcomes??{}))delete row.exit;
  for(const ship of source.traffic){
    if(ship.carrierId!==parent.id||!live(ship)||!ship.missionRetiring)continue;
    markMissionDeparted(ship);
    const row=(wing.outcomes??={})[ship.id]??={id:ship.id,hull:ship.hull};
    Object.assign(row,{despawned:true,departed:true,exit:ship.missionExit});
  }
  delete wing.pendingLaunch;
  delete parent.missionRecall;
  deck.recalling=false;
  wing.systemId=wing.config.systemId=systemId;
  delete wing.config.returnPortId;
}

function launch(world,parent,record,spawn){
  const {config,pendingLaunch}=record;
  const fighter=launchNext(parent,(index,point,hullId)=>{
    if(!pendingLaunch.includes(index))return null;
    const spec=config.ships.flatMap(s=>Array(s.count??1).fill(s))[index];
    if(spec.hullId!==hullId)return null;
    const prior=record.ids[index];
    const craft=spawn(world,record,spec,index,point);
    if(prior&&record.outcomes)delete record.outcomes[prior];
    record.ids[index]=craft.id;
    return beginLaunch(parent,craft,point);
  },world);
  if(!fighter)return;
  pendingLaunch.splice(pendingLaunch.indexOf(fighter.carrierSlot),1);
  if(!pendingLaunch.length)delete record.pendingLaunch;
}

export function stepMissionDecks(region,run,dt,spawn){
  for(const record of Object.values(run.groups)){
    if(!record.config?.carrierGroup||record.skipped)continue;
    const world=region.get(record.systemId),parent=parentOf(world,run,record);
    if(!live(parent)){
      delete record.pendingLaunch;
      if(!record.ids.length)record.skipped=true;
      for(const fighter of world.traffic){
        if(record.ids.includes(fighter.id)&&live(fighter)&&!fighter.missionRetiring)fighter.missionDepart=true;
      }
      continue;
    }
    const deck=tickDeck(parent,dt);
    if(!deck)continue;
    reconcile(world,parent,deck);
    if(record.pendingLaunch?.some(i=>deck.slots[i]?.state==='lost')){
      record.pendingLaunch=record.pendingLaunch.filter(i=>deck.slots[i]?.state!=='lost');
      if(!record.pendingLaunch.length)delete record.pendingLaunch;
    }
    if(run.stage!=='active'||leaving(parent))delete record.pendingLaunch;
    // An embarked wing cannot launch on the opposite side of its staged carrier.
    if(record.pendingLaunch?.length&&!!parent.missionHostile===!!record.config.hostile&&!parent.inTransit&&!parent.missionGateIncoming&&!parent.missionGateArrive&&!parent.missionVortex)
      launch(world,parent,record,spawn);
  }
}

