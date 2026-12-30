// What each side of a question is worth, from the mission's own data: credits, standing, gear, licences, attention, people, and the patron.
const SHORT={permit:row=>'permit '+row.permit,access:row=>'access '+(row.zone??row.stationId??''),psiHeat:row=>`Psi Corps attention ${row.amount>0?'+':''}${row.amount}`,price:row=>`price of ${row.commodityId} ×${row.multiplier}`,
  item:row=>'item '+(row.name??row.id??''),breakCompact:()=>'the compact broken',withdrawCompact:()=>'the compact ends'};
/** [{node,title,answers:[{id,label,pull,credits,standing,other}]}] for every question with more than one answer. */
export function worthOf(definition){
  const gear=definition.rewards?.gearWhen,family=definition.rewards?.rewardFamily;
  return Object.entries(definition.nodes).filter(([,node])=>node.choices?.length>1).map(([node,row])=>({node,title:row.title,answers:row.choices.map(choice=>{
    const effects=choice.effects??[],sum=(type,key)=>effects.filter(effect=>effect.type===type).map(effect=>`${effect[key]} ${effect.amount>0?'+':''}${effect.amount}`);
    // The mission's piece of equipment, when only one answer earns it.
    const earns=gear&&effects.some(effect=>effect.type==='flag'&&effect.key===gear.flag&&effect.value===gear.equals);
    return {id:choice.id,label:choice.label,says:choice.consequence??'',pull:choice.pull??null,credits:effects.filter(effect=>effect.type==='credits').reduce((total,effect)=>total+effect.amount,0),standing:sum('reputation','faction'),
      other:[...(earns?['the mission’s '+(family??'gear')]:[]),...effects.filter(effect=>SHORT[effect.type]).map(effect=>SHORT[effect.type](effect)),...effects.filter(effect=>effect.type==='contact'&&effect.remember).map(effect=>`${effect.contactId} remembers ${effect.remember}`)]};
  })}));
}
const parts=side=>[side.credits?`${side.credits} cr`:'',...side.standing,...side.other].filter(Boolean);
export const sideText=side=>`${side.pull==='order'?'◇ ':side.pull==='ambition'?'◆ ':''}“${side.label}”: ${parts(side).join(', ')||'nothing'}`;
