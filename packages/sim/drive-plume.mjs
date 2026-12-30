import {earthforceOneDrives} from './earthforce-one.mjs';
import {galleryDrives} from './gallery-ships.mjs';
// Sockets surveyed from the flight models in game metres, after hull scaling.
// Each channel is [x, y, z, diameter] at the aperture, with +Z forward.
const pair=(x,y,z,d)=>[[-x,y,z,d],[x,y,z,d]];
const corners=(x,y,z,d)=>[-1,1].flatMap(sx=>[-1,1].map(sy=>[sx*x,sy*y,z,d]));
const caravanDrive=(x,y,z,d)=>[[-x,y,z,d],[x,y,z,d],[-x,-y,z,d],[x,-y,z,d]];
const omega=[corners(10.22297872,10.22297872,-162.12382979,7.15),pair(6.81531915,8.51914894,157.87255319,2.86)];
const aurora=[corners(5.25,4.55,-3.29,1.1),corners(5.25,4.55,1.7,.73)];
const layouts={
  meridian:[pair(4.33,-.14,-15.81,1.4),pair(3.4,-.9,11.8,.58)],
  kestrel:[pair(5.1,-.105,-13.52,1.45),pair(2.55,-.45,6.7,.54)],
  frontier:[pair(7.5,-.45,-15.35,2),pair(3.8,-1.85,12.9,.76)],
  aurora,starfury:aurora,'psi-starfury':aurora,
  swift:[pair(2.8,0,-7.5,.85),pair(2.8,0,-.5,.48)],
  gantry:[pair(4.2,-.35,-6,1.55),pair(5,.45,9.5,.68)],
  lantern:[pair(2.1,-.9,-9.5,1.2),pair(1.75,-.8,7.7,.58)],
  flyer:[pair(.9,-.12,-5.75,.55),[]],
  sky_serpent:[pair(2.6,0,-5.11,.95),pair(2.6,0,4.64,.45)],
  nial:[[Math.PI/2,Math.PI*7/6,Math.PI*11/6].flatMap(a=>[-.4,.4].map(t=>[Math.cos(a)*7.1-Math.sin(a)*t,Math.sin(a)*7.1+Math.cos(a)*t,-6.65,.42])),pair(.95,.65,4.75,.45)],
  frazi:[pair(2.7,0,-7.89,.84),pair(.85,-.49,2.68,.4)],
  sentri:[pair(.82,-.16,-5.81,.60),pair(1.15,-.26,-.48,.32)],
  artemis:[pair(6.31578947,0,-38.2,4.21052632),pair(3.78947368,1.26315789,38.93157895,1)],
  'bulk-freighter':[[[0,0,-63.2,5.7]],pair(3,0,60.3,1.1)],
  cargo:[caravanDrive(.675,.675,-30.65,.575),pair(1.2,2,17.1,.35)],
  caravan:[caravanDrive(1.107,1.107,-50.266,.943),pair(1.968,3.28,28.044,.574)],
  dagkar:[[[0,-.1,-42.34,2.6]],[]],
  gquan:[[[0,7.63315508,-125.58,9.76042781],...pair(9.08683068,-6.50695187,-125.58,9.76042781)],pair(4.98966883,.92847514,65,1.2513369)],
  hyperion:[[[0,-.93103448,-70.47,4.46896552],...pair(10.14827586,.93103448,-70.47,4.46896552)],pair(2.60689655,.37241379,70.605,1.485)],
  maximus:[pair(11.3,-.7,-35.2,1.4),pair(3.4,.1,35.3,1)],
  nova:[[-1,1].flatMap(s=>[14.95,-11.05].map(y=>[s*13.65,y,-171.86,7.02])),pair(10.4,-26,171.99,2.6)],
  octurion:[[-32.5,-14.3,14.3,32.5].map(x=>[x,-2.6,-161.85,5.2]),[]],
  olympus:[corners(6,4.6,-19.6,1.15),pair(2.4,.4,24.7,.7)],
  omega,'omega-hybrid':omega,
  'salt-jackal':[pair(2.2,-1.2,-12.6,2.4),pair(1.2,-.7,11.4,.7)],
  sharlin:[pair(15.6,-11.7,-101.595,5.85),[[-4.49722378,.91007841,97.88581098,1.95],[4.49552877,.91654192,97.88855106,1.95]]],
  'sun-hawk':[[[0,0,-46.6,2.6],[-29,1.2,12.4,2],[-16,3,11.9,1.6],[29,1.2,12.4,2],[16,3,11.9,1.6]],pair(4,1,44,1)],
  technomage:[pair(.85,0,-15.6,.75),pair(1.6,.2,14,.45)],
  thentus:[[[0,.17,-31.1,1.4],...pair(12.2,-.72,-31.3,.7)],pair(1.9,.3,3.2,.7)],
  thunderbolt:[[2.45,-2.45].flatMap(y=>[[6.3,y,-7.619,.6],[-6.3,y,-7.619,.6]]),[2.15,-2.75].flatMap(y=>[[6.3,y,.753,.35],[-6.3,y,.753,.35]])],
  tinashi:[[[0,0,-74.655,2.97]],pair(4.59,0,74.79,1.215)],
  tloth:[[-1,1].flatMap(s=>[8.5536,-8.5536].map(y=>[s*30.4128,y,-77.3712,4.0392])),pair(30.4128,0,60.6366,1.485)],
  torotha:[[[0,0,-37.3,1.4]],pair(2.22,0,36.112,.8)],
  vorchan:[pair(6.075,0,-59.42682321,5.029352),pair(1.6405234,-.89206775,58.05883947,1.34116053)],
  'vorlon-fighter':[[[0,0,-8.9,.6]],pair(1,0,1.2,.25)],
  'vorlon-planet-killer':[[-516,-258,0,258,516].map(x=>[x,0,-1500.915,x===0?77.4:60.2]),[]],
  'vorlon-transport':[[[0,0,-61,3.4]],pair(7,0,26,1.2)],
  'white-star':[[[0,-1.05,-26.32,1.61],...pair(19.6,-1.092,-8.26,1.33)],pair(2.24,-.56,36.4,.63)],
};
layouts['earthforce-one']=earthforceOneDrives;
Object.assign(layouts,galleryDrives);
const nozzlesOff=[[],[]];
const unplumed=new Set(['drone','ground-building','ground-house','rescue-roof','roof-lamp','signal-mast','cargo-crate','grid-satellite','dark-ship','shadow-vessel','shadow-fighter','shadow-scout','shadow-planet-killer','shadow-wreck','earth-wreck-disc','earth-wreck-hull','earth-wreck-engine']);
export const driveSockets=hullId=>Object.hasOwn(layouts,hullId)?layouts[hullId]:nozzlesOff;

