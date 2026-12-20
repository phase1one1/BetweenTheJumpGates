// One shape check for a ship that has entered a world, whichever path put it there (ambient traffic, mission spawn, hyperspace
// ambush, raiders, bounty and Psi wings, frontier encounters, prize targets, NPC fleet wings).
// validateShip returns a list of problems; an empty list means the ship is well formed. It does not mutate the ship.
// Used by spawn-invariants.test.mjs. Keep it to facts every consumer of a ship relies on: a missing boardingAttempts used to make
// every boarding order on a mission ship silently drop, so the shape of a boardable ship is checked here, not in each feature.
const finiteNumber=value=>typeof value==='number'&&Number.isFinite(value);
const nonEmptyString=value=>typeof value==='string'&&value.length>0;
const pools=[['hull','maxHull'],['armor','maxArmor'],['shield','maxShield']];

/**
 * @param {object} ship
 * @param {{requireKind?:boolean}} [options] requireKind false is for training drones, which carry no `kind`.
 * @returns {string[]} one sentence per problem
 */
export function validateShip(ship,{requireKind=true}={}){
  if(!ship||typeof ship!=='object')return ['ship is not an object'];
  const problems=[],name=String(ship.id??'(no id)');
  const need=(ok,text)=>{if(!ok)problems.push(name+': '+text);};
  need(nonEmptyString(ship.id)||finiteNumber(ship.id),'id must be a non-empty string or a finite number');
  if(requireKind)need(nonEmptyString(ship.kind),'kind must be a non-empty string');
  for(const axis of ['x','y','z'])need(finiteNumber(ship[axis]),'position '+axis+' is not a finite number ('+ship[axis]+')');
  for(const [pool,max] of pools){
    need(finiteNumber(ship[pool])&&ship[pool]>=0,pool+' must be a finite number >= 0 ('+ship[pool]+')');
    need(finiteNumber(ship[max])&&ship[max]>=0,max+' must be a finite number >= 0 ('+ship[max]+')');
    if(finiteNumber(ship[pool])&&finiteNumber(ship[max]))need(ship[pool]<=ship[max]+1e-6,pool+' '+ship[pool]+' exceeds '+max+' '+ship[max]);
  }
  need(finiteNumber(ship.maxHull)&&ship.maxHull>0,'maxHull must be above zero');
  for(const [key,value] of Object.entries(ship))
    if(typeof value==='number')need(Number.isFinite(value),'field '+key+' is '+value);
  if(ship.boardable===true)
    need(Number.isSafeInteger(ship.boardingAttempts)&&ship.boardingAttempts>=0,'boardable ship needs a boardingAttempts counter (boarding orders are dropped without it)');
  return problems;
}
