// Bounded development-sortie tools. Charges and cooldowns belong to the pilot account.
import {resolvePilotLoadout} from './flight-content.mjs';
import {serviceFitEarned} from './service-fit.mjs';
import {activeEliteMageTool,activateEliteMageTool,eliteMageProfile,eliteMageProfiles,eliteProbeWaitMs} from './elite-mage-tools.mjs';
import {eliteDesign} from './elite-uniques.mjs';
export const mageTools=Object.freeze({
 mirage:{name:'Mirage projector',charges:3,cooldownMs:30000,durationMs:8000,effect:'A decoy draws hostile guided missiles for 8 s',description:'Three decoys per sortie; redirects eligible hostile guided shots for 8 s. 30 s cooldown.'},
 veil:{name:'Veil lattice',charges:3,cooldownMs:30000,durationMs:8000,effect:'Hostiles lose you and guided missiles lose lock for 8 s',description:'Three uses; suppresses trainer detection and hostile guidance for 8 s. 30 s cooldown.'},
 probe:{name:'Homunculus survey drone',charges:3,cooldownMs:20000,durationMs:10000,active:false,effect:'Not yet active: launches but returns no readings',description:'Not yet active: uses a charge and starts its cooldown but returns no readings.'},
 repair:{name:'Woven repair module',charges:3,cooldownMs:30000,durationMs:0,repairHull:15,effect:'Restores up to 15 hull at once; not on a disabled hull',description:'Three patches restore up to 15 hull points. Cannot revive a disabled hull. 30 s cooldown.'}
});
export function mageToolProfileForOutfit(outfitId) {
 const design=eliteDesign(outfitId),base=design?.baseOutfitId ?? outfitId;
 const kind=typeof base==='string' && base.startsWith('mage_') ? base.slice(5) : undefined;
 const stock=mageTools[kind];
 if(!stock || design?.id!==outfitId)return stock;
 return {...stock,...eliteMageProfiles[kind],name:design.name,effect:design.signature.text,description:design.tradeoff};
}
export function activeMageTool(p,kind,now=Date.now()) {
 if(eliteMageProfile(p,kind))return activeEliteMageTool(p,kind);
 return resolvePilotLoadout(p)?.mageTool===kind && (p.account?.mageTools?.[kind]?.activeUntil || 0)>now;
}
export function activateMageTool(p,now=Date.now(),testMode=false,world) {
 const kind=resolvePilotLoadout(p)?.mageTool,def=mageTools[kind];
 if(!p || !def || (!testMode && !serviceFitEarned(p.account,'mage-service-fit')) || p.docked || p.jump || p.trainingRecoverySeconds)return false;
 const tools=p.account.mageTools ||= {},state=tools[kind] ||= {charges:def.charges,readyAt:0,activeUntil:0};
 if(state.charges<=0 || now<state.readyAt || (kind==='repair' && (p.hull<=0 || p.hull>=p.maxHull)))return false;
 if(eliteMageProfile(p,kind))return activateEliteMageTool(world,p,kind,state,now);
 state.charges--;state.readyAt=now+def.cooldownMs;state.activeUntil=now+def.durationMs;
 if(kind==='repair'){p.hull=Math.min(p.maxHull,p.hull+def.repairHull);if(p.hull===p.maxHull)delete p.hullScars;}
 p.account.toolMessage=def.name+' activated. '+state.charges+' charges remain.';
 return true;
}
export function mageToolView(p,now=Date.now()) {
 const kind=resolvePilotLoadout(p)?.mageTool,def=mageTools[kind];if(!def)return null;
 const state=p.account?.mageTools?.[kind],elite=eliteMageProfile(p,kind);
 const profile=elite ? mageToolProfileForOutfit('mage_'+kind+'_e') : def;
 const waitMs=Math.max(0,(state?.readyAt || 0)-now,elite && kind==='probe'?eliteProbeWaitMs(p):0);
 return {kind,...profile,remaining:Math.min(state?.charges ?? profile.charges,profile.charges),waitMs};
}
