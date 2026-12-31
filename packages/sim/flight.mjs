import {trainingPosition} from './training-layout.mjs';
import {advanceHiredFlight,dockHiredFlight,settleHiredFlight,syncHiredFlight} from './hired-flight.mjs';
import {finishHireDay,launchHires} from './hired-crew.mjs';
import {pruneNuclearLaunches} from './nuclear-launch-events.mjs';
import {limitTrafficAttitude} from './hull-handling.mjs';
import {collectOreChunks} from './asteroid-fracture.mjs';
import {recoveryReadySeconds} from './pilot-defeat.mjs';
import {recoveryPort} from './recovery-port.mjs';
import {advanceShipBlasts} from './ship-blast.mjs';
import {stepHeatHazards} from './heat-hazards.mjs';
import {stepDistress} from './distress-rescue.mjs';
import {noteStationDeparture,releaseFrontierEncounter} from './frontier-encounters.mjs';
import {recordNpcDestruction} from './pilot-record.mjs';
import {contactSpeedLimit,gateLayoutHalfLength} from './jump-timing.mjs';
import {interactionPoint,interactionRadius,withinSiteRange} from './site-range.mjs';
export {interactionPoint,interactionRadius,withinSiteRange} from './site-range.mjs';
import {endDockVisit,refuseStandingDock} from './dock-clearance.mjs';
import {protectOrbit,keepOutOfPlanet} from './planet-flight.mjs';
import {systemBodies,systemGate} from './system-bodies.mjs';
import {solidBodies} from './broken-planet.mjs';
import {limpFactor} from './drive-limp.mjs';
import {PART_KINDS} from './capital-parts.mjs';
import {constrainSystemFlight} from './system-boundary.mjs';
import {driveCapability} from './outfit-performance.mjs';
import {idleManeuver,lateralMotion} from './maneuver-motion.mjs';
import {captureShipStarts,resolveShipCollisions} from './flight-collisions.mjs';
import {stepDisabledCoast} from './disabled-coast.mjs';
import {stationOrigin,stationBodies} from './station-bodies.mjs';
import {lootStat} from './loot-items.mjs';
import {publicStorageAccount} from './bonded-storage-state.mjs';
import {boardingFields,repairCapturedPilot,prizeRunner,prizeSnapshot,resolvePrizeDamage} from './boarding.mjs';
import {worldClockMs} from './tick-rate.mjs';
import {recordPlayerHit} from './space-law.mjs';
import {psiDockDenied,psiOnDock} from './psi-pursuit.mjs';
import {returnRangerShip} from './ship-shop.mjs';
import {finishCompactWithdrawal} from './compact-break.mjs';
import {moveWithdrawingRaiders} from './gate-withdrawal.mjs';
import {neighbors,systemNames,gateDistanceMeters} from './galaxy-sortie.mjs';
export {neighbors,systemNames};
import {openPortAccount, portApproach, ports} from './port-services.mjs';
import { defaultLoadoutId, describeLoadout,resolvePilotLoadoutSafe as resolvePilotLoadout,damageTypes } from './flight-content.mjs';
import { cycleSecondary } from './secondary-select.mjs';
import { publicMarks, publicTraitEvents } from './unique-weapon-traits.mjs';
import {advanceEliteClock,stepEliteCooldowns} from './elite-state.mjs';
import {eliteThrustFactor} from './elite-weapon-runtime.mjs';
import {stepEliteUtilities,eliteUtilityMotion,eliteUtilityShieldDelay} from './elite-utility-traits.mjs';
import {stepEliteMageTools,eliteMageMotion} from './elite-mage-tools.mjs';
import {stepEliteSystemTraits,eliteSystemDrive,eliteSystemMotion,eliteSystemShieldDelay} from './elite-system-traits.mjs';
import { advanceShots, applyHit, combatSystems, createDrone, detonateShip, fireMount, impactSnapshots, maneuverChampions, recoverFromNpcDefeat, rechargeNpcs, serviceScreen, stepBursts, trainingResponse, updateSecondaryTrigger } from './flight-combat.mjs';
import {publicPulseContacts} from './combat-strike.mjs';
import { advanceAmbientTraffic, destroyShip, followRoute, reactToAttack, moveAlertTraffic, trafficContacts, trafficSnapshot } from './flight-traffic.mjs';
import { tickPilotSides,notePilotFire } from './npc-engagement.mjs';
import {stepGateLane} from './gate-lane.mjs';
import {applyTraitMods,stepUniqueTraits} from './unique-traits.mjs';
import {overdriveProfile,stepOverdrive} from './overdrive.mjs';
import {startPowerSurge,stepPowerSurge,surgeFactor} from './power-surge.mjs';
import {coldDriftInput,secondWindInput} from './pilot-training-active.mjs';
import {cancelPilotTechnique,observeTrainingInput,pilotWindModifiers,stepPilotTechniqueForWorld,stepShieldTransfer,trainingManualInput} from './pilot-training-runtime.mjs';
import {rechargeWeapons} from './player-fire.mjs';
export {rechargeWeapons};
import {derivePilotTrainingEffects} from './pilot-training.mjs';
import {ageLawNotice} from './law-notice.mjs';

const sites = Object.freeze([
  portApproach(ports[0]),
  ...ports.filter(port=>port.systemId==='epsilon' && port.id!=='station').map(portApproach),
]);

const power = {
  equal: { engines: 1/3, defenses: 1/3, weapons: 1/3 },
  balanced: { engines: 0.42, defenses: 0.18, weapons: 0.40 },
  engines: { engines: 0.72, defenses: 0.12, weapons: 0.16 },
  defenses: { engines: 0.28, defenses: 0.59, weapons: 0.13 },
  weapons: { engines: 0.25, defenses: 0.12, weapons: 0.63 },
};

// Owner decision 2026-11-27: while the gate autopilot flies the ship (a plotted course or a jump request, including the gate
// staging) engine power goes to its maximum (the engines preset), and the pilot's earlier distribution returns the moment
// the autopilot ends for any reason. If the pilot changes the power themselves while the autopilot is engaged, the sim never
// touches the distribution again for that run: neither the boost nor the restore. Authoritative here; the client only displays
// pilot.power, pilot.allocation and pilot.autoPower from the snapshot.
export const autopilotPowerPreset = 'engines';
export function boostAutopilotPower(pilot) {
  if (pilot.autoPower) return;
  pilot.autoPower = { power: pilot.power, manualPower: pilot.manualPower ? { ...pilot.manualPower } : undefined, manual: false };
  pilot.power = autopilotPowerPreset;
}
export function restoreAutopilotPower(pilot) {
  const held = pilot.autoPower;
  if (!held) return;
  delete pilot.autoPower;
  if (held.manual) return;
  pilot.power = held.power;
  if (held.manualPower) pilot.manualPower = held.manualPower;
}

export const meridian = describeLoadout().drive;

const idleInput = Object.freeze({ thrust: 0, strafe: 0, lift: 0, brake: false, turn: 0, look: 0, roll: 0, fire: false, kinetic: false,
  interact: false, power: '', drift: false, overdrive: false });
const inputTimeout = 0.4;
// Spec 6.4 governor: speed above the drive limit bleeds off over this many
// seconds (exponential time constant) with a small absolute floor so it settles.
export const speedGovernorSeconds = 2.5;
const governorFloor = 0.5;

const departureLaneSpacing = 24;
const departureLanes = [0,-1,1,-2,2,-3,3].map(lane=>lane*departureLaneSpacing);



