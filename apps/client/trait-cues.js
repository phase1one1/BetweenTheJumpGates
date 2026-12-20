// HUD cues for the Unique signature capabilities (packages/sim/unique-traits.mjs). The sim decides what happens and publishes
// pilot.traitCue ({seq,id,text,tone}, one per event) and pilot.traitFx (one row per owned capability: ready, active, cooling).
// This module only displays them: a headline line, a short screen-edge flash, a chip strip and a sound from the audio-mix registry.
const tones={good:'#9be3b0',warn:'#ffb36b',gold:'#ffd479',blue:'#8fc8ff',amber:'#ffc46b',red:'#ff8a7a',violet:'#c7a6ff'};
const css=`
.chase-instrument-body{position:relative}
#traitCues{position:absolute;left:0;bottom:calc(100% + .55em);z-index:2;display:flex;align-items:center;gap:.8em;width:max-content;max-width:min(37rem,100%);--trait-tone:#8fc8ff;pointer-events:none}
#traitCues[hidden]{display:none}
#traitCueLine{display:none;min-width:0;padding:3px 10px;border:1px solid var(--trait-tone,#8fc8ff);border-left-width:3px;border-radius:4px;background:rgba(8,16,24,.82);color:#f2f7f6;font:600 13px/1.35 system-ui,sans-serif;letter-spacing:.01em;text-shadow:none}
#traitCueLine.show{display:block;animation:traitCueIn .25s ease-out}
@keyframes traitCueIn{from{opacity:0}to{opacity:1}}
#traitCues:has(#traitCueLine.show) #traitStrip span:not([data-state=active]){display:none}
#traitStrip{order:-1;display:flex;flex:none;flex-wrap:wrap;gap:5px;justify-content:flex-start}
#traitStrip span{padding:2px 9px;border-radius:10px;border:1px solid #4a6670;background:rgba(8,16,24,.7);color:#9fb7bb;font:12px/1.4 system-ui,sans-serif}
#traitStrip span[data-state=active]{border-color:var(--chip-tone,#8fc8ff);color:#fff;box-shadow:0 0 10px var(--chip-tone,#8fc8ff)}
#traitStrip span[data-state=cooling]{color:#7d9296}
#traitFlash{position:fixed;inset:0;z-index:29;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 45%,var(--trait-tone,#8fc8ff) 140%)}
#traitFlash.flash{animation:traitFlash .7s ease-out}
@keyframes traitFlash{0%{opacity:.55}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){#traitFlash.flash{animation:none;opacity:.22}}
`;
const chipText=row=>row.name+(row.state==='active'&&row.seconds>0?' · '+Math.ceil(row.seconds)+' s':row.state==='cooling'?' · '+Math.ceil(row.seconds)+' s':row.state==='active'?' · on':row.state==='spent'?' · spent':'');
// Which registry sound a tone plays: gold cues use the accepted chime, the rest the capability relay chirp.
export const cueSound=tone=>tone==='gold'?'accepted':'trait';

export function createTraitCues({audio,root=document.body}={}){
  const style=document.createElement('style');style.textContent=css;document.head.append(style);
  // The row lives in the chase instruments (index.html), so the caption placement keeps contact labels off it.
  const box=document.getElementById('traitCues');
  const line=document.createElement('div');line.id='traitCueLine';line.setAttribute('role','status');line.setAttribute('aria-live','polite');
  const strip=document.createElement('div');strip.id='traitStrip';
  const flash=document.createElement('div');flash.id='traitFlash';
  box.append(line,strip);root.append(flash);
  let lastSeq=0,hideAt=0,lastStrip='';
  return {
    update(pilot,now=performance.now()){
      if(!pilot||pilot.docked){box.hidden=true;return;}
      box.hidden=false;
      const cue=pilot.traitCue;
      if(cue&&cue.seq!==lastSeq){
        lastSeq=cue.seq;
        const tone=tones[cue.tone]??tones.blue;
        box.style.setProperty('--trait-tone',tone);flash.style.setProperty('--trait-tone',tone);
        line.textContent=cue.text;line.dataset.cue=cue.id;line.classList.add('show');
        flash.classList.remove('flash');void flash.offsetWidth;flash.classList.add('flash');
        hideAt=now+4500;
        audio?.control(cueSound(cue.tone));
      }
      if(line.classList.contains('show')&&now>hideAt)line.classList.remove('show');
      const fx=pilot.traitFx??[];
      const key=JSON.stringify(fx.map(row=>[row.id,row.state,Math.ceil(row.seconds)]));
      if(key!==lastStrip){
        lastStrip=key;strip.replaceChildren(...fx.map(row=>{
          const chip=document.createElement('span');chip.dataset.state=row.state;chip.dataset.id=row.id;chip.textContent=chipText(row);
          chip.style.setProperty('--chip-tone',tones[row.tone]??tones.blue);return chip;
        }));
      }
    },
    line,strip,
  };
}
