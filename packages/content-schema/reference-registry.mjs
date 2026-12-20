import {isContentId} from '../contracts/content-id.mjs';

// Identity lookup for an already-authorized, caller-versioned registry only.
// It does not establish schema validity, asset readiness or permission.
export function createReferenceRegistry(records, approvedCategories) {
  if (!Array.isArray(records) || !(approvedCategories instanceof Set)) throw new TypeError('Invalid registry input');
  const categories=new Set();
  Set.prototype.forEach.call(approvedCategories, category => {
    if (typeof category !== 'string') throw new TypeError('Invalid category');
    categories.add(category);
  });
  const byId=new Map();
  for (let i=0;i<records.length;i++) {
    const item=Object.getOwnPropertyDescriptor(records,String(i));
    if (!item || !Object.hasOwn(item,'value')) throw new TypeError('Sparse or accessor registry');
    const record=item.value;
    if (!record || typeof record !== 'object') throw new TypeError('Invalid registry record');
    const id=Object.getOwnPropertyDescriptor(record,'id');
    const category=Object.getOwnPropertyDescriptor(record,'category');
    if (!id || !category || !Object.hasOwn(id,'value') || !Object.hasOwn(category,'value') ||
        !isContentId(id.value) || typeof category.value !== 'string' || !categories.has(category.value)) throw new TypeError('Invalid registry record');
    if (byId.has(id.value)) throw new Error('Duplicate content ID');
    // Capture identity only, avoiding a mutable record changing after construction.
    byId.set(id.value,category.value);
  }
  return Object.freeze({resolve(id,expectedCategory) {
    if (!isContentId(id) || typeof expectedCategory !== 'string' || !categories.has(expectedCategory)) return {ok:false,code:'INVALID_REFERENCE'};
    if (!byId.has(id)) return {ok:false,code:'MISSING_REFERENCE'};
    if (byId.get(id)!==expectedCategory) return {ok:false,code:'WRONG_CATEGORY'};
    return {ok:true,id};
  }});
}