export function createWorld(systemId='epsilon',local) {
  const epsilon = systemId==='epsilon';
  const localSites = local?.sites ?? (epsilon ? sites : ports.filter(port=>port.systemId===systemId).map(portApproach));
  // Place the station on the mouth's axis so every ship can use the same
  // station-facing approach, including traffic following the axial gate lane.
  const station=localSites.find(site=>site.kind==='port' && !site.surface);
  const {x,y}=station ? stationOrigin(station,epsilon) : {x:0,y:0};
  // Measure clearance to the entrance. Include the forward edge of every orbital hull.
  // Layout boxes (pre-redesign hulls): the station models never move a gate (station-bodies.mjs).
  const bodies=stationBodies({systemId,sites:localSites.filter(site=>site.kind==='port' && !site.surface)},{layout:true});
  const forwardHull=Math.max(0,...bodies.flatMap(body=>body.boxes.map(box=>{
    // Roll leaves the forward extent unchanged. A wide habitation ring should
    // only add its depth to the distance along the transfer lane.
    const depth=box.pitch || box.yaw ? Math.hypot(box.hx,box.hy,box.hz) : box.hz;
    return body.z+box.z+depth;
  })));
  const mouthZ=Math.max(gateDistanceMeters(systemId),forwardHull+2000);
  const gateOffset=local?.gateOffset ?? {};
  // A system's content may place and turn its gate (system-bodies.json `gate`); with no entry the gate sits on the station's axis facing +z.
  const placed=local?.legacyGate?undefined:systemGate(systemId),at=placed?.position;// legacyGate: the pre-2026-12-05 pose, kept for save migration
  const gate = {id:'gate',kind:'gate',name:(local?.name || systemNames[systemId])+' transfer gate',x:at?at[0]:x+(gateOffset.x??0),y:at?at[1]:y+(gateOffset.y??0),z:at?at[2]:mouthZ+gateLayoutHalfLength,radius:95,...(placed?.yaw&&{yaw:placed.yaw})};
  const world = {
    systemId, testMode:false, sites:[...localSites,gate], gate, pilots: new Map(),
    tick: 0,
    shots: [],
    impacts: [],
    traffic: [],
    targets: epsilon ? [
      {...createDrone('drone-1', 'Jammer Drone 1', ...trainingPosition('drone-1'), 66, 21),trainingDrone:true},
      {...createDrone('drone-2', 'Jammer Drone 2', ...trainingPosition('drone-2'), 72, 20),trainingDrone:true},
      {...createDrone('drone-3', 'Jammer Drone 3', ...trainingPosition('drone-3'), 84, 22),trainingDrone:true},
    ] : systemId==='meridian_spur' ? [
      {...createDrone('spur-drone','Claim patrol drone',160,20,450,84,18),trainingDrone:true},
      prizeRunner({...createDrone('spur-pirate','Broken Tooth prize runner',340,35,590,96,16),hullId:'salt-jackal'},
        7,'spur','broken-tooth-prize','Broken Tooth recovery'),
    ] : systemId==='new_harbor' ? [
      prizeRunner({...createDrone('harbor-pirate','Salt Jackal prize runner',-310,55,510,86,16),hullId:'salt-jackal'},
        5,'harbor','salt-jackal-prize','Salt Jackal recovery'),
    ] : [],
    serial: 0,
    nextSpawn: 0,
    objective: !epsilon ? {stage:'regional', label:systemId==='new_harbor'?'Visit bonded dispatch at New Harbor Exchange':systemId==='meridian_spur'?'Deliver drill seals at Vega Drillworks':localSites[0]?'Visit '+localSites[0].name:'Hyperspace',siteId:localSites[0]?.id ?? null,remaining:0,consequence:'',choice:''} : { stage: 'free', label: 'Free flight at Epsilon', siteId: 'station',
      consequence: '', choice: '', remaining: 3 },
  };
  advanceAmbientTraffic(world);
  return world;
}

export function addPilot(world, id, name, loadoutId = defaultLoadoutId,ranks) {
  if (world.pilots.has(id)) return;
  const fit = describeLoadout(loadoutId,ranks);
  if (!fit) throw new Error('Unknown flight loadout');
  const spawn = world.nextSpawn++ % 8;
  world.pilots.set(id, {
    account:{...openPortAccount(),activeShipId:'ship-'+id,activeShipGeneration:0},portId:null,
    id, name, x: spawn === 0 ? 0 : (spawn % 2 ? -1 : 1) * Math.ceil(spawn / 2) * 18,
    // Keep staged wingmates above the outbound Babylon 5–Kilo freight lane.
    y: spawn && world.systemId==='epsilon' ? 60 : 0, z: spawn === 0 ? 0 : -Math.ceil(spawn / 2) * 10,
    yaw: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, speed: 0, throttle: 0,
    ...combatSystems(fit,ranks&&{training:{ranks}}),
    docked: false, launchLane: spawn === 0 ? 0 : (spawn % 2 ? -1 : 1) * Math.ceil(spawn / 2) * departureLaneSpacing,
    power: 'balanced', allocation: { ...power.balanced }, ...driveCapability(power.balanced,fit.drive),
    brake: false, engineDrawJ: 0, flightAssist: true,
    seq: -1, input: idleInput, inputAge: 0, interactPending: false,
    energyCooldown: 0, kineticCooldown: 0,
  });
}

export function removePilot(world, id) {
  endDockVisit(world.pilots.get(id));
  world.pilots.delete(id);
}

function resetControls(pilot) {
  pilot.input = idleInput;
  pilot.latch = undefined;
  pilot.interactPending = false;
  clearWeaponTriggers(pilot);
}

function clearWeaponTriggers(pilot){
  for(const state of [pilot,...Object.values(pilot.weaponControls ?? {})]){
    state.lockTarget=null;state.lockProgress=0;state.chargeProgress=0;state.chargeTripped=false;
  }
}

export function clearInput(world, id) {
  const pilot = world.pilots.get(id);
  if (pilot) resetControls(pilot);
}

function axis(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}

// Controls that can be tapped between two server ticks. The room keeps only the
// newest input per tick, so each input also folds into pilot.latch, and tick()
// plays that latch for one tick wherever the newest input has released a control.
const latchAxes = ['thrust','strafe','lift','turn','look','roll'];
const latchFlags = ['brake','fire','kinetic'];
function latchInput(pilot, next) {
  const latch = pilot.latch ??= {};
  for (const key of latchAxes) if (Math.abs(next[key]) > Math.abs(latch[key] ?? 0)) latch[key] = next[key];
  for (const key of latchFlags) if (next[key]) latch[key] = true;
}
// Input for one tick: the latest input, plus any control pressed and released
// since the previous tick. Pure, so client prediction can share it.
export function latchedInput(input, latch) {
  if (!latch) return input;
  let merged = input;
  for (const key of latchAxes) if (!input[key] && latch[key]) merged = {...merged, [key]: latch[key]};
  for (const key of latchFlags) if (!input[key] && latch[key]) merged = {...merged, [key]: true};
  return merged;
}

