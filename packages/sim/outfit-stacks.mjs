// Stacking of identical loose outfits for the locker and Bonded Storage lists, and the server's check for multi-item orders.
// Only a regular hardware item with no boosts, signature or permit stacks, and only with an item whose record is identical
// apart from its id (same outfit id, same condition, same purchase price), so one quote and one mass fit every unit.
const regular=item=>(item.rarity??'Regular').toLowerCase()==='regular';
const loneFields=['affixes','affixVersion','permit','signatureBonus','namedId','bound','questBound','sealed','requiredLicense'];

/** A string that is equal for items that may share a stack, or undefined for an item that never stacks. */
export function stackKey(item) {
  if(!item||item.template!=='hardware'||!item.outfitId||!regular(item))return undefined;
  if(loneFields.some(field=>item[field]&&!(Array.isArray(item[field])&&!item[field].length)))return undefined;
  const {id,acquisition,...rest}=item;
  return JSON.stringify(Object.keys(rest).sort().map(key=>[key,rest[key]]));
}

/** Groups items in list order: [{key,items}]. Items that never stack, and installed ones, get a group of their own. */
export function stackGroups(items,isInstalled=()=>false) {
  const groups=[],byKey=new Map();
  for(const item of items) {
    const key=isInstalled(item)?undefined:stackKey(item);
    if(key===undefined){groups.push({key:undefined,items:[item]});continue;}
    let group=byKey.get(key);
    if(!group){group={key,items:[]};byKey.set(key,group);groups.push(group);}
    group.items.push(item);
  }
  return groups;
}

/** True when every item in a multi-item order is a regular stackable item identical to the first. */
export function sameStack(items) {
  const key=stackKey(items[0]);
  return key!==undefined&&items.every(item=>stackKey(item)===key);
}
