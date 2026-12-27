// What the player can see right now, read from the page the real client drew.
// Players and checks use this and nothing else about the game's state.

// Hidden by the style sheets rather than by the `hidden` attribute, so the page text would include them.
const unseen=new Set(['SCRIPT','STYLE','TEMPLATE','CANVAS','KBD','OPTION']);
const offscreen=node=>node.classList.contains('radio-announcement')||node.classList.contains('visually-hidden')||node.classList.contains('sr-only');
const shut=node=>unseen.has(node.tagName)||offscreen(node)||(node.hides?.()??!node.checkVisibility());
const tidy=text=>text.replace(/\s+/g,' ').trim();

/** Visible text by area. An area is the nearest element with an id. */
function areas(root){
  const found=new Map();
  const visit=(node,area)=>{
    if(node.nodeType===3){const text=tidy(node.data);if(text)found.set(area,(found.get(area)??'')+' '+text);return;}
    if(shut(node))return;
    const own=node.id||area;
    // A closed drawer shows its summary only.
    const rows=node.localName==='details'&&!node.open?[...node.children].filter(child=>child.localName==='summary'):node.childNodes;
    for(const child of rows)visit(child,own);
  };
  visit(root,'page');
  for(const [area,text] of found)found.set(area,tidy(text));
  return found;
}
const place=element=>{const [x,y]=(element.style.translate||'').split(' ').map(parseFloat);return {x:x||0,y:y||0};};
const cues={battle:'battleCue',mission:'missionCue',waypoint:'waypointCue',target:'contactCue',missile:'missileCue'};

// While a guarded ship is under fire its mark and its attacker's say so (apps/client/flight-labels.mjs). To the pilot they are still the ship to
// protect and a target.
const markWords=text=>tidy(text??'').replace(/^Attacker\b/,'Target').replace(/^Under attack\b/,'Protect');
/** Only the marks over the view: what the eyes follow between two looks. */
export function readMarks(document){
  const byId=id=>document.getElementById(id),shown=id=>{const node=byId(id);return !!node&&node.checkVisibility();};
  const marks={};
  if(shown('hud'))for(const [name,id] of Object.entries(cues)){
    if(!shown(id))continue;
    const node=byId(id);
    marks[name]={...place(node),disabled:node.classList.contains('disabled'),label:markWords(node.querySelector('span')?.textContent),edge:node.classList.contains('edge'),disabled:node.classList.contains('disabled')||id==='battleCue'&&!node.classList.contains('on-screen')};
  }
  // The marks without a name of their own: the ships of the job, escorts and wingmates.
  const ships=[];
  if(shown('hud'))for(const node of document.querySelectorAll('.role-cue'))if(node.checkVisibility())ships.push({...place(node),label:markWords(node.textContent),role:node.dataset.role??'',edge:node.classList.contains('edge'),disabled:node.classList.contains('disabled')});
  // The job's own mark and the selected ship carry the same words as the other ship marks, and take their place.
  for(const mark of [marks.mission,marks.target])if(mark&&/^(Objective|Target|Drive off|Protect|Avoid)\b/.test(mark.label)&&!ships.some(ship=>Math.hypot(ship.x-mark.x,ship.y-mark.y)<3))
    ships.push({...mark,role:/^Protect/.test(mark.label)?'protect':/^Avoid/.test(mark.label)?'avoid':'target'});
  const pip=byId('leadPip'),bar=(id,name)=>+(new RegExp(name+'\\D*(\\d+)%').exec(byId(id)?.textContent)?.[1]??NaN);
  const own={shield:bar('integrityGauges','Shield'),armor:bar('integrityGauges','Armor'),hull:bar('integrityGauges','Hull')};
  return {marks,ships,own:Number.isFinite(own.hull)?{...own,shield:own.shield||0,armor:own.armor||0}:null,radar:shown('chaseRadar')?byId('chaseRadar').drawn??[]:[],pip:shown('leadPip')&&pip.style.translate?place(pip):null,part:shown('partPip')&&byId('partPip').style.translate?place(byId('partPip')):null,parts:shown('targetParts')?[...document.querySelectorAll('#targetParts [data-part]')].filter(cell=>cell.checkVisibility()).map(cell=>({kind:cell.dataset.part,state:cell.dataset.state??'',chosen:cell.hasAttribute('data-chosen')})):[],second:tidy(byId('labelSecondary')?.textContent??''),
    // The second gun is one that is wound up first, by the hint beside it; and what the sight says while it winds.
    winds:shown('seekerState')&&/Hold to charge/.test(byId('seekerState').textContent),coil:shown('coilCharge')?tidy(byId('coilCharge').textContent):'',targetHull:+(/Hull\D*(\d+)%/.exec(byId('targetDefenses')?.textContent)?.[1]??100),targetArmor:+(/Armor\D*(\d+)%/.exec(byId('targetDefenses')?.textContent)?.[1]??0),weaponCharge:+(/Charge\D*(\d+)%/.exec(byId('reactorGauges')?.textContent)?.[1]??100)/100};
}