export function setInput(world, id, input) {
  const pilot = world.pilots.get(id);
  if (!pilot || !input || !Number.isSafeInteger(input.seq) || input.seq < 0 || input.seq <= pilot.seq) {
    return false;
  }
  const preset = typeof input.power === 'string' && Object.hasOwn(power, input.power) ? input.power : '';
  const channel=input.powerStep;
  const flying=!pilot.docked && (!pilot.jump || pilot.jump.phase==='hyperspace');
  // A preset already held, or one that favours no channel, starts no surge.
  if (preset) {if(flying && preset!==pilot.power)startPowerSurge(pilot,preset);pilot.power=preset;if (pilot.autoPower) pilot.autoPower.manual=true;}
  // The energy mix works on a hyperspace lane like in normal space (owner 2026-12-03); other transit phases are computer control.
  if (flying && ['engines','defenses','weapons'].includes(channel)) {
    if (pilot.autoPower) pilot.autoPower.manual=true;
    const target={...(power[pilot.power] ?? pilot.manualPower ?? pilot.allocation)};
    const donors=Object.keys(target).filter(key=>key!==channel).sort((a,b)=>target[a]-target[b]);
    const [small,large]=donors;
    const transfer=Math.min(.1,target[small]+target[large]);
    const half=Math.min(target[small],transfer/2);
    target[small]-=half;
    target[large]=Math.max(0,target[large]-(transfer-half));
    target[channel]=1-target[small]-target[large];
    pilot.manualPower=target;
    pilot.power='manual';
    startPowerSurge(pilot,channel);
  }
  if (input.cycleSecondary === true && !pilot.docked) {
    const fit=resolvePilotLoadout(pilot);
    if(fit)cycleSecondary(pilot,fit);
  }
  pilot.seq = input.seq;
  pilot.inputAge = 0;
  if(input.cancelCharge===true){pilot.chargeProgress=0;pilot.chargeTripped=false;}
  if (typeof input.flightAssist === 'boolean') pilot.flightAssist = input.flightAssist;
  if (input.interact === true && !pilot.input.interact) pilot.interactPending = true;
  pilot.input = { thrust: axis(input.thrust), strafe: axis(input.strafe), lift: axis(input.lift), brake: input.brake === true,
    turn: axis(input.turn), look: axis(input.look), roll: axis(input.roll),
    fire: input.fire === true, kinetic: input.kinetic === true, interact: input.interact === true,
    pdTarget:typeof input.pdTarget==='string' && input.pdTarget.length<=160 && /^(targets|traffic|pilots):[^\s]+$/.test(input.pdTarget) ? input.pdTarget : '',
    targetPart:PART_KINDS.includes(input.targetPart) ? input.targetPart : '',
    power: '', drift: input.drift === true, overdrive: input.overdrive === true };
  observeTrainingInput(pilot,pilot.input);
  latchInput(pilot, pilot.input);
  return true;
}

function forward(yaw, pitch) {
  return { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) };
}

export function rampAllocation(pilot, dt) {
  const preset = power[pilot.power] ?? pilot.manualPower ?? pilot.allocation;
  const allocation = pilot.allocation;
  const engineChange = preset.engines - allocation.engines;
  const weaponChange = preset.weapons - allocation.weapons;
  const defenseChange = preset.defenses - allocation.defenses;
  const furthest = Math.max(Math.abs(engineChange), Math.abs(weaponChange), Math.abs(defenseChange));
  const step = furthest ? Math.min(1, dt * 0.42 / furthest) : 0;
  allocation.engines += engineChange * step;
  allocation.weapons += weaponChange * step;
  allocation.defenses += defenseChange * step;
}

function steerVelocity(pilot, previousYaw, previousPitch, previousRoll, dt, driftCorrection=0) {
  const {input, yaw, pitch, roll, vx, vy, vz} = pilot;
  if (!(vx || vy || vz)) return;
  const before = forward(previousYaw,previousPitch);
  const beforeUp = forward(previousYaw,previousPitch+Math.PI/2);
  const along = vx*before.x+vy*before.y+vz*before.z;
  const across = vx*Math.cos(previousYaw)-vz*Math.sin(previousYaw);
  const vertical = vx*beforeUp.x+vy*beforeUp.y+vz*beforeUp.z;
  const bankX = Math.cos(roll), bankY = Math.sin(roll);
  // Lateral commands retain speed on their own axis. Releasing a command
  // arrests its slip smoothly while the signed cruise speed follows the nose.
  const speed=Math.hypot(vx,vy,vz);
  const cruise=Math.min(1,speed/140);
  const retain = Math.exp(-(5-2.2*cruise)*dt*(1+driftCorrection));
  const strafe = (across*Math.cos(previousRoll)-vertical*Math.sin(previousRoll))*(input.strafe ? 1 : retain);
  const lift = (across*Math.sin(previousRoll)+vertical*Math.cos(previousRoll))*(input.lift ? 1 : retain);
  const side = strafe*bankX+lift*bankY;
  const upSpeed = lift*bankX-strafe*bankY;
  const facing = forward(yaw,pitch);
  const up = forward(yaw,pitch+Math.PI/2);
  pilot.vx = along*facing.x+side*Math.cos(yaw)+upSpeed*up.x;
  pilot.vy = along*facing.y+upSpeed*up.y;
  pilot.vz = along*facing.z-side*Math.sin(yaw)+upSpeed*up.z;
  // Let the bow lead the flight path. Keep a portion of the original forward
  // momentum during this turn; the lateral stabilizers catch it on later ticks.
  const carry=.52*cruise*along;
  pilot.vx+=carry*(before.x-facing.x);
  pilot.vy+=carry*(before.y-facing.y);
  pilot.vz+=carry*(before.z-facing.z);
  if ((input.turn || input.look) && Math.abs(along)>.9*speed && !input.strafe && !input.lift) {
    // Course assist steers a cruising ship at constant speed through a bend.
    const correction=speed/Math.hypot(pilot.vx,pilot.vy,pilot.vz);
    pilot.vx*=correction;pilot.vy*=correction;pilot.vz*=correction;
  }
}

