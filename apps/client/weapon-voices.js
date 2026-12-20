import {weaponClass,weaponMass} from './weapon-feel.mjs';
import {bucketMass,impactRecipe,massBucket,renderWeaponCue,soundRecipe} from './weapon-audio.mjs';
import {dbToGain,fireSampleEvent,fireTier,hitTarget,hitTier,ownSpace,targets,variation,weaponCategory} from './audio-mix.mjs';

// Seeds for the noise in each rendered variant: every voice has three, played round-robin, and each play also
// gets +-3% pitch and +-1.5 dB (variation()), so no two shots of a weapon are the same waveform.
export const variantSeeds=[17,41,73];

// Plays the layered weapon recipes through the output stage. Buffers are rendered lazily, one set of variants per
// (class, mass bucket), levelled to the weapon's tier target, and shared by every shot.
export function createWeaponVoices(context,stage,engine,{rate=22050,random=Math.random}={}){
  const sets=new Map(),last=new Map(),next=new Map();
  function variantsOf(key,recipe,target){
    let set=sets.get(key);
    if(!set){
      set=variantSeeds.map((seed,index)=>engine.levelledWave(key+'#'+index,renderWeaponCue(recipe,rate,seed),rate,target));
      sets.set(key,set);
    }
    return set;
  }
  // `space` is the spatial result for this listener ({gain, cutoff, pan}); ownSpace for your own shots.
  function play(key,recipe,target,category,space,gap,own=true,pitch=1){
    if(!(space.gain>.01))return false;
    const now=context.currentTime,gapKey=key+(own?'#own':'');
    if(now-(last.get(gapKey)??-Infinity)<gap)return false;
    last.set(gapKey,now);
    const set=variantsOf(key,recipe,target),index=((next.get(gapKey)??-1)+1)%set.length;
    next.set(gapKey,index);
    const v=variation(random);
    stage.play(set[index],{category,gain:dbToGain(v.gainDb)*space.gain,rate:v.rate*pitch,cutoff:space.cutoff,pan:space.pan,background:!own});
    return true;
  }
  function pointDefenseGun(space=ownSpace,pitch=1,own=true){
    if(space.gain>.01 && engine.canPlay('fire.pd.gun'))return engine.play('fire.pd.gun',{space,pitch,own});
    return play('fire:minigun',soundRecipe('minigun',0),targets.pointDefense,'weaponLight',space,.06,own,pitch);
  }
  return {
    pointDefenseGun,
    fire(weapon,space=ownSpace,weaponId=undefined,own=true){
      const pitch=weapon?.signatureFx?.sound?.pitch??1;
      if(weapon?.pointDefense)return weapon.primitive==='beam'
        ?engine.play('fire.pd.laser',{space,pitch,own}):pointDefenseGun(space,pitch,own);
      const cls=weaponClass(weapon),bucket=massBucket(weaponMass(weapon)),tier=fireTier(cls,bucket);
      // Catalogue-specific voices take precedence over the generic class recipe.
      const clip=fireSampleEvent(cls,bucket,weapon?.baseWeaponId??weaponId);
      if(clip && space.gain>.01 && engine.canPlay(clip))return engine.play(clip,{space,pitch,own});
      return play('fire:'+cls+':'+bucket,soundRecipe(cls,bucketMass(bucket)),targets.fire[tier],weaponCategory(tier),space,own?.04:.07,own,pitch);
    },
    // mode: 'you' (you are hit), 'out' (your hit lands), 'near' (two other ships close to you).
    impact(weapon,mode='you',space=ownSpace){
      const type=weapon?.damageType??'particle',bucket=massBucket(weaponMass(weapon)),tier=hitTier(bucket);
      return play('hit:'+type+':'+bucket+':'+mode,impactRecipe(type,bucketMass(bucket)),hitTarget(tier,mode)+targets.hitVoiceOffset,'impact',space,.06,mode!=='near');
    },
    tierOf(weapon){return fireTier(weaponClass(weapon),massBucket(weaponMass(weapon)));},
    hitTierOf(weapon){return hitTier(massBucket(weaponMass(weapon)));},
    get rendered(){return sets.size;},
  };
}
