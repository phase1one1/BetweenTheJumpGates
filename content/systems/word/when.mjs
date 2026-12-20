// Word of mouth: the small tests that decide when a reaction, piece or taker applies (packages/sim/mission-predicates.mjs reads them).
export const flag=(key,value=true)=>({flag:key,equals:value});
export const told=(id,to)=>({wordTold:{id,to}});
export const won=id=>({completed:id});
export const lost=id=>({all:[{resolved:id},{not:{completed:id}}]});
// recentUntil(2260)(...tests): all the tests, and only before that year. Old news stops being news. The campaign ends in 2262, so 2263 means to the end.
export const recentUntil=year=>(...tests)=>({all:[...tests,...(year>2262?[]:[{not:{yearAtLeast:year}}])]});