function updateVelocity(pilot, dt, drive, training, lateralLimit) {
  const { input, yaw, pitch, ratedAcceleration, speedLimit } = pilot;
  const requested = Math.hypot(input.thrust, input.strafe, input.lift);
  const availableImpulse = ratedAcceleration * eliteThrustFactor(pilot) * dt;
  const speedBefore = Math.hypot(pilot.vx, pilot.vy, pilot.vz);
  let impulse = 0;
  let longitudinal = 0;
  let wanted = 0, wantedGain = 0;
  if (input.brake) {
    const speed = speedBefore;
    const direction=forward(yaw,pitch);
    longitudinal=speed ? -(pilot.vx*direction.x+pilot.vy*direction.y+pilot.vz*direction.z)/speed : 0;
    impulse = Math.min(speed, availableImpulse*(1+training.braking));
    const remaining = speed ? (speed - impulse) / speed : 0;
    pilot.vx *= remaining;
    pilot.vy *= remaining;
    pilot.vz *= remaining;
  } else if (requested) {
    const direction = forward(yaw, pitch);
    const up = forward(yaw, pitch + Math.PI / 2);
    const thrust = (input.thrust / requested) * (input.thrust < 0 ? 0.55 : 1);
    const lateral = input.strafe / requested;
    const vertical = input.lift / requested;
    const cosine = Math.cos(pilot.roll), sine = Math.sin(pilot.roll);
    const strafe = (lateral * cosine + vertical * sine) * 0.55;
    const lift = (vertical * cosine - lateral * sine) * 0.55;
    const x = direction.x * thrust + Math.cos(yaw) * strafe + up.x * lift;
    const y = direction.y * thrust + up.y * lift;
    const z = direction.z * thrust - Math.sin(yaw) * strafe + up.z * lift;
    const strength = Math.hypot(x, y, z);
    longitudinal=thrust/strength;
    const ux = x / strength, uy = y / strength, uz = z / strength;
    const demand = Math.min(1, requested);
    // Thrust applies in full except for the part that would push the velocity's
    // body component on an axis past that axis's cap (forward <= speedLimit,
    // reverse/strafe/lift <= 0.55*speedLimit, scaled by stick demand). A part
    // that reduces an axis's speed is never limited, so at the cap thrust on
    // another axis bends the path; the governor below bounds total speed.
    wanted = availableImpulse * demand;
    const side = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
    let ix = 0, iy = 0, iz = 0;
    for (const [axis, share, high, low, factor, limit] of [[direction, thrust, 1, -0.55,thrust>0?training.forwardAcceleration:training.braking,speedLimit], [side, strafe, 0.55, -0.55,training.lateralAcceleration,lateralLimit], [up, lift, 0.55, -0.55,training.lateralAcceleration,lateralLimit]]) {
      let delta = share / strength * wanted * (1+factor);
      const speedOnAxis = pilot.vx * axis.x + pilot.vy * axis.y + pilot.vz * axis.z;
      // Each axis cap is scaled by its share of the stick so combined commands share one budget.
      const budget = limit * demand * Math.abs(share) / strength;
      delta = delta > 0 ? Math.min(delta, Math.max(0, budget * high - speedOnAxis)) :
        Math.max(delta, -Math.max(0, speedOnAxis - budget * low));
      ix += axis.x * delta; iy += axis.y * delta; iz += axis.z * delta;
    }
    impulse = Math.hypot(ix, iy, iz);
    wantedGain = Math.hypot(pilot.vx + ux * wanted, pilot.vy + uy * wanted, pilot.vz + uz * wanted) - speedBefore;
    pilot.vx += ix;
    pilot.vy += iy;
    pilot.vz += iz;
  }
  // Governor: never above speedLimit unless already over it, in which case the
  // excess decays over speedGovernorSeconds whatever the input or flight mode.
  const afterImpulse = Math.hypot(pilot.vx, pilot.vy, pilot.vz);
  const over = speedBefore > speedLimit;
  if (!over && pilot.overdrive!==true) pilot.overdriveHoldUsed=false;
  // After the release hold, overdrive overspeed fades at boosted acceleration.
  if (!over || pilot.overdrive===true) pilot.overdriveSpool = pilot.overdrive===true || undefined;
  const spooling=pilot.overdriveSpool && pilot.overdrive!==true;
  let allowed=speedLimit;
  if (over && spooling) {
    // Braking already applies its own impulse; do not add overdrive fade to it.
    if (input.brake) allowed=speedBefore;
    else {
      const fadeTime=Math.max(0,dt-(pilot.overdriveHold ?? 0));
      const boostedAcceleration=ratedAcceleration*(1+overdriveProfile(drive).thrust);
      allowed=Math.max(speedLimit,speedBefore-boostedAcceleration*fadeTime);
    }
  } else if (over) {
    allowed=speedLimit + Math.max(0, (speedBefore - speedLimit) * Math.exp(-dt / speedGovernorSeconds) - governorFloor * dt);
  }
  if (afterImpulse > allowed) {
    const trim = allowed / afterImpulse;
    pilot.vx *= trim;
    pilot.vy *= trim;
    pilot.vz *= trim;
  }
  const finalSpeed = Math.min(afterImpulse, allowed);
  pilot.thrustLimit = requested && !input.brake && wantedGain > 0.01 * wanted && Math.max(0, finalSpeed - speedBefore) < 0.6 * wantedGain ? 'speed-cap' :
    over && finalSpeed < speedBefore ? 'overspeed' :
    requested && pilot.enginePower < 0.25 ? 'power' : null;
  pilot.speed = Math.hypot(pilot.vx, pilot.vy, pilot.vz);
  pilot.x += pilot.vx * dt;
  pilot.y += pilot.vy * dt;
  pilot.z += pilot.vz * dt;
  const demand = availableImpulse ? Math.min(1,impulse / availableImpulse) : 0;
  pilot.longitudinalThrust=demand ? longitudinal*demand*pilot.enginePower : 0;
  // A drive can remain visibly lit while the governor limits acceleration.
  pilot.drivePlume = input.brake ? pilot.longitudinalThrust :
    longitudinal * Math.min(1, requested) * pilot.enginePower;
  pilot.engineDrawJ = pilot.engineAvailableW * (drive.idleFraction + (1 - drive.idleFraction) * demand) * dt;
}

// Ramp up over 220 ms at full stick. Releasing or easing back trims immediately,
// so a fine correction doesn't leave the reticle drifting past the target.
const turnRiseSeconds=.22;
function aimedTurn(p,key,command,dt){
  const previous=p[key] ?? 0;
  const start=Math.sign(previous)===Math.sign(command)?Math.min(Math.abs(previous),Math.abs(command)):0;
  const rise=Math.min(dt,(Math.abs(command)-start)*turnRiseSeconds);
  const end=start+rise/turnRiseSeconds;
  p[key]=Math.sign(command)*end;
  return Math.sign(command)*(end-(end-start)*.5*rise/dt);
}

// Store angular velocity in world axes. A torque-free ship keeps spinning
// around the same axis even as its nose and bank move through vertical.
function rotateShip(p,dt) {
  const {yaw,pitch,roll,input}=p;
  const nose=forward(yaw,pitch), up=forward(yaw,pitch+Math.PI/2);
  const right=[Math.cos(yaw),0,-Math.sin(yaw)];
  const vertical=[up.x,up.y,up.z], front=[nose.x,nose.y,nose.z];
  const bodyRight=right.map((v,i)=>v*Math.cos(roll)-vertical[i]*Math.sin(roll));
  const bodyUp=vertical.map((v,i)=>v*Math.cos(roll)+right[i]*Math.sin(roll));
  const pitchRate=p.fullMomentum?input.look*p.pitchLimit/.72:aimedTurn(p,'pitchCommand',input.look,dt)*p.pitchLimit;
  // fullMomentum: yaw deliberately uses the pitch limit, as it has since the hull-specific handling commit (93708d70), so both
  // axes turn at the same rate in Newtonian mode (it was the same constant 1 for both before that). Not a copy-paste slip (SIM-8 review).
  const yawRate=p.fullMomentum?input.turn*p.pitchLimit/.72:aimedTurn(p,'yawCommand',input.turn,dt)*p.yawLimit;
  let rollRate=input.roll*p.rollLimit*1.2;
  let rollJet=input.roll;
  if(!p.fullMomentum){
    const target=input.roll*p.rollLimit;
    const prior=p.rollVelocity ?? 0;
    const response=(input.roll ? 12 : 7.5)*p.rollLimit/1.5;
    const decay=Math.exp(-response*dt);
    // Average angular velocity over the tick keeps release travel independent of frame rate.
    rollRate=target+(prior-target)*(-Math.expm1(-response*dt))/(response*dt);
    const next=target+(prior-target)*decay;
    p.rollVelocity=Math.abs(next)<.0001 ? 0 : next;
    rollJet=Math.max(-1,Math.min(1,(next-prior)/(dt*response*p.rollLimit)));
  }
  p.rollJet=rollJet;
  const previous=p.spin ?? [0,0,0];
  const spin=bodyRight.map((v,i)=>{
    const command=-pitchRate*v+yawRate*bodyUp[i]-rollRate*front[i];
    return p.fullMomentum?previous[i]+dt*command:command;
  });
  const speed=Math.hypot(...spin);
  if(speed<1e-9){p.spin=undefined;return;}
  const rate=p.fullMomentum ? Math.min(speed,1.6*p.rollLimit) : speed;
  const axis=spin.map(v=>v/speed);
  p.spin=p.fullMomentum?axis.map(v=>v*rate):undefined;
  const angle=rate*dt, c=Math.cos(angle), s=Math.sin(angle);
  function rotate(v){
    const dot=axis.reduce((sum,a,i)=>sum+a*v[i],0);
    return v.map((x,i)=>x*c+axis[i]*dot*(1-c)+s*(axis[(i+1)%3]*v[(i+2)%3]-axis[(i+2)%3]*v[(i+1)%3]));
  }
  const f=rotate(front),r=rotate(bodyRight),u=rotate(bodyUp);
  const horizontal=Math.hypot(f[0],f[2]);
  p.yaw=horizontal>1e-10?Math.atan2(f[0],f[2]):yaw;
  p.pitch=Math.atan2(f[1],Math.hypot(f[0],f[2]));
  p.roll=horizontal>1e-10?Math.atan2(-r[1],u[1]):Math.atan2(u[0]*right[0]+u[2]*right[2],r[0]*right[0]+r[2]*right[2]);
}

