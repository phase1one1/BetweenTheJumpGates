// The original two trigger slots retain their saved magazine and HUD fields.
// Additional sockets have independent magazines, trigger cycles and tracking.
export function mountMagazine(pilot,fit,weapon){
  if(!weapon.ammo)return 0;
  return weapon.mountId===fit.secondary?.mountId ? pilot.ammo ?? 0 : pilot.mountAmmo?.[weapon.mountId] ?? 0;
}

export function setMountMagazine(pilot,fit,weapon,amount){
  if(!weapon.ammo)return;
  const count=Math.max(0,Math.min(weapon.rounds,Math.trunc(amount)));
  if(weapon.mountId===fit.secondary?.mountId)pilot.ammo=count;
  else (pilot.mountAmmo??={})[weapon.mountId]=count;
}

function mountState(pilot,weapon){
  const controls=pilot.weaponControls??={};
  if(controls[weapon.mountId]?.weaponId!==weapon.id){
    controls[weapon.mountId]={weaponId:weapon.id,cooldown:0,chargeProgress:0,chargeTripped:false,lockTarget:null,lockProgress:0};
  }
  return controls[weapon.mountId];
}

class TriggerControl {
  constructor(pilot,fit,weapon){
    this.pilot=pilot;
    this.fit=fit;
    this.weapon=weapon;
    if(weapon.mountId===fit.secondary?.mountId){
      this.state=pilot;this.timer='kineticCooldown';
    }else if(weapon.mountId===fit.primary?.mountId){
      this.state=pilot;this.timer='energyCooldown';
    }else{
      this.state=mountState(pilot,weapon);this.timer='cooldown';
    }
    // The legacy secondary can burst while the primary is already in a burst of its own.
    this.burstState=this.timer==='kineticCooldown' && weapon.burstShots>1 ? mountState(pilot,weapon) : this.state;
  }
  get ammo(){return mountMagazine(this.pilot,this.fit,this.weapon);}
  set ammo(count){setMountMagazine(this.pilot,this.fit,this.weapon,count);}
  get cooldown(){return this.state[this.timer]??0;}
  set cooldown(seconds){this.state[this.timer]=seconds;}
  get chargeProgress(){return this.state.chargeProgress??0;}
  set chargeProgress(value){this.state.chargeProgress=value;}
  get chargeTripped(){return !!this.state.chargeTripped;}
  set chargeTripped(value){this.state.chargeTripped=value;}
  get lockProgress(){return this.state.lockProgress??0;}
  set lockProgress(value){this.state.lockProgress=value;}
  get burstLeft(){return this.burstState.burstLeft??0;}
  set burstLeft(value){this.burstState.burstLeft=value;}
  get burstTimer(){return this.burstState.burstTimer??0;}
  set burstTimer(value){this.burstState.burstTimer=value;}
  get lockTarget(){return this.state.lockTarget??null;}
  set lockTarget(value){this.state.lockTarget=value;}
}

export function mountControl(pilot,fit,weapon){
  return new TriggerControl(pilot,fit,weapon);
}
