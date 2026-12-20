// Pure formatting for the star chart influence bar (faction consequences P1). No DOM, no Babylon.
// Input row shape: {top:[{faction,share}x3],controller:[faction]}, from the canon envelope. The faction bar never shows Shadow or Vorlon.
export const influenceLabels=Object.freeze({
  earth:'Earth',centauri:'Centauri',narn:'Narn',minbari:'Minbari',drazi:'Drazi',civilian:'League / civilian',ranger:'Ranger',
});
// Fixed colour per faction (also distinguishable by the text list, never colour alone).
export const influenceColors=Object.freeze({
  earth:'#6fa8ff',centauri:'#e0a43a',narn:'#d8584f',minbari:'#b49cf0',drazi:'#58c98a',civilian:'#8fd3d9',ranger:'#e8e2c0',
});
const hidden=/shadow|vorlon/i;
const known=faction=>typeof faction==='string' && !hidden.test(faction);
export function factionLabel(faction) {
  return influenceLabels[faction] ?? (String(faction).charAt(0).toUpperCase()+String(faction).slice(1).replaceAll('_',' '));
}
export function influenceSegments(row) {
  const top=(row?.top ?? []).filter(entry=>known(entry.faction) && Number.isFinite(entry.share) && entry.share>0);
  const total=top.reduce((sum,entry)=>sum+entry.share,0);
  if(!total)return [];
  return top.map(entry=>({
    faction:entry.faction,label:factionLabel(entry.faction),share:entry.share,
    color:influenceColors[entry.faction] ?? '#9fb2ba',width:Math.round(entry.share/total*1000)/10,
  }));
}
export function sharesText(row) {
  return influenceSegments(row).map(segment=>segment.label+' '+segment.share).join(' · ');
}
export function controllerText(row) {
  const names=(row?.controller ?? []).filter(known).map(factionLabel);
  return names.length ? 'Held by '+names.join(' and ') : '';
}
export function badgeText(row) {
  const names=(row?.controller ?? []).filter(known).map(factionLabel);
  return names.join(' / ');
}
// P5: war chip. Input is state.warEconomy[systemId] = {war:1|2|3, shortage:[{name,pct}]}, present only for a system at war.
// Always words ("Tense", "Front line", "Siege"); the intensity never depends on colour.
export const warWords=Object.freeze({1:'Tense',2:'Front line',3:'Siege'});
const warRows=row=>{
  const war=row && typeof row==='object' ? row.war : undefined;
  if(!Number.isInteger(war) || !Object.hasOwn(warWords,war))return null;
  const shortage=(Array.isArray(row.shortage) ? row.shortage : [])
    .filter(item=>item && typeof item.name==='string' && item.name && Number.isFinite(item.pct) && item.pct>0)
    .slice(0,4).map(item=>({name:item.name.slice(0,40),pct:Math.round(item.pct)}));
  return {war,word:warWords[war],shortage};
};
// "Front line · shortage: medical supplies, drive coolant", or just "Tense" when no good is named.
export function warChipText(row) {
  const parsed=warRows(row);
  if(!parsed)return '';
  return parsed.shortage.length ? parsed.word+' · shortage: '+parsed.shortage.map(item=>item.name).join(', ') : parsed.word;
}
// Market desk line with the size of each rise, for the berth's own system.
export function warMarketLine(row) {
  const parsed=warRows(row);
  if(!parsed || !parsed.shortage.length)return '';
  const goods=parsed.shortage.map(item=>item.name+' (+'+item.pct+'%)').join(', ');
  return (parsed.war>=2 ? 'Front-line shortage: ' : 'Tense market, shortage: ')+goods;
}
export const warAriaLabel=row=>{const text=warChipText(row);return text ? 'War economy. '+text+'.' : '';};
// All text lines for the hover and focus panel, and the single aria-label for the bar.
export function influenceLines(row) {
  return [sharesText(row),controllerText(row)].filter(Boolean);
}
export function influenceAriaLabel(row) {
  const lines=influenceLines(row);
  return lines.length ? 'Faction presence. '+lines.join('. ').replace(/\.\./g,'.')+(lines.at(-1).endsWith('.')?'':'.') : '';
}
