// Operates only on already-evaluated, caller-bounded data; not authorization.
export function booleanOperation(op, operands) {
  if (!['all','any','not'].includes(op)) return {ok:false,code:'UNKNOWN_OPERATOR'};
  if (!Array.isArray(operands)) return {ok:false,code:'INVALID_OPERANDS'};
  if ((op === 'not' && operands.length !== 1) || (op !== 'not' && operands.length === 0)) return {ok:false,code:'INVALID_ARITY'};
  let all=true, any=false;
  for (let i=0;i<operands.length;i++) {
    const descriptor=Object.getOwnPropertyDescriptor(operands,String(i));
    if (!descriptor || !Object.hasOwn(descriptor,'value') || typeof descriptor.value !== 'boolean') return {ok:false,code:'INVALID_BOOLEAN'};
    all &&= descriptor.value;
    any ||= descriptor.value;
  }
  return {ok:true,value:op === 'all' ? all : op === 'any' ? any : !all};
}
