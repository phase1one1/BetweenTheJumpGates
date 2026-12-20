// Draft resource guard for already-parsed JSON condition trees. It does not
// validate the full schema, resolve content, evaluate conditions, or authorize.
// Limits are provisional; approved compiler limits and bounded-byte parsing
// are separate W0 decisions.
const HARD = Object.freeze({ maxDepth: 64, maxNodes: 4096, maxFanout: 32 });
const DEFAULTS = Object.freeze({ maxDepth: 32, maxNodes: 256, maxFanout: 32 });
const LEAVES = new Set(['compare', 'hasFlag', 'hasLicense', 'hasCargo']);

export function checkConditionLimits(root, options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options) ||
      ![Object.prototype,null].includes(Object.getPrototypeOf(options))) return {ok:false, error:'invalid_limits'};
  const optionKeys=Reflect.ownKeys(options);
  if (optionKeys.some(key => typeof key !== 'string' || !Object.hasOwn(HARD,key) ||
      !Object.hasOwn(Object.getOwnPropertyDescriptor(options,key),'value'))) return {ok:false,error:'invalid_limits'};
  const limits = {...DEFAULTS, ...options};
  if (
      Object.keys(HARD).some(key => !Number.isSafeInteger(limits[key]) || limits[key] < 1 || limits[key] > HARD[key])) {
    return {ok:false, error:'invalid_limits'};
  }
  const stack = [{node:root, depth:1}], seen = new WeakSet();
  let scheduled = 1;
  while (stack.length) {
    const {node,depth} = stack.pop();
    if (!node || typeof node !== 'object' || Array.isArray(node) ||
        ![Object.prototype,null].includes(Object.getPrototypeOf(node))) return {ok:false,error:'invalid_node'};
    if (seen.has(node)) return {ok:false,error:'repeated_reference'};
    seen.add(node);
    if (depth > limits.maxDepth) return {ok:false,error:'max_depth'};
    const keys=Reflect.ownKeys(node);
    if(keys.length>32 || keys.some(key=>{
      if(typeof key!=='string') return true;
      const d=Object.getOwnPropertyDescriptor(node,key);
      return !d || !Object.hasOwn(d,'value') || !d.enumerable;
    })) return {ok:false,error:'invalid_property'};
    const op = Object.getOwnPropertyDescriptor(node,'op');
    if (!op || !Object.hasOwn(op,'value') || typeof op.value !== 'string') return {ok:false,error:'invalid_op'};
    let children;
    if (op.value === 'all' || op.value === 'any') {
      const value = Object.getOwnPropertyDescriptor(node,'conditions');
      if (!value || !Object.hasOwn(value,'value') || !Array.isArray(value.value)) return {ok:false,error:'invalid_children'};
      children = value.value;
      if (Object.getPrototypeOf(children)!==Array.prototype) return {ok:false,error:'invalid_children'};
      if (children.length > limits.maxFanout) return {ok:false,error:'max_fanout'};
      const childKeys=Reflect.ownKeys(children);
      if(childKeys.length!==children.length+1) return {ok:false,error:'invalid_children'};
      for(let i=0;i<children.length;i++) {
        const d=Object.getOwnPropertyDescriptor(children,String(i));
        if(!d || !Object.hasOwn(d,'value') || !d.enumerable) return {ok:false,error:'invalid_children'};
      }
    } else if (op.value === 'not') {
      const value = Object.getOwnPropertyDescriptor(node,'condition');
      if (!value || !Object.hasOwn(value,'value')) return {ok:false,error:'invalid_children'};
      children = [value.value];
    } else if (LEAVES.has(op.value)) {
      children = [];
    } else return {ok:false,error:'unknown_op'};
    if (scheduled + children.length > limits.maxNodes) return {ok:false,error:'max_nodes'};
    scheduled += children.length;
    for (let i = children.length - 1; i >= 0; i--) stack.push({node:children[i],depth:depth+1});
  }
  return {ok:true,nodes:scheduled};
}