// Shared by the authoritative room and the local visual prediction. This step
// moves one ship. Resource admission, combat and docking run only in the room.
// `bodies`: the solid globes this pilot meets, where that is not simply the system's (a broken planet, broken-planet.mjs).
export function stepPilotMotion(pilot, dt, laneBoost, systemId, bodies=systemBodies(systemId)) {
  const { input } = pilot;
  if (typeof input.flightAssist === 'boolean') pilot.flightAssist = input.flightAssist;
  pilot.flightAssist ??= true;
  const before = {yaw:pilot.yaw,pitch:pilot.pitch,roll:pilot.roll};
  if (input.power) pilot.power = input.power;
  rampAllocation(pilot, dt);
  const drive = eliteSystemDrive(pilot,resolvePilotLoadout(pilot).drive);
  Object.assign(pilot, driveCapability(pilot.allocation,drive));
  const surge=surgeFactor(pilot,'engines');
  pilot.speedLimit *= surge;pilot.ratedAcceleration *= surge;
  stepPowerSurge(pilot,dt);
  pilot.speedLimit *= 1+lootStat(pilot,'drive-speed');
  applyTraitMods(pilot); // unique-traits hook
  // A drive damaged by an emergency exit from hyperspace, or a hull under a quarter, runs at half speed (drive-limp.mjs).
  pilot.speedLimit *= limpFactor(pilot);
  const [sideBefore,upBefore]=lateralMotion(pilot.vx,pilot.vy,pilot.vz,pilot.yaw,pilot.pitch,pilot.roll);
  let effects=derivePilotTrainingEffects((pilot.account?.training??pilot.training)?.ranks,{
    speedRatio:pilot.speedLimit>0?Math.hypot(pilot.vx,pilot.vy,pilot.vz)/pilot.speedLimit:0,
    reversingLateral:input.strafe*sideBefore<0||input.lift*upBefore<0});
  effects=eliteUtilityMotion(pilot,eliteSystemMotion(pilot,effects));
  const mage=eliteMageMotion(pilot) ?? pilot.eliteMageFx;
  const forwardScale=(mage?.forward ?? 1)*(laneBoost?.forwardThrust ?? 1);
  if (forwardScale!==1) effects={...effects,forwardAcceleration:(1+effects.forwardAcceleration)*forwardScale-1};
  if (mage?.lateral) effects={...effects,lateralAcceleration:(1+effects.lateralAcceleration)*mage.lateral-1};
  if (mage?.braking) effects={...effects,braking:(1+effects.braking)*mage.braking-1};
  let lateralLimit=pilot.speedLimit;
  pilot.speedLimit*=1+effects.forwardSpeed;
  pilot.yawLimit*=1+effects.turnResponse;pilot.pitchLimit*=1+effects.turnResponse;pilot.rollLimit*=1+effects.turnResponse;
  // Overdrive (overdrive.mjs): the room decides when it is engaged; the boost is on top of every multiplier above. No turn change.
  if (pilot.overdrive===true && !pilot.jump) {
    pilot.overdriveSpool=true; // marks speed gained under overdrive for the release fade (updateVelocity)
    const burst=overdriveProfile(drive);
    lateralLimit*=1+burst.speed;
    pilot.speedLimit *= (1+burst.speed)*pilotWindModifiers(pilot).speedMultiplier;
    pilot.ratedAcceleration *= 1+burst.thrust;
  }
  pilot.throttle = input.thrust;
  pilot.brake = input.brake;
  rotateShip(pilot,dt);
  // input.autoAssist is set only by the gate autopilot's helm: it flies assisted without changing the pilot's setting.
  const assisting = !pilot.fullMomentum && (pilot.flightAssist || input.autoAssist===true) && !input.drift && !input.brake;
  // The assist already redirects forward cruise with the nose. Measure only
  // the change of body-relative slip, so banking in free flight adds no thrust.
  const [side,up] = lateralMotion(pilot.vx,pilot.vy,pilot.vz,
    assisting ? before.yaw : pilot.yaw,assisting ? before.pitch : pilot.pitch,assisting ? before.roll : pilot.roll);
  if (assisting) steerVelocity(pilot,before.yaw,before.pitch,before.roll,dt,effects.driftCorrection);
  const start={x:pilot.x,y:pilot.y,z:pilot.z};
  updateVelocity(pilot, dt, drive, effects, lateralLimit);
  if(pilot.overdriveHold>0)pilot.overdriveHold=Math.max(0,pilot.overdriveHold-dt);
  if(laneBoost?.speedMult>1 && !input.brake && input.thrust>=0 && pilot.z>start.z) {
    const multiplier=laneBoost.speedMult;
    const forward=pilot.z-start.z;
    // Scale the ship's own forward travel, never add forward motion to a stopped or reversing ship.
    pilot.z=start.z+Math.max(forward,Math.min(forward*multiplier,pilot.speedLimit*multiplier*dt));
  }
  if(!laneBoost)protectOrbit(pilot,start,dt,bodies); // the system's bodies; no id (older callers) = the primary planet
  const [sideAfter,upAfter] = lateralMotion(pilot.vx,pilot.vy,pilot.vz,pilot.yaw,pilot.pitch,pilot.roll);
  const impulseScale = Math.max(1,pilot.ratedAcceleration)*dt;
  pilot.maneuver = [(sideAfter-side)/impulseScale,(upAfter-up)/impulseScale,...(pilot.fullMomentum ? [-input.look,input.turn,-input.roll] : [-input.look*pilot.pitchLimit,input.turn*pilot.yawLimit,-pilot.rollJet*1.5])];
}


// A destroyed traffic ship (destroyShip flags it and nothing ever respawned it in world.traffic) leaves the list after a short wreck time.
// Mission ships are pruned by the mission system (pruneMissionLeftovers), which waits for the run to record their outcome.
const TRAFFIC_WRECK_SECONDS=10;
function advanceTraffic(world, dt) {
  let wrecked=false;
  for (const craft of world.traffic) {
    if(craft.destroyed && !craft.missionEntity && !craft.account){craft.wreckSeconds=(craft.wreckSeconds ?? 0)+dt;if(craft.wreckSeconds>=TRAFFIC_WRECK_SECONDS)wrecked=true;}
  }
  if(wrecked)world.traffic=world.traffic.filter(craft=>!(craft.destroyed && !craft.missionEntity && !craft.account && craft.wreckSeconds>=TRAFFIC_WRECK_SECONDS));
  for (const craft of world.traffic) {
    if (craft.missionEntity || craft.kind==='evacuation' || craft.disabled || moveAlertTraffic(world,craft,dt)) continue;
    const { from, to } = craft;
    // A hostile capital staged or spawned without a lane (fleet escorts, tests) has no route to resume once its target is gone: it holds station.
    if (!from || !to) continue;
    craft.progress = Math.min(1, craft.progress + dt / 11);
    followRoute(craft,{x:from.x+(to.x-from.x)*craft.progress,y:from.y+(to.y-from.y)*craft.progress,
      z:from.z+(to.z-from.z)*craft.progress,yaw:Math.atan2(to.x-from.x,to.z-from.z),
      pitch:Math.atan2(to.y-from.y,Math.hypot(to.x-from.x,to.z-from.z))},dt);
    if (craft.progress === 1) craft.status = craft.arrivalStatus;
  }
}

