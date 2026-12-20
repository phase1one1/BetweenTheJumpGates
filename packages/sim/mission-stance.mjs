// Shared by the mission controller, pilot model and traffic snapshot. A ship
// can retain its story allegiance and objective after it leaves the fight.
// A protected ward can be attacked until it physically crosses its exit.
export const standingDown=(ship,allowWard=false)=>!!((ship.missionHold&&!allowWard)||ship.missionCeased||ship.missionDepart||
  ship.missionRetiring||ship.missionWithdrawing||ship.inTransit||ship.missionGateIncoming||
  ship.missionForming||ship.missionDeparted||(!allowWard&&ship.missionVortex?.kind==='depart'));
