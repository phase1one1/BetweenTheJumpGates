const neutral = Object.freeze({turn:0, look:0, roll:0, thrust:0, strafe:0, lift:0, brake:false, fire:false, kinetic:false, interact:false});
const clamp = value => Math.max(-1,Math.min(1,Number.isFinite(value) ? value : 0));
function axis(value) {
  const v = clamp(value);
  return Math.sign(v) * Math.max(0,(Math.abs(v)-0.16)/0.84);
}
function readPad(pad) {
  const axes = pad.axes;
  const buttons = pad.buttons;
  const pressed = index => !!buttons[index]?.pressed;
  const trigger = index => Math.max(0,axis(buttons[index]?.value));
  const turn = axis(axes[0]), look = -axis(axes[1]);
  if (pad.mapping === 'standard') {
    return {turn,look,roll:Number(pressed(5))-Number(pressed(4)),
      thrust:trigger(7)-trigger(6),strafe:axis(axes[2]),lift:-axis(axes[3]),
      brake:pressed(10),fire:pressed(0),kinetic:pressed(2),interact:pressed(1)};
  }
  return {...neutral,turn,look,roll:axis(axes[2]),thrust:Number(pressed(2))-Number(pressed(3)),
    fire:pressed(0),kinetic:pressed(1),brake:pressed(4),interact:pressed(5)};
}

// A held trigger cannot resume firing when focus or control returns.
export function createFlightController() {
  let current = neutral, chosen, armed = false;
  return {
    clear() {current=neutral;armed=false;},
    get current() {return current;},
    poll(pads) {
      const available=Array.from(pads ?? []).filter(pad=>pad?.connected);
      const pad=available.find(p=>p.index===chosen) ?? available[0];
      if (pad?.index!==chosen) armed=false;
      chosen=pad?.index;
      const input=pad ? readPad(pad) : neutral;
      if (pad && !armed && !Object.values(input).some(Boolean)) armed=true;
      const next=armed && pad ? input : neutral;
      const changed=Object.keys(neutral).some(key=>next[key]!==current[key]);
      current=next;
      return changed;
    }
  };
}
