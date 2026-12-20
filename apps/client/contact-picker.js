const sections=[
  ['port','Ports','Stations and surface ports'],
  ['patrol','Patrols','Patrol ships'],
  ['escorts','Escorts','Hired escorts'],
  ['pilots','Pilots','Wing pilots'],
  ['trade','Traders','Trading ships'],
  ['traffic','Ships','Other ships'],
  ['targets','Other','Other transponders'],
];

export function renderContactPicker(list,groups,contacts){
  list.replaceChildren();
  groups.replaceChildren();
  for(const [id,short,label] of sections){
    const rows=contacts.filter(c=>(c.group??c.kind)===id);
    if(!rows.length)continue;
    if(id!=='escorts')rows.sort((a,b)=>a.name.localeCompare(b.name)||a.key.localeCompare(b.key));
    const group=document.createElement('optgroup');
    group.label=label;
    for(const row of rows)group.append(new Option(row.name,row.key));
    list.append(group);
    // Auxiliary shortcuts leave Shift+1…6 available to the picker, hail and services.
    const jump=document.createElement('button');
    jump.type='button';jump.name=id;jump.textContent=short+' '+rows.length;
    jump.title='Cycle through '+label.toLowerCase();
    jump.onclick=()=>{
      const index=rows.findIndex(row=>row.key===list.value);
      const next=rows[(index+1)%rows.length].key;
      if(next===list.value)return;
      list.value=next;
      list.dispatchEvent(new Event('change',{bubbles:true}));
    };
    groups.append(jump);
  }
  groups.hidden=groups.childNodes.length<2;
}