function setDocked(world, pilot, docked, port) {
  const departing=pilot.docked && !docked;
  endDockVisit(pilot);
  pilot.docked = docked;
  // Landing counter: a trade-request block lasts until this changes (the captain's next dock event).
  if (docked) pilot.dockCount = (pilot.dockCount ?? 0) + 1;
  pilot.orbitHold=false;
  pilot.wingJumpReady=false;
  pilot.vx = pilot.vy = pilot.vz = pilot.speed = pilot.throttle = pilot.engineDrawJ = 0;
  pilot.brake = false;
  // Suppress movement and weapons during the transition while retaining the
  // interaction latch until the player's key is released.
  pilot.input = { ...idleInput, interact: pilot.input.interact };
  clearWeaponTriggers(pilot);
  if (!docked) {
    const station = world.sites.find(site=>site.id===pilot.portId) ?? world.sites[0];
    const center=interactionPoint(station);
    const [x,y,z]=station.departure ?? [0,0,1];
    const clearance=(interactionRadius(station)+21)/Math.hypot(x,y,z);
    const exitX = center.x+x*clearance;
    pilot.y = center.y + y*clearance;
    pilot.z = center.z + z*clearance;
    // Pilots arriving from different systems can share a nominal lane.
    // Keep the berth's release point clear of nearby ships before steering starts.
    const peers = [...world.pilots.values()].filter(peer=>peer!==pilot && !peer.docked && !peer.jump && !peer.trainingRecoverySeconds);
    const free = [pilot.launchLane,...departureLanes].find(lane=>peers.every(peer=>
      Math.hypot(peer.x-(exitX+lane),peer.y-pilot.y,peer.z-pilot.z)>=departureLaneSpacing));
    pilot.x = exitX+(free ?? pilot.launchLane);
    pilot.yaw=Math.atan2(x,z);pilot.pitch=Math.atan2(y,Math.hypot(x,z));pilot.roll=0;
    if(departing)noteStationDeparture(world,pilot,station);
  }
  pilot.portId=docked ? port.id : null;
  if(docked)dockHiredFlight(world,pilot);
}

export function confirmRecovery(world,id,generation) {
  const pilot=world?.pilots.get(id);
  if(!pilot || pilot.trainingRecoverySeconds!==recoveryReadySeconds ||
      generation!==(pilot.account.shipGeneration ?? 0))return false;
  const port=recoveryPort(world,pilot);
  finishRecovery(pilot);
  if(port) {
    Object.assign(pilot,{x:port.x,y:port.y,z:port.z,yaw:0,pitch:0,roll:0});
    setDocked(world,pilot,true,port);
  } else setDocked(world,pilot,false);
  return true;
}
// The recovered ship: controls reset, the countdown cleared, a full repair and a clean death report.
function finishRecovery(pilot){
  if(pilot.disabled)repairCapturedPilot(pilot);
  resetControls(pilot);
  pilot.trainingRecoverySeconds=0;
  pilot.shield=pilot.maxShield;pilot.armor=pilot.maxArmor;pilot.hull=pilot.maxHull;delete pilot.hullScars;
  if(pilot.damageLog)pilot.damageLog.length=0; // a new ship starts with a clean death report
}

function advanceObjective(world, pilot) {
  if (pilot.docked) {
    if (pilot.interactPending) {
      launchHires(world,pilot);
      setDocked(world, pilot, false);
    }
    pilot.interactPending = false;
    return;
  }
  let port = !world.dockingClosed && pilot.interactPending && pilot.speed <= contactSpeedLimit &&
    world.sites.find(site=>site.kind==='port' && withinSiteRange(pilot,site));
  // Psi Corps pursuit (tier 3 or more) personally denies docking at Earth-held ports. Safe harbours are never denied.
  if (port && psiDockDenied(world,pilot)) port = false;
  if (port && refuseStandingDock(world,pilot,port.id)) port = false;
  if (port) {
    setDocked(world, pilot, true, port);
    psiOnDock(world, pilot, port);
    returnRangerShip(pilot); // a pending White Star return completes at this berth (ship-shop.mjs; never throws)
    finishCompactWithdrawal(pilot); // so does a compact its patron has ended (compact-break.mjs; never throws)
    world.claimLoot?.(pilot);
    finishHireDay(world,pilot);
  }
  pilot.interactPending = false;
}

// Owner 2026-11-28: one collision never takes more than 15% of a pilot's total health (shield + armour + hull maximum).
// `spent` is what the same lasting contact has already taken (flight-collisions.mjs).
export const COLLISION_CAP_FRACTION=.15;
export function cappedCollisionStrength(ship,strength,spent=0) {
  if(!ship.account)return strength;
  const total=(ship.maxShield||0)+(ship.maxArmor||0)+(ship.maxHull||0);
  if(!(total>0))return strength;
  const cap=COLLISION_CAP_FRACTION*total-spent;
  if(cap<=0)return 0;
  const lost=amount=>{ // health the impact would remove from the layers as they stand now
    let left=amount,total=0;
    for(const layer of ['shield','armor','hull']){
      const factor=damageTypes.impact[layer],removed=Math.min(ship[layer],left*factor);
      total+=removed;left=Math.max(0,left-removed/factor);
      if(!left)break;
    }
    return total;
  };
  if(lost(strength)<=cap)return strength;
  let low=0,high=strength;
  for(let i=0;i<24;i++){const mid=(low+high)/2;if(lost(mid)>cap)high=mid;else low=mid;}
  return low;
}

function applyCollisionDamage(world,ship,strength,other,hostility,rammed,spent,again) {
  // A mission's stopped ship, spawned so or shot down to it, is a hulk to scan or board: bumping it must not end the objective.
  if ((ship.missionDerelict || ship.missionRun) && ship.disabled && !ship.account) return 0;
  strength=cappedCollisionStrength(ship,strength,spent);
  if (!(strength>0)) return 0;
  const hullBefore=ship.hull,downBefore=!!ship.disabled || hullBefore<=0;
  const before=ship.shield+ship.armor+ship.hull;
  applyHit(ship,{damage:strength,damageType:'impact',fullRange:0,range:1,endDamage:1},0,other,
    {world,kind:'collision',attacker:other,attackerName:other.name ?? 'Asteroid'});
  if (ship.account) {
    ship.shieldDelay=eliteUtilityShieldDelay(ship,eliteSystemShieldDelay(ship,1.4,world));
    if (hostility) recordPlayerHit(world,other,ship,hostility,hullBefore-ship.hull);
    else recoverFromNpcDefeat(world,ship);
    resolvePrizeDamage(world,ship,hullBefore);
  } else {
    // A pilot who rams a ship has attacked it, by the same rules as a shot (owner 2026-12-05: ramming disabled ships with no hostility):
    // one bump is a stray hit (a warning hail), a second soon after draws that ship's fire, and a ram that disables or destroys it counts in full.
    // `again`: he has not been clear of her since the last bump, so this one is still part of it.
    const pilot=rammed && other.account && world.pilots.get(other.id)===other ? other : null;
    if(pilot && !downBefore) {
      recordNpcDestruction(world,pilot.account,ship,hullBefore,pilot.legalId ?? pilot.id);
      if(!('hp' in ship))reactToAttack(world,ship,pilot,before-(ship.shield+ship.armor+ship.hull),ship.disabled||ship.hull<=0,{cause:'collision',again});
    }
    if (!resolvePrizeDamage(world,ship,hullBefore) && ship.hull<=0 && hullBefore>0) destroyShip(world,ship,pilot?.id ?? null);
  }
  return Math.ceil(before-ship.shield-ship.armor-ship.hull);
}

