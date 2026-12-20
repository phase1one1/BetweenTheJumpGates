// Pure necessary compatibility check over already-validated data.
// It does not authenticate a client, verify artifacts, or fence admission.
export function matchesG1Compatibility(client, active) {
  if (!client || !active || client.protocolVersion !== 1 || active.protocolVersion !== 1) return false;
  for (const key of ['simVersion','simHash','contentHash']) {
    if (typeof client[key] !== 'string' || typeof active[key] !== 'string' || client[key] !== active[key]) return false;
  }
  if (typeof client.build !== 'string' || !Array.isArray(active.allowedBuilds)) return false;
  let found=false;
  for (let i=0;i<active.allowedBuilds.length;i++) {
    if (!Object.hasOwn(active.allowedBuilds,i) || typeof active.allowedBuilds[i] !== 'string') return false;
    if (active.allowedBuilds[i] === client.build) found=true;
  }
  return found;
}
