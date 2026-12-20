const key=()=>{let value=localStorage.getItem('epsilon.campaignDeviceKey');if(!/^[a-f0-9]{64}$/.test(value || '')){
  value=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
  localStorage.setItem('epsilon.campaignDeviceKey',value);
}return value;};

export async function chooseWorld(){
  const status=await (await fetch('/game/sortie',{cache:'no-store'})).json();
  if(!status.worlds)return;
  const brief=document.getElementById('brief'),panel=document.createElement('section');
  panel.className='world-picker';panel.setAttribute('aria-label','World selection');
  const visibility=new Map([...brief.children].map(child=>[child,child.hidden]));
  for(const child of brief.children)child.hidden=true;
  brief.append(panel);
  const heading=document.createElement('h1');heading.textContent='Choose a world';panel.append(heading);
  const host=document.createElement('p');host.textContent=location.host;panel.append(host);
  const message=document.createElement('p');message.setAttribute('role','status');panel.append(message);
  const access=document.createElement('form'),label=document.createElement('label'),invite=document.createElement('input');
  invite.type='password';invite.autocomplete='off';label.textContent='Server invite';label.append(invite);access.append(label);
  const connect=document.createElement('button');connect.textContent='Find worlds';access.append(connect);panel.append(access);
  const list=document.createElement('div');list.className='world-list';panel.append(list);
  const admin=document.createElement('form');admin.hidden=true;
  const title=document.createElement('h2');title.textContent='Create a test world';admin.append(title);
  const nameLabel=document.createElement('label'),name=document.createElement('input');nameLabel.textContent='World name';name.maxLength=40;name.required=true;nameLabel.append(name);admin.append(nameLabel);
  const sourceLabel=document.createElement('label'),source=document.createElement('select');sourceLabel.textContent='Starting point';sourceLabel.append(source);admin.append(sourceLabel);
  const create=document.createElement('button');create.textContent='Create world';admin.append(create);
  const note=document.createElement('p');note.textContent='New and duplicated worlds start in Test mode. Duplicates include saved pilots and progress. Each world has its own inventory and campaign.';admin.append(note);
  panel.append(admin);
  const params=()=>new URLSearchParams(location.hash.slice(1));
  invite.value=params().get('invite') || '';
  let busy=false;
  async function request(action,fields={}){
    const response=await fetch('/game/worlds/'+action,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({invite:invite.value.trim(),hostKey:params().get('hostKey') || undefined,deviceKey:key(),...fields})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error || 'Could not load worlds.');
    return result;
  }
  return new Promise(resolve=>{
    const buttons=[];
    function select(world){
      if(busy)return;
      const fragment=params();fragment.set('world',world.id);fragment.set('connect','1');
      if(invite.value.trim())fragment.set('invite',invite.value.trim());
      history.replaceState(null,'','#'+fragment);
      panel.remove();
      for(const [child,hidden] of visibility)child.hidden=hidden;
      brief.dataset.worldName=world.name;
      // Pilot entry controls restore their own initial visibility.
      for(const id of ['pilotActions','resumePilot','newPilot','pilotHelp','pilotRecovery'])document.getElementById(id).hidden=true;
      const context=brief.querySelector('.server-context');
      const back=document.createElement('a');back.href='./#connect=1';back.textContent='Change world';
      back.onclick=event=>{event.preventDefault();location.href='./#connect=1';location.reload();};context.append(back);
      document.getElementById('connectedHost').textContent=location.host+' · '+world.name;
      document.removeEventListener('keydown',shortcuts);
      resolve(world);
    }
    function shortcuts(event){
      if(event.target.closest('input,select,textarea')||event.ctrlKey||event.metaKey||event.altKey)return;
      const i=Number(event.key)-1;if(i>=0&&i<buttons.length){event.preventDefault();buttons[i].click();}
    }
    document.addEventListener('keydown',shortcuts);
    async function load(){
      if(busy)return;busy=true;connect.disabled=create.disabled=true;message.textContent='Loading worlds…';
      try{
        const result=await request('list');list.replaceChildren();buttons.length=0;
        source.replaceChildren(new Option('Fresh universe',''));
        for(const world of result.worlds){
          const button=document.createElement('button');button.type='button';
          const strong=document.createElement('strong');strong.textContent=world.name;
          const detail=document.createElement('span');detail.textContent=(world.testMode?'Test mode':'Campaign')+' · '+world.players+' online';
          button.append(strong,detail);
          if(buttons.length<9){const hint=document.createElement('kbd');hint.textContent=String(buttons.length+1);button.append(hint);}
          button.onclick=()=>select(world);buttons.push(button);list.append(button);
          source.add(new Option('Duplicate '+world.name,world.id));
        }
        admin.hidden=!result.canManage;access.hidden=true;message.textContent='Choose a world, then select your pilot.';
      }catch(error){access.hidden=false;message.textContent=error.message;}
      finally{busy=false;connect.disabled=create.disabled=false;}
    }
    access.onsubmit=event=>{event.preventDefault();void load();};
    admin.onsubmit=async event=>{
      event.preventDefault();if(busy)return;busy=true;create.disabled=true;
      try{await request(source.value?'duplicate':'create',{name:name.value,sourceId:source.value});name.value='';busy=false;await load();}
      catch(error){message.textContent=error.message;}
      finally{busy=false;create.disabled=false;}
    };
    void load();
  });
}
