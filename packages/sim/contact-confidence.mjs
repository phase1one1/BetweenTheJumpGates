// The words of a private supply job, for each thing it can ask for ({n}: the units). A program without `words` keeps those of its contract type.
const CLINIC='Ha’Rin runs the clinic on Narn, the one you helped to keep open. ';
const clinicWords=Object.freeze({
  ore:Object.freeze({
    premise:CLINIC+'Its boiler has cracked, and without steam nobody can clean a surgeon’s tools. The port foundry will cast a new one if somebody brings the ore.',
    job:'Mine {n} units of bulk ore from an asteroid and bring them to the port on Narn, for the new boiler of Ha’Rin’s clinic. No trading post sells ore.',
    text:'Mar’Tesh signs for everything the clinic orders. Dock on Narn with the full load of ore in your hold.',
    thanks:Object.freeze({speaker:'Ha’Rin',text:'This is Ha’Rin, at the clinic. The foundry has started on our boiler. By tomorrow we will have clean knives again. Thank you.'})}),
  'selari-silks':Object.freeze({
    premise:CLINIC+'Its burn ward is full. Selari silk is the one cloth that does not stick to a burn, and nobody on Narn sells it.',
    job:'Buy {n} units of Selari silks in another system and bring them to the port on Narn, as dressings for the burn ward of Ha’Rin’s clinic.',
    text:'Mar’Tesh signs for everything the clinic orders. Dock on Narn with all the silk in your hold.',
    thanks:Object.freeze({speaker:'Ha’Rin',text:'This is Ha’Rin, at the clinic. We changed every dressing on the ward today, and nobody screamed. That was your silk. Thank you.'})})
});
// Private progression lives alongside existing authored contact marks.
export const contactPrograms=Object.freeze({
  ha_rin:Object.freeze({issuer:'narn',systemId:'narn',portId:'narn-port',role:'relief',family:'supply',giver:'Mar’Tesh',work:'Ha’Rin’s clinic relief',words:clinicWords,endorsement:Object.freeze({id:'narn-frazi-license',kind:'license',label:'Narn Frazi license',faction:'narn',factionLabel:'Narn',minStanding:10,systemId:'narn',portId:'narn-port',issuerAuthority:'narn',vendor:'narn',level:2,hullId:'frazi'})}),
  vestara:Object.freeze({issuer:'league',systemId:'copper_exchange',portId:'copper_exchange-port',role:'freight',family:'delivery',giver:'Ves’Tara',work:'Ves’Tara’s private freight',endorsement:Object.freeze({id:'narn-regime-plating',kind:'outfit',label:'Regime laminated armor',faction:'narn',factionLabel:'Narn',minStanding:10,systemId:'copper_exchange',portId:'copper_exchange-port',outfitId:'regimePlating'})}),
  mara_venn:Object.freeze({issuer:'b5-security',systemId:'epsilon',portId:'station',role:'salvage',family:'recovery',giver:'Mara Venn',work:'Mara Venn’s dock recovery'})
});

export const confidenceBand=score=>score<=-20?'wary':score>=45?'trusted':score>=20?'recommended':'acquainted';
const clamp=value=>Number.isInteger(value)?Math.max(-60,Math.min(60,value)):0;

export function seedContactConfidence(record,worked=0){
  if(Number.isInteger(record?.confidence))return clamp(record.confidence);
  if(record?.remembers==='+')return 24;
  if(record?.remembers==='-')return -24;
  return Math.max(0,Math.min(3,Number.isSafeInteger(worked)?worked:0))*8;
}

export function advanceContactConfidence(record,{delta,routine=false,chapter}){
  const before=clamp(record.confidence);
  if(routine){
    if(!Number.isInteger(chapter)||chapter<1||chapter>5)return before;
    const credits=(record.routineConfidence??={});
    const used=Math.max(0,Math.min(24,Number.isInteger(credits[chapter])?credits[chapter]:0));
    delta=Math.min(8,24-used,Math.max(0,24-before));
    if(delta>0)credits[chapter]=used+delta;
  }
  if(!Number.isInteger(delta)||delta<-120||delta>120)return before;
  record.confidence=clamp(before+delta);
  return record.confidence;
}
