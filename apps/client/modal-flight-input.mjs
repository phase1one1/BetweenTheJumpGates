// Full menus release the helm, not the simulation. Apply ordinary braking in
// assisted flight; deliberate drift/strict momentum modes continue coasting.
// While the gate autopilot is flying the ship, a dialog must not brake it: the room reads brake as the
// pilot taking the helm back and would drop the course (the star chart is a dialog).
export function modalFlightInput(intent,{blocked,airborne,assisted,fullMomentum,autopilot}){
  if(!blocked || !airborne)return intent;
  return {...intent,thrust:0,strafe:0,lift:0,turn:0,look:0,roll:0,
    fire:false,kinetic:false,overdrive:false,pdTarget:'',interact:false,cancelCharge:true,
    brake:Boolean(assisted&&!fullMomentum&&!autopilot)};
}
