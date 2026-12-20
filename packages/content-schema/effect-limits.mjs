// Provisional resource guard for already-parsed JSON effect lists.
// This is not a duplicate-key/byte-limited parser, schema, evaluator or authorization.
// Values must originate from a trusted JSON parser, not proxies or arbitrary JS objects.
const MAX_EFFECTS = 128;
const MAX_DEPTH = 32;
const MAX_NODES = 4096;
const MAX_FIELDS = 32;
const MAX_ARRAY = 128;
const MAX_STRING = 4096;

export function checkEffectLimits(root) {
  if (!Array.isArray(root) || Object.getPrototypeOf(root) !== Array.prototype) return {ok:false,error:'invalid_list'};
  if (root.length > MAX_EFFECTS) return {ok:false,error:'max_effects'};
  const stack = [{value:root,depth:1}], seen = new WeakSet();
  let nodes = 1;
  while (stack.length) {
    const {value,depth} = stack.pop();
    if (depth > MAX_DEPTH) return {ok:false,error:'max_depth'};
    if (typeof value === 'string') {
      if (value.length > MAX_STRING) return {ok:false,error:'max_string'};
      continue;
    }
    if (value === null || typeof value === 'boolean') continue;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) return {ok:false,error:'invalid_value'};
      continue;
    }
    if (typeof value !== 'object') return {ok:false,error:'invalid_value'};
    const array = Array.isArray(value), proto = Object.getPrototypeOf(value);
    if (array ? proto !== Array.prototype : (proto !== Object.prototype && proto !== null)) return {ok:false,error:'non_plain'};
    if (seen.has(value)) return {ok:false,error:'repeated_reference'};
    seen.add(value);
    const keys = Reflect.ownKeys(value);
    if (keys.some(k => typeof k !== 'string' || k.length > MAX_STRING)) return {ok:false,error:'invalid_key'};
    if (array) {
      if (value.length > MAX_ARRAY) return {ok:false,error:'max_array'};
      if (keys.length !== value.length + 1) return {ok:false,error:'invalid_array'};
    } else if (keys.length > MAX_FIELDS) return {ok:false,error:'max_fields'};
    const childKeys = array ? Array.from({length:value.length},(_,i)=>String(i)) : keys;
    if (nodes + childKeys.length > MAX_NODES) return {ok:false,error:'max_nodes'};
    nodes += childKeys.length;
    for (let i = childKeys.length - 1; i >= 0; i--) {
      const descriptor = Object.getOwnPropertyDescriptor(value,childKeys[i]);
      if (!descriptor || !Object.hasOwn(descriptor,'value') || !descriptor.enumerable) return {ok:false,error:'invalid_property'};
      const child = descriptor.value;
      if (value === root && (!child || typeof child !== 'object' || Array.isArray(child))) return {ok:false,error:'invalid_effect'};
      stack.push({value:child,depth:depth+1});
    }
  }
  return {ok:true,nodes};
}
