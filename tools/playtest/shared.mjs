// Small things that every part of the harness needs, each written once.

/** The middle value; between two, half of both. Leaves out what was not measured. Null of nothing. */
export const median=list=>{const rows=list.filter(Number.isFinite).toSorted((a,b)=>a-b),n=rows.length;return n?(rows[(n-1)>>1]+rows[n>>1])/2:null;};
/** Runs `work(row)` over the rows, `jobs` at a time, and says how many are left. `ready()` is asked before each one: false takes no new one. */
export async function pool(rows,jobs,work,ready=()=>true){
  const rest=[...rows],next=async()=>{while(rest.length&&await ready()&&rest.length)await work(rest.shift());};
  await Promise.all(Array.from({length:Math.max(1,jobs)},next));return rest.length;
}
