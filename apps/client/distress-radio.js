import {createNoticeMemory} from './notice-memory.mjs';
const byId=id=>document.getElementById(id);

export function createDistressRadio(openComms,send,radio,plot,memory=createNoticeMemory()){
  const controls=byId('distressHail').querySelector('div');
  const menu=byId('distressTerms'),terms=menu.querySelector('p'),list=byId('commsContact');
  const advance=byId('rescueAdvance'),accept=byId('rescueAccept'),claim=byId('rescueClaim');
  const navigate=byId('plotRescue'),answer=byId('respondRescue');
  const rendezvous=document.createElement('button');
  rendezvous.type='button';
  rendezvous.hidden=true;
  rendezvous.onclick=()=>{if(view?.escort)plot('escort:'+view.id,view);};
  controls.append(rendezvous);
  const attacker=byId('plotRescueAttacker');
  const comms=byId('flightComms'),dismiss=document.createElement('button');
  const choices=['rescue-safe','rescue-faction','rescue-paid','rescue-transit'].map(action=>{
    const button=document.createElement('button');
    button.type='button';button.hidden=true;button.setAttribute('data-choice',action);
    button.onclick=()=>{if(!menu.hidden && !button.hidden && !button.disabled)act(action);};
    menu.append(button);
    return {button,action};
  });
  dismiss.type='button';dismiss.textContent='Dismiss report';dismiss.hidden=true;
  controls.append(dismiss);
  let view,channel,contact,remote,hail;
  dismiss.onclick=()=>{if(view?.paid)memory.dismiss('rescue:'+view.id);refresh();};
  function act(action){
    if(!channel)return;
    radio?.();send({kind:'traffic',id:channel.freighterId,eventId:channel.id,action});
  }
  function hailSelected(){
    if(menu.hidden)return false;
    if(channel.escort)return true;
    if(channel.canClaim && !channel.choices?.length)act('rescue-claim');
    else if(channel.canAccept && !channel.canAdvance)act('rescue-accept');
    return !!channel.choices?.length || channel.canClaim || channel.canAccept || channel.canAdvance;
  }
  advance.onclick=()=>act('rescue-advance');
  accept.onclick=()=>act('rescue-accept');
  claim.onclick=()=>act('rescue-claim');
  answer.onclick=()=>{if(view)openComms('traffic:'+view.freighterId);};
  navigate.onclick=()=>{
    const source=view ?? remote;
    if(view?.canTrack)send({kind:'traffic',id:view.freighterId,eventId:view.id,action:'rescue-track'});
    if(source)plot(source.freighterId,source);else if(contact)plot(contact.targetId);
  };
  attacker.onclick=()=>{if(view?.attackerId)plot(view.attackerId);};
  function refresh(){
    const selected=!!view&&comms.open&&list.value==='traffic:'+view.freighterId;
    const paidUntil=view?.paid?memory.deadline('rescue:'+view.id,8000,Date.now()):0;
    if(hail)hail.available=!selected&&(!view?.paid||Date.now()<paidUntil);
    dismiss.hidden=!view?.paid;
    menu.hidden=!channel || channel.paid || list.value!=='traffic:'+channel.freighterId;
    if(menu.hidden)return;
    terms.textContent=channel.stage==='safe'&&channel.choices?.length?channel.subject+' · One transfer per crew · '+channel.claimSeconds+' s':
      channel.stage==='under-fire'?(channel.family?channel.line+' '+channel.terms:channel.terms):channel.line;
    advance.hidden=!channel.canAdvance;
    accept.hidden=!channel.canAccept;
    accept.textContent=channel.acceptLabel??(channel.mode==='recovery'?'Recover crew':'Offer cover');
    claim.hidden=!channel.canClaim || !!channel.choices?.length;
    advance.textContent='Request '+channel.advance+' cr in advance';
    claim.textContent=channel.claimTerms?'Payment only · '+channel.claimTerms:'Request '+channel.share+' cr rescue payment';
    for(const {button,action} of choices){
      const choice=channel.choices?.find(item=>item.action===action);
      button.hidden=!choice;
      button.disabled=!!choice?.blocked;
      if(choice)button.textContent=[choice.label,choice.blocked,choice.terms].filter(Boolean).join(' · ');
    }
  }
  function update(data,bulletin,relayed,direct){
    view=data;channel=view??direct;contact=bulletin;remote=!view && !contact && relayed?.[0];
    hail=undefined;
    attacker.hidden=!view?.attackerId || view.stage!=='under-fire';
    rendezvous.hidden=!view?.escort||view.stage!=='under-fire'||view.paid;
    if(!rendezvous.hidden)rendezvous.textContent='Mark rendezvous · '+view.escort.destinationName;
    if(!attacker.hidden)attacker.textContent='Intercept attacker · '+view.attackerName;
    if(view){
      const text=view.escort&&view.stage==='under-fire'&&!view.answered?view.line+' '+view.terms:view.line;
      hail={id:'distress:'+view.id+':'+view.stage+':'+Boolean(view.paid),speaker:view.callsign??view.name,
        title:view.stage==='under-fire'?(view.title??'Distress call'):'Rescue report',text:view.acknowledgement??text,
        faction:view.faction??'civilian',channel:'distress',controls,ownDismiss:!!view.paid};
      answer.hidden=!!view.paid||!['under-fire','safe'].includes(view.stage);
      answer.textContent=view.choices?.length&&view.stage==='safe'?'Review transfer offers':view.canClaim?'Open rescue payment channel':'Open rescue channel';
      navigate.hidden=!!view.paid||!['under-fire','safe'].includes(view.stage);
      navigate.textContent='Set intercept course · '+view.name;
    }else if(contact){
      const [speaker,title]=contact.heading.split(' · ');
      hail={id:'frontier:'+contact.id,speaker:title?speaker:'Traffic Control',title:contact.title??title??speaker,
        text:contact.line,faction:contact.faction??'control',channel:'distress',controls};
      answer.hidden=true;navigate.hidden=false;navigate.textContent='Plot intercept · '+contact.name;
    }else if(remote){
      hail={id:'relay:'+remote.id,speaker:remote.name,title:'Relayed Mayday · '+remote.systemName,
        text:'One jump to the distress signal.',faction:remote.faction??'civilian',channel:'distress',controls};
      answer.hidden=true;navigate.hidden=false;navigate.textContent='Set intercept course · '+remote.name;
    }
    refresh();
  }
  function duplicatesReply(message){
    return !!channel&&!menu.hidden&&list.value==='traffic:'+channel.freighterId&&
      (message.name===channel.callsign||message.name===channel.name)&&message.line===terms.textContent;
  }
  return {update,refresh,hailSelected,duplicatesReply,hail:()=>hail?.available?hail:undefined};
}
