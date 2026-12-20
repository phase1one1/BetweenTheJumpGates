import {readFile,writeFile} from 'node:fs/promises';
import {describeCatalogItem} from '../packages/sim/catalog-presentation.mjs';
import {flightLoadouts,replacementFit,weapons} from '../packages/sim/flight-content.mjs';
import {currentEquipmentMissions} from '../packages/sim/equipment-source-guide.mjs';
import {missionRewardOdds,rewardOdds} from '../packages/sim/loot-sources.mjs';
import {missionDefinitions} from '../content/missions/index.mjs';

const root=new URL('../',import.meta.url);
const catalog=JSON.parse(await readFile(new URL('packages/sim/outfit-catalog.json',root),'utf8'));
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const format=new Intl.NumberFormat('en-US',{maximumFractionDigits:3});
const missionRewards=new Map(missionDefinitions.map(mission=>[mission.id,mission.rewards]));
const missionOdds=id=>missionRewards.get(id)?.odds??missionRewardOdds;
const formatOdds=odds=>Object.entries(odds).map(([rarity,chance])=>escape(rarity)+' '+escape(chance)+'%').join(' · ');
const auxiliaryMission=currentEquipmentMissions.find(source=>source.family==='auxiliary');
const namedAuxiliaryPrizes=new Map([
  ['drive-speed',{key:'salt-jackal-prize',ship:'Salt Jackal'}],
  ['screen',{key:'broken-tooth-prize',ship:'Broken Tooth'}],
]);
function auxiliarySource(id){
  const named=namedAuxiliaryPrizes.get(id);
  if(named){
    const odds=rewardOdds({family:'boarding',key:named.key});
    return '<p>Board the '+named.ship+' for a '+odds.Unique+'% chance at this signature.</p>';
  }
  return '<p>'+escape(auxiliaryMission.title)+' awards an auxiliary on success. Its reward is '+missionOdds(auxiliaryMission.id).Unique+'% Unique.</p>';
}
function measure(n,unit){
  if(unit?.trim()==='W')return format.format(n/1e6)+' MW';
  return format.format(n)+(unit||'');
}
function specification(item){
  if(item.jumpHops)return [item.jumpHops+'-system jump reach',item.speedMultiplier+'× rated speed',item.thrustMultiplier+'× rated thrust'].join(' · ');
  if(item.reactorBonusW)return '+'+measure(item.reactorBonusW,' W')+' reactor output';
  if(item.shield)return item.shield+' HP shield capacity · '+item.recharge+' HP/s recharge';
  return '';
}
function card([id,item]){
  const q=item.quality, standalone=item.tier==='Unique',name=q?.uniqueName??item.name;
  const art=(src,caption,rarity)=>'<figure><img '+(['Rare','Unique'].includes(rarity)?'data-outfit-rarity="'+rarity+'" ':'')+'loading="lazy" src="'+escape(src)+'" alt="'+escape(caption)+'"><figcaption>'+escape(caption)+'</figcaption></figure>';
  let details='';
  if(q){
    const base=q.property?(item.weaponProfile??item)[q.property]:item.baseStat;
    const unit=q.unit??item.statUnit,stat=q.label??item.statLabel;
    const total=Math.round((base+q.uniqueBonus)*1000)/1000;
    details='<p class="boost">'+escape(stat)+' <b>'+escape(measure(base,unit))+' → '+escape(measure(total,unit))+'</b> (+'+escape(measure(q.uniqueBonus,unit))+')</p>';
  }else if(standalone)details='<p class="boost">'+escape(specification(item))+'</p>';
  if(item.weaponProfile?.chargeSeconds){
    const progression=[weapons.rail,weapons[item.weapon],...[1,2,3].map(t=>weapons[id+'_r'+t+'Weapon']),weapons[id+'_uWeapon']];
    details+='<details><summary>Compare accelerator output and power</summary><dl>'+progression.map((w,i)=>{
      const label=i>=2 && i<=4 ? 'Rare '+i+' · '+w.name : w.name;
      return '<dt>'+escape(label)+'</dt><dd>'+format.format(w.damage)+' base HP · '+format.format(w.energyCost)+' capacitor per wind · '+format.format(w.holdEnergyPerSecond)+'/s held</dd>';
    }).join('')+'</dl></details>';
  }
  const stats=describeCatalogItem(id)?.stats??[];
  const fits=flightLoadouts.filter(f=>f.installed.some(m=>m.id===id)||replacementFit(f,id));
  const hulls=[...new Set(fits.map(f=>f.hull.name))].sort();
  const feeds=[...new Set(Object.values(weapons).filter(w=>w.ammo===id).map(w=>w.name))];
  const access=item.category==='auxiliary'?'Recovered equipment · one active auxiliary per pilot':
    item.category==='ammunition'?'Requires a matching fitted weapon. Compatible ammunition feeds include '+feeds.slice(0,3).join(', '):
    'Compatible factory hulls include '+hulls.join(', ')+'. Current mass and mount size also apply.';
  const rare=q?'<p>Rare rolls · +'+q.rareBonuses.map(b=>escape(measure(b,q.unit??item.statUnit))).join(' / +')+' '+escape(q.label??item.statLabel)+'</p>':'';
  const requirements='<details><summary>Stats and fitting requirements</summary><dl>'+stats.map(s=>'<dt>'+escape(s.label)+'</dt><dd>'+escape(s.value)+'</dd>').join('')+'</dl><p>'+escape(access)+'</p>'+(item.permit?'<p>Requires '+escape(item.permit)+' alliance clearance.</p>':'')+(standalone?'<p>A matching compact adds this item to eligible Unique boarding rolls. Freighters can carry all matching compact designs. Each other role draws from its own component families. Native shops do not sell this Unique.</p>':item.price?'<p>List price · '+item.price+' cr</p>':'')+(item.category==='auxiliary'?auxiliarySource(id):'')+'</details>';
  return '<article id="'+id+'"><header><small>'+escape(item.faction||item.origin)+' · '+escape(item.category)+'</small><h2>'+escape(item.name)+'</h2></header><div class="pair">'+art(item.art,item.name,item.tier)+(q?art(item.uniqueArt,name,'Unique'):'')+'</div><p>'+escape(item.description)+'</p>'+(item.quote?'<p><em>“'+escape(item.quote.text)+'” — '+escape(item.quote.by)+'</em></p>':'')+(q?'<h3>Unique · '+escape(name)+'</h3><p>'+escape(item.uniqueDescription)+'</p>':standalone?'<h3>Unique · '+escape(name)+'</h3>':'')+details+rare+requirements+'</article>';
}
const items=Object.entries(catalog);
const rarityStyles=await readFile(new URL('apps/client/outfit-rarity.css',root),'utf8');
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Outfitter field guide · Between Jumpgates</title><style>'+rarityStyles+'*{box-sizing:border-box}body{margin:0;background:#0a131a;color:#e8eef1;font:16px/1.5 system-ui}main{max-width:1350px;margin:auto;padding:2rem clamp(1rem,4vw,4rem)}h1,h2,h3{font-family:Georgia,serif;font-weight:500;line-height:1.12}h1{font-size:clamp(2.3rem,6vw,4rem);margin:.4rem 0}h2{font-size:1.65rem;margin:.35rem 0}h3{font-size:1.15rem;color:#edc791}small{color:#a4cbce;letter-spacing:.06em}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,28rem),1fr));gap:1rem}article{padding:1rem;background:#11212d;border:1px solid #354953;border-radius:4px}.pair{display:flex;gap:.6rem;margin-top:1rem}figure{margin:0;flex:1;min-width:0}img{width:100%;display:block;aspect-ratio:1;object-fit:contain;background:#08141c}figcaption{font-size:.85rem;color:#bcd2d5;padding:.35rem 0}section>h2{margin:2rem 0 .8rem}.boost{border-top:1px solid #40545c;padding-top:.7rem;color:#f4d8ad}nav{display:flex;flex-wrap:wrap;gap:.5rem 1rem}a{color:#9edbe0}p{max-width:75ch}</style><main><small>BABYLON 5 · BETWEEN JUMPGATES</small><h1>Outfitter field guide</h1><p>Inspect the standard issue and its named unique variant side by side. Rare drops use the standard artwork and roll a stat increase. Quests disclose an equipment family. Named champions hold signature auxiliaries. A matching compact adds compatible equipment to eligible Unique boarding rolls. Outfitters also offer premium credit-only shipping containers with exact disclosed odds, and occasional shared Rare consignments.</p>'+
  '<nav>'+['weapon','shield','reactor','drive','thrusters','scanner','plating','marines','auxiliary','ammunition'].map(c=>'<a href="#group-'+c+'">'+c+'</a>').join('')+'</nav>'+
  '<section id="mission-equipment-sources"><h2>Current mission equipment sources</h2><p>When a successful mission awards equipment, each eligible pilot receives one item from the disclosed family. Oversize rewards remain pending at the mission’s issuing berth.</p><ul>'+currentEquipmentMissions.map(source=>'<li>'+escape(source.title)+' · '+escape(source.family)+' · '+formatOdds(missionOdds(source.id))+'</li>').join('')+'</ul></section>'+
  [...new Set(items.map(([,item])=>item.category))].map(c=>'<section id="group-'+c+'"><h2>'+escape(c[0].toUpperCase()+c.slice(1))+'</h2><div class="grid">'+items.filter(([,i])=>i.category===c).map(card).join('')+'</div></section>').join('')+'</main></html>';
if(html.includes('NaN'))throw Error('Missing catalog boost source');
await writeFile(new URL('apps/client/public/outfit-catalog.html',root),html);