// Match the flight models used for training targets and legacy traffic rows.
export function exhaustHull(ship,target){
  const id=ship.hullId;
  if(ship.account)return id;
  if(target)return id==='white-star'?id:ship.escortRaider?'kestrel':id==='salt-jackal'?id:'drone';
  if(ship.kind==='salvage')return 'drone';
  if(Object.hasOwn(layouts,id) || unplumed.has(id))return id;
  return !id&&ship.kind==='patrol'?'aurora':'lantern';
}

export const PLUME_THRESHOLD=.015;
export const PLUME_SOCKET_OFFSET=.06;
export const driveLevel=(previous,target,dt)=>previous+(target-previous)*(1-Math.exp(-14*dt));
export const driveSurge=(previous,target,dt)=>previous+(target-previous)*(1-Math.exp(-9*dt));
export const plumeWidth=(level,surge)=>(.68+.55*level)*(1+.3*surge);
export const plumeLength=(diameter,level,surge,reverse)=>diameter*(.6+(reverse?14:8)*level)*(1+1.2*surge);

// Scripted traffic has no pilot actuator inputs. Use longitudinal movement
// in the ship frame, ignoring repositions above the displayed motion limit.
export function npcDriveLevel(vx,vy,vz,yaw,pitch){
  if(vx*vx+vy*vy+vz*vz>160**2)return 0;
  const speed=(vx*Math.sin(yaw)+vz*Math.cos(yaw))*Math.cos(pitch)+vy*Math.sin(pitch);
  return Math.abs(speed)<.25?0:Math.sign(speed)*Math.min(.9,.32+Math.abs(speed)/90);
}
