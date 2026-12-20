// Mission storyboard, section 1: geometry facts. Pure functions over the node snapshot run.mjs takes at the moment a node starts
// (spawned groups at their authored positions, the player's start, the objective marker). Returns sentences with numbers and flags.
import {fleetFits,fleetWeapons} from '../../../packages/sim/faction-fleet.mjs';
import {MISSION_SIDE_SENSOR} from '../../../packages/sim/npc-engagement.mjs';

export const SENSOR_RANGE=MISSION_SIDE_SENSOR;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const pos=point=>point?[point.x,point.y,point.z]:null;
const m=value=>Math.round(value).toLocaleString('en-US').replace(/,/g,' ')+' m';
const at=point=>'('+point.map(Math.round).join(', ')+')';

/** Weapon of a hull from the fleet tables: {name, range} or null when the hull is unarmed (a freighter) or not in the tables. */
export function hullWeapon(hullId){
  const fit=fleetFits[hullId],weapon=fit?.weapon&&fleetWeapons[fit.weapon];
  return weapon?{name:weapon.name,range:weapon.range}:null;
}
/** The side a spawned group is on, as a word. */
export function sideOf(group){
  if(group.hostile)return 'hostile';
  if(group.ward)return 'ward';
  return group.invulnerable?'friendly, invulnerable':'friendly';
}

/**
 * Facts for one node snapshot. Returns {nodeId, lines:[string], flags:[string], groups:[...], pairs:[{a,b,distance}]}.
 * `flags` are the lines worth a designer's attention (they are repeated in the index as warnings). `helpers` lists the friendly-helper flags
 * ({group, invulnerable, text}); render.mjs turns one into a note when the friendly is invulnerable and scored nothing in the solo runs.
 */
export function geometryFacts(snapshot){
  const lines=[],flags=[],helpers=[],groups=snapshot.groups.map(group=>({...group,weapon:hullWeapon(group.hullId),side:sideOf(group)}));
  if(!groups.length)return {nodeId:snapshot.nodeId,lines,flags,helpers,groups,pairs:[]};
  const timed=snapshot.flown!==false,player=timed?pos(snapshot.player):null,marker=timed?pos(snapshot.marker):null,cruise=snapshot.player?.cruise;
  if(!timed)lines.push('This node is completed by teleport in the runs (it has no fight and must be flown unseen), so no player start is given.');
  else{
  const how=snapshot.player.how,start=snapshot.player.docked?'docked at '+(snapshot.player.portId??'its berth')+' '+at(player):how?.startsWith('gate')?'in flight '+at(player)+', arriving through the '+how:'in flight at '+at(player);
  let head='The player starts '+start+'.';
  if(marker){
    const gap=dist(player,marker),seconds=cruise?gap/cruise:null;
    head+=' The objective marker is '+m(gap)+' away'+(seconds?'; at the starter fit\'s top speed of '+Math.round(cruise)+' m/s that is about '+Math.round(seconds)+' s of straight flight, before acceleration and turning':'')+'.';
  }
  lines.push(head);}
  const byName=new Map(groups.map(group=>[group.group,group]));
  for(const group of groups){
    const parts=[];
    const noun=(group.count>1?group.count+' x ':'')+(group.hullId??'ship')+(group.name?' "'+group.name+'"':'');
    parts.push('Group '+group.group+': '+noun+', '+group.side+(group.role?' '+group.role:'')+(group.durability?', '+group.durability+' total hull, armour and shield':'')+'.');
    parts.push(group.weapon?'Armed with '+group.weapon.name+' (range '+m(group.weapon.range)+').':'Unarmed.');
    const p=group.position;
    parts.push('Starts at '+at(p)+(player?', '+m(dist(p,player))+' from the player\'s start'+(marker?' and '+m(dist(p,marker))+' from the marker':''):'')+'.');
    if(group.attackGroup)parts.push('It attacks group '+group.attackGroup+'.');
    if(group.route){
      const length=dist(p,group.route.destination),seconds=group.route.speed?length/group.route.speed:null;
      parts.push('Route: '+m(length)+' to '+at(group.route.destination)+' at '+group.route.speed+' m/s'+(seconds?' ('+Math.round(seconds)+' s)':'')+'.');
    }
    lines.push(parts.join(' '));
  }
  const pairs=[];
  for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++)pairs.push({a:groups[i].group,b:groups[j].group,distance:Math.round(dist(groups[i].position,groups[j].position))});
  if(pairs.length)lines.push('Distances at spawn: '+pairs.map(pair=>pair.a+' to '+pair.b+' '+m(pair.distance)).join('; ')+'.');
  // Weapon reach and sensors.
  for(const a of groups){
    if(!a.weapon)continue;
    for(const b of groups){
      if(a===b||a.hostile===b.hostile)continue;
      const d=dist(a.position,b.position);
      if(d<=a.weapon.range)lines.push('The '+a.group+' ship'+(a.count>1?'s spawn':' spawns')+' '+m(d)+' from '+b.group+', inside its '+m(a.weapon.range)+' '+a.weapon.name+': '+(a.hostile?'it can shoot at '+b.group+' from the first second.':b.group+' is in reach of '+a.group+' from the first second.'));
    }
  }
  for(const friend of groups.filter(g=>!g.hostile&&!g.ward&&g.weapon)){
    for(const foe of groups.filter(g=>g.hostile)){
      const d=dist(friend.position,foe.position);
      if(d>SENSOR_RANGE)continue;
      const wardTarget=foe.attackGroup&&byName.get(foe.attackGroup)?.ward;
      lines.push(friend.group+' starts '+m(d)+' from '+foe.group+', inside the '+m(SENSOR_RANGE)+' sensor: '+friend.group+' will take '+foe.group+' as its target'+(friend.weapon&&d<=friend.weapon.range?' and can already fire on it':'')+'.');
      if(wardTarget){const text=nodeTag(snapshot)+friend.group+' starts inside sensor range ('+m(d)+') of '+foe.group+', which attacks the ward '+foe.attackGroup+': the player may not be needed.';flags.push(text);helpers.push({group:friend.group,invulnerable:!!friend.invulnerable,earned:!!friend.attackGroup,text});}
    }
  }
  // Who gets to the target first.
  for(const foe of groups.filter(g=>g.hostile&&g.attackGroup&&byName.has(g.attackGroup))){
    if(!player)break;
    const target=byName.get(foe.attackGroup),dFoe=dist(foe.position,target.position),dPlayer=dist(player,target.position);
    if(dFoe<dPlayer){
      const reach=foe.weapon?Math.max(0,dFoe-foe.weapon.range):dFoe;
      lines.push(foe.group+' starts '+m(dFoe)+' from its target '+target.group+', the player '+m(dPlayer)+' from it: '+foe.group+' needs to close only '+m(reach)+' to open fire'+(cruise?', the player about '+Math.round(dPlayer/cruise)+' s of straight flight just to reach '+target.group+'.':'.'));
      flags.push(nodeTag(snapshot)+foe.group+' spawns closer to its target '+target.group+' ('+m(dFoe)+') than the player can be ('+m(dPlayer)+'): the ward is under fire before the player arrives.');
    }
  }
  return {nodeId:snapshot.nodeId,lines,flags,helpers,groups,pairs};
}
const nodeTag=snapshot=>'['+snapshot.nodeId+'] ';
