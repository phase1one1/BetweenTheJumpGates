// A mission definition without its co-op policy, for tests and tools that fly one step of it alone: a copy with other steps or requirements no
// longer fits the policy, and a prize list (`rewards.pool` and its companions) is only allowed with one.
export function bareMission(definition){
  delete definition.policyVersion;
  for(const field of ['pool','poolFrom','gearWhen'])delete definition.rewards?.[field];
  return definition;
}
