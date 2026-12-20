// Fixed changes evaluated before training, then passed to the same fit evaluator as retail equipment.
// Conditional changes belong to the signature hooks so their triggers are evaluated in the live simulation.
const staticChanges = {
  compactScreen:()=>({shield:82,recharge:20}),
  courierScreen:()=>({shield:135,recharge:10}),
  escortScreen:()=>({shield:185,recharge:11}),
  latticeShield:()=>({shield:155,recharge:25}),
  sheathShield:()=>({shield:150,recharge:32}),
  rangerScreen:()=>({shield:274,recharge:18}),
  vorlonSheath:()=>({shield:231}),
  fusionReactor:()=>({reactorBonusW:18e6,massKg:135}),
  houseReactor:()=>({reactorBonusW:28.5e6,massKg:210}),
  crystalReactor:()=>({reactorBonusW:30e6}),
  courierDrive:()=>({massKg:120,thrustMultiplier:1.36}),
  houseDrive:({overdrive})=>({thrustMultiplier:1.56,overdrive:{...overdrive,speed:.55,drain:22}}),
  phaseDrive:()=>({thrustMultiplier:1.40}),
  vernierJets:()=>({rollBonusPercent:20}),
  pivotJets:()=>({massKg:103,rollBonusPercent:32}),
  gimbalJets:()=>({rollBonusPercent:20}),
  gateScanner:()=>({scanLimit:21,scanHops:1}),
  listeningArray:()=>({scanLimit:20,massKg:90}),
  navBeaconLauncher:()=>({}),
  ablativePlating:()=>({armor:75,massKg:145}),
  regimePlating:()=>({armor:111,massKg:225,commercialHoldPenalty:1}),
  portMarines:()=>({marineBonusPoints:35,massKg:85}),
  regimeMarines:()=>({marineBonusPoints:47,massKg:135}),
  mage_mirage:()=>({}),
  mage_veil:()=>({}),
  mage_probe:()=>({}),
  mage_repair:()=>({}),
  humanBridge:({massKg})=>({massKg:massKg+24}),
  massExpansionS:()=>({massKg:105,holdFittingGainKg:820}),
  massExpansionM:()=>({massKg:225,holdFittingGainKg:2310}),
  massExpansionL:()=>({massKg:650,holdFittingGainKg:6200}),
};

export function eliteSystemProfile(design,nominal) {
  const change = staticChanges[design.baseOutfitId];
  if (!change) return;
  return change(nominal);
}
