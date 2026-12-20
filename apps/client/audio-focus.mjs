import {dbToGain} from './audio-mix.mjs';

// Each envelope has one pending release. Extending it leaves the attack alone,
// even when several lock beeps or radio calls arrive in one render quantum.
function envelope(context,output,db,attack,release){
  const node=context.createGain(),depth=dbToGain(db);
  node.connect(output);
  let end=-Infinity;
  function hold(now,seconds){
    if(now+seconds<=end+.12)return;
    const gain=node.gain;
    if(now<end)gain.cancelScheduledValues(end);
    else gain.setTargetAtTime(depth,now,attack);
    end=now+seconds;
    gain.setTargetAtTime(1,end,release);
  }
  return {node,hold};
}

// Alarms, hails, UI and music bypass these gains. The existing music player
// owns its hail fade. Category sliders and sound-test trims remain upstream.
export function createAudioFocus(context,master){
  const foreground=envelope(context,master,-2.5,.009,.19);
  const background=envelope(context,master,-8,.009,.22);
  const fleet=envelope(context,background.node,-4,.055,.34);
  let burstStart=-Infinity,events=0;
  return {
    foreground:foreground.node,background:fleet.node,
    alert(now,radio){
      // Lock tones can be 800 ms apart. Hold through the gaps instead of
      // audibly riding the volume up and down with each beep.
      const duration=radio?2.25:1.05;
      foreground.hold(now,duration);
      background.hold(now,duration);
    },
    combat(now,major){
      if(major){fleet.hold(now,1.8);return;}
      // Count audible remote events, never individual layers or render frames.
      if(now-burstStart>.45){burstStart=now;events=0;}
      if(++events===5)fleet.hold(now,1.2);
    },
    dispose(){foreground.node.disconnect();background.node.disconnect();fleet.node.disconnect();},
  };
}
