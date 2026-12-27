import {standingShortLabel} from '../../packages/sim/mission-standing-effects.mjs';
// The facts of an answer: credits, the pull marker, the standing it moves, the one person who will remember it, and for an answer about a
// telepath the Psi Corps attention and the trust of the people who hide telepaths. Each is an element or null, so the hail, the departure catch, the offer
// card and the docked scene lay out the same facts their own way.
const fact=(text,className)=>{
  const node=document.createElement('span');
  node.className='mission-choice-fact '+className;node.textContent=text;
  return node;
};
const permitWords={haven:{gain:'Opens the technomage haven to you',held:'Technomage haven: already open to you'},
  vorlon:{gain:'The Vorlon compact',held:'Vorlon compact: already yours'},shadow:{gain:'The Shadow compact',held:'Shadow compact: already yours'}};
export function choiceFactParts(action){
  const credits=Number.isFinite(action.credits)&&action.credits!==0?
    fact((action.credits>0?'+':'−')+Math.abs(action.credits).toLocaleString('en-US')+' cr','credits '+(action.credits>0?'gain':'loss')):null;
  let pull=null,standing=null,remembers=null;
  if(action.standing?.length){
    standing=fact('','standing');
    for(const [index,{faction,amount}] of action.standing.entries()){
      if(index)standing.append(' · ');
      standing.append(fact((amount>0?'+':'−')+Math.abs(amount)+' '+standingShortLabel(faction),amount>0?'gain':'loss'));
    }
  }
  if(action.pull){
    pull=fact(action.pull==='order'?'◇':'◆','pull pull-'+action.pull);
    pull.title=action.pullHint||(action.pull==='order'?'Who are you?':'What do you want?');
    pull.setAttribute('role','img');pull.setAttribute('aria-label',pull.title);
  }
  if(action.remembers){
    const loss=action.remembers.remember==='-';
    remembers=fact(action.remembers.name+' will remember','remembers '+(loss?'loss':'gain'));
    remembers.dataset.mark=loss?'−':'+';
  }
  // Both sides of an answer about a telepath (spec 17.19): Psi Corps attention, and what the hidden road will think of it.
  let attention=null,road=null;
  if(action.attention){
    const up=action.attention==='up',idle=!up&&action.attentionIdle===true;
    attention=fact('Psi Corps attention '+(up?'up':'down')+(idle?' · no effect on you today':''),'attention '+(up?'loss':idle?'idle':'gain'));
    attention.title=up?'The Psi Corps will watch you more closely. It fades by 10 a year.':idle?'The Psi Corps is not watching you, so there is nothing to lower.':'The Psi Corps will watch you less closely.';
  }
  if(action.road){
    const up=action.road>0;
    road=fact('People who hide telepaths: trust '+(up?'+':'−')+Math.abs(action.road),'road '+(up?'gain':'loss'));
    road.title='Your standing with the hidden road, which hides telepaths from the Psi Corps.';
  }
  // A permit that pays credits instead to a pilot who already holds it (effect `permit` with orCredits).
  let permit=null;
  if(Object.hasOwn(permitWords,action.permit??action.permitHeld??'')){
    const held=!action.permit,words=permitWords[action.permit??action.permitHeld];
    permit=fact(held?words.held:words.gain,'permit '+(held?'idle':'gain'));
    permit.title=held?'You are paid credits instead.':'Granted when the mission succeeds.';
  }
  // An answer paid in things: an order for a ship, or fittings (effect `grant`, mission-grants.mjs).
  const grant=typeof action.grant==='string'?fact(action.grant,'grant gain'):null;
  return {credits,pull,standing,remembers,attention,road,permit,grant};
}
// The facts an answer lists under each other, in this order.
export const listedFacts=({standing,remembers,attention,road,permit,grant})=>[grant,permit,standing,attention,road,remembers].filter(Boolean);
