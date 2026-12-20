import {noteRedraw} from './redraw-watch.js';

const get=id=>document.getElementById(id);
const setText=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
export const hiredRadioKey=pilot=>pilot?.account?.hires?.map(hire=>hire.id).join('|')??'';

function dutyClock(remaining){
  const seconds=Math.max(0,Math.ceil(remaining));
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}

// A crew channel stays reachable without a local traffic contact, including in transit.
// Only the roster identity rebuilds buttons. Clocks and orders update in place.
export function createHiredRadio({send,radio,pause,closeComms}){
  const panel=get('hireRadio'),roster=get('hireRoster'),status=get('hireOrderStatus');
  const header=get('openHireRadio'),hail=get('hailHiredCrews'),hold=get('hireHold'),engage=get('hireEngage');
  let pilot,key='',rows=[],holding;
  function order(id,action){
    if(!panel.open)return;
    radio?.();
    send({kind:'hire',id,action});
  }
  hold.onclick=()=>order('wing','hold');
  engage.onclick=()=>order('wing','engage');
  function crewRow({id}){
    const row=document.createElement('div'),details=document.createElement('div');
    const name=document.createElement('strong'),load=document.createElement('span');
    const duty=document.createElement('span'),button=document.createElement('button');
    button.type='button';
    button.onclick=()=>{
      const hire=pilot?.account?.hires?.find(h=>h.id===id);
      if(hire)order(id,hire.release?'renew':'release');
    };
    details.append(name,load,duty);
    row.append(details,button);
    roster.append(row);
    return hire=>{
      setText(name,hire.name);
      setText(load,'Hull '+hire.hullPercent+'% · Cargo '+hire.used+' / '+hire.capacity+' · '+hire.rate+' cr/duty day');
      setText(duty,pilot.docked && hire.remaining<=0?'Renewal due at launch':(hire.release?'Leaves after at most ':'Up to ')+dutyClock(hire.remaining)+' active flight');
      const label=hire.release?'Resume renewal':'Stop renewal';
      if(button.textContent!==label){
        setText(button,label);
        button.setAttribute('aria-label',label+' for '+hire.name);
        duty.className=hire.release?'leaving':'';
      }
      return button;
    };
  }
  function refresh(){
    const hires=pilot.account.hires,next=hiredRadioKey(pilot);
    hold.disabled=engage.disabled=!!(pilot.docked||pilot.jump);
    if(next!==key){
      key=next;
      roster.replaceChildren();
      rows=hires.map(crewRow);
      noteRedraw('hired radio');
    }
    if(holding!==!!pilot.hireHold){
      holding=!!pilot.hireHold;
      hold.hidden=holding;
      engage.hidden=!holding;
      hold.setAttribute('aria-pressed',String(holding));
      engage.setAttribute('aria-pressed',String(!holding));
      setText(status,holding?'Holding position · Defensive fire only':'Engaging hostiles · Escorts may intercept');
    }
    return rows.map((render,index)=>render(hires[index]));
  }
  function open(hireId){
    if(!pilot?.account?.hires?.length)return;
    closeComms();
    pause();
    const buttons=refresh();
    if(!panel.open)panel.showModal();
    if(hireId)buttons[pilot.account.hires.findIndex(h=>h.id===hireId)]?.focus();
  }
  header.onclick=hail.onclick=()=>open();
  function update(current){
    pilot=current;
    const hidden=!pilot?.account?.hires?.length;
    if(header.hidden!==hidden)header.hidden=hail.hidden=hidden;
    if(hidden){
      if(panel.open)panel.close();
      if(key){key='';rows=[];roster.replaceChildren();}
    }else if(panel.open)refresh();
  }
  return {open,update};
}