/** `document` is the page, `systemId` and `docked` come with every snapshot the player is shown. */
export function readScreen(document){
  const byId=id=>document.getElementById(id),shown=id=>{const node=byId(id);return !!node&&node.checkVisibility();};
  const modal=[...document.querySelectorAll('dialog:modal')].at(-1);
  const root=modal??document.body,text=areas(root);
  const cuesNow=modal?{marks:{},ships:[],own:null,radar:[],pip:null,part:null,parts:[]}:readMarks(document);
  return {
    ...cuesNow,
    view:modal?'dialog:'+(modal.id||modal.className):shown('port')?'port':shown('hud')?'flight':'menu',
    text,
    line:id=>text.get(id)??'',
    get all(){return [...text.values()].join('\n');},
    get fields(){return [...root.querySelectorAll('input')].filter(node=>!node.disabled&&node.checkVisibility()).map(node=>({label:node.getAttribute('aria-label')||node.id,node}));},
    get lists(){return [...root.querySelectorAll('select')].filter(node=>!node.disabled&&node.checkVisibility()).map(node=>({label:node.id,node,options:[...node.children].map(row=>({value:row.value,text:tidy(row.textContent)}))}));},
    get buttons(){return [...root.querySelectorAll('button,summary,[role="button"]')].filter(node=>!node.disabled&&node.checkVisibility()).map(node=>({text:tidy(node.textContent)||node.getAttribute('aria-label')||node.id,id:node.id,node}));},
  };
}

// The line over the ship that tells of a jump (#transitNotice) goes on standing there when the ride is over: “Course complete · arrived in Sol.”,
// “Arrived in Sol.”, or a refusal, for as long as the ship is near the gate. So the ride is known by the words for it, not by there being words:
// what the client writes while a gate has the ship (apps/client/main.js jumpHint, route-hud.mjs) and on the beam (packages/sim/hyperspace.mjs).
const RIDING=/^(?:Staged · |Flying to the gate|Jump point open|Emerging from the gate|On the beacon lane|Next waypoint · |(?:Passing|Arriving at) .* · ETA )/;
/** A jump, or the way to its gate, has the ship now. */
export const inTransit=screen=>RIDING.test(screen.line('transitNotice'));
/** The same, or the autopilot flies a course: the hands have nothing to do. A course that is paused flies nobody anywhere. */
export const carried=screen=>{const strip=screen.line('routeStripText');return inTransit(screen)||!!strip&&!/You have the helm/.test(strip)&&!/^Course paused/.test(screen.line('transitNotice'));};

// Numbers that count by themselves are not news. A clock, a price and a name are compared without them.
const quiet=text=>text.replace(/[\d.,:]+/g,'#');
/** The areas whose words changed since `before`: [{area,was,now}]. */
export function screenChanges(before,after){
  const rows=[];
  if(before?.view!==after.view)rows.push({area:'view',was:before?.view??'',now:after.view});
  for(const area of new Set([...(before?.text.keys()??[]),...after.text.keys()])){
    const was=before?.text.get(area)??'',now=after.text.get(area)??'';
    if(quiet(was)!==quiet(now))rows.push({area,was,now});
  }
  for(const name of new Set([...Object.keys(before?.marks??{}),...Object.keys(after.marks)]))
    if(!before?.marks[name]!==!after.marks[name])rows.push({area:name+' mark',was:before?.marks[name]?.label??'',now:after.marks[name]?.label??''});
  return rows;
}
