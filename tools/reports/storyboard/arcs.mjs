// Mission storyboard: escalation across an arc (docs/plans/mission-storyboard.md, section 7). When arc mission B requires arc mission A
// completed (requirements.completed) and both were storyboarded in the same invocation, B's measured fights are compared with A's: B
// should be harder on at least one measure and easier on none, or it gets WARN "does not escalate". Pure functions over the summaries.

const TIERS=['green','standard','veteran','ace','elite'];
const tierRank=tier=>{const index=TIERS.indexOf(tier);return index<0?1:index;};// an untiered ship counts as standard

/**
 * What the solo runs of one mission measured, at its hardest path: {hostiles (hostile ships met over the path's fights), strength (their
 * total hull, armour and shield from the geometry facts), tier (mean tier rank of the hostile ships spawned at those fights: 0 green,
 * 1 standard, 2 veteran), fights (fight nodes on the path), healthLeft (the lowest pilot or ward health, %, in any solo fight; lower is
 * harder)}. Each measure is the maximum over paths (healthLeft the minimum). Null when no path met a fight.
 */
export function arcProfile(summary){
  const definition=summary.definition;let profile=null;
  for(const path of summary.paths??[]){
    const fights=(path.result?.nodes??[]).filter(rec=>rec.flown&&!rec.scene&&rec.hostiles>0);
    if(!fights.length)continue;
    let hostiles=0,strength=0,tierSum=0,tierCount=0,low=100;
    for(const rec of fights){
      hostiles+=rec.hostiles;
      for(const group of summary.geometry?.find(row=>row.nodeId===rec.nodeId)?.groups??[])if(group.hostile)strength+=(group.durability??0)*(group.count??1);
      for(const spawn of definition.nodes?.[rec.nodeId]?.enter??[])if(spawn.type==='spawn'&&spawn.hostile)for(const ship of spawn.ships??[]){const n=ship.count??1;tierSum+=tierRank(ship.tier)*n;tierCount+=n;}
      for(const ward of Object.values(rec.wards??{}))if(Number.isFinite(ward.min))low=Math.min(low,ward.min);
      if(Number.isFinite(rec.pilotMin))low=Math.min(low,rec.pilotMin);
    }
    const row={hostiles,strength:Math.round(strength),tier:tierCount?Math.round(tierSum/tierCount*100)/100:1,fights:fights.length,healthLeft:low};
    profile=profile?{hostiles:Math.max(profile.hostiles,row.hostiles),strength:Math.max(profile.strength,row.strength),tier:Math.max(profile.tier,row.tier),fights:Math.max(profile.fights,row.fights),healthLeft:Math.min(profile.healthLeft,row.healthLeft)}:row;
  }
  return profile;
}

// Each measure: how to tell harder from easier, with a tolerance so noise in health (5 points) and strength (5 %) is not a trend.
const MEASURES=[
  {key:'hostiles',label:'hostile ships',harder:(b,a)=>b>a,easier:(b,a)=>b<a},
  {key:'strength',label:'hostile strength (hull, armour, shield)',harder:(b,a)=>b>a*1.05,easier:(b,a)=>b<a*.95},
  {key:'tier',label:'mean hostile tier',harder:(b,a)=>b>a+.01,easier:(b,a)=>b<a-.01},
  {key:'fights',label:'fight nodes',harder:(b,a)=>b>a,easier:(b,a)=>b<a},
  {key:'healthLeft',label:'lowest pilot or ward health',harder:(b,a)=>b<a-5,easier:(b,a)=>b>a+5}];

/** Compares profile B (the sequel) with A: {harder:[label], easier:[label], escalates, rows:[{label, a, b, verdict}]}. */
export function compareProfiles(a,b){
  const rows=MEASURES.map(m=>({label:m.label,a:a[m.key],b:b[m.key],verdict:m.harder(b[m.key],a[m.key])?'harder':m.easier(b[m.key],a[m.key])?'easier':'same'}));
  const harder=rows.filter(row=>row.verdict==='harder').map(row=>row.label),easier=rows.filter(row=>row.verdict==='easier').map(row=>row.label);
  return {harder,easier,escalates:harder.length>0&&!easier.length,rows};
}

/**
 * Escalation for every arc mission among `summaries` that requires another arc mission completed. Returns Map missionId ->
 * [{prior, skipped?, flag?, rows?}]: `skipped` says why no comparison was made (the prior mission was not storyboarded in this
 * invocation, is not an arc, or one of the two met no fight); `flag` is the WARN text when B does not escalate.
 */
export function escalation(summaries){
  const byId=new Map(summaries.map(summary=>[summary.definition.id,summary])),out=new Map();
  for(const summary of summaries){
    const b=summary.definition;
    if(b.kind!=='arc')continue;
    for(const priorId of b.requirements?.completed??[]){
      const list=out.get(b.id)??out.set(b.id,[]).get(b.id),prior=byId.get(priorId);
      if(!prior){list.push({prior:priorId,skipped:priorId+' was not storyboarded in this invocation (run both together to compare)'});continue;}
      if(prior.definition.kind!=='arc'){list.push({prior:priorId,skipped:priorId+' is not an arc mission'});continue;}
      const pa=arcProfile(prior),pb=arcProfile(summary);
      if(!pa||!pb){list.push({prior:priorId,skipped:(!pa?priorId:b.id)+' met no fight in its solo runs'});continue;}
      const verdict=compareProfiles(pa,pb);
      list.push({prior:priorId,rows:verdict.rows,harder:verdict.harder,easier:verdict.easier,flag:verdict.escalates?null:'does not escalate: '+b.id+' is '+(verdict.harder.length?'harder on '+verdict.harder.join(', ')+' but ':'not harder than '+priorId+' on any measure'+(verdict.easier.length?' and ':''))+(verdict.easier.length?'easier on '+verdict.easier.join(', ')+' than '+priorId:'')});
    }
  }
  return out;
}
