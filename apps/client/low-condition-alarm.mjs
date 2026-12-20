// Low-condition alarm (owner 2026-11-27): sounds only when the hull is below 25 % AND the shields are below 25 %.
// It stops as soon as the shields are back above 25 %, or the hull is back above 30 % (a 5 % gap so a hull hovering at the
// threshold does not make the alarm flicker). A ship without shields (maxShield 0) is judged on its hull alone.
export const ALARM_ON=.25,ALARM_OFF=.30;

export function createLowConditionAlarm(){
  let on=false;
  return function update(pilot){
    if(!(pilot?.maxHull>0))return on=false;
    const hull=pilot.hull/pilot.maxHull,shieldsDown=!(pilot.maxShield>0) || pilot.shield/pilot.maxShield<ALARM_ON;
    on=shieldsDown && hull<(on?ALARM_OFF:ALARM_ON);
    return on;
  };
}