/** note(part), optional: called as each part of the step ends, for a host that times them (apps/server/diag-log.mjs). */
export function tick(world, dt, note) {
  if (!Number.isFinite(dt) || dt <= 0 || dt > 1) return;
  pruneNuclearLaunches(world);
  syncHiredFlight(world);
  if(!world.combatSpace)for (const pilot of world.pilots.values()) constrainSystemFlight(pilot);
  const starts=captureShipStarts(world,trafficContacts(world));
  world.routePlacements?.clear();
  world.tick++;
  advanceEliteClock(world,dt);
  advanceAmbientTraffic(world,dt);
  advanceTraffic(world,dt);
  advanceHiredFlight(world,dt);
  note?.('traffic');
  for (const pilot of world.pilots.values()) {
    tickPilotSides(pilot,dt);// the recent-attack memory and contract side fade (npc-engagement.mjs)
    ageLawNotice(pilot,dt);// one-shot law and boarding notices clear after a while (law-notice.mjs)
    if(pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds)endDockVisit(pilot);
    pilot.fullMomentum=world.fullMomentum===true;
    if (pilot.fullMomentum || pilot.docked || pilot.jump || pilot.disabled || pilot.trainingRecoverySeconds){
      pilot.rollVelocity=0;pilot.yawCommand=0;pilot.pitchCommand=0;
    }
    if (!pilot.fullMomentum || pilot.docked || pilot.jump || pilot.trainingRecoverySeconds) pilot.spin=undefined;
    pilot.inputAge += dt;
    if (pilot.inputAge >= inputTimeout) resetControls(pilot);
    // Play controls tapped and released since the last tick. The real latest
    // input returns at the end of the tick.
    pilot.liveInput = pilot.input;
    pilot.input = latchedInput(pilot.input, pilot.latch);
    // The controls of this tick (with taps latched), for a pilot on a hyperspace lane, which flies the same ship outside this loop.
    pilot.tickInput = pilot.input;
    pilot.latch = undefined;
    const trainingStep=pilot.account?.training ? stepPilotTechniqueForWorld(world,pilot,dt) : null;
    if(trainingStep)pilot.input=trainingManualInput(pilot,pilot.input);
    if (pilot.docked || pilot.jump || pilot.disabled || pilot.trainingRecoverySeconds>0){pilot.overdrive=false;pilot.overdriveHold=0;}
    if(!pilot.jump || world.laneWorld)stepEliteCooldowns(pilot,dt);
    stepUniqueTraits(world,pilot,dt); // unique-traits hook
    stepEliteUtilities(world,pilot,dt);
    stepEliteMageTools(world,pilot,dt);
    if (pilot.docked || pilot.jump || pilot.disabled || pilot.trainingRecoverySeconds)stepEliteSystemTraits(world,pilot,dt);
    // A pilot already berthed with a recovery pending (a ship lost in a campaign replay comes back docked) recovers at that berth: the
    // countdown never runs while docked, and a pending recovery blocks every departure.
    if (pilot.docked && pilot.trainingRecoverySeconds>0) finishRecovery(pilot);
    if (pilot.docked || pilot.jump) continue;
    if (pilot.trainingRecoverySeconds>0) {
      pilot.trainingRecoverySeconds=Math.max(recoveryReadySeconds,pilot.trainingRecoverySeconds-dt);
      continue;
    }
    if(pilot.disabled){
      pilot.disableSeconds=Math.max(0,(pilot.disableSeconds ?? 45)-dt);
      if(pilot.disableSeconds>0)continue;
      repairCapturedPilot(pilot);
      pilot.account.lawNotice='Emergency repairs complete. Flight control restored.';
    }
    serviceScreen(pilot,dt);
    const manualInput=pilot.input;
    const secondWind=trainingStep?.state.active?.slot==='secondWind';
    pilot.input=secondWindInput(pilot,manualInput,secondWind||trainingStep?.reason==='wind-controls');
    if(trainingStep?.helm)pilot.input={...pilot.input,...trainingStep.helm};
    if(trainingStep?.state.active?.slot==='coldDrift'){pilot.input=coldDriftInput(pilot.input);pilot.overdrive=false;pilot.overdriveHold=0;}
    if(trainingStep)stepShieldTransfer(pilot,dt);
    // Gate staging autopilot (set by tickRegion) flies on the ship's ordinary controls; weapons stay manual.
    if(pilot.tradeHelm || pilot.gateHelm)pilot.input={...idleInput,...(pilot.tradeHelm ?? pilot.gateHelm)};
    if(pilot.tradeHelm || pilot.gateHelm){pilot.overdrive=false;pilot.overdriveHold=0;}else stepOverdrive(world,pilot,dt);
    if(secondWind&&!pilot.overdrive){
      cancelPilotTechnique(pilot);
      pilot.input=secondWindInput(pilot,manualInput,false);
    }
    stepEliteSystemTraits(world,pilot,dt);
    (world.flyPilot ?? stepPilotMotion)(pilot, dt, undefined, world.systemId, solidBodies(world,pilot.id));
    pilot.input=manualInput;
    // Holding a ready accelerator occupies the charger. Either weapon may still
    // draw from the remaining capacitor, and releasing the trigger restores recharge.
    rechargeWeapons(pilot,dt);
  }
  note?.('pilots');
  rechargeNpcs(world,dt);
  maneuverChampions(world,dt);
  for (const craft of world.routePlacements ?? []) starts.delete(craft.id);
  moveWithdrawingRaiders(world,dt);
  const traffic=trafficContacts(world);
  const ships=[...world.targets,...traffic];
  for(const ship of ships)stepDisabledCoast(ship,dt);
  for(const pilot of world.pilots.values())stepDisabledCoast(pilot,dt);
  stepGateLane(world,traffic,dt,starts);
  for(const ship of ships) limitTrafficAttitude(ship,starts.get(ship.id),dt);
  resolveShipCollisions(world,traffic,starts,dt,applyCollisionDamage);
  // Planets are solid for every ship (owner 2026-12-03): NPCs keep out of the shell with the player's rule.
  for(const ship of ships)if(!ship.inTransit&&!ship.darkContact&&!ship.destroyed&&!ship.docked)keepOutOfPlanet(world,ship,starts.get(ship.id),dt);
  for(const pilot of world.pilots.values())if(pilot.disabled&&starts.has(pilot.id))keepOutOfPlanet(world,pilot,starts.get(pilot.id),dt);
  if(!world.combatSpace){
    for(const pilot of world.pilots.values())constrainSystemFlight(pilot);
    for(const ship of ships)if(!ship.inTransit&&!ship.darkContact)constrainSystemFlight(ship);
  }
  note?.('movement');
  stepHeatHazards(world,world.targets,traffic,starts,dt);
  collectOreChunks(world,starts);
  const serialBeforePilotFire=world.serial;
  for (const pilot of world.pilots.values()) {
    if (pilot.docked || pilot.jump || pilot.trainingRecoverySeconds || !starts.has(pilot.id)) continue;
    const beforeFire=world.serial;
    if (pilot.input.fire) fireMount(world, pilot, 'primary',dt);
    else pilot.beamSpent=false;
    stepBursts(world,pilot,dt);
    updateSecondaryTrigger(world,pilot,dt);
    if(world.serial!==beforeFire)notePilotFire(world,pilot);
  }
  advanceShots(world, dt, starts, serialBeforePilotFire);
  trainingResponse(world,dt);
  advanceShipBlasts(world,dt,detonateShip);
  settleHiredFlight(world);
  note?.('weapons');
  if(world.frontierEncounter?.type==='distress' && stepDistress(world,world.frontierEncounter,dt))releaseFrontierEncounter(world);
  // Scripted firing passes can update facing after the collision step.
  for(const ship of ships) limitTrafficAttitude(ship,starts.get(ship.id),dt);
  world.objective.remaining = world.targets.filter(({ hp }) => hp > 0).length;
  for (const pilot of world.pilots.values()) {
    if (!pilot.trainingRecoverySeconds && !pilot.jump && !pilot.disabled) advanceObjective(world, pilot);
    else pilot.interactPending=false;
  }
  for (const pilot of world.pilots.values()) {
    if (pilot.liveInput) {pilot.input = pilot.liveInput; pilot.liveInput = undefined;}
  }
}

