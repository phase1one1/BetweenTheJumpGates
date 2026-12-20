// The facts of an answer: credits, the pull marker and the one person who will remember it. Each is an element or null, so the hail, the
// departure catch, the offer card and the docked scene lay out the same facts their own way.
const fact=(text,className)=>{
  const node=document.createElement('span');
  node.className='mission-choice-fact '+className;node.textContent=text;
  return node;
};
export function choiceFactParts(action){
  const credits=Number.isFinite(action.credits)&&action.credits!==0?
    fact((action.credits>0?'+':'−')+Math.abs(action.credits).toLocaleString('en-US')+' cr','credits '+(action.credits>0?'gain':'loss')):null;
  let pull=null,remembers=null;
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
  return {credits,pull,remembers};
}
