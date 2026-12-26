// The answer to a gossip case (spec 11.8): the picks, what a wrong answer costs, and one button that commits. The Journal's Word tab (casebook-ui.js)
// and the conversation (venue-word-ui.js) share it. It knows only what can be picked: the server never says what is right.
import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';

const PENDING_MS=2500;
const plain=text=>String(text??'').normalize('NFD').replace(/[^\p{L}\p{N} ]/gu,'').toLowerCase().trim();
/** Every system on the star chart, by name. */
export const chartSystems=Object.entries(systemNames).map(([id,label])=>({id,label})).sort((a,b)=>a.label.localeCompare(b.label));
export const optionsOf=pick=>pick.from==='systems'?chartSystems:pick.options??[];
export const matching=(options,search)=>{const want=plain(search);return want?options.filter(option=>plain(option.label).includes(want)):options;};
/** The answer in words, or '' while a pick is missing. */
export function answerText(picks,chosen){
  const labels=picks.map((pick,index)=>optionsOf(pick).find(option=>option.id===chosen[index])?.label);
  return labels.every(Boolean)?labels.join(' … '):'';
}

// One form for one case. It keeps its nodes while its picks stay the same, so a redraw around it loses neither the search nor the focus.
// `memory` {chosen:[ids], search:[text]} survives a rebuild. `commit(chosen)` sends the order.
export function createAnswerForm(key,{memory={},label,commit}){
  memory.chosen??=[];memory.search??=[];
  const node=document.createElement('div');node.className='case-answer';
  let picks=[],signature='',buttons=[],summary,submit,sentAt=0,timer;
  const add=(root,tag,text,cls)=>{const made=document.createElement(tag);if(text)made.textContent=text;if(cls)made.className=cls;root.append(made);return made;};
  // Both redraws find a control again by its key: the conversation by data-key, the Journal by data-mission-control.
  const named=(control,name)=>{control.dataset.key=control.dataset.missionControl='case:'+key+':'+name;return control;};
  function refresh(){
    for(const {button,index,option} of buttons){
      button.setAttribute('aria-pressed',String(memory.chosen[index]===option.id));
      button.hidden=!matching([option],memory.search[index]).length||taken(index,option.id);
    }
    const text=answerText(picks,memory.chosen),waiting=Date.now()-sentAt<PENDING_MS;
    summary.textContent=text?'Your answer: '+text:picks.length>1?'Choose one from each list.':'Choose one.';
    submit.disabled=!text||waiting;
    submit.textContent=waiting?'…':label;
  }
  // One answer can't name the same clue twice: a clue chosen in one list leaves the others. A second press puts it back.
  const taken=(index,id)=>!!picks[index].once&&memory.chosen.some((other,at)=>at!==index&&picks[at]?.once&&other===id);
  function choose(index,id){memory.chosen[index]=picks[index].once&&memory.chosen[index]===id?undefined:id;refresh();}
  return {
    node,
    update(row){
      const next=JSON.stringify([row.picks,row.warning]);
      if(next===signature)return;
      signature=next;picks=row.picks;buttons=[];sentAt=0;clearTimeout(timer);
      memory.chosen=picks.map((pick,index)=>optionsOf(pick).some(option=>option.id===memory.chosen[index])?memory.chosen[index]:undefined);
      node.replaceChildren();
      picks.forEach((pick,index)=>{
        const group=add(node,'div',undefined,'case-pick'),options=optionsOf(pick);
        group.setAttribute('role','group');group.setAttribute('aria-label',pick.ask);
        const head=add(group,'div',undefined,'case-pick-head');
        add(head,'strong',pick.ask);
        if(options.length>12){
          const search=named(add(head,'input'),'search'+index);
          search.type='text';search.placeholder='Type to search';search.autocomplete='off';search.value=memory.search[index]??'';
          search.setAttribute('aria-label','Search: '+pick.ask);
          search.oninput=()=>{memory.search[index]=search.value;refresh();};
          // Enter takes the only match left.
          search.onkeydown=event=>{const left=matching(options,search.value);if(event.key==='Enter'&&left.length===1){event.preventDefault();choose(index,left[0].id);}};
        }
        const list=add(group,'div',undefined,'case-options'+(options.some(option=>option.label.length>28)?' long':''));
        for(const option of options){
          const button=named(add(list,'button',option.label),index+':'+option.id);
          button.type='button';button.onclick=()=>choose(index,option.id);buttons.push({button,index,option});
        }
        if(!options.length)add(list,'p','Nobody has told you anything that could go here.');
      });
      const cost=add(node,'p',undefined,'case-warning');add(cost,'strong','If you are wrong: ');cost.append(row.warning);
      const foot=add(node,'div',undefined,'case-commit');
      submit=named(add(foot,'button',label),'commit');submit.type='button';
      submit.onclick=()=>{if(submit.disabled)return;sentAt=Date.now();clearTimeout(timer);timer=setTimeout(refresh,PENDING_MS+50);commit([...memory.chosen]);refresh();};
      summary=add(foot,'span',undefined,'case-summary');summary.setAttribute('role','status');
      refresh();
    },
    destroy(){clearTimeout(timer);},
  };
}
