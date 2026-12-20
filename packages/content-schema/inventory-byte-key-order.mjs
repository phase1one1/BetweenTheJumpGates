// Pure comparator for already validated, immutable nonempty octet sequences.
// Zero means equal bytes; inventory callers must separately reject duplicates.
export function compareInventoryByteKeys(a,b) {
  const common=Math.min(a.length,b.length);
  for(let i=0;i<common;i++) {
    if(a[i]<b[i]) return -1;
    if(a[i]>b[i]) return 1;
  }
  return a.length<b.length?-1:a.length>b.length?1:0;
}
