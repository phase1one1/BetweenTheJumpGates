import {dbToGain,targets} from './audio-mix.mjs';

// A diffuse ventilation bed under a much longer, sparse layer of activity.
// Both are baked into one mono buffer when entering a room for the first time.
const rate=8000,tau=2*Math.PI;
// Trim the bed to about -26 LUFS-M before activity. These are the median
// levelGain trims across 48 port seeds. Avoid running a 48 kHz meter at dock.
const rooms={
  news:{hum:58,trim:1.14,air:.045,murmur:.028,activity:['radio','transit','port','radio','port']},
  missions:{hum:88,trim:1.03,air:.025,activity:['keys','radio','keys','keys']},
  shipyard:{hum:42,trim:1.31,air:.075,activity:['hoist','clamp','port','hoist','clamp','transit']},
  outfitter:{hum:63,trim:1.15,air:.03,activity:['tools','clamp','tools','keys']},
  market:{hum:67,trim:.92,air:.055,murmur:.12,activity:['voices','port','clamp','voices','radio','port']},
  empty:{hum:46,trim:1.2,air:.05,activity:['port','clamp','port']},// a port nobody works in any more: no voices, no radio
  bar:{hum:54,trim:.98,air:.04,murmur:.14,activity:['voices','glass','port','voices','glass','voices']},
};
const atmospheres={
  station:'transit',surface:'wind',harbor:'clamp',spur:'hoist','minbar-port':'resonance',
  'vorlon_homeworld-port':'resonance','zhadum-port':'hoist','centauri_prime-port':'transit','narn-port':'clamp',
};
function fingerprint(value){
  let code=2166136261;
  for(const c of value)code=Math.imul(code^c.charCodeAt(0),16777619);
  return code>>>0;
}
function noise(seed){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
}

// Distant, wordless activity. No clean rising or falling warning tones.
const activityGain={transit:.26,wind:.16,resonance:.48,hoist:.28,tools:.3,clamp:.24,radio:.33,voices:.33,glass:.48,keys:.32,press:.26};
const decay=x=>x<0?0:Math.exp(-14*x)*Math.min(1,x*400);
function activity(samples,hz,kind,start,speed,random){
  const duration={transit:2.6,wind:2.7,resonance:2.5,hoist:2.1,tools:1.2,clamp:.85,
    radio:1.45,voices:2.1,glass:.75,keys:1.35,press:1.65}[kind];
  const offset=Math.floor(start*hz),frames=Math.min(samples.length-offset,Math.floor(duration*hz/speed));
  // The distant textures contain only low harmonics. Render these at half
  // rate, retaining full rate for bright glass, tools and short transients.
  const step=kind==='glass'||kind==='clamp'||kind==='tools'||kind==='keys'?1:2;
  const pitch=tau*(.92+.16*random());
  let low=0,wide=0,last=0;
  for(let i=0;i<frames;i+=step){
    const u=i/frames,t=u*duration,p=pitch*t;
    const air=2*random()-1;
    wide+=.38*(air-wide);low+=.082*(wide-low);
    let sound;
    switch(kind){
      case 'transit':{
        const drive=p*(158-21*u);
        sound=.68*low+.093*Math.sin(drive)+.031*Math.sin(2.06*drive);break;
      }
      case 'wind':sound=1.14*low+.23*wide;break;
      case 'press':{
        const vent=Math.max(0,t-.76),hiss=Math.min(1,vent*16)*Math.max(0,1-vent*1.2);
        const piston=decay(t-.08)+.7*decay(t-.72);
        sound=piston*(.61*Math.sin(91*p)+.7*wide)+hiss*(.53*wide+.23*low);
        break;
      }
      case 'resonance':sound=.057*Math.sin(207*p+.7*Math.sin(5*t))+.039*Math.sin(309*p)+.25*low;break;
      case 'hoist':sound=(.33+.67*Math.sin(19*t)**2)*(.65*low+.1*Math.sin(p*(78+8*u))+.04*Math.sin(367*p));break;
      case 'tools':sound=(.38+.62*Math.sin(59*t)**2)*(.25*wide+.034*Math.sin(p*(450+93*u)));break;
      case 'clamp':
      case 'glass':{
        const ring=kind==='glass',strike=t-.1,second=strike-(ring?.17:.33);
        sound=(decay(strike)+.61*decay(second))*(ring
          ?.088*Math.sin(1150*p)+.037*Math.sin(1744*p)+.05*wide
          :.31*Math.sin(98*p)+.16*Math.sin(211*p)+.8*wide);break;
      }
      case 'keys':sound=Math.max(0,Math.sin(44*t+1.3*Math.sin(14*t)))**12*(.24*wide+.041*Math.sin(765*p));break;
      case 'voices':
      case 'radio':{
        const radio=kind==='radio',syllable=.5+.5*Math.sin(24*t+2.4*Math.sin(10*t));
        const vowel=p*(radio?327:161)+2.3*Math.sin(19*t)+1.6*Math.sin(37*t);
        sound=(.22+.78*syllable)*(.054*Math.sin(vowel)+.031*Math.sin(2.04*vowel)+.23*(radio?wide-low:low));
        if(radio)sound+=.06*(wide-low);
        break;
      }
    }
    const value=sound*activityGain[kind]*Math.min(1,14*u,5*(1-u));
    if(step===2&&i)samples[offset+i-1]+=(value+last)*.5;
    samples[offset+i]+=value;
    last=value;
  }
}

