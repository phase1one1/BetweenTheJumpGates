import {eliteShieldRecoveryFactor} from './elite-weapon-runtime.mjs';

const QUIET_SECONDS=10,RECOVERY_PER_SECOND=.01;

// Call only after real damage. An armor or hull hit while the screen is
// down postpones recovery too. Keep any longer suppression already applied.
export function delayNpcShields(ship){
  if(!ship.account&&ship.maxShield>0)
    ship.shieldDelay=Math.max(QUIET_SECONDS,Number.isFinite(ship.shieldDelay)?ship.shieldDelay:0);
}

export function rechargeNpcShields(ships,dt){
  if(!Number.isFinite(dt)||dt<=0)return;
  for(const ship of ships){
    if(!(ship.maxShield>0&&ship.shield<ship.maxShield&&ship.hull>0)||!Number.isFinite(ship.maxShield)||
      !Number.isFinite(ship.shield)||ship.account||ship.disabled||ship.destroyed||ship.crippled||
      ship.inTransit||ship.docked||ship.jump||ship.withdrawal==='transit'||ship.shieldRestartRemaining>0)continue;
    // A damaged legacy ship with no timer starts its quiet period on load.
    // On the boundary tick, only the part after the delay earns charge.
    const delay=Number.isFinite(ship.shieldDelay)?Math.max(0,ship.shieldDelay):QUIET_SECONDS;
    ship.shieldDelay=Math.max(0,delay-dt);
    if(dt<=delay)continue;
    const recovered=ship.maxShield*RECOVERY_PER_SECOND*(dt-delay)*eliteShieldRecoveryFactor(ship);
    ship.shield=Math.min(ship.maxShield,ship.shield+recovered);
  }
}
