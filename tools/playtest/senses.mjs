// What a person in a cockpit keeps noticing beside the ship in the sight: the own hull and shield, a hit just taken, somebody behind on the
// radar, the collision line. And what the free fingers do about it: sidestep, brake, turn away and let the shield come back.
// Everything here comes from the screen (screen.mjs), as late as eyes are. Each ability can be left out, to measure what it changes.
export const ABILITIES=['clock','condition','repair','sidestep','collision','radar','pace','missile','beam','range','aim'];
// Needed by missions; no logged fight can score them. 'ward': turns back to a ship left behind.
// 'parts': shoots at the part of a big ship that an order or the job line names.
// 'area': goes back inside when the job panel says so. 'job': shoots the ship that the mission mark or the checklist names before any other.
export const FOR_MISSIONS=['ward','parts','area','job'];

// Seconds and shares as the project's average pilot has them (TRAITS.average of packages/sim/pilot-tactics.mjs and pilot-model.mjs).
const FEEL={radarGlance:2,notice:.5,breakHull:.3,breakShield:.05,backShield:.6,runLongest:14,runFar:2500,slowest:.12,spread:.5,band:.07,runRest:10,behind:1500,
  noticeMissile:.8,weaveAt:1.6,weaveFor:1.8,weaveTurn:.75,weaveRest:3,longHit:.6,
  // How long one side is held, and the pause after it. A held key gets an Aurora to 214 m/s sideways, short jabs to 61.
  stepFor:1.2,stepMore:1.8,stepRest:4,
  // Near enough is a distance of each pilot's own between these two. There a slow one (below this share of top speed) all but stops and the others
  // slow to a part of the speed they like. With the enemy out of view everybody slows down to turn: at speed the ship only circles around it.
  stands:.36,keepNear:900,keepFar:2300,standing:.08,near:.35,turning:.15};
/** The job on the screen asks to stop an enemy before it gets somewhere: every second away from it counts. */
export const againstTime=screen=>/\b(?:stop|disable|destroy|shoot|catch|intercept)\b[^.]*\bbefore\b/i.test(screen.line('dispatch'));
const AWAY={left:'KeyD',right:'KeyA',up:'KeyF',down:'KeyR'};

