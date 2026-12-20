// Shield presentation identifies the target's operating faction, not the attacker.
const palette=Object.freeze({
  earth:[.32,.65,1],centauri:[.78,.56,1],narn:[1,.72,.25],minbari:[.25,.88,.83],
  drazi:[.43,.92,.36],rangers:[.72,1,.88],vorlon:[1,.98,.91],shadow:[1,.22,.3],
  outlaw:[1,.45,.18],civilian:[.66,.75,.82],
});
const aliases={earth:'earth',earthforce:'earth',earthalliance:'earth',centauri:'centauri',narn:'narn',minbar:'minbari',minbari:'minbari',
  drazi:'drazi',ranger:'rangers',rangers:'rangers',vorlon:'vorlon',shadows:'shadow',shadow:'shadow',
  raider:'outlaw',raiders:'outlaw',pirate:'outlaw',outlaw:'outlaw',independent:'civilian',civilian:'civilian'};
const origins={aurora:'earth',starfury:'earth',sentri:'centauri',frazi:'narn',flyer:'minbari',nial:'minbari',
  sky_serpent:'drazi','sun-hawk':'drazi','white-star':'rangers','vorlon-fighter':'vorlon','shadow-fighter':'shadow'};

export function shieldColor({targetFaction,targetHullId}={}){
  const faction=typeof targetFaction==='string' ? targetFaction.toLowerCase().replace(/^faction\./,'').replace(/[\s_-]/g,'') : '';
  // An explicit but unrecognized faction stays neutral; it must not inherit its hull's builder.
  const key=faction ? aliases[faction] : origins[targetHullId];
  return [...(palette[key]??palette.civilian)];
}
export function shieldHighlight(color,mix=.55){return color.map(c=>c+(1-c)*mix);}
