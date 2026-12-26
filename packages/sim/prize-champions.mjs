import lootSources from '../../content/systems/loot-sources.json' with {type:'json'};
export const CHAMPION_UNIQUE_PERCENT=lootSources.namedChampion.Unique;

export const prizeChampions=Object.freeze({
  'salt-jackal-prize':{
    captain:'Tavi Lorne',signatureId:'redshift-drive-governor',signatureName:'Redshift Drive Governor',
    hail:'Twelve years I towed wrecks home. Keep chasing me and you’ll want my old number.',
    tactic:'crossingPass',watch:'Lorne crosses your sights at speed. Watch for her turn at the end of a pass.',
    brief:'Tavi Lorne used to tow cargo into New Harbor. A tug engineer recognized her rebuilt drive governor when the Salt Jackal overtook his convoy.',
    hull:130,armor:70,shield:46,weapon:'jackalRepeater',
  },
  'broken-tooth-prize':{
    captain:'Enna Vos',signatureId:'spur-ghostscreen-relay',signatureName:'Spur Ghostshield recharge regulator',
    hail:'Go on, take a shot. The yard never did pay me for a full-power test on these shields.',
    tactic:'shieldRestart',watch:'Vos cuts power to the gun to restart her shield relay. A hit during the restart trips the breaker.',
    brief:'Enna Vos wound shield coils at Vega Drillworks. The yard traced a stolen prototype to the Broken Tooth after a convoy escort recorded its field coming back online.',
    hull:145,armor:78,shield:64,weapon:'spurInduction',
  },
});