export function createSenses(random,able=new Set(ABILITIES),own={}){ // `own`: how these hands shoot, where it is not the usual way (skill.mjs `sure`)
  let lastSide='KeyA',was=null,glanced=-9,dodge=null,rest=0,ranAt=-99,line='';
  let nearest=Infinity,speed=0,most=0;
  let lining=-99,missile=null,away=null,weft=-99,hitFrom=null;
  // Some stand nearly still and shoot, others race through: one share of the ship's top speed for a pilot (logged fights: 161, 232 and 339 m/s at
  // the quarters, of 690).
  const liking=FEEL.slowest+FEEL.spread*random();
  const keep=FEEL.keepNear+(FEEL.keepFar-FEEL.keepNear)*random();
  const metres=label=>{const m=/([\d.]+) (km|m)\b/.exec(label);return m?+m[1]*(m[2]==='km'?1000:1):Infinity;};
  const me={hurtAt:-99,behind:null,crashAt:-99,running:null,
    /** Once for each look. */
    see(screen,time){
      const now=screen.own;
      if(now&&was&&now.shield+now.armor+now.hull<was.shield+was.armor+was.hull-1)me.hurtAt=time;
      was=now;
      // Hit again and again: since when.
      if(time-me.hurtAt>.5)hitFrom=null;else hitFrom??=time;
      // The mark of the missile that is locked on: how far, and how fast that number falls.
      const mark=screen.marks?.missile;
      if(!mark)missile=null;
      else{const range=metres(mark.label);if(!missile||range>missile.range+400)missile={from:time,range,at:time,speed:0};
        else if(time-missile.at>=.35){missile.speed=(missile.range-range)/(time-missile.at);missile.range=range;missile.at=time;}missile.mark=mark;}
      if(time-glanced>FEEL.radarGlance){glanced=time;nearest=Math.min(...screen.radar.filter(row=>row.type==='hostile').map(row=>row.range));me.behind=screen.radar.filter(row=>row.type==='hostile'&&!row.ahead&&row.range<FEEL.behind).sort((a,b)=>a.range-b.range)[0]??null;}
      speed=+(/([\d.]+) m\/s/.exec(screen.line('speed'))?.[1]??0);most=+(/([\d.]+) m\/s/.exec(screen.line('speedLimit'))?.[1]??0);
      const said=/COLLISION · [\d.]+ s · (\w+)/.exec(screen.line('collisionWarning'))?.[1]??'';
      if(said&&!line)me.crashAt=time;line=said;
    },
    /** Somebody shoots from behind, and it is not the ship in the sight. */
    get stalked(){return able.has('radar')&&!!me.behind&&was&&me.hurtAt>glanced-3;},
    /** The speed this pilot likes to fight at. Thrust below it, the brake above it, and nothing between: the ship keeps its speed by itself.
     *  Null without the ability. Near enough he slows down, and he does too while the enemy is out of view. */
    throttle(range=Infinity,unseen=false){
      if(!able.has('pace')||!(most>0))return null;
      const ranges=able.has('range'),near=ranges&&range<keep,liked=near?liking*FEEL.near:liking;
      if(ranges&&unseen)return speed>most*FEEL.turning?['KeyB']:[];
      if(near&&liking<FEEL.stands)return speed>most*FEEL.standing?['KeyB']:[];
      return speed<most*(liked-FEEL.band)?['KeyW']:speed>most*(liked+FEEL.band)?['KeyB']:[];
    },
    /** The mark is near the middle of the sight. */
    linesUp(time){if(able.has('aim'))lining=time;},
    get keepsMoving(){return able.has('pace');},
    /** Short bursts, from as far as the lead mark shows, and only while the mark is well inside the ring of the sight (1.24 degrees wide on
     *  the screen). The hand strays less than that ring: people of the fitting fights hit with two shots of three, from 1,400 m. */
    get sure(){return able.has('aim')?{wander:.7,fire:.8,far:3500,still:4,wind:6000,windFrom:2200,...own}:null;},
    /** Boosts only toward what is far away: people hardly do it in a fight. */
    get longWay(){return able.has('pace')?5000:2600;},
    /** Badly hurt: turns away until the shield is back, nobody is near any more, or it has taken too long. */
    breaksOff(screen,time){
      // Nobody leaves an enemy who is getting away to let a shield recover: only a ship about to be lost is worth that.
      const hurry=againstTime(screen);if(hurry&&me.running&&was&&(was.hull+was.armor)/200>FEEL.breakHull){me.running=null;ranAt=time;}
      if(!able.has('condition')||!was)return false;
      if(me.running){if(was.shield>=FEEL.backShield*100||nearest>FEEL.runFar||time-me.running>FEEL.runLongest){me.running=null;ranAt=time;}return !!me.running;}
      const frame=(was.hull+was.armor)/200,hurt=frame<=FEEL.breakHull||!hurry&&was.shield<=FEEL.breakShield*100&&frame<=.65;
      if(hurt&&time-me.hurtAt<2&&time-ranAt>FEEL.runRest)me.running=time;
      return !!me.running;
    },
    /** A missile is nearly there, or guns keep hitting: weaves sideways and up and down, with the nose still on the enemy, as the project's
     *  human model does. Says why while it does, or null. */
    weaves(time){
      if(away){if(time<away.until)return away.why;away=null;weft=time;}
      const go=why=>{away={from:time,until:time+FEEL.weaveFor,side:random()<.5,up:random()<.5,why};return why;};
      if(able.has('missile')&&missile&&time-missile.from>=FEEL.noticeMissile&&missile.speed>0&&missile.range<missile.speed*FEEL.weaveAt)return go('weaves away from the missile');
      if(able.has('beam')&&hitFrom!==null&&time-hitFrom>=FEEL.longHit&&time-weft>FEEL.weaveRest)return go('weaves out of the line of fire');
      return null;
    },
    /** The keys to hold: those the flying asks for, with a sidestep, and the brake when the ship is about to hit something. */
    keys(keys,time,fighting){
      if(able.has('collision')&&line&&time-me.crashAt>=FEEL.notice)return ['KeyB',...(AWAY[line]?[AWAY[line]]:[])];
      if(fighting&&away&&time<away.until){
        const turn=Math.floor((time-away.from)/FEEL.weaveTurn),lift=Math.floor((time-away.from)*.7/FEEL.weaveTurn);
        return [...keys,(turn%2===1)===away.side?'KeyA':'KeyD',(lift%2===1)===away.up?'KeyR':'KeyF'];}
      if(!able.has('sidestep')||!fighting)return keys;
      // A shot takes the ship's own sideways speed with it. Lining one up with nobody hitting: holds still.
      if(time-lining<.4&&time-me.hurtAt>1.5){dodge=null;return keys;}
      // It steps aside while the fire keeps coming.
      if(dodge&&time>=dodge.until){dodge=null;rest=time+FEEL.stepRest*(.5+random());}
      if(!dodge&&time>=rest&&time-me.hurtAt<3)dodge={key:random()<.8?(lastSide=lastSide==='KeyA'?'KeyD':'KeyA'):random()<.5?'KeyR':'KeyF',until:time+FEEL.stepFor+random()*FEEL.stepMore};
      return dodge?[...keys,dodge.key]:keys;
    },
  };
  return me;
}