// A shot as clients see it. A sustained beam also publishes its age and length so clients can fade it in and out. A held beam
// has no fixed length: it always reports a second still to run, so it stays at full strength until it is released.
const publicShot=({id,x,y,z,kind,yaw,pitch,weaponId,primitive,range,ownerId,lockId,impact,muzzle,mountId,sourceHullId,sustained,age,span,held,fx,focused},contact) =>
  ({id,x,y,z,kind,yaw,pitch,weaponId,primitive,range,ownerId,lockId,impact,muzzle,mountId,sourceHullId,...(fx && {fx}),...(focused && {focused}),
    ...(contact && {contact}),...(sustained && {sustained,age:Math.round(age*1000)/1000,span:held?Math.round((age+1)*1000)/1000:span})});

export function snapshot(world) {
  const now=worldClockMs(world);
  const traffic=trafficContacts(world),pulseContact=publicPulseContacts(world,traffic);
  return {
    tick: world.tick,
    beltTickOffset:world.beltTickOffset ?? 0,
    pilots: Array.from(world.pilots.values(), ({
      overdrive,overdriveHold,overdriveHoldUsed,overdriveSpool,overdriveFloor,traitFx,traitCue,traitMods,autoPower,account,portId,lastCollision,driveDamaged,jump,gateStage,orbitHold,fullMomentum,spin,rollVelocity,yawCommand,pitchCommand,hullScars,mountAmmo,weaponControls,pointDefenseStatus,traitStatus,secondaryChoice,powerSurge,
      id, name, x, y, z, yaw, pitch, roll, vx, vy, vz, speed, speedLimit, power, ammo, throttle, brake, capacitor, maxCapacitor, flightAssist,thrustLimit,input,
      enginePower, weaponPower, allocation, manualPower, engineDrawJ, longitudinalThrust, drivePlume, maneuver, ratedAcceleration, docked, disabled, seq,
      loadoutId,hullId,cockpitId,shield,maxShield,armor,maxArmor,hull,maxHull,maxAmmo,cargoCapacity,trainingRecoverySeconds,lockTarget,lockProgress,chargeProgress,chargeTripped,
    }) => ({
      ...boardingFields(world.pilots.get(id),now),autoPower:!!autoPower && !autoPower.manual,driveDamaged:!!driveDamaged,fullMomentum:!!fullMomentum,spin:spin && [...spin],rollVelocity:rollVelocity ?? 0,account:publicStorageAccount(account),portId,lastCollision,orbitHold:!!orbitHold,
      ...(trainingRecoverySeconds>0&&{recoveryDestination:(()=>{const port=recoveryPort(world,world.pilots.get(id));return port?{portId:port.id,name:port.name}:null;})()}),
      jump:jump ? {remaining:jump.remaining,phase:jump.phase,side:jump.side} : null,
      gateStage:gateStage ? {destination:gateStage.destination,slot:gateStage.slot,target:gateStage.target,approachDistance:gateStage.approachDistance,obstacles:gateStage.obstacles,detour:gateStage.detour,gatePath:gateStage.gatePath,gateHold:gateStage.gateHold,...(gateStage.waiting&&{waiting:true}),aim:gateStage.aim?.map(v=>Math.round(v*1000)/1000),staged:gateStage.staged,armed:gateStage.armed,wing:gateStage.wing,...(gateStage.gateYaw&&{gateYaw:gateStage.gateYaw})} : null,
      yawCommand:yawCommand ?? 0,pitchCommand:pitchCommand ?? 0,
      id, name, x, y, z, yaw, pitch, roll, vx, vy, vz, speed, speedLimit, power, ammo, throttle, brake, capacitor, maxCapacitor, flightAssist: flightAssist!==false,thrustLimit:thrustLimit ?? null,driftHeld:input?.drift===true,
      enginePower, weaponPower, allocation: { ...allocation }, manualPower:power==='manual'?{...manualPower}:undefined, engineDrawJ,
      longitudinalThrust: docked || jump || disabled || trainingRecoverySeconds ? 0 : longitudinalThrust ?? 0,
      drivePlume: docked || jump || disabled || trainingRecoverySeconds ? 0 : drivePlume ?? 0,
      maneuver: docked || jump || disabled || trainingRecoverySeconds ? idleManeuver : maneuver ?? idleManeuver,
      ratedAcceleration, docked, disabled:!!disabled, ackSeq: seq,overdrive:overdrive===true,overdriveHold:overdriveHold??0,overdriveHoldUsed:!!overdriveHoldUsed,overdriveSpool:!!overdriveSpool,overdriveFloor:overdriveFloor ?? 15,
      ...(hullScars?.length && {hullScars}),secondaryChoice:{...secondaryChoice},mountAmmo:{...mountAmmo},weaponControls:Object.fromEntries(Object.entries(weaponControls ?? {}).map(([key,state])=>[key,{...state}])),
      pointDefenseStatus:(pointDefenseStatus ?? []).map(status=>({...status})),
      ...(traitStatus?.length && {traitStatus:traitStatus.map(entry=>({...entry}))}),
      ...(powerSurge && {powerSurge}),...(traitFx && {traitFx}),...(traitCue && {traitCue}),...(traitMods && {traitMods}),
      ...(world.pilots.get(id).eliteUtilityFx && {eliteUtilityFx:world.pilots.get(id).eliteUtilityFx}),
      ...(world.pilots.get(id).eliteSystemFx && {eliteSystemFx:world.pilots.get(id).eliteSystemFx}),
      ...(eliteMageMotion(world.pilots.get(id)) && {eliteMageFx:eliteMageMotion(world.pilots.get(id))}),
      loadoutId,hullId,cockpitId,shield,maxShield,armor,maxArmor,hull,maxHull,maxAmmo,cargoCapacity,trainingRecoverySeconds,lockTarget,lockProgress,chargeProgress,chargeTripped:!!chargeTripped,
    })),
    shots: world.shots.map(shot=>publicShot(shot,pulseContact(shot))),
    impacts: impactSnapshots(world),
    ...(world.traitEvents?.length && {traitEvents:publicTraitEvents(world)}),...(world.surveyMarks?.size && {marks:publicMarks(world)}),
    traffic: trafficSnapshot(world,traffic),
    targets: world.targets.map(target=>target.boardable ? prizeSnapshot(target,now) : {...target}),
    objective: { ...world.objective },
    sites:world.sites,
  };
}
