import registry from '../../content/systems/public-2258.json' with {type:'json'};
import rules from '../../content/systems/npc-traffic.json' with {type:'json'};

const profiles=new Map(registry.systems.map(system=>[system.id,rules.profiles[system.traffic]]));
export function trafficProfile(systemId){
  return profiles.get(systemId) ?? rules.profiles.isolated;
}

// Ships a standing station patrol may keep in this system: its waves times one capital plus the most escorts, or the security allowance.
export function patrolReserve(systemId){
  const security=rules.patrols.security[systemId];
  if(security)return (security.capital?1:0)+security.escorts[1]+(security.visitor?1:0);
  const {waves,escorts}=trafficProfile(systemId).patrol;
  return waves*(1+escorts[1]);
}

// The ship budget for travelling traffic, standing patrols and staged clashes together. A front-line system (canon war level 1 to 3) may
// carry a few more ships, a home port keeps room for its standing patrol.
export function shipBudgetFor(systemId,warLevel=0){
  return trafficProfile(systemId).shipBudget+patrolReserve(systemId)+(rules.warBudget[Math.max(0,Math.min(3,warLevel|0))] ?? 0);
}