export function renderLandingRoom(samples,hz,port,section){
  const room=rooms[section]??rooms.news;
  const seed=fingerprint(port),random=noise(fingerprint(port+'|'+section));
  const atmosphere=atmospheres[port]??['transit','wind','clamp','hoist','resonance'][seed%5];
  const size=Math.floor(samples.length/Math.max(1,Math.round(samples.length/hz/3.25)));
  const cycle=f=>Math.round(f*size/hz)*tau/size;
  const pitch=room.hum+seed%11,bass=cycle(pitch),overtone=cycle(pitch*(1.46+.04*(seed%5)));
  const left=cycle(146+seed%37),right=cycle(215+seed%41);
  let air=0;
  for(let i=0;i<size;i++){
    const phase=tau*i/size;
    air=.86*air+.14*(random()*2-1);
    const beat=.5+.5*Math.sin(phase*3+.85*Math.sin(phase*2));
    const breeze=air*Math.min(1,i/36,(size-i-1)/36);
    let sample=.055*Math.sin(bass*i)+.023*Math.sin(overtone*i)+room.air*breeze;
    if(room.murmur)sample+=room.murmur*(breeze*beat+
      .14*Math.sin(left*i+2*Math.sin(i*right))*beat+.12*Math.sin(right*i)*(1-beat));
    samples[i]=sample*room.trim;
  }
  for(let i=size;i<samples.length;i+=size)samples.copyWithin(i,0,size);
  const spacing=samples.length/hz/room.activity.length;
  room.activity.forEach((kind,index)=>{
    const start=spacing*(index+.08+.35*random());
    activity(samples,hz,kind==='port'?atmosphere:kind,start,.91+.2*random(),random);
  });
  // Uneven piston strokes and valve releases on maintenance decks. Bake
  // them into the existing bed, leaving dialogue and public rooms clear.
  if(section==='shipyard'||section==='outfitter'){
    for(let t=.6+2*random();t+2<samples.length/hz;t+=4.5+4*random()){
      activity(samples,hz,'press',t,.85+.33*random(),random);
    }
  }
}

export function landingAmbience(context,master){
  let current,retiring,gateOpen=false,transit;
  const cache=new Map();
  function halt(){
    if(!current)return;
    const now=context.currentTime;
    retiring?.stop(now);
    retiring=current;current=undefined;
    retiring.gain.gain.setTargetAtTime(0,now,.085);
    retiring.stop(now+.5);
  }
  function update(port,section='news',open=false){
    if(!port || context.state!=='running'){halt();gateOpen=false;return;}
    if(!Object.hasOwn(rooms,section))section='news';
    if(current?.port===port && current.section===section){
      // Traffic Control can be heard on the public decks when the local gate opens.
      if(open&&!gateOpen&&!current.radio&&rooms[section].murmur){
        const room=current,radio=context.createBufferSource();room.radio=radio;
        radio.buffer=transit;radio.connect(room.gain);
        radio.onended=()=>{radio.disconnect();room.radio=undefined;};
        radio.start();
      }
      gateOpen=open;
      return;
    }
    gateOpen=open;
    const next=port+'|'+section;
    let buffer=cache.get(next);
    if(!buffer){
      // Seven complete bed cycles. Up to three mono loops and one radio
      // accent retain under 2.4 MiB, less than eight old five-second rooms.
      const frames=7*(rate*3+1200+fingerprint(next)%2600);
      buffer=context.createBuffer(1,frames,rate);
      renderLandingRoom(buffer.getChannelData(0),rate,port,section);
      if(cache.size===3)cache.delete(cache.keys().next().value);
    }else cache.delete(next);
    cache.set(next,buffer); // Keep the playing room and its crossfade in cache.
    if(!transit){
      transit=context.createBuffer(1,rate*1.6,rate);
      activity(transit.getChannelData(0),rate,'radio',.05,1,noise(381));
    }
    halt();
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=buffer;source.loop=true;gain.gain.value=0;
    source.connect(gain);gain.connect(master);
    gain.gain.setTargetAtTime(dbToGain(targets.ambienceRoom[section]+24),context.currentTime,.11);
    const room={port,section,gain,stop(at){source.stop(at);room.radio?.stop(at);}};
    source.onended=()=>{source.disconnect();gain.disconnect();if(retiring===room)retiring=undefined;};
    current=room;source.start();
  }
  return {update,halt};
}
