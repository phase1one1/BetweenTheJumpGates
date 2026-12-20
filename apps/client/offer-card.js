// Shared offer card sections: Situation, Your job, Steps, Outcome, Requires, Risks and one Reward line (mission-system-ui.js).
import {riskTexts,FURTHER_ORDERS} from '../../packages/sim/mission-brief.mjs';
import './mission-system.css';

export function el(parent,tag,text,className){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(className)node.className=className;
  parent.append(node);
  return node;
}

// Situation, job, steps, outcome, requirements and risks, in that order. Blocks with nothing to say are left out.
export function offerSections(card,{premise,brief,steps,needs}){
  const section=label=>{const block=el(card,'div',undefined,'mission-brief-block');el(block,'h4',label);return block;};
  if(premise)el(section('Situation'),'p',premise);
  if(brief?.job)el(section('Your job'),'p',brief.job,'mission-job');
  if(steps?.length){
    const list=el(section('Steps'),'ol',undefined,'mission-steps');
    for(const step of steps)el(list,'li',step,step===FURTHER_ORDERS?'mission-steps-more':undefined);
  }
  if(brief?.success||brief?.failure){
    const outcome=section('Outcome');
    for(const [label,text] of [['Success',brief.success],['Failure',brief.failure]])if(text){const item=el(outcome,'p',undefined,'mission-outcome');el(item,'strong',label+': ');item.append(document.createTextNode(text));}
  }
  if(needs?.length){const list=el(section('Requires'),'ul',undefined,'mission-needs');for(const need of needs)el(list,'li',need);}
  const risks=riskTexts(brief);
  if(risks.length){const list=el(section('Risks'),'ul',undefined,'mission-risk-list');for(const text of risks)el(list,'li',text);}
}
export function offerReward(card,text){
  const reward=el(card,'p',undefined,'mission-reward');
  el(reward,'strong','Reward: ');
  reward.append(document.createTextNode(text));
  return reward;
}
