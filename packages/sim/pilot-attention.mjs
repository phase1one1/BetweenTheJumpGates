// What the player model knows (pilot-model.mjs fight()). A player does not see every hostile the instant it exists: one ahead in the
// canopy is noticed after `noticeForward` seconds, one behind or off-screen only after `noticeBehind` (radar, a glance at the scanner),
// and one whose fire lands on the pilot after `noticeHit`. A missile lock shows on the HUD and is known after `noticeMissile`.
// The pilot reads its own shields and hull, and a ward's health, only every `glanceSeconds`; decisions use the last glance. After a kill
// or on arrival it takes `orientSeconds` to pick the next fight.
// It only reads what a player could see: positions of ships (the scanner), hits on the pilot and its ward (the HUD shows who fired), the
// shapes of nearby hulls (whose nose points at it). Every map is pruned to the live hostiles each tick.
const DEG=Math.PI/180,AIMED_RANGE=3000;// a hull lined up on the pilot within this range is a threat
// Keep a spotted attacker in mind between salvos. A hit does not reveal a target.
export const recentDefenseHit=(t,hitAt)=>t-hitAt<8;
export const DEFENSE_PRIORITY=3;
const noseOf=ship=>Number.isFinite(ship.yaw)?{x:Math.sin(ship.yaw)*Math.cos(ship.pitch??0),y:Math.sin(ship.pitch??0),z:Math.cos(ship.yaw)*Math.cos(ship.pitch??0)}:null;
/** Angle (radians) between `from`'s nose and the direction to `to`, or Math.PI when `from` has no heading. */
export function noseAngle(from,to){
  const nose=noseOf(from);if(!nose)return Math.PI;
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,range=Math.hypot(dx,dy,dz)||1;
  return Math.acos(Math.max(-1,Math.min(1,(nose.x*dx+nose.y*dy+nose.z*dz)/range)));
}
const health=ship=>(ship.hull??0)+(ship.armor??0)+(ship.shield??0),full=ship=>(ship.maxHull??0)+(ship.maxArmor??0)+(ship.maxShield??0);

/**
 * createAttention(params) -> {begin(t), observe({pilot,world,hostiles,wards,t}) -> {known, missile}, glance, record(id), orient(t), orienting(t)}.
 * With params.attention === false every live hostile is known at once (the old instant model) and the glance is read every tick.
 */
export function createAttention(params){
  const records=new Map();// hostile id -> {noticeAt, firedAtMe, firedAtWard, aimedSince}
  const instant=params.attention===false;
  let lastImpact=0,lastWorld=null,glancedAt=-Infinity,orientUntil=-Infinity,missileSince=null;
  const glance={shield:1,hull:1,ward:1,at:-Infinity};
  return {
    glance,
    record:id=>records.get(id),
    begin(t){records.clear();missileSince=null;lastImpact=0;lastWorld=null;glancedAt=-Infinity;orientUntil=instant?-Infinity:t+params.orientSeconds;},
    orient(t){if(!instant)orientUntil=Math.max(orientUntil,t+params.orientSeconds);},
    orienting:t=>t<orientUntil,
    observe({pilot,world,hostiles,wards=[],t,orders}){
      const scanning=instant||t-glancedAt>=params.glanceSeconds;
      if(scanning)orders?.glance(world);
      const ids=new Set(hostiles.map(ship=>ship.id)),wardIds=new Set(wards.map(ship=>ship.id));
      for(const id of records.keys())if(!ids.has(id))records.delete(id);
      // Fresh impacts (world.serial only grows, per world: a jump to another world starts the count again): who hit the pilot, who hit a ward.
      if(world!==lastWorld){lastWorld=world;lastImpact=0;}
      let newest=lastImpact;
      for(const impact of world.impacts??[]){
        if(!(impact.id>lastImpact))continue;
        newest=Math.max(newest,impact.id);
        const entry=records.get(impact.ownerId);
        if(!entry&&!ids.has(impact.ownerId))continue;
        const record=entry??records.set(impact.ownerId,{noticeAt:Infinity,firedAtMe:-99,firedAtWard:-99,aimedSince:null}).get(impact.ownerId);
        if(impact.targetId===pilot.id){record.firedAtMe=t;record.noticeAt=Math.min(record.noticeAt,t+(instant?0:params.noticeHit));}
        else if(wardIds.has(impact.targetId)){record.firedAtWard=t;record.wardId=impact.targetId;}
        if(orders?.guarded.has(impact.targetId)){record.hitGuardAt=t;record.guardId=impact.targetId;}
        if(orders?.allies.has(impact.targetId)){record.hitAllyAt=t;record.allyId=impact.targetId;}
        if(orders?.gridHit?.(impact))record.hitGridAt=t;
      }
      lastImpact=newest;
      const view=(params.viewDeg??50)*DEG,known=[];
      for(const ship of hostiles){
        const record=records.get(ship.id)??records.set(ship.id,{noticeAt:Infinity,firedAtMe:-99,firedAtWard:-99,aimedSince:null}).get(ship.id);
        const ahead=noseAngle(pilot,ship)<view;
        record.noticeAt=Math.min(record.noticeAt,instant?t:t+(ahead?params.noticeForward:params.noticeBehind));
        // A hull whose nose has stayed on the pilot within its gun range (a player watches the bandit line up).
        const range=Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z);
        // Only one the pilot can see (ahead) or that has just hit it: a bandit on the six that has not fired goes unseen.
        if(range<AIMED_RANGE&&noseAngle(ship,pilot)<8*DEG&&(ahead||t-record.firedAtMe<3))record.aimedSince??=t;else record.aimedSince=null;
        if(t>=record.noticeAt)known.push(ship);
      }
      // A missile locked on the pilot: the warning tone is heard after noticeMissile.
      const locked=(world.shots??[]).some(shot=>shot.kind==='missile'&&shot.lockId===pilot.id);
      if(locked)missileSince??=t;else missileSince=null;
      const missile=missileSince!==null&&t-missileSince>=(instant?0:params.noticeMissile);
      if(scanning){
        glancedAt=t;glance.at=t;
        glance.shield=(pilot.maxShield??0)>0?(pilot.shield??0)/pilot.maxShield:1;
        glance.hull=((pilot.hull??0)+(pilot.armor??0))/Math.max(1,(pilot.maxHull??0)+(pilot.maxArmor??0));
        glance.total=health(pilot)/Math.max(1,full(pilot));
        const ward=wards[0];glance.ward=ward?health(ward)/Math.max(1,full(ward)):1;
      }
      return {known,missile};
    }
  };
}
