import {createHullScorches} from './hull-scorches.js';
import {createNpcAttachments} from './npc-attachments.js';
import {createNpcHulls} from './npc-hulls.js';
import {warmFleetShaders} from './fleet-shader-warmup.js';
import {drawRadarScope} from './cockpit-radar.mjs';
import {registerTransitHull,clipTransitHull} from './gate-crossing.js';
import {createPlanetBody,sceneTerrains} from './planet-body.js';
import {cityLightsOf,createArrivalPreload,portSites,systemTerrain} from './arrival-preload.js';
import {AHEAD,sceneBuilds} from './build-queue.js';
import {greyAlbedos,greyMoons} from './grey-albedo.js';
import {updateHullReflection} from './hull-finish.js';
import {createVortexFx} from './vortex-fx.js';
import {createBodyStrikeView} from './body-strike-view.js';
import {createHullVeil} from './hull-veil.js';
import {createChargeBeamView} from './charge-beam-view.js';
import {createMissionSceneryView} from './mission-scenery-view.js';
import {createCrippleView} from './cripple-view.js';
import {createCloakView} from './cloak-view.js';
import {createShroudView} from './shroud-look.js';
import {createStationBreakupView} from './station-breakup-view.js';
import {createHullLights} from './hull-lights.js';
import {planetBody} from '../../packages/sim/planet-flight.mjs';
import {createSystemSky,skyTerrains} from './system-sky.js';
import {createFlightStarfield} from './flight-starfield.js';
import {FLIGHT_FAR_PLANE} from './flight-sky-depth.mjs';
import {createImpactEffects,sparkGeometry} from './impact-effects.js';
import {watchShot} from './watch-shot.mjs';
import {createOrdnancePlumes} from './ordnance-plumes.js';
import {createWeaponGlow} from './weapon-glow.js';
import {createShipLod} from './ship-lod.js';
import {OFF, FULL, nearestCut, propulsionDetail} from './propulsion-detail.mjs';
import {createWeaponDischarge} from './weapon-discharge.js';
import {addCameraImpulse,addRecoil,missileWeave,shotSignature,stepCameraFeel,stepRecoil,weaponClass} from './weapon-feel.mjs';
import {createHitFeedback} from './hit-feedback.js';
import {createBeatCamera} from './beat-camera.js';
import {createCoverView} from './cover-view.js';
import {createCoverCamera} from './cover-camera.mjs';
import {createSearchLights} from './search-lights-view.js';
import {createBattleCamera} from './battle-camera.js';
import {createShieldShells} from './shield-shell.js';
import {shieldColor} from './shield-colors.mjs';
import {createMiningScenery} from './mining-view.js';
import {createOuterAsteroidView} from './outer-asteroid-view.js';
import {babylonPose,babylonScale,stationOrigin} from '../../packages/sim/station-bodies.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {chaseOffsets} from './chase-camera.mjs';
import {previewPose} from './home-framing.mjs';
import {createTargetView,screenProjection} from './target-view.mjs';
import {hullBound,hullDistance} from '../../packages/sim/compound-sweep.mjs';
import {BOARDING_CHANNEL_MS} from '../../packages/sim/boarding.mjs';
import { buildBabylonStation } from './station.js';
import {createGroundSites} from './ground-sites.js';
import {createEnvironmentLighting} from './environment-lighting.js';
import {createStationPorts,portHasDesign} from './station-ports.js';
import {createStationFinishes} from './surface-finishes.js';
import {syncFreightLoad} from './fleet-hulls.js';
import { civilExterior } from './civil-ships.js';
import {displayLoadout} from './display-loadout.mjs';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {mountMagazine} from '../../packages/sim/mount-controls.mjs';
import {leadWeapon,projectileAim} from './lead-weapon.mjs';
import {partPose} from './target-parts.mjs';
import {fixedSightFrame} from '../../packages/sim/fixed-weapon-sight.mjs';
import {AIM_ASSIST} from './aim-assist.mjs';
import {alreadyProjected,projectTargetToNow} from './target-projection.mjs';
import {laserSightPoint} from './laser-sight.mjs';
import { launchFrame } from '../../packages/sim/flight-combat.mjs';
import {pilotDefeatAge,pilotDefeatPhase,pilotDefeatTiming} from '../../packages/sim/pilot-defeat.mjs';
import { createFlightMotion,flightFrameOf } from './flight-motion.mjs';
import { createShuttleFactory } from './shuttle.js';
import {createSunShadows} from './sun-shadows.js';
import {createShipEffects,drawBeam,pulseSustainedBeam} from './ship-effects.js';
import {distantPixel,sizePulse,viewPixel} from './beam-range.mjs';
import {createPropulsionWash} from './propulsion-wash.js';
import {createDriveRefraction} from './propulsion-refraction.js';
import {createSpaceDust} from './space-dust.js';
import {impactsInLaneFrame,laneOriginOf,projectLaneContact,radarRangeOf,selectableRangeOf,toLaneFrame} from './lane-origin.mjs';
import {laneMates} from './friend-chips.mjs';

import { createJumpgateFactory } from './jumpgate-view.js';
import {createGateRouteView} from './gate-route-view.js';
import {keepStretchShader,transitVisual} from './transit-visual.mjs';
import {gateApproachDistance,gateClipZ,vortexSeconds} from '../../packages/sim/jump-timing.mjs';
import {gateLocal,gatePoint,gateYawOf} from '../../packages/sim/gate-frame.mjs';
import {impactShot} from './impact-shot.mjs';
import {createFrameShot} from './frame-shot.mjs';
import {createMissionSky} from './mission-sky.js';
import {missionSkyName} from '../../packages/sim/mission-skies.mjs';
import {primaryBody} from '../../packages/sim/system-bodies.mjs';
import {buildHyperspaceScene} from './hyperspace-scene.js';
import {createHyperspacePreparer,rideAhead} from './hyperspace-prepare.mjs';
import {hyperSceneWanted} from './hyper-backdrop.mjs';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation.js';
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector.js';
import { FxaaPostProcess } from '@babylonjs/core/PostProcesses/fxaaPostProcess.js';
import {leanMeshWalk} from './still-world.js';
import {createVortexLens} from './vortex-lens.mjs';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Pick } from '@babylonjs/core/Culling/ray.core.js';
import {createWeaponShotFactory} from './weapon-shot-models.js';
import {projectileLaunchOffset,projectileLaunchWeight} from './projectile-launch.mjs';
import {createTargetModel,HYPER_BACKDROP as hyperCardBackdrop} from './target-model.js';
import {createFleetBatteryEffects} from './fleet-battery-effects.js';
import {cueLook,shotLook} from './signature-fx.mjs';
const B = { Engine, Scene, Color3, Color4, Vector3, Matrix, Quaternion, FreeCamera, DirectionalLight, HemisphericLight, StandardMaterial, DynamicTexture, MeshBuilder, Mesh, VertexData, TransformNode };

const FX_RANGE = 2000, FX_NEAREST = 4;
// How far a burning drive can be seen, metres: full strength to the first, gone at the second. Further than the hull itself.
const DRIVE_SEEN = [9000, 14000];
const driveSeen = distance => Math.max(0,Math.min(1,(DRIVE_SEEN[1]-distance)/(DRIVE_SEEN[1]-DRIVE_SEEN[0])));
const V = (x = 0, y = 0, z = 0) => new B.Vector3(x, y, z);
const color = (hex) => B.Color3.FromHexString(hex);

// The flight view must never die silently. One exception in a frame used to end Babylon's render loop for good (the world,
// ship and radar froze while the DOM HUD kept updating), and a lost WebGL context (too many tabs, GPU reset) looked the same.
// Frame errors are logged once and the loop carries on; a lost context shows a notice with a reload button until restored.
function guardFlightView(engine, canvas, diag) {
  let reported = false;
  const report = (error) => { diag?.error(error, 'frame'); if (!reported) { reported = true; console.error('Flight view frame error (the view keeps running):', error); } };
  // Babylon re-queues the next frame only after _processFrame returns, so an exception anywhere in a frame (our callback or the
  // engine's own begin/end frame) ends the loop. Guard the whole frame where the engine exposes it, and our callback regardless.
  const processFrame = engine._processFrame;
  if (typeof processFrame === 'function') engine._processFrame = function (...args) { try { return processFrame.apply(this, args); } catch (error) { report(error); } };
  const run = engine.runRenderLoop.bind(engine);
  engine.runRenderLoop = (frame) => run(() => { try { frame(); } catch (error) { report(error); } });
  let notice = null;
  const show = (on) => {
    if (!on) { notice?.remove(); notice = null; return; }
    if (notice) return;
    notice = document.createElement('div');
    notice.className = 'flight-view-lost'; notice.setAttribute('role', 'alert');
    notice.style.cssText = 'position:fixed;left:50%;top:40%;translate:-50% -50%;z-index:50;padding:.8rem 1rem;border:1px solid #96784d;background:#0b1d29f2;color:#ffe2bd;font-size:.9rem;text-align:center';
    notice.textContent = 'The browser dropped the flight view (graphics context lost). ';
    const button = document.createElement('button'); button.type = 'button'; button.textContent = 'Reload view';
    button.addEventListener('click', () => location.reload());
    notice.append(button); document.body.append(notice);
  };
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); console.warn('Flight view: WebGL context lost'); show(true); });
  canvas.addEventListener('webglcontextrestored', () => { console.info('Flight view: WebGL context restored'); show(false); });
}

export async function createFlightScene(canvas, onFrame, readRadarContacts, diag, readBattleCue) {
  let assistAim=null,assistBeam=null;
  const targetView=createTargetView();
  const engine = new B.Engine(canvas, true, { preserveDrawingBuffer: false, stencil: false, adaptToDeviceRatio: false, powerPreference: 'high-performance' });
  const scene = new B.Scene(engine);
  scene.skipPointerMovePicking=true; // nothing is picked through Babylon on a pointer move
  leanMeshWalk(scene);
  guardFlightView(engine, canvas, diag);
  const miningScenery=createMiningScenery(scene);
  const ordnancePlumes=createOrdnancePlumes(scene);
  const ammoByHull=new WeakMap();
  const outerAsteroids=createOuterAsteroidView(scene);
  scene.clearColor = new B.Color4(0.004, 0.008, 0.025, 1);
  scene.ambientColor = color('#566778');
  const camera = new B.FreeCamera('flight camera', V(205, 65, -235), scene);
  let edgeSmoothing;
  // Depth precision for surface facilities and ships across the system. Near plane 4 m (the chase and framing cameras
  // sit 29 m or more from their subject): at minZ 1 the 24-bit depth step is about 0.15 m at 1.6 km, enough to shimmer
  // Babylon 5's close-set surfaces.
  camera.minZ = 4; camera.maxZ = FLIGHT_FAR_PLANE; camera.fov = 0.88;
  scene.activeCamera = camera;
  const key = new B.DirectionalLight('sun', V(-0.5, -0.7, 0.35), scene);
  key.intensity = 2.1; key.diffuse = color('#ffead0');
  const eclipse=new B.DirectionalLight('eclipsed sun',key.direction.clone(),scene); // alternate occupies the same leading light slot
  const systemSky=createSystemSky(B,scene,{key,engine,camera}); // the system's star (also the key light) and its other bodies, set per system below
  const fill = new B.HemisphericLight('space fill', V(0, 1, 0), scene);
  fill.intensity = 0.65; fill.groundColor = color('#17243c');
  function mat(name, diffuse, emissive = '#000000', specular = '#28323d') {
    const m = new B.StandardMaterial(name, scene); m.diffuseColor = color(diffuse); m.emissiveColor = color(emissive); m.specularColor = color(specular); return m;
  }
  const steel = mat('station blue steel', '#526574');
  const pale = mat('station light panels', '#91a5ac');
  const dark = mat('station shadow', '#202e3b');
  const orange = mat('warm lights', '#bd7634', '#e99843');
  const blue = mat('ion lights', '#49aacf', '#2888bc');
  const red = mat('signal lights', '#ae5041', '#e45437');
  const cyan = mat('signal cyan', '#53cfe3', '#38bbd8');
  const makeShot=createWeaponShotFactory(scene);
  function cylinder(name, diameter, height, material, parent, z = 0) {
    const m = B.MeshBuilder.CreateCylinder(name, { diameter, height, tessellation: 24 }, scene);
    m.rotation.x = Math.PI / 2; m.position.z = z; m.material = material; m.parent = parent; return m;
  }
  function box(name, size, position, material, parent) {
    const m = B.MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene);
    m.position.set(...position); m.material = material; m.parent = parent; return m;
  }
  function ring(name, diameter, thickness, material, parent, z = 0) {
    const m = B.MeshBuilder.CreateTorus(name, { diameter, thickness, tessellation: 48 }, scene);
    m.rotation.x = Math.PI / 2; m.position.z = z; m.material = material; m.parent = parent; return m;
  }
  const stars=createFlightStarfield(B,scene);
  const vortexLens=createVortexLens(stars),mouths=[];

  // The main planet comes from the same builder as every other body (planet-body.js); its terrain and tint are set per system below.
  const planetBodyView=createPlanetBody(B,scene,{engine,camera,key,name:'planet surface',radius:planetBody.radius,position:planetBody,segments:144,diffuse:color('#a1bcc5'),terrain:'desert',
    offset:0,atmosphere:{tint:null}});
  const planet=planetBodyView.mesh,planetMat=planetBodyView.material,atmosphere=planetBodyView.atmosphereMesh,atm=planetBodyView.atmosphereMaterial,updatePlanetSurface=planetBodyView.setSurface;
  const missionSky=createMissionSky(scene,{camera,key,bodyViews:()=>[{id:primaryBody(planetSystem).id,view:planetBodyView},...systemSky.views()]});
  const environmentLighting=createEnvironmentLighting(scene,{planet,atmosphere,fill,key,eclipse,*nearbyRoots(){
    yield* ships.values();yield* traffic.values();yield* targets.values();
  }});
  const vortexFx=createVortexFx(B,scene),bodyStrikes=createBodyStrikeView(B,scene,{planet,atmosphere,body:planetBody,sunDirection:()=>key.direction,
    onShake:trauma=>{if(feelSettings.cameraMotion)cameraFeel={trauma:Math.min(.7,(cameraFeel.trauma??0)+trauma),fov:cameraFeel.fov??0,seconds:Math.max(cameraFeel.seconds??.2,.9)};}});
  const stationBreakups=createStationBreakupView(B,scene,{rootFor:id=>id==='station'?stationRoot:stationPorts.current()===id?stationPorts.root():null,modelFor:id=>traffic.get(id)??ships.get(id),
    shared:{tiles:()=>impactEffects.tiles(),sparks:sparkGeometry},reduced:()=>reducedTransit(),onShake:trauma=>{cameraFeel={...cameraFeel,trauma:Math.min(.7,(cameraFeel.trauma??0)+trauma),seconds:Math.max(cameraFeel.seconds??.2,.9)};}});
  const hullVeil=createHullVeil(scene);// the star's rim and a weapon's charge on a very large hull
  const chargeBeams=createChargeBeamView(B,scene,{body:planetBody,modelFor:id=>traffic.get(id)});
  const shrouds=createShroudView(scene,{modelFor:id=>traffic.get(id)});// the shroud look (chapter 5): faint shimmering silhouette for traffic rows with `shrouded`
  const cripples=createCrippleView(B,scene,{modelFor:id=>traffic.get(id)});// scripted ship lights and beams, physical damage uses hull scorches
  const missionScenery=createMissionSceneryView(B,scene,{pilotModel:id=>ships.get(id),shipModel:id=>traffic.get(id)});// port lights, tow lines, falling fire, a distant battle, Shadow ships fading out
  const cloak=createCloakView(B,scene,stars);
  const hullLights=createHullLights(scene);// lit windows and running lights on big ships and Babylon 5 (High)

  const stationRoot = new B.TransformNode('station', scene); stationRoot.position.set(0, 0, -110);
  stationRoot.rotation.y = babylonPose.yaw;
  stationRoot.rotation.z = -babylonPose.roll;
  const stationFinish=createStationFinishes(scene,mat);
  const station = buildBabylonStation(scene, stationRoot, mat,stationFinish);
  stationRoot.scaling.setAll(babylonScale);
  const builds=sceneBuilds(scene,{onError:(error,key)=>diag?.error(error,'build of '+key)}); // everything built in slices shares its time
  const groundSites=createGroundSites(scene,mat,stationFinish,{queue:builds});
  const fieldBeacons=new Map();
  function updateFieldBeacons(sites) {
    const visible=new Set();
    for(const site of sites) {
      if(!['signal','recorder'].includes(site.kind) || ['night-ferry-hail','harbor-payroll-tug'].includes(site.id))continue;
      visible.add(site.id);
      let beacon=fieldBeacons.get(site.id);
      if(!beacon && site.hullId) {
        beacon=site.hullId==='meridian'?makeShip(site.id,site.hullId):civilExterior(scene,site.hullId,site.name);
        fieldBeacons.set(site.id,beacon);
      }
      if(!beacon) {
        beacon=new B.TransformNode(site.name,scene);
        cylinder('telemetry housing',4,7,steel,beacon);
        box('antenna',[.6,12,.6],[0,4,0],pale,beacon);
        for(const side of [-1,1]) box('solar panel',[6,.32,3.4],[side*5,0,0],dark,beacon);
        ring('transponder collar',6,.45,orange,beacon,2);
        beacon.metadata={lamp:box('navigation strobe',[1,1.2,1],[0,10,0],cyan,beacon)};
        fieldBeacons.set(site.id,beacon);
      }
      beacon.position.set(site.x,site.y,site.z);
    }
    for(const [id,beacon] of fieldBeacons) if(!visible.has(id)) {
      beacon.dispose();fieldBeacons.delete(id);
    }
  }

  // Orbital ports: one model per port from its station design (station-ports.js), separate from Babylon 5.
  const stationPorts=createStationPorts(scene,mat,{queue:builds});
  let planetSystem,planetTerrain;
  const gates = new Map();
  const makeGate=createJumpgateFactory(B,scene,mat);
  const gateRoute=createGateRouteView(B,scene,{flashOf:vortexFx.flashOf});
  // Set by main.js each frame of state: {text, lane}. Visual only.
  let gateRouteText='';
  const transitBase=new WeakMap();
  // Blind-exit transition (owner 2026-12-05): while held, new snapshots wait; the ship is drawn into a blue vortex opened ahead of it.
  const BLIND_EXIT_S=2.4,BLIND_EXIT_DISTANCE_M=800;
  let blindHold=null,blindSpecNow=null,blindDone=null;
  const reducedTransit=()=>!feelSettings.storyMotion;
  // Which way the open gate faces: yellow-orange when ships are leaving for hyperspace, blue when they emerge. Also how far the
  // local pilot's armed jump has primed the gate while the ship flies to its slot.
  function gateLook(activity) {
    const pilots=current.pilots ?? [];
    const gate=current.sites?.find(site=>site.kind==='gate');
    const own=pilots.find(p=>p.id===localId);
    let kind='blue';
    // The sim says which way the gate faces (activity.direction); the pilot-state guess below is only for activities without it.
    if(activity?.direction)kind=activity.direction==='departing'?'orange':'blue';
    else if(pilots.some(p=>p.jump?.phase==='arriving'))kind='blue';
    else if(pilots.some(p=>p.jump && p.jump.phase!=='hyperspace') || (own?.gateStage?.armed))kind='orange';
    else if([...(current.targets??[]),...(current.traffic??[])].some(t=>t.phase==='departing' || t.withdrawal==='transit'))kind='orange';
    let prime=0;
    if(!activity && gate && own && !own.docked && !own.jump && own.gateStage?.armed){
      const distance=Math.hypot(own.x-gate.x,own.y-gate.y,own.z-gate.z);
      prime=own.gateStage.staged?1:Math.max(.05,Math.min(1,1-(distance-gateApproachDistance)/900));
    }
    return {kind,prime,reduced:reducedTransit()};
  }
  // Hyperspace look (phase H1): built in small steps before the first ride (hyperspace-prepare.mjs), drawn on a private layer.
  let hyperScene=null;
  const hyperPreparer=createHyperspacePreparer({start:()=>buildHyperspaceScene(scene,{quality:feelSettings.quality}),onError:error=>diag?.error(error,'hyperspace preparation')});
  const hyperAnchor=V(),zeroAnchor=V(),arrivalCamera=V(),arrivalAim=V();
  const ease01=value=>{const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t);};
  // True while a hyperspace ambush is being fought: the snapshot is then a normal flight snapshot of a temporary combat world (see
  // docs/reviews/hyperspace-h2-architecture.md section 8), and the red hyperspace scene is only its backdrop.
  // b5HyperOverride is a validation hook (tools/validation/hyperspace-look-edge.mjs): fields merged over the server's view.
  const hyperViewNow=()=>globalThis.b5HyperOverride && current.hyper ? {...current.hyper,...globalThis.b5HyperOverride} : current.hyper;
  // The ship is flown in the lane space (ambush or not): the flight snapshot, camera and ship poses are the ordinary ones and the red
  // hyperspace scene is a backdrop. `view.flown` is the lane flight, `view.combat.active` an ambush fight on it.
  const inCombat=()=>{const view=hyperViewNow();return !!view && (!!view.combat?.active || !!view.flown);};
  let fightHidden=null;
  globalThis.b5HyperReplay=freezeAt=>hyperScene?.replayIntro(freezeAt);
  globalThis.b5HyperStrike=hold=>hyperScene?.strike(hold);
  globalThis.b5HyperLook=()=>({...(hyperScene?.stats()??{active:false}),fps:engine.getFps(),
    activeCamera:scene.activeCamera?.name,meshes:scene.getActiveMeshes().length,drawCalls:undefined});
  let snapshotTime=0;
  const ships = new Map(), shots = new Map(), targets = new Map(), traffic = new Map();
  const npcGroups=[['traffic',traffic],['targets',targets]], nearest=new Float64Array(FX_NEAREST);
  // Spent shot meshes wait here per look (weapon-shot-models.js key) instead of being disposed and rebuilt for the next shot.
  const fxFar = new WeakSet(), shotPool = new Map(), shotPoolKeys = new WeakMap(), SHOT_POOL_MAX = 24;
  function releaseShot(mesh){
    const key=shotPoolKeys.get(mesh),spare=key&&(shotPool.get(key)??shotPool.set(key,[]).get(key));
    if(!spare || spare.length>=SHOT_POOL_MAX){mesh.dispose();return;}
    const meta=mesh.metadata;if(meta){delete meta.launch;delete meta.trail;delete meta.fxTrail;delete meta.born;} // keep model metadata when the shot returns to its pool
    mesh.setEnabled(false);spare.push(mesh);
  }
  const boardingPod=new B.TransformNode('boarding launch',scene);
  cylinder('armored crew capsule',2,4,pale,boardingPod);
  cylinder('breaching collar',2.25,.55,orange,boardingPod,1.9);
  cylinder('launch thruster',1.35,.6,blue,boardingPod,-2.1);
  boardingPod.setEnabled(false);
  const hullScorches=createHullScorches(scene,{queue:builds,paceMs:4});
  const fleetBatteryEffects=createFleetBatteryEffects(scene);
  // Release C weapon feel: glow limited to shots/plumes/impacts, a shared
  // discharge system for every weapon, and bounded own-shot camera motion.
  const weaponGlow=createWeaponGlow(scene,{camera}); // the glow belongs to the flight camera only, not to the target card's camera // the glow belongs to the flight camera only, not to the target card's camera
  const discharge=createWeaponDischarge(scene,{glow:weaponGlow,projectScar:hullScorches.projectBeam});
  const shieldShells=createShieldShells(scene,{glow:weaponGlow});
  let recoil={offset:0,speed:0,pitch:0};
  const hitFeedback=createHitFeedback({reticle:document.getElementById('reticle'),gauges:document.getElementById('integrityGauges')});
  const weaveF=V(),weaveR=V(),weaveU=V();
  let cameraFeel={trauma:0,fov:0,seconds:.2},feelSettings={quality:'high',cameraMotion:true,storyMotion:true},baseFov=camera.fov;
  const fxPoint=B.Vector3.Zero();
  let fxPrimed=false;
  const seenTraitEvents=new Set();
  const impactEffects=createImpactEffects(scene,id=>ships.get(id)??traffic.get(id)??targets.get(id),{
    glow:weaponGlow,
    pooledContact(hit){
      if(hit.layer!=='shield'&&hit.layer!=='armor'&&hit.layer!=='hull')return false;
      const weapon=weapons[hit.weaponId];
      if(!weapon||weapon.pointDefense||weapon.primitive==='guided_projectile'||hit.playerDefeat)return false;
      const reach=hit.ownerId===localId||hit.targetId===localId?1800:600;
      const p=camera.position;
      return (p.x-hit.x)**2+(p.y-hit.y)**2+(p.z-hit.z)**2>reach*reach;
    },
    // A capital death shakes the view, scaled by distance in capital-breakup.js; off with camera motion off.
    onShake(trauma){if(feelSettings.cameraMotion)cameraFeel={trauma:Math.min(.7,(cameraFeel.trauma??0)+trauma),fov:cameraFeel.fov??0,seconds:Math.max(cameraFeel.seconds??.2,.9)};},
    onDetonate(hit,position){discharge.explode(position,hit.radius??12,hit.id,{blastRadius:hit.blastRadius});},
    onPart(hit,position){discharge.explode(position,9,hit.id);}, // a part of a capital ship is shot out
    onBlast(hit,position){discharge.areaBlast(position,hit.blastRadius,hit.id,hit.empRadius);},
    onImpact(hit,position){
      const weapon=weapons[hit.weaponId];
      if(!weapon)return;
      const distance=B.Vector3.Distance(camera.position,position);
      const own=hit.ownerId===localId;
      discharge.impact(weapon,position,{distance,own,layer:hit.layer,fov:camera.fov,height:engine.getRenderHeight()});
      // Layered hit effects: shield ripple, armour sparks and debris, hull venting, beam scar, destroyed-hull explosion.
      const hull=ships.get(hit.targetId) ?? traffic.get(hit.targetId) ?? targets.get(hit.targetId);
      let normal;
      if(hull && !hull.isDisposed()){
        const centre=hull.getAbsolutePosition(),n=position.subtract(centre),length=n.length();
        if(length>.01)normal={x:n.x/length,y:n.y/length,z:n.z/length};
      }
      if(hit.layer==='destruction'){if(Number.isFinite(hit.radius))discharge.explode(position,hit.radius,hit.id);}
      else{
        const tint=hit.layer==='shield'||hit.shieldBreak?shieldColor(hit):undefined;
        const shelled=!!tint && !!hull && !fxFar.has(hull) && shieldShells.trigger(hull,weapon,{point:position,localPoint:hit.localPoint,tint,shieldBreak:hit.shieldBreak});
        const source=ships.get(hit.ownerId)??traffic.get(hit.ownerId);
        discharge.hit(weapon,position,{layer:hit.layer,normal,distance,flat:!shelled,tint,own,id:hit.weaponId,origin:source?.position});
        if(weapon.beamSeconds>0 && (hit.layer==='armor'||hit.layer==='hull') && Array.isArray(hit.localPoint)){
          discharge.scar(weapon,hull,hit.localPoint,hit.ownerId+':'+hit.weaponId,hit.tick,distance,own,source?.position);
        }
      }
    },
  });


  // Customs scan ring: three orthogonal torus bands (a wire sphere) at the scanner's effective scan range, in the avoid colour.
  // The server sends the range already multiplied by the system's strictness, so the ring is the real trigger distance.
  let scanSpec,scanRing;
  let coverSpec;const coverCamera=createCoverCamera(); // the view drops under a hull that hides the pilot (cover-camera.mjs)
  const searchLights=createSearchLights(B,scene,{resolve:id=>traffic.get(id),pilot:()=>ships.get(localId)}),coverView=createCoverView(B,scene,{resolve:id=>traffic.get(id),beams:searchLights.beams});
  // The place and axes of the hull overhead, or null.
  function shelterFrame(){
    const root=coverSpec&&traffic.get(coverSpec.entityId);if(!root?.isEnabled())return null;
    const m=root.computeWorldMatrix(true),at=root.getAbsolutePosition(),axis=v=>B.Vector3.TransformNormal(v,m).normalize();
    return {x:at.x,y:at.y,z:at.z,right:axis(V(1,0,0)),up:axis(V(0,1,0)),forward:axis(V(0,0,1))};
  }
  function scanRingFrame(elapsed){
    searchLights.update(elapsed);coverView.update(elapsed);
    const root=scanSpec&&traffic.get(scanSpec.entityId);
    if(!root||!root.isEnabled()){scanRing?.setEnabled(false);return;}
    if(!scanRing||scanRing.metadata!==scanSpec.range){
      if(scanRing){const old=scanRing.material;scanRing.dispose();old?.dispose();}
      scanRing=new B.TransformNode('scan ring',scene);scanRing.metadata=scanSpec.range;
      const material=new B.StandardMaterial('scan ring light',scene);
      material.disableLighting=true;material.emissiveColor=B.Color3.FromHexString('#ffb21e');material.alpha=.5;
      scanRing.material=material;
      for(const [x,z] of [[0,0],[Math.PI/2,0],[Math.PI/2,Math.PI/2]]){
        const band=B.MeshBuilder.CreateTorus('scan band',{diameter:2*scanSpec.range,thickness:Math.max(1.6,scanSpec.range*.006),tessellation:96},scene);
        band.rotation.x=x;band.rotation.z=z;band.material=material;band.parent=scanRing;band.isPickable=false;
      }
    }
    scanRing.setEnabled(true);
    scanRing.position.copyFrom(root.getAbsolutePosition());
    scanRing.material.alpha=scanSpec.scanning ? 0.55+0.3*Math.sin(elapsed*14) : 0.38;
  }
  const contactRoots = { pilots:ships, shots, targets, traffic, asteroids:outerAsteroids.roots,chunks:miningScenery.chunks };
  // Mission beats (beat-camera.js): the presenter sets a focus and an ease weight each frame; the chase view turns toward it.
  const beatCamera=createBeatCamera(B,{resolve:id=>ships.get(id)??traffic.get(id)??targets.get(id)});
  const battleLook=createBattleCamera(B,id=>{
    const root=traffic.get(id)??targets.get(id);
    if(!root?.isEnabled() || criticalHulls.has(id))return null;
    const row=current.traffic?.find(ship=>ship.id===id)??current.targets?.find(ship=>ship.id===id);
    if(!row || row.disabled)return null;
    return {position:root.position,radius:hullBound(shipBoxes(row)),kind:row.kind,name:row.name,status:row.status,faction:row.faction};
  });
  let beatShot=null;const frameShot=createFrameShot();
  // What a framed shot must show of one ship: its hull, and the jump point or the gate it goes through.
  const shipRow=id=>current.traffic?.find(ship=>ship.id===id)??current.targets?.find(ship=>ship.id===id)??current.pilots?.find(ship=>ship.id===id);
  function framedShip(id){
    const root=ships.get(id)??traffic.get(id)??targets.get(id),row=root?.isEnabled()&&shipRow(id);if(!row)return null;
    const {x,y,z}=root.position,extra=[],gate=['arriving','departing'].includes(row.phase)&&current.sites?.find(site=>site.kind==='gate');
    if(row.vortex)extra.push({x:row.vortex.x,y:row.vortex.y,z:row.vortex.z,r:row.vortex.radius*1.25});
    if(gate && Math.hypot(gate.x-x,gate.y-y,gate.z-z)<2500)extra.push({x:gate.x,y:gate.y,z:gate.z,r:(gate.radius||95)*1.6});
    return {id,x,y,z,r:Math.max(4,hullBound(shipBoxes(row))),yaw:row.yaw,extra};
  }
  const targetModel=createTargetModel(scene,document.getElementById('targetModel'),readRadarContacts,contactRoots,camera);
  const chaseRadar=document.getElementById('chaseRadar').getContext('2d');
  // The scope is redrawn at about 30 Hz, and at once when another contact is selected.
  const RADAR_MS=1000/30-2;
  let radarDrawnAt=-Infinity,radarSelected;
  function radarTracks(battleMembers,laneZ,radar) {
    const tracks=[];
    for(const site of current.sites ?? []) {
      if(site.kind==='port' || site.kind==='gate') {
        const center=site.kind==='port' && !site.surface ? stationOrigin(site,site.id==='station') : site;
        tracks.push({...center,type:site.kind==='gate'?'gate':'station',fixed:true});
      }
    }
    // No planet in hyperspace. Every unidentified site inside sensor reach is a blip (lane frame, the same frame as the local pose), and so
    // is each nav beacon of the wing, kept on the rim when out of range (owner 2026-12-04: sites must be findable).
    if(current.hyper) {
      for(const site of current.hyper.sites ?? [])if(Number.isFinite(site.x))tracks.push({x:site.x,y:site.y,z:site.z,type:'site',fixed:true});
      for(const beacon of current.hyper.nav?.beacons ?? [])if(Number.isFinite(beacon.x))tracks.push({x:beacon.x,y:beacon.y,z:beacon.z,type:beacon.own?'wing':'friend',fixed:true});
      const reach=selectableRangeOf(current.hyper),own=current.hyper.pos;
      for(const mate of laneMates(current.hyper))if(own && Math.hypot(mate.x-own.x,mate.y-own.y,mate.z-own.z)>reach)tracks.push({x:mate.x,y:mate.y,z:mate.z,type:'friend',fixed:true});
    } else {
      tracks.push({x:planet.position.x,y:planet.position.y,z:planet.position.z,type:'planet',fixed:true});
      for(const body of systemSky.extraBodies())tracks.push({x:body.x,y:body.y,z:body.z,type:'planet',fixed:true});
    }
    const {contacts=[],selectedKey}=radar ?? {};
    let drawn=null; // ids of marked contacts already on the scope; most frames have none
    const marks=current.marks,anyMarks=marks?.length>0;
    for(const {entity,group,key,hostile,role,friend} of contacts) {
      if(entity.oreRock && key!==selectedKey)continue;
      const root=contactRoots[group]?.get(entity.id);
      if(!root?.isEnabled()) continue;
      const position=root.getAbsolutePosition();
      // Survey mark (weapon Unique): the whole wing's radar, edge pip included.
      const surveyed=anyMarks && marks.some(m=>m.id===entity.id);
      const mark=entity.traitMarks?.[localId]; // unique-traits: Ivanova Watch Receiver / Choir of Nine radar mark
      // Drawn ships are shifted to the lane origin; the scope measures from the pilot's own lane position (all ships showed far astern).
      const track={x:position.x,y:position.y,z:position.z+laneZ,selected:key===selectedKey,...(mark && {marked:mark.by}),...(surveyed && {surveyed:true,fixed:true}),
        battle:battleMembers?.has(entity.id),
        type:entity.oreRock || group==='chunks' ? 'ore' : entity.disabled ? 'disabled' : hostile ? 'hostile' : friend ? 'friend' : group==='pilots' ? 'wing' : 'ship',
        ...(friend && {fixed:true}), // a friend stays on the scope rim however far away (owner 2026-11-29)
        ...(role && !entity.disabled && {role})};
      tracks.push(track);
      if(mark)(drawn??=new Set()).add(entity.id);
    }
    // A marked contact stays on the scope at the rim even when its model is out of draw range.
    for(const group of ['targets','traffic']) for(const entity of current[group] ?? []) {
      const mark=entity.traitMarks?.[localId];
      if(mark && !drawn?.has(entity.id))
        tracks.push({x:entity.x,y:entity.y,z:entity.z,type:entity.darkContact || entity.kind==='dark-contact' ? 'hostile' : 'ship',marked:mark.by,fixed:true});
    }
    return tracks;
  }
  const worldPoint=V(), cameraPoint=V();
  let viewWidth=canvas.clientWidth, viewHeight=canvas.clientHeight;
  // A friend on the lane (entity.laneContact) is a point in the lane frame, seen from the hyper camera: the same pinhole the chase view
  // uses, from the local pose's yaw and pitch (lane-origin.mjs). Everything else projects through the flight camera as before.
  let lanePose;
  function projectContact(entity, group) {
    if (entity.laneContact) return projectLaneContact(entity, lanePose, hyperScene?.camera.fov ?? .92, viewWidth, viewHeight);
    const root = contactRoots[group]?.get(entity.id);
    if (group && !root?.isEnabled()) return null;
    // A raw point (reticle, lead pip, nav cues) is in sim lane metres on a hyperspace lane, while the hull and the
    // camera sit at lane z 0: shift it into the same lane-relative frame (lane-origin.mjs). Drawn meshes are already shifted.
    const point = root?.getAbsolutePosition() || worldPoint.set(entity.x,entity.y,entity.z-laneOriginOf(lanePose));
    B.Vector3.TransformCoordinatesToRef(point,camera.getViewMatrix(),cameraPoint);
    return screenProjection(cameraPoint,camera.getProjectionMatrix().m,viewWidth,viewHeight,camera.minZ);
  }
  function pickContact(x,y,contacts) {
    const byRoot = new Map(contacts.map(item => [contactRoots[item.group].get(item.entity.id),item]));
    const contactForMesh = mesh => {
      for (let node = mesh; node; node = node.parent) {
        const item = byRoot.get(node);
        if (item) return item;
      }
    };
    const hit = Pick(scene,x,y,mesh => mesh.isEnabled() && mesh.isVisible && Boolean(contactForMesh(mesh)),false,camera);
    if (hit?.pickedMesh) return contactForMesh(hit.pickedMesh);
    // Keep very small contacts selectable on the display.
    let closest, best = 12;
    for (const item of contacts) {
      const point = projectContact(item.entity,item.group);
      if (!point || point.behind || point.x < 0 || point.x > viewWidth || point.y < 0 || point.y > viewHeight) continue;
      const offset = Math.hypot(point.x-x,point.y-y);
      if (offset < best) { closest = item; best = offset; }
    }
    return closest;
  }
  function ownHullFinishes(root) {
    if(!root.metadata?.ownedMaterials)return;
    const materials=new Set(root.getChildMeshes().map(mesh=>mesh.material).filter(Boolean));
    root.onDisposeObservable.addOnce(()=>{for(const material of materials)material.dispose();});
  }
  const makeShip = createShuttleFactory(scene);
  const sunShadows=createSunShadows(scene,camera); // hulls and stations shade themselves and each other (High)
  const propulsionWash=createPropulsionWash(scene);
  const spaceDust=createSpaceDust(scene,{diag});
  const driveRefraction=createDriveRefraction(stars);
  const mountShipEffects=createShipEffects(scene,{wash:propulsionWash,refraction:driveRefraction,quality:()=>feelSettings.quality,paceMs:3});
  const shipEffects=new WeakMap();
  const beamStart=V(),beamEnd=V(),beamAxis=V();
  const pulseHulls=new WeakMap();
  let latestPulseHulls=new Map();
  const hullForPulse=id=>ships.get(id)??traffic.get(id)??targets.get(id);
  let previewHull='meridian',preview=makeShip('preview',previewHull);
  const motion = createFlightMotion();
  let current = {pilots:[],shots:[],sites:[],targets:[]}, localId = null, resolution = 0, elapsed = 0;
  const aim = V(-45,0,-165), cameraGoal = V(), targetGoal = V(), forward = V(0,0,1), up = V(0,1,0);
  const defeats=new Map();
  const criticalHulls=new Map();
  const blastWarning=document.getElementById('blastWarning');
  function showBlastWarning(pilot){
    let threat,deadline=Infinity,clearance=0;
    if(pilot&&!pilot.docked&&!pilot.jump&&!pilot.trainingRecoverySeconds){
      for(const hit of criticalHulls.values()){
        if(!hit.blastThreats?.includes(pilot.id))continue;
        const gap=hit.blastRadius-hullDistance(pilot,hit,shipBoxes(pilot));
        if(gap>0 && (hit.detonateTick<deadline || (hit.detonateTick===deadline && gap>clearance))){
          threat=hit;deadline=hit.detonateTick;clearance=gap;
        }
      }
    }
    blastWarning.hidden=!threat;
    if(threat){
      const title='Reactor breach';
      const seconds=Math.max(0,Math.ceil((deadline-current.tick)/30));
      const text=seconds+' s · fly '+Math.ceil(clearance/10)*10+' m clear';
      if(blastWarning.firstElementChild.textContent!==title)blastWarning.firstElementChild.textContent=title;
      if(blastWarning.lastElementChild.textContent!==text)blastWarning.lastElementChild.textContent=text;
    }
  }
  const defeatNotice=document.querySelector('#shipDefeatStatus');
  let shownDefeat;
  function presentDefeat(phase) {
    if(phase===shownDefeat)return;
    shownDefeat=phase;
    if(phase) document.body.dataset.pilotDefeat=phase;
    else delete document.body.dataset.pilotDefeat;
    if(defeatNotice) {
      defeatNotice.hidden=!phase;
      defeatNotice.textContent=({alarm:'Reactor overload detected',critical:'Reactor breached · Recovery beacon active',
        external:'Emergency evacuation',aftermath:'Ship lost · Recovery beacon active'})[phase] ?? '';
    }
  }
  // Static fleet and fighter classes are built once. Copies share the template's geometry and materials.
  // Copies never own materials (the template does), so a ship leaving the scene cannot dispose a finish another ship still uses.
  // Ship distance LOD (ship-lod.js): NPC ships switch near / middle / far by screen coverage. Far ships are not drawn (layer mask
  // off) but stay enabled, so radar, targeting and picking are unchanged. Always full detail and never hidden: the selected target
  // and wrecks; mission entities are never hidden. Pilots (the player and other players) are not tracked and stay full detail.
  const onAttach=root=>{
    registerTransitHull(root);weaponGlow.occlude(root);sunShadows.attach(root);
    if(root.metadata?.farHidden)setFarHidden(root,true);
  };
  const shipLod=createShipLod(scene,camera,{setHidden:setFarHidden,onAttach});
  function setFarHidden(root,hide){
    root.metadata.farHidden=hide;
    for(const mesh of root.getChildMeshes(false))mesh.layerMask=hide?0:0x0FFFFFFF;
  }
  const fitCache=new Map();
  const fitOf=id=>{let fit=fitCache.get(id);if(fit===undefined){fit=displayLoadout(id);fitCache.set(id,fit);}return fit;};
  const attitudeMatrix=new B.Matrix(),shotIds=new Set();
  const {templates:hullTemplates,build,prepare:prepareHull,missing:missingHull}=createNpcHulls(scene,{traffic,box,steel,pale,dark,orange,red,
    makeShip,ownHullFinishes,shipLod,shipEffects,mountShipEffects,onAttach,weaponGlow,queue:builds});
  const prepareMoons=system=>{const jobs=greyMoons(system,skyTerrains(system)).map(greyAlbedos(scene).prepare).filter(Boolean);return !!jobs.length&&Promise.all(jobs);};
  const arrivalPreload=createArrivalPreload({images:sceneTerrains(scene),prepareHull:id=>prepareHull(id,{rank:AHEAD}),skyTerrains,
    first:[prepareMoons,system=>stationPorts.prepare(portSites(system).find(portHasDesign))],last:[system=>groundSites.prepare(portSites(system).find(site=>site.surface))],
    forget:()=>stationPorts.prepare(null),onError:error=>diag?.error(error,'arrival preload')});
  let npcGate;
  const attachments=createNpcAttachments(scene,{build,missing:missingHull,prepare:prepareHull,queue:builds,update(roots,root,t){
    syncFreightLoad(root,t);
    if(shipLod.isNear(root))hullScorches.sync(root,t.hullScars,t,elapsed);
    const open=current.gateActivity?.phase==='open';
    if(roots===traffic)clipTransitHull(root,open?(t.id==='evacuation-transport'?'departing':t.phase):null,npcGate);
    else if(t.escortRaider)clipTransitHull(root,t.withdrawal==='transit' && !t.disabled && open?'departing':null,npcGate);
  }});
  /** The system the pilot is in cannot be shown yet: its station, its planet's images or the hull of a ship close by is still to come. */
  function arrivalPending() {return stationPorts.pending()||planetBodyView.pending()||attachments.nearPending(camera.position);}
  function syncEntities() {
    impactEffects.sync(impactsInLaneFrame(current,localId),elapsed);
    for(const event of hitFeedback.sync(current,localId)){
      if(event.kind==='incoming' && feelSettings.cameraMotion)cameraFeel={trauma:Math.min(.7,(cameraFeel.trauma??0)+event.trauma),fov:cameraFeel.fov??0,seconds:Math.max(cameraFeel.seconds??.2,.28)};
    }
    const transitGate=current.sites?.find(site=>site.kind==='gate');
    const live = new Set();
    for (const p of current.pilots || []) {
      live.add(p.id); let root = ships.get(p.id);
      if (root && (root.metadata?.hullId !== p.hullId || root.metadata?.loadoutId !== p.loadoutId)) {root.dispose(false,false); ships.delete(p.id); root=null;}
      if (!root) {
        root=makeShip(p.id,p.hullId);
        ownHullFinishes(root);
        ships.set(p.id,root);
        root.position.set(p.x,p.y,p.z);
        shipEffects.set(root,mountShipEffects(root,p.hullId,p.loadoutId));
        weaponGlow.occlude(root);
        registerTransitHull(root);
      }

      clipTransitHull(root,p.jump?.phase,transitGate);
      root.metadata = p;
      hullScorches.sync(root,p.hullScars,p,elapsed);
    }
    for (const [id,root] of ships) if (!live.has(id)) { root.dispose(false, false); ships.delete(id); }
    const visibleTraffic=[...(current.traffic || [])],visibleTargets=[...(current.targets || [])];
    const detonated=new Set((current.impacts??[]).filter(hit=>Number.isFinite(hit.detonateTick)&&hit.detonated&&!hit.playerDefeat).map(hit=>hit.targetId));
    // Dead NPCs have already left target selection and the simulation. Keep
    // their models at the reactor until detonation, including on a late join.
    for(const hit of criticalHulls.values()){
      if(hit.playerDefeat || visibleTraffic.some(t=>t.id===hit.targetId))continue;
      const existing=visibleTargets.find(t=>t.id===hit.targetId);
      if(existing)continue;
      const wreck={...hit,id:hit.targetId,name:hit.targetName};
      if(targets.has(wreck.id)||wreck.hullId==='drone')visibleTargets.push(wreck);
      else visibleTraffic.push(wreck);
    }
    npcGate=transitGate;
    const focus=[...(beatShot?.focus?.entityIds??[])];
    for(const strike of current.scriptedStrikes??[])focus.push(strike.cloud,strike.victim);
    const priorities={critical:criticalHulls,detonated,pilot:current.pilots?.find(p=>p.id===localId),
      selected:readRadarContacts?.()?.selected?.entity?.id,focus};
    attachments.sync(traffic,visibleTraffic,priorities);
    attachments.sync(targets,visibleTargets,priorities);
    const system=current.systemId || 'epsilon', epsilon=system === 'epsilon';
    const palettes={epsilon:['#a1bcc5','#183d5b','#153553'],new_harbor:['#bb9b79','#654d3c','#402f28'],meridian_spur:['#7b98a4','#304554','#203345']};
    const unseen={now:portCoversScene||!planetSystem}; // no frame of the flight is on screen, so nothing is worth slicing
    if(planetSystem!==system) {
      const profile=current.systemProfile;
      const palette=palettes[system] || [profile?.backdrop || '#a3bcc5',profile?.backdrop || '#354c5d','#253344'];
      planetMat.diffuseColor=B.Color3.Lerp(color(palette[0]),B.Color3.White(),.68);
      atm.setColor3('tint',B.Color3.Lerp(color(palette[1]),color('#a7dbff'),.65));
      const terrain=systemTerrain(system,profile?.culture);
      const offset=epsilon?0:Array.from(system).reduce((sum,c)=>sum*31+c.charCodeAt(0)>>>0,0)%100/100;
      updatePlanetSurface(terrain,offset);
      planetBodyView.setCityLights(cityLightsOf(system,profile?.culture));
      planet.rotation.set(...primaryBody(system).turn??[0,0,0]); // which face of the painted globe the system's sites stand on
      planetTerrain=terrain;
      stars.setSystem(system,profile?.culture);
      systemSky.setSystem(system);
      planetSystem=system;
    }
    missionSky.set(missionSkyName(current.missionSystem,system),system);
    updateFieldBeacons(current.sites ?? []);
    const stationSite=(current.sites||[]).find(s => s.id === 'station' || /station|babylon/i.test(s.name));
    if (stationSite && epsilon) {
      const {x,y,z}=stationOrigin(stationSite,true);
      stationRoot.position.set(x,y,z);
    }
    const portSite=(current.sites||[]).find(s => s.id === 'harbor' || s.id === 'spur' || s.kind === 'port');
    const inHyperspace=!!hyperViewNow(); // no port or station scenery in hyperspace, a fight or a site (owner 2026-12-04)
    stationPorts.sync(epsilon?null:portSite,!inHyperspace,unseen);
    const gateSites=(current.sites || []).filter(site=>site.kind==='gate'),activeGates=new Set(gateSites.map(site=>site.id));
    for (const [id,gate] of gates) if (!activeGates.has(id)) {gate.release(); gates.delete(id);} // first, so that the next gate can be the same one
    for (const site of gateSites) {
      let gate=gates.get(site.id);
      if (!gate) {gate=makeGate(site.id); gates.set(site.id,gate);}
      gate.root.position.set(site.x,site.y,site.z);gate.root.rotation.y=gateYawOf(site);
    }
    gateRoute.sync(beatShot?.cinematic?null:current.sites?.find(site=>site.kind==='gate'),gateRouteText);
    vortexFx.sync(current,traffic,elapsed,reducedTransit());bodyStrikes.sync(current,elapsed,reducedTransit());chargeBeams.sync(current,elapsed);stationBreakups.sync(current,elapsed);cripples.sync(current,elapsed);shrouds.sync(current,elapsed);missionScenery.sync(current,elapsed);
    gateRoute.prune(new Set((current.pilots||[]).map(pilot=>pilot.id)));
    const surfaceSite=current.sites?.find(s=>s.surface);
    groundSites.place(surfaceSite||null,current.groundLook,unseen);
    preview.setEnabled(!current.pilots?.length);
  }
  function resize() {
    const h=canvas.clientHeight || window.innerHeight || 720;
    viewWidth=canvas.clientWidth;
    viewHeight=canvas.clientHeight;
    engine.setHardwareScalingLevel(resolution ? Math.max(1 / (window.devicePixelRatio || 1), h / resolution) : 1 / (window.devicePixelRatio || 1));
    engine.resize();
  }
  const cameraMatrix = new B.Matrix();
  const chaseAttitude=B.Quaternion.Identity(), bankRotation=B.Quaternion.Identity();
  const forwardAxis=V(0,0,1),worldUp=V(0,1,0);
  let chaseSubject,visualBank=0;
  camera.rotationQuaternion = B.Quaternion.Identity();
  camera.updateUpVectorFromRotation = true;
  window.addEventListener('resize',resize); resize();
  let portCoversScene=false;
  // Render benchmark (diagnostic only, read by tools/validation/render-bench-edge.mjs): per-frame samples while recording.
  let benchSamples=null,benchInstr=null,loopStart=0;
  scene.onAfterRenderObservable.add(()=>{
    if(!benchSamples)return;
    const loopMs=performance.now()-loopStart;
    benchSamples.push({t:performance.now(),loop:loopMs,render:benchInstr.renderTimeCounter.current,eval:benchInstr.activeMeshesEvaluationTimeCounter.current,
      draws:benchInstr.drawCallsCounter.current,active:scene.getActiveMeshes().length,indices:scene.getActiveIndices(),meshes:scene.meshes.length});
  });
  const shaderStats=await warmFleetShaders(scene,weaponGlow.layer,diag);
  engine.runRenderLoop(() => {
    diag?.frame();
    if(portCoversScene)return;
    loopStart=performance.now();
    const radar=readRadarContacts?.(); // the HUD's contacts, read once for the whole frame
    const dt=Math.min(engine.getDeltaTime()/1000, .1); elapsed+=dt;
    const now=performance.now();
    blindSpecNow=null;
    if(blindHold){
      blindHold.age+=dt;
      if(blindHold.age>=BLIND_EXIT_S){
        blindHold.restore?.();blindHold=null;
        hyperScene?.setBlindExit(null);
        const done=blindDone;blindDone=null;done?.();
      }
    }
    groundSites.frame(elapsed);
    station.metadata?.animate(elapsed);
    outerAsteroids.frame((now-snapshotTime)/1000);
    miningScenery.frame((now-snapshotTime)/1000,elapsed);
    const poses=motion.frame(now);
    lanePose=poses.local;
    {
      const gateExtra=gateLook(poses.gateActivity);
      scene.metadata??={};
      scene.metadata.gatePalette=gateExtra.kind;
      for (const gate of gates.values())gate.animate(poses.gateActivity,gateExtra);
    }
    gateRoute.frame();
    stationPorts.animate(elapsed);
    station.rotation.z += dt * .045;
    for(const beacon of fieldBeacons.values()) {
      if(!beacon.metadata?.lamp)continue;
      beacon.rotation.y+=dt*.18;
      beacon.metadata.lamp.visibility=.2+.8*Math.max(0,Math.cos(elapsed*3))**8;
    }
    const frameGate=current.sites?.find(site=>site.kind==='gate');
    // On a hyperspace lane the local hull is drawn at lane z 0, and a friend flying the same lane is drawn in that lane-relative frame (lane-origin.mjs).
    const pilotLaneZ=laneOriginOf(poses.local);
    propulsionWash.begin(camera.position,feelSettings.quality);
    driveRefraction.begin(feelSettings.quality,camera.position);
    for (const [id,root] of ships) {
      // An ambush is a normal flight snapshot of a combat world: the stored hyperspace transit record must not hold the ship in transit.
      const transit=inCombat()?undefined:root.metadata.jump;
      const p=root.metadata.trainingRecoverySeconds ? root.metadata :
        (transit || id!==localId ? poses.remote('pilots',id) : poses.local) || root.metadata;
      root.position.set(p.x,p.y,p.laneFlight?0:p.z-(id===localId?0:pilotLaneZ));
      root.rotationQuaternion ??= B.Quaternion.Identity();
      B.Quaternion.RotationYawPitchRollToRef(p.yaw,-p.pitch,-(p.roll || 0),root.rotationQuaternion);
      keepStretchShader(root.scaling);
      if(blindHold && id===localId){
        // The ship holds its heading and is drawn into the vortex ahead of it; the hull is gone once it is inside the throat.
        const hold=blindHold,start=hold.start??={x:root.position.x,y:root.position.y,z:root.position.z,yaw:p.yaw,pitch:p.pitch,quat:root.rotationQuaternion.clone()};
        const t=Math.min(1,hold.age/BLIND_EXIT_S),pull=Math.min(1,t/.85)**2*BLIND_EXIT_DISTANCE_M;
        const fx=Math.sin(start.yaw)*Math.cos(start.pitch),fy=Math.sin(start.pitch),fz=Math.cos(start.yaw)*Math.cos(start.pitch);
        root.position.set(start.x+fx*pull,start.y+fy*pull,start.z+fz*pull);
        root.rotationQuaternion.copyFrom(start.quat);
        const shrink=Math.max(.04,1-Math.max(0,(hold.age-1.2)/1.0));
        hold.baseScale??=root.scaling.clone();hold.restore=()=>{root.scaling.copyFrom(hold.baseScale);root.setEnabled(true);};
        root.scaling.copyFrom(hold.baseScale).scaleInPlace(shrink);
        root.setEnabled(t<.93);
        blindSpecNow={x:start.x+fx*BLIND_EXIT_DISTANCE_M,y:start.y+fy*BLIND_EXIT_DISTANCE_M,z:start.z+fz*BLIND_EXIT_DISTANCE_M,yaw:start.yaw,pitch:start.pitch,t,s:hold.age,total:BLIND_EXIT_S};
      }
      // Entry: stretch along the hull axis and flash at the vortex mouth. Exit: relax from the stretch.
      // Reduced motion keeps the hull's shape and shortens the flash.
      const look=transitVisual(transit,reducedTransit());
      if(look.phase || transitBase.has(root)) {
        let base=transitBase.get(root);
        if(!base){base=root.scaling.clone();transitBase.set(root,base);}
        root.scaling.set(base.x*look.squeeze,base.y*look.squeeze,base.z*look.stretch);
        if(!look.phase)transitBase.delete(root);
        gateRoute.flash(id,p.x,p.y,frameGate,frameGate?look.flash:0,look.phase==='exit'?'exit':'entry',p.z);
      }
      const inactive=root.metadata.docked || root.metadata.trainingRecoverySeconds || transit;
      const crossing=transit?.phase==='hyperspace' || transit?.phase==='aligning' || transit?.phase==='crossing' || transit?.phase==='arriving' || transit?.phase==='passing';
      const powered=(!inactive || crossing) && !root.metadata.disabled && !p.disabled && p.hull!==0;
      const thrust=crossing ? .75 : p.drivePlume ?? p.longitudinalThrust ?? 0;
      const fit=fitOf(root.metadata.loadoutId);
      let magazines=ammoByHull.get(root);
      if(!magazines){magazines=new Map();ammoByHull.set(root,magazines);}
      for(const weapon of fit.weaponGroups.secondary){
        if(!weapon.chargeSeconds)continue;
        const rounds=mountMagazine(root.metadata,fit,weapon);
        // The muzzle plume now fires from the shot itself (weapon discharge), for every weapon.
        magazines.set(weapon.mountId,rounds);
      }
      const fx=shipEffects.get(root);
      fx(powered ? thrust : 0,dt,inactive ? undefined : p.maneuver,inactive ? 0 : root.metadata.chargeProgress,
        inactive ? undefined : root.metadata.weaponControls,!inactive && root.metadata.overdrive===true,FULL,powered);
      if(id!==localId && powered && !inactive && !p.shrouded)fx.distant(thrust,p.maneuver ?? [0,0,0,0,0],viewPixel(scene,root.position),
        driveSeen(B.Vector3.Distance(root.position,camera.position)));
    }
    const capSelected=radar?.selected?.entity?.id;
    if(attachments.frame(camera.position,capSelected,beatShot?.focus?.entityIds)){
      vortexFx.sync(current,traffic,elapsed,reducedTransit());
    }
    builds.frame({ahead:arrivalPreload.frame(current,localId,performance.now(),engine.getDeltaTime())});
    const closest=nearestCut(npcGroups,camera.position,nearest);
    const crowded=traffic.size+targets.size>12;
    const halfHeight=Math.tan(camera.fov/2),halfWidth=halfHeight*viewWidth/Math.max(1,viewHeight);
    const focalPixels=viewHeight/(2*halfHeight);
    // On a hyperspace lane the local hull is drawn at lane z 0, so the lane world's ships (loot wrecks, guards) are drawn in the same
    // lane-relative frame as shots (lane-origin.mjs); outside a lane the offset is 0.
    const shipLaneZ=laneOriginOf(poses.local);
    for (const [kind,meshes] of npcGroups) {
      for (const [id,mesh] of meshes) {
        const loss=criticalHulls.get(id);
        const pose=loss ?? poses.remote(kind,id);
        const q=mesh.position,c=camera.position;
        const distanceSq=(q.x-c.x)**2+(q.y-c.y)**2+(q.z-c.z)**2;
        if(pose){
          mesh.position.set(pose.x,pose.y,pose.z-shipLaneZ);
          mesh.rotation.set(-(pose.pitch || 0),pose.yaw || 0,-(pose.roll || 0));
        }
        const exempt=!!loss || id===capSelected || !!beatShot?.focus?.entityIds?.includes(id);
        const priority=exempt || distanceSq<=closest;
        const detailed=priority || distanceSq<=FX_RANGE*FX_RANGE;
        const fx=shipEffects.get(mesh);
        let propulsion;
        if(detailed)fxFar.delete(mesh);else fxFar.add(mesh); // same distance gate for hull scorch animation and shield shells
        if(fx){
          fx.dark=!!pose?.unlit;
          const powered=!loss && !!pose && !pose.disabled && !pose.docked && pose.hull!==0;
          let detail=detailed && (exempt || shipLod.isNear(mesh))?FULL:OFF;
          if(detail===FULL && crowded && !priority && distanceSq>400**2){
            B.Vector3.TransformCoordinatesToRef(q,camera.getViewMatrix(),cameraPoint);
            detail=propulsionDetail(cameraPoint,halfWidth,halfHeight,focalPixels/Math.sqrt(distanceSq),fx.bankSize,fx.detail);
          }
          if(detail===OFF || !powered){
            if(fx.detail!==OFF || detail!==OFF)fx(0,dt,undefined,0,undefined,false,detail,powered);
          }else{
            const [thrust,maneuver]=propulsion=poses.npcPropulsion(kind,id,pose);
            fx(thrust,dt,maneuver,0,undefined,false,detail);
          }
        }
        if (!pose) continue;
        const lod=shipLod.update(mesh,{exempt,keepDrawn:!!mesh.metadata?.keepDrawn});
        // A ship too far off for its full plume still shows its drive as a point of light, even past the range its hull is drawn at.
        if(fx && !loss && !pose.disabled && !pose.docked && !pose.shrouded && pose.hull!==0 && distanceSq<DRIVE_SEEN[1]**2){
          B.Vector3.TransformCoordinatesToRef(mesh.position,camera.getViewMatrix(),cameraPoint);
          if(propulsionDetail(cameraPoint,halfWidth,halfHeight,0,0,OFF)!==OFF){
            const [thrust,maneuver]=propulsion??poses.npcPropulsion(kind,id,pose);
            fx.distant(thrust,maneuver,viewPixel(scene,mesh.position),driveSeen(Math.sqrt(distanceSq)));
          }
        }
      }
    }
    propulsionWash.end();
    const local=ships.get(localId) || preview;
    const snapshotOffset=Math.max(0,(now-snapshotTime)/1000);
    const localDefeat=defeats.get(localId);
    const defeatAge=localDefeat ? pilotDefeatAge(localDefeat,current.tick,snapshotOffset) : 0;
    const phase=local.metadata?.trainingRecoverySeconds
      ? (localDefeat ? pilotDefeatPhase(defeatAge) : 'aftermath') : undefined;
    presentDefeat(phase);
    const fight=inCombat();
    const inHyper=hyperSceneWanted({view:hyperViewNow(),isPreview:local===preview,defeatPhase:phase,fight});
    // The whole defeat sequence, from the reactor alarm on, is watched from outside the ship.
    const frameMode=phase ? 'wide' : 'chase';
    const battle=readBattleCue?.(dt);
    let breach;
    for(const list of [current.targets,current.traffic,current.pilots]){
      breach=list?.find(target=>target.boardingState==='boarding');
      if(breach)break;
    }
    const launchShip=ships.get(breach?.boardingPilotId), prize=targets.get(breach?.id) ?? traffic.get(breach?.id) ?? ships.get(breach?.id);
    boardingPod.setEnabled(!!(launchShip && prize));
    if(launchShip && prize) {
      const remaining=Math.max(0,breach.boardingRemainingMs-(now-snapshotTime));
      const phase=1-Math.min(1,remaining/BOARDING_CHANNEL_MS);
      // Clear the launch hull, cross the gap, then hold alongside the prize while the team boards.
      const transit=Math.min(1,phase/.7);
      B.Vector3.LerpToRef(launchShip.position,prize.position,.14+.70*transit,boardingPod.position);
      boardingPod.position.y+=2+3*Math.sin(Math.PI*transit);
      boardingPod.lookAt(prize.position);
    }
    for (const [id,ship] of ships) {
      const loss=defeats.get(id);
      const awaitingBlast=loss && pilotDefeatAge(loss,current.tick,snapshotOffset)<pilotDefeatTiming.blast;
      ship.setEnabled(!ship.metadata?.docked && (!ship.metadata?.trainingRecoverySeconds || awaitingBlast));
    }
    const q=local.rotationQuaternion || B.Quaternion.Identity();
    let cameraAttitude=q;
    if(frameMode==='chase' && local!==preview && (!local.metadata?.jump || fight) && !local.metadata?.docked && !local.metadata?.trainingRecoverySeconds){
      if(chaseSubject!==local){chaseAttitude.copyFrom(q);visualBank=0;}
      chaseSubject=local;
      B.Quaternion.SlerpToRef(chaseAttitude,q,1-Math.exp(-12*dt),chaseAttitude);
      cameraAttitude=chaseAttitude;
      const maneuver=poses.local?.maneuver;
      const bankTarget=-.10*Math.max(-1,Math.min(1,(maneuver?.[0] ?? 0)+.65*(maneuver?.[3] ?? 0)));
      visualBank+=(bankTarget-visualBank)*(1-Math.exp(-7*dt));
      B.Quaternion.RotationAxisToRef(forwardAxis,visualBank,bankRotation);
      q.multiplyInPlace(bankRotation);
    }else chaseSubject=undefined;
    const matrix=attitudeMatrix; cameraAttitude.toRotationMatrix(matrix);
    B.Vector3.TransformNormalToRef(forwardAxis,matrix,forward); B.Vector3.TransformNormalToRef(worldUp,matrix,up);
    let targetViewTransition=false;
    if (local === preview) {
      // Compose the chosen hull in the lower right and the system's port behind it (home-framing.mjs).
      const aspect=engine.getAspectRatio(camera);
      const halfFov=Math.tan(camera.fov/2);
      const pose=previewPose({hullId:previewHull,systemId:current.systemId,sites:current.sites,view:current.menuView&&{...current.menuView,age:current.menuView.age+Math.min(.25,snapshotOffset)},aspect,halfFov,drift:reducedTransit()?0:Math.sin(elapsed*.05)}); // slow sideways drift
      targetGoal.copyFromFloats(pose.target.x,pose.target.y,pose.target.z);cameraGoal.copyFromFloats(pose.camera.x,pose.camera.y,pose.camera.z);
      preview.position.copyFromFloats(pose.ship.x,pose.ship.y,pose.ship.z);
      up.set(0,1,0);
      local.setEnabled(true);
      preview.rotation.set(-.06,pose.yaw+Math.sin(elapsed*.12)*.14,-.10);
    } else if (frameMode === 'wide') {
      const size=localDefeat?.radius ?? 15;
      const span=pilotDefeatTiming.blast-pilotDefeatTiming.external;
      const progress=localDefeat ? Math.max(0,Math.min(1,(defeatAge-pilotDefeatTiming.external)/span)) : 1;
      const ease=progress*progress*(3-2*progress);
      const close=Math.max(29,size*2.6);
      const distance=close+(Math.max(95,size*8.4)-close)*ease;
      const drift=Math.max(0,defeatAge-pilotDefeatTiming.blast);
      cameraGoal.copyFrom(local.position).subtractInPlace(forward.scale(distance*.8))
        .addInPlace(B.Vector3.Cross(up,forward).scale(distance*.58)).addInPlace(up.scale(distance*.35));
      targetGoal.copyFrom(local.position);
      if(localDefeat && !Number.isFinite(localDefeat.detonateTick))targetGoal.addInPlace(V(localDefeat.vx,localDefeat.vy,localDefeat.vz).scale(drift*.7));
    } else {
      const chase=chaseOffsets(local.metadata); // per hull, from its collision bounds (chase-camera.mjs)
      cameraGoal.copyFrom(local.position);forward.scaleAndAddToRef(-chase.back,cameraGoal);up.scaleAndAddToRef(chase.up,cameraGoal);
      targetGoal.copyFrom(local.position);forward.scaleAndAddToRef(chase.aimForward,targetGoal);up.scaleAndAddToRef(chase.aimUp,targetGoal);
      if(local===preview || (local.metadata?.jump && !fight) || local.metadata?.docked || local.metadata?.trainingRecoverySeconds)targetView.reset();
      const selected=radar?.selected;
      const root=selected && contactRoots[selected.group]?.get(selected.entity.id);
      const view=targetView.frame({position:local.position,forward,up,selected,target:root?.isEnabled()?root.getAbsolutePosition():null,offsets:chase,dt});
      targetViewTransition=!!view;
      if(view||local.metadata?.docked||local.metadata?.trainingRecoverySeconds||local.metadata?.jump&&!fight)coverCamera.reset();
      else coverCamera.apply(cameraGoal,targetGoal,{ship:local.position,forward,up,offsets:chase,cover:coverSpec,shelter:shelterFrame(),fov:baseFov,dt});
      if(view){cameraGoal.copyFromFloats(view.eye.x,view.eye.y,view.eye.z);targetGoal.copyFromFloats(view.aim.x,view.aim.y,view.aim.z);up.copyFromFloats(view.up.x,view.up.y,view.up.z);}
    }
    if(frameMode!=='chase')targetView.reset();
    // Emerging from a gate: for the first half of the vortex time the camera stands off to the side beyond the vortex mouth and watches the
    // ship fly out of it (the chase camera would sit inside the funnel's far side), then eases back to the chase view.
    {
      const jump=local.metadata?.jump;
      const gateSite=current.sites?.find(site=>site.kind==='gate');
      if(frameMode==='chase' && local!==preview && jump?.phase==='arriving' && gateSite && !fight && !reducedTransit()){
        const t=Math.max(0,Math.min(1,1-jump.remaining/vortexSeconds));
        const hold=1-ease01((t-.5)/.5);
        // Placed in the gate's own frame: to its right, a little up, short of the mouth; the aim runs from the axis out to the ship.
        const stand=gatePoint(gateSite,130,32,gateClipZ-215),ship=gateLocal(gateSite,local.position),aimAt=gatePoint(gateSite,ship.x*.5,ship.y*.5,gateClipZ+(ship.z-gateClipZ)*ease01(t*1.2));
        arrivalCamera.set(stand.x,stand.y,stand.z);
        arrivalAim.set(aimAt.x,aimAt.y,aimAt.z);
        B.Vector3.LerpToRef(cameraGoal,arrivalCamera,hold,cameraGoal);
        B.Vector3.LerpToRef(targetGoal,arrivalAim,hold,targetGoal);
      }
    }
    if(frameMode==='chase' && local!==preview && !local.metadata?.docked && !local.metadata?.trainingRecoverySeconds && !targetView.active() && beatShot?.camera!=='frame')beatCamera.apply(cameraGoal,targetGoal,up);
    const lookingAtBattle=battle?.weight>0 && !beatShot && !targetViewTransition && frameMode==='chase' &&
      local!==preview && !local.metadata?.jump && !local.metadata?.docked && !inHyper;
    let flightFov=baseFov;
    if(lookingAtBattle){
      flightFov=battleLook.apply(cameraGoal,targetGoal,up,local.position,hullBound(shipBoxes(local.metadata)),
        battle.focus,battle.weight,baseFov,engine.getAspectRatio(camera),dt);
    }else battleLook.reset();
    if(frameMode==='chase' && local!==preview && !local.metadata?.jump && !local.metadata?.docked && !local.metadata?.trainingRecoverySeconds && beatShot?.camera && beatShot.weight>0){
      const chase=chaseOffsets(local.metadata);
      // A held quiet view: from behind the pilot's own ship to the place, however the ship is turned (watch-shot.mjs).
      const watch=beatShot.camera==='watch'?watchShot({ship:local.position,forward,up,focus:beatShot.focus,chase,weight:beatShot.weight}):null;
      if(watch){cameraGoal.set(watch.eye.x,watch.eye.y,watch.eye.z);targetGoal.set(watch.aim.x,watch.aim.y,watch.aim.z);
        B.Vector3.LerpToRef(up,worldUp,Math.min(1,beatShot.weight),up);if(up.lengthSquared()<1e-6)up.copyFrom(worldUp);else up.normalize();}
      // A framed shot is a cut, while the bars are half way in or out: the camera may stand kilometres away.
      const framed=beatShot.camera==='frame',place=framed && beatShot.frame?.place;
      const shot=watch?null:framed?beatShot.weight<.5?null:frameShot.frame({id:beatShot.id,ships:[...beatShot.focus.entityIds,...beatShot.frame?.company??[]].map(framedShip).filter(Boolean),
        place:place && {...place,r:beatShot.frame.radius},focus:beatShot.focus,from:beatShot.frame?.from,talk:beatShot.talk,joined:beatShot.joined,pilot:beatShot.frame?.withPilot?undefined:local.position,bodies:[planetBody,...systemSky.extraBodies()],stations:current.sites?.filter(site=>site.kind==='port'),
        fov:baseFov,aspect:engine.getAspectRatio(camera),dt}):impactShot(current.scriptedStrikes,beatShot.focus.entityIds,beatCamera.focusPoint(),
        {planet:planetBody,fov:baseFov,aspect:engine.getAspectRatio(camera)});
      if(shot){
        arrivalCamera.set(shot.eye.x,shot.eye.y,shot.eye.z);arrivalAim.set(shot.aim.x,shot.aim.y,shot.aim.z);
        const weight=framed?1:Math.min(1,beatShot.weight);if(shot.fov)flightFov=shot.fov;
        if(framed && !beatShot.frame?.withPilot && !shot.withPilot)local.setEnabled(false);// shown again with the next frame's ships
        B.Vector3.LerpToRef(cameraGoal,arrivalCamera,weight,cameraGoal);B.Vector3.LerpToRef(targetGoal,arrivalAim,weight,targetGoal);
        B.Vector3.LerpToRef(up,worldUp,weight,up);
        if(up.lengthSquared()<1e-6)up.copyFrom(worldUp);else up.normalize();
      }
    }
    camera.position.copyFrom(cameraGoal); aim.copyFrom(targetGoal);
    B.Matrix.LookAtLHToRef(cameraGoal,aim,up,cameraMatrix);
    cameraMatrix.invert();
    B.Quaternion.FromRotationMatrixToRef(cameraMatrix,camera.rotationQuaternion);
    {
      // Own-shot shake and FOV kick: bounded, decays on its own, off when the pilot disables it.
      const stepped=stepCameraFeel(cameraFeel,dt,elapsed);cameraFeel=stepped.state;
      const {yaw,pitch,roll,fov}=stepped.offsets;
      if(yaw||pitch||roll){
        camera.rotationQuaternion.multiplyInPlace(B.Quaternion.RotationYawPitchRoll(yaw,pitch,roll));
      }
      camera.fov=flightFov+fov+transitVisual(local.metadata?.jump,reducedTransit()).fov;
    }
    // Ship-model recoil: the displayed hull kicks back along its bore and returns on a spring. Off with reduced motion.
    if(recoil.offset || recoil.speed){
      recoil=stepRecoil(recoil,dt);
      if(recoil.offset && local!==preview && feelSettings.cameraMotion){
        const fwd=local.getDirection(B.Vector3.Forward());
        local.position.addInPlaceFromFloats(-fwd.x*recoil.offset,-fwd.y*recoil.offset,-fwd.z*recoil.offset);
      }
    }
    // Run both projectile visibility and motion on the same buffered timeline.
    // On a hyperspace lane the hull is drawn at lane z 0, so shots, beams and muzzle effects are drawn in the same lane-relative frame (lane-origin.mjs).
    const laneZ=laneOriginOf(poses.local);
    for (const rawShot of poses.shots) {
      const shot=laneZ?toLaneFrame(rawShot,laneZ):rawShot;
      const s=toLaneFrame(poses.remote('shots',rawShot.id) || rawShot,laneZ);
      let mesh=shots.get(shot.id);
      if (!mesh) {
        // Reuse a spent shot mesh of the same look (hidden, still registered with the glow layer); build one only when the pool is empty.
        const poolKey=makeShot.key(shot),spare=shotPool.get(poolKey)?.pop();
        if(spare){mesh=spare;mesh.setEnabled(true);}
        else{mesh=makeShot(shot);weaponGlow.add(mesh);}
        shotPoolKeys.set(mesh,poolKey);
        shots.set(shot.id,mesh);
        if(fxPrimed){
          const weapon=shotLook(weapons[shot.weaponId],shot);
          const fxOwner=ships.get(shot.ownerId) ?? traffic.get(shot.ownerId) ?? targets.get(shot.ownerId);
          if(weapon && !weapon.pointDefense){
            const atMuzzle=fxOwner && shot.muzzle && fxOwner.metadata?.hullId===shot.sourceHullId && !fxOwner.metadata?.docked;
            if(atMuzzle){
              beamAxis.set(...shot.muzzle);
              B.Vector3.TransformCoordinatesToRef(beamAxis,fxOwner.computeWorldMatrix(true),fxPoint);
            }else fxPoint.set(s.x,s.y,s.z);
            const cp=Math.cos(shot.pitch??0);
            const direction={x:Math.sin(shot.yaw??0)*cp,y:Math.sin(shot.pitch??0),z:Math.cos(shot.yaw??0)*cp};
            const own=shot.ownerId===localId;
            const distance=own?0:B.Vector3.Distance(camera.position,fxPoint);
            discharge.fire(weapon,fxPoint,direction,{own,raider:fxOwner?.metadata?.raider,distance,muzzleKnown:!!atMuzzle || shot.primitive==='beam'});
            if(own){cameraFeel=addCameraImpulse(cameraFeel,shotSignature(weapon),feelSettings.cameraMotion);recoil=addRecoil(recoil,shotSignature(weapon),feelSettings.cameraMotion);}
            if(fxOwner){const cls=weaponClass(weapon);if(cls==='railgun' || cls==='coil')shipEffects.get(fxOwner)?.fireHeat?.();}
          }
        }
        if(shot.primitive!=='beam' && !weapons[shot.weaponId]?.pointDefense){
          const owner=ships.get(shot.ownerId) ?? traffic.get(shot.ownerId) ?? targets.get(shot.ownerId);
          if(owner && shot.muzzle && owner.metadata?.hullId===shot.sourceHullId && !owner.metadata?.docked){
            beamAxis.set(...shot.muzzle);
            B.Vector3.TransformCoordinatesToRef(beamAxis,owner.computeWorldMatrix(true),beamStart);
            mesh.metadata={...mesh.metadata,launch:projectileLaunchOffset(beamStart,weapons[shot.weaponId]?.speed,s,now)};
          }
        }
      }
      if (shot.primitive==='beam' || weapons[shot.weaponId]?.pointDefense) {
        const pilotOwner=ships.get(shot.ownerId),owner=pilotOwner ?? traffic.get(shot.ownerId) ?? targets.get(shot.ownerId);
        // Turrets keep their target bearing even as the pilot turns.
        const aimPose=pilotOwner && shot.muzzle && !weapons[shot.weaponId]?.pointDefense && !weapons[shot.weaponId]?.trackingTurret
          ? toLaneFrame((shot.ownerId===localId ? poses.local : poses.remote('pilots',shot.ownerId)) ?? pilotOwner.metadata,laneZ)
          : undefined;
        const boundHull=pulseHulls.get(rawShot)?.root;
        const contactHull=boundHull && boundHull===hullForPulse(shot.contact[0]) && boundHull.isEnabled() &&
          !boundHull.metadata?.docked && !boundHull.metadata?.trainingRecoverySeconds && !boundHull.metadata?.jump ? boundHull : undefined;
        drawBeam(mesh,shot,owner,beamStart,beamEnd,beamAxis,aimPose,contactHull);
        if(mesh.metadata?.strands)mesh.metadata.strands.rotation.z=elapsed*11;
        if(shot.sustained)pulseSustainedBeam(mesh,shot,elapsed,reducedTransit());
        else if(weaponClass(weapons[shot.weaponId])==='particleBeam')discharge.crackle(beamStart,beamEnd,weapons[shot.weaponId],dt,!!shot.impact);
        else mesh.scaling.x=mesh.scaling.y=1+.16*Math.sin(elapsed*105+shot.id);
      } else {
        mesh.rotation.set(-s.pitch,s.yaw,['blast','nuclear'].includes(weapons[shot.weaponId]?.damageType) && shot.kind==='energy' ? elapsed*8 : 0);
        mesh.position.set(s.x,s.y,s.z);
        const launch=mesh.metadata?.launch,weight=projectileLaunchWeight(launch,now);
        if(weight)mesh.position.addInPlaceFromFloats(launch.x*weight,launch.y*weight,launch.z*weight);
        if(mesh.metadata?.pulse)sizePulse(mesh,distantPixel(scene,mesh.position));
        if(shot.kind==='missile'){
          // A slight guidance weave: visual only, bounded to a quarter metre, so the exhaust wanders instead of drawing a ruler line.
          mesh.metadata ??={};
          const age=elapsed-(mesh.metadata.born ??=elapsed),cp=Math.cos(s.pitch),sp=Math.sin(s.pitch);
          const weave=missileWeave(age,shot.id);
          weaveF.set(Math.sin(s.yaw)*cp,sp,Math.cos(s.yaw)*cp);weaveR.set(Math.cos(s.yaw),0,-Math.sin(s.yaw));
          B.Vector3.CrossToRef(weaveR,weaveF,weaveU);
          mesh.position.addInPlace(weaveR.scaleInPlace(weave.side)).addInPlace(weaveU.scaleInPlace(weave.lift));
        }
        if(shot.kind==='missile' || shot.kind==='energy'){
          mesh.metadata ??={};
          const anchor=mesh.metadata.trail ??=mesh.position.clone();
          if(shot.kind==='missile')ordnancePlumes.trail(anchor,mesh.position);
          else ordnancePlumes.boltTrail(anchor,mesh.position,weapons[shot.weaponId]);
        }
        const wake=shotLook(weapons[shot.weaponId],shot);
        if(wake && !wake.pointDefense){
          // Contrails (rail, coil, missile smoke) and the bright head of energy bolts.
          mesh.metadata ??={};
          const own=shot.ownerId===localId,wakeAnchor=mesh.metadata.fxTrail ??=mesh.position.clone();
          discharge.trail(wakeAnchor,mesh.position,wake,{own,distance:own?0:B.Vector3.Distance(camera.position,mesh.position)});
        }
      }
    }
    shotIds.clear();for(const shot of poses.shots)shotIds.add(shot.id);
    for (const [id,mesh] of shots) if (!shotIds.has(id)) {
      if(mesh.metadata?.sustained)discharge.fadeBeam(mesh);
      releaseShot(mesh);shots.delete(id);
    }
    weaponGlow.frame(camera.position);
    bodyStrikes.frame(elapsed);
    if(stationBreakups.active())stationBreakups.frame(elapsed);
    if(chargeBeams.active())chargeBeams.frame(elapsed,reducedTransit());
    if(cripples.active())cripples.frame(elapsed,reducedTransit());
    missionScenery.frame(elapsed,reducedTransit());
    ordnancePlumes.frame(dt,camera);
    discharge.frame(dt,camera);
    shieldShells.frame(dt);
    fxPrimed=true;
    // Keep the hull visible on close approaches.
    stationRoot.setEnabled((current.systemId || 'epsilon') === 'epsilon' && !fight);
    const pilotPose=poses.local ?? (local===preview ? null : local.metadata);
    if(pilotPose && !pilotPose.trainingRecoverySeconds && !local.metadata?.docked) {
      if(frameMode==='chase' && (now-radarDrawnAt>=RADAR_MS || radar?.selectedKey!==radarSelected)){
        radarDrawnAt=now;radarSelected=radar?.selectedKey;
        chaseRadar.clearRect(0,0,352,352);
        drawRadarScope(chaseRadar,pilotPose,radarTracks(battle?.radar,laneOriginOf(poses.local),radar),radarRangeOf(current.hyper));
      }
    }
    assistAim=null;assistBeam=null; // aim-assist: set below from the same lead / beam target the reticle shows, read by main.js through aimAssistAims()
    let boresight,leadPoint,leadRadiusPx,forwardPoint,partPoint;
    if(onFrame && pilotPose && (!pilotPose.jump || fight) && !pilotPose.trainingRecoverySeconds) {
      if(targetView.active() || lookingAtBattle){
        const nose=launchFrame(pilotPose,[0,0,0]);
        forwardPoint=projectContact({x:nose.x+nose.direction.x*10000,y:nose.y+nose.direction.y*10000,z:nose.z+nose.direction.z*10000});
      }
      const fit=displayLoadout(pilotPose.loadoutId);
      const winding=fit?.weaponGroups.secondary.find(w=>w.chargeSeconds &&
        (w.mountId===fit.secondary?.mountId?pilotPose:pilotPose.weaponControls?.[w.mountId])?.chargeProgress>0);
      const mount=winding ?? fit?.primary;
      // The lead pip follows any unguided projectile group (primary, winding or active secondary) while a target is selected.
      const leadMount=leadWeapon(fit,pilotPose,winding);
      let lead;
      if(leadMount){
        const {selected,velocity,part}=radar ?? {};
        if(selected && !selected.entity.oreRock && selected.group!=='chunks'){
          const shown=poses.remote(selected.group,selected.entity.id);
          // The drawn ship is already at the present (flight-motion remote()); solve the intercept from there.
          const pose=shown && projectTargetToNow(shown,velocity,poses.renderLagMs,{projected:alreadyProjected(shown)});
          const candidate=projectileAim(fit,pilotPose,leadMount,partPose(pose,selected.entity,part,pilotPose),velocity);
          if(candidate){
            lead=candidate.aim;
            leadPoint=projectContact(lead);
            // Aim assist pulls toward the lead of the same projectile group the pip shows.
            // Convert the drawn ring to an angle at this field of view so it matches the assist zone.
            const markerZone=Math.atan(AIM_ASSIST.markerPx/(camera.getProjectionMatrix().m[5]*viewHeight/2));
            assistAim={...candidate,group:selected.group,markerZone};
          }
        }
      }
      // A primary trigger can mix a beam and a projectile gun: the beam keeps its own hull assist beside the projectile's lead assist.
      const beamMount=mount?.primitive==='beam'?mount:(!winding?fit?.weaponGroups.primary.find(w=>w.primitive==='beam'):undefined);
      if(beamMount) {
        const muzzle=fixedSightFrame(fit,pilotPose,beamMount);
        {
          const contacts=radar?.contacts ?? [];
          const hulls=[];
          for(const {entity,group} of contacts){
            if(entity.oreRock){
              if(Math.hypot(entity.x-muzzle.x,entity.y-muzzle.y,entity.z-muzzle.z)<=beamMount.range+entity.radius)hulls.push(entity);
              continue;
            }
            if(group==='chunks')continue;
            const root=contactRoots[group]?.get(entity.id);
            if(!root?.isEnabled())continue;
            const shown=poses.remote(group,entity.id);
            // Beams resolve on the server's current pose, not the delayed drawn one.
            const pose=shown && projectTargetToNow(shown,[entity.vx,entity.vy,entity.vz],poses.renderLagMs,{projected:alreadyProjected(shown)});
            if(pose)hulls.push({...entity,...pose});
          }
          // The drawn boresight belongs to the trigger's main weapon; a beam fitted beside a projectile gun only adds its assist.
          if(beamMount===mount)boresight=projectContact(laserSightPoint(muzzle,beamMount,hulls));
          const picked=radar?.selected,hull=picked && hulls.find(h=>h.id===picked.entity.id);
          // The beam rule (slight pull, only over the hull) is kept apart from the lead rule: a beam beside a projectile
          // gun shows the projectile's lead marker, and the beam still gets its own hull assist.
          const aimed=hull&&partPose(hull,picked.entity,radar.part,pilotPose);
          if(hull)assistBeam={aim:aimed,group:picked.group,radius:aimed===hull?hull.radius??12:12,weapon:beamMount,from:muzzle,pilot:pilotPose};
        }
      }
      const chosen=radar;
      if(chosen?.part && chosen.selected){
        const shown=poses.remote(chosen.selected.group,chosen.selected.entity.id);
        const pose=shown && projectTargetToNow(shown,chosen.velocity,poses.renderLagMs,{projected:alreadyProjected(shown)});
        if(pose)partPoint=projectContact(partPose(pose,chosen.selected.entity,chosen.part,pilotPose));
      }
      if(mount && mount.primitive!=='beam') {
        const muzzle=fixedSightFrame(fit,pilotPose,mount);
        {
          // At the lead's depth the two symbols coincide at the true firing angle,
          // including the offset between a chase camera and a near target.
          const depth=lead && leadMount===mount ? lead.boreDistance : mount.range;
          boresight=projectContact({x:muzzle.x+muzzle.direction.x*depth,
            y:muzzle.y+muzzle.direction.y*depth,z:muzzle.z+muzzle.direction.z*depth});
        }
      }
    }
    fleetBatteryEffects.frame(poses.shots,id=>ships.get(id)??traffic.get(id)??targets.get(id),dt);
    hullScorches.frame(elapsed,fxFar,feelSettings.quality);
    impactEffects.frame(elapsed);
    stars.position.copyFrom(camera.position);
    if(cloak.active()||current.scriptedStrikes?.length)cloak.frame(!inHyper&&!fight?current.scriptedStrikes:null,camera,elapsed,reducedTransit());
    systemSky.frame(!fight,feelSettings.quality==='low'?0:environmentLighting.cover().level);
    mouths.length=0;vortexFx.mouths(mouths);for(const gate of gates.values()){const mouth=gate.mouth();if(mouth)mouths.push(mouth);}
    vortexLens.frame({mouths,camera,seconds:elapsed,off:inHyper||fight||reducedTransit()||feelSettings.quality==='low',cloaked:cloak.active()});
    updateHullReflection(scene,camera.position,planetBody,
      !fight && !inHyper && local!==preview && feelSettings.quality!=='low'?planetTerrain:null);
    // The home system's sky, planet and port scenery stay out of an ambush or a site.
    if(fight && !fightHidden){fightHidden=[[stars,stars.isEnabled()],[planet,planet.isEnabled()],[atmosphere,atmosphere.isEnabled()]];for(const [mesh] of fightHidden)mesh.setEnabled(false);}
    else if(!fight && fightHidden){for(const [mesh,was] of fightHidden)mesh.setEnabled(was);fightHidden=null;}
    if(inHyper){
      hyperScene??=hyperPreparer.take();hyperScene.setQuality(feelSettings.quality);
      if(!hyperScene.active)hyperScene.setActive(true,{shipRoot:fight?null:local});
      const view=hyperViewNow();
      hyperScene.setBlindExit(blindSpecNow);
      if(fight){
        const attackers=(current.traffic??[]).filter(t=>String(t.id).startsWith('ambush-')).map(t=>({id:t.id,x:t.x,y:t.y,z:t.z}));
        const wrecks=(current.traffic??[]).filter(t=>t.siteAdrift&&!t.destroyed&&traffic.has(t.id)).map(t=>{const at=traffic.get(t.id).position;return {id:t.id,x:at.x,y:at.y,z:at.z,heightM:hullBound(shipBoxes(t))*.35,large:!!t.siteLarge};});
        const shades=(current.traffic??[]).filter(t=>t.hullId==='shadow-vessel'&&!t.destroyed&&traffic.has(t.id)).map(t=>traffic.get(t.id).position);
        hyperScene.update({dt,view,anchor:zeroAnchor,travelZ:pilotPose?.z,reduced:reducedTransit(),backdrop:{camera,attackers,wrecks,shades}});camera.fov+=hyperScene.fovPush||0;
        scene.activeCamera=camera;
      }else{
        hyperAnchor.copyFrom(local.position);
        hyperScene.update({dt,view,shipRoot:local,anchor:hyperAnchor,reduced:reducedTransit()});
        scene.activeCamera=hyperScene.camera;
      }
    }else if(hyperScene?.active){
      hyperScene.setActive(false);scene.activeCamera=camera;
    }
    if(!inHyper){hyperScene?.frameCover(dt,!arrivalPending());if(!fight)hyperPreparer.frame(rideAhead(current,localId),now,engine.getDeltaTime());}
    const eclipseSubject=local!==preview && !hyperViewNow() && !local.metadata?.trainingRecoverySeconds && local.isEnabled() ? local : null;
    driveRefraction.end(camera,!inHyper&&!fight,reducedTransit());
    environmentLighting.frame(current.systemId || 'epsilon',camera.position,eclipseSubject,dt,inHyper,inHyper?{glow:hyperScene.hullGlow,destination:current.hyper?.exit?.id??current.hyper?.destinationId}:{glow:bodyStrikes.glow()});
    const cover=environmentLighting.cover(),firing=bodyStrikes.hullLight(),firingHull=firing&&traffic.get(firing.ship),veiled=inHyper||fight?null:firingHull??cover.root;
    hullVeil.prepare(veiled);
    hullVeil.frame(veiled,{eye:camera.position,key,rim:cover.root===veiled?cover.level:0,charge:firingHull?firing.charge:0,flow:firing?.flow??0,seconds:reducedTransit()?elapsed*.25:elapsed});
    hullLights.frame({high:feelSettings.quality==='high',groups:[[current.pilots,ships],[current.traffic,traffic],[current.targets,targets]],camera:scene.activeCamera,seconds:elapsed,reduced:reducedTransit()});
    spaceDust.frame(dt,{camera,quality:feelSettings.quality,reduced:reducedTransit(),ownShip:local!==preview && !phase,pose:poses.local,world:current,sun:key.diffuse,
      docked:local.metadata?.docked,jumping:!!local.metadata?.jump,recovering:local.metadata?.trainingRecoverySeconds,hyper:inHyper||fight,
      cinematic:beatShot?.weight>0 && (beatShot.camera||beatShot.cinematic),rocks:()=>sceneApi.mineralContacts(),planets:()=>[planetBody,...systemSky.extraBodies()]});
    sunShadows.frame({high:feelSettings.quality==='high',active:!inHyper&&!fight,root:local,key,exposure:environmentLighting.stats().exposure,
      groups:[ships.values(),traffic.values(),targets.values(),[preview,stationRoot,...groundSites.roots(),stationPorts.root()],Array.from(gates.values(),gate=>gate.root)]});
    targetModel.setBackdrop(inHyper?hyperCardBackdrop:null); // the card's model window matches the space around it (hyperspace is red)
    targetModel.frame(now,local.position,up,!pilotPose || !!pilotPose.trainingRecoverySeconds || beatShot?.cinematic); // separate viewport bypasses the HUD fade
    scene.render();
    if(scene.activeCameras?.length)scene.activeCamera=camera; // rendering several cameras leaves the last one as activeCamera
    scanRingFrame(elapsed);
    onFrame?.(projectContact,viewWidth,viewHeight,boresight,leadPoint,leadRadiusPx,targetView.active(),forwardPoint,targetViewTransition,lookingAtBattle,partPoint);
  });
  const sceneApi={
    /** Watchdog probe (diag-watchdog.js): scene load counters, cheap enough to read when a stall is recorded. */
    diagProbe(){
      const sys=scene.particleSystems?.length??0;
      return {activeMeshes:scene.getActiveMeshes().length,totalMeshes:scene.meshes.length,materials:scene.materials?.length,textures:scene.textures?.length,particleSystems:sys,
        activeParticleSystems:(scene.particleSystems??[]).filter(p=>p.isStarted?.()).length,asteroidMeshes:outerAsteroids.roots.size,gpu:engine.getInfo?.().renderer};
    },
    /** Read-only soak diagnostics (tools/validation/client-soak-edge.mjs via globalThis.b5SoakStats): scene object counts, observer counts, local map sizes. */
    soakStats(){
      const n=list=>list?.length??0,out={meshes:n(scene.meshes),materials:n(scene.materials),textures:n(scene.textures),particleSystems:n(scene.particleSystems),
        transformNodes:n(scene.transformNodes),lights:n(scene.lights),geometries:n(scene.geometries),skeletons:n(scene.skeletons),animationGroups:n(scene.animationGroups),
        animatables:n(scene.animatables),cameras:n(scene.cameras),multiMaterials:n(scene.multiMaterials),effectLayers:n(scene.effectLayers),
        ships:ships.size,shots:shots.size,targets:targets.size,traffic:traffic.size,defeats:defeats.size,criticalHulls:criticalHulls.size,fitCache:fitCache.size,
        hullTemplates:hullTemplates.size,preload:arrivalPreload.stats(),terrains:sceneTerrains(scene).stats(),attachments:attachments.stats(),shotPool:[...shotPool.values()].reduce((a,l)=>a+l.length,0),gates:gates.size,seenTraitEvents:seenTraitEvents.size};
      for(const [key,value] of Object.entries(scene))if(/Observable$/.test(key)&&value?.observers)out['obs_'+key]=value.observers.length;
      for(const [key,value] of Object.entries(engine))if(/Observable$/.test(key)&&value?.observers)out['eobs_'+key]=value.observers.length;
      try{Object.assign(out,{discharge:discharge.liveParticles,glowTracked:weaponGlow.tracked,scorches:JSON.stringify(hullScorches.stats()).length});}catch{}
      return out;
    },
    /** Watchdog: which kind of object an id is (asteroid, chunk, traffic, pilot, target, ...), or 'other'. */
    describeObject(id){
      for(const [kind,map] of Object.entries(contactRoots))if(map?.has?.(id))return kind;
      return 'other';
    },
    /** Diagnostics for tools/validation/render-bench-edge.mjs: renderBench(true) starts recording frames, renderBench(false) returns the samples. */
    renderBench(on) {
      if(on){
        benchInstr??=Object.assign(new SceneInstrumentation(scene),{captureRenderTime:true,captureActiveMeshesEvaluationTime:true});
        attachments.resetStats();benchSamples=[];return null;
      }
      const out=benchSamples;benchSamples=null;
      const byHull={};
      for(const [id,root] of [...traffic,...targets,...ships]){
        const hull=root.metadata?.hullId??id,list=root.getChildMeshes(false).filter(m=>m.getTotalVertices()>0);
        const row=byHull[hull]??={ships:0,meshes:0,subMeshes:0,vertices:0};
        row.ships++;row.meshes+=list.length;row.subMeshes+=list.reduce((n,m)=>n+(m.subMeshes?.length??1),0);row.vertices+=list.reduce((n,m)=>n+m.getTotalVertices(),0);
      }
      // Snapshot of the last frame's active meshes split by category: ships (traffic, targets, pilots), effects (names), other.
      const shipRoots=new Set([...traffic.values(),...targets.values(),...ships.values()]),split={ships:{meshes:0,subMeshes:0,indices:0},effects:{meshes:0,subMeshes:0,indices:0},other:{meshes:0,subMeshes:0,indices:0}};
      for(const mesh of scene.getActiveMeshes().data.slice(0,scene.getActiveMeshes().length)){
        let node=mesh,ship=false;for(;node;node=node.parent)if(shipRoots.has(node)){ship=true;break;}
        const row=split[ship?(/plume|exhaust|jet|flash|glow|beam|shield/i.test(mesh.name)?'effects':'ships'):(/plume|exhaust|jet|flash|glow|beam|shot|impact|particle|spark|smoke/i.test(mesh.name)?'effects':'other')];
        row.meshes++;row.subMeshes+=mesh.subMeshes?.length??1;row.indices+=mesh.getTotalIndices?.()??0;
      }
      return {samples:out,lod:shipLod.stats(),attachments:attachments.stats(),shaderWarmup:shaderStats(),split,byHull,glow:weaponGlow.occluders,tracked:weaponGlow.tracked,totalVertices:scene.getTotalVertices(),materials:scene.materials.length};
    },
    /** Diagnostics for tools/validation/ship-lod-shots-edge.mjs: shipLod(false) forces full detail; returns the tracked ships' levels. */
    shipLod(on){if(on!==undefined)shipLod.setEnabled(on);return shipLod.info();},
    /** Aim-assist candidates from the last drawn frame, in steering priority order. */
    aimAssistAims:()=>[assistAim,assistBeam].filter(Boolean),
    setPreviewHull(hull) {
      if(!hull || hull===previewHull)return;
      ownHullFinishes(preview);
      preview.dispose(false,false);
      previewHull=hull;preview=makeShip('preview',hull);
      preview.setEnabled(!current.pilots?.length);
    },
    update(snapshot, id) {
      sceneApi.applySnapshot(snapshot,id);
    },
    // The host (main.js) holds the whole client view on the last lane state while this plays, then applies the waiting snapshot in `done`.
    startBlindExit(done) {
      if(!hyperScene?.active || blindHold)return false;
      blindHold={age:0,start:null};blindDone=done;return true;
    },
    applySnapshot(snapshot, id) {
      const oldPilot=current.pilots?.find(p=>p.id===localId),newPilot=snapshot?.pilots?.find(p=>p.id===id);
      if(id!==localId || snapshot?.systemId!==current.systemId || oldPilot?.hullId!==newPilot?.hullId || !newPilot || newPilot.docked || (newPilot.jump && !snapshot?.hyper?.combat?.active && !snapshot?.hyper?.flown) || newPilot.trainingRecoverySeconds)targetView.reset();
      if(flightFrameOf(snapshot)!==flightFrameOf(current)){
        for(const binding of latestPulseHulls.values())binding.root=undefined;
        latestPulseHulls.clear();discharge.clear();impactEffects.reset();shieldShells.clear();hitFeedback.reset();fxPrimed=false;
      }
      if(snapshot?.systemId!==current.systemId){motion.reset();fleetBatteryEffects.reset();discharge.clear();fxPrimed=false;}
      current=snapshot || {pilots:[],shots:[],sites:[],targets:[]};
      localId=id;
      defeats.clear();
      criticalHulls.clear();
      for(const effect of current.impacts ?? []){
        if(effect.playerDefeat)defeats.set(effect.targetId,effect);
        if(Number.isFinite(effect.detonateTick) && !effect.detonated)criticalHulls.set(effect.targetId,effect);
      }
      showBlastWarning(current.pilots?.find(p=>p.id===id));
      // Weapon Unique trait cues (sim traitEvents): one flash, ring or spark burst each, once.
      for(const event of current.traitEvents ?? []){
        if(seenTraitEvents.has(event.id))continue;
        seenTraitEvents.add(event.id);
        if(fxPrimed)discharge.cue(cueLook(event.type),event);
      }
      if(seenTraitEvents.size>400)for(const old of [...seenTraitEvents].slice(0,200))seenTraitEvents.delete(old);
      const docked=!!id && !!current.pilots?.find(p=>p.id===id)?.docked;
      if(docked && !portCoversScene){motion.reset();impactEffects.reset();outerAsteroids.sync(current);}
      portCoversScene=docked;
      if(docked){presentDefeat(undefined);return;}
      // No planets, asteroids, belts or stations in hyperspace or in a hyperspace fight or site world (owner 2026-12-04): those worlds carry the
      // home system's id, so the belt scenery is told it is a hyperspace snapshot (the same rule the lane already used).
      const sceneryState=hyperViewNow()?{...current,hyper:true}:current;
      miningScenery.sync(current);
      outerAsteroids.sync(sceneryState,current.pilots?.find(p=>p.id===id));
      snapshotTime=performance.now();
      motion.ingest(current,id,snapshotTime);
      syncEntities();
      // Bind before the pulse reaches the delayed render timeline. If a later snapshot
      // revokes the contact, invalidate the binding for the buffered copies too.
      const pulseBindings=new Map();
      for(const shot of current.shots??[]){
        const previous=latestPulseHulls.get(shot.id);
        if(!shot.contact){
          if(previous)previous.root=undefined;
          continue;
        }
        const root=hullForPulse(shot.contact[0]),binding=previous??{root};
        if(binding.root!==root)binding.root=undefined;
        pulseBindings.set(shot.id,binding);
        pulseHulls.set(shot,binding);
      }
      latestPulseHulls=pulseBindings;
    },
    input(intent) {motion.input(intent,performance.now());},
    // The pilot asked to skip the next hop: start the skip visual at once (the server's `skipping` flag keeps it going).
    hyperSkip() {hyperScene?.skip();},
    setGateRoute(info) {gateRouteText=info?.text ?? '';},
    pickContact, projectContact,
    // {entityId,range,scanning} from the mission view's detection record, or null when no scan is watching.
    setScanRing(spec){scanSpec=spec||undefined;},
    // The mission view's detection.cover record while the pilot can hide against a ship, or null (cover-view.js).
    setCover(spec){coverSpec=spec||undefined;coverView.set(spec);searchLights.set(spec);},
    // {weight 0..1, focus:{entityIds,x,y,z}} or null: turn the chase view toward a mission beat's focus. beatFocusScreen() is the focus on screen.
    setBeatCamera(spec){beatShot=spec;beatCamera.set(spec);},
    // Target view needs the live scene root as well as a radar contact; a spawn may reach them on different frames.
    beatFocusReady(id){const root=ships.get(id)??traffic.get(id)??targets.get(id);return !!root && root.isEnabled();},
    // The names to write beside ships of a beat: one per name, only where the ship is on screen, just above its hull.
    beatNames(ids){
      const rows=[];
      for(const id of ids){
        const root=ships.get(id)??traffic.get(id)??targets.get(id),row=root?.isEnabled() && shipRow(id);
        if(!row?.name || rows.some(entry=>entry.name===row.name))continue;
        B.Vector3.TransformCoordinatesToRef(root.position,camera.getViewMatrix(),cameraPoint);
        cameraPoint.y+=Math.min(hullBound(shipBoxes(row))*.6,Math.abs(cameraPoint.z)*.2);
        const at=screenProjection(cameraPoint,camera.getProjectionMatrix().m,viewWidth,viewHeight,camera.minZ);
        if(!at.behind && at.x>0 && at.x<viewWidth && at.y>viewHeight*.1 && at.y<viewHeight*.9)rows.push({name:row.name,x:at.x,y:at.y});
      }
      return rows;
    },
    // A scripted quake: the same bounded shake as a blast close by, and like it off with camera motion.
    shake(strength,seconds){if(feelSettings.cameraMotion)cameraFeel={trauma:Math.min(.7,Math.max(cameraFeel.trauma??0,.7*strength)),fov:cameraFeel.fov??0,seconds:Math.max(cameraFeel.seconds??.2,seconds)};},
    beatFocusScreen(){
      const point=beatCamera.focusPoint();if(!point)return null;
      B.Vector3.TransformCoordinatesToRef(point,camera.getViewMatrix(),cameraPoint);
      return {...screenProjection(cameraPoint,camera.getProjectionMatrix().m,viewWidth,viewHeight,camera.minZ),width:viewWidth,height:viewHeight};
    },
    mineralContacts(){return [...miningScenery.contacts(),...outerAsteroids.contacts()];},
    resetMotion() {motion.reset();fleetBatteryEffects.reset();targetView.reset();},
    toggleTargetView() {return targetView.toggle(readRadarContacts?.()?.selected);},
    targetViewActive() {return targetView.active();},
    // Mission beats: force the target view on or off (on only with a selected ship).
    setTargetView(on) {if(targetView.active()!==!!on)targetView.toggle(readRadarContacts?.()?.selected);},
    // Release C personal settings: {quality:'low'|'high', cameraMotion:boolean}.
    setFeel(settings) {
      feelSettings={...feelSettings,...settings};
      scene.metadata??={};
      scene.metadata.cinematicFlight=!!feelSettings.cinematic && feelSettings.quality==='high';
      scene.metadata.transitLighting=feelSettings.quality!=='low';
      scene.metadata.celestialDetail=feelSettings.quality==='high';
      scene.metadata.quality=feelSettings.quality;
      stars.setDetail(scene.metadata.celestialDetail);
      if(scene.metadata.cinematicFlight){
        edgeSmoothing??=new FxaaPostProcess('Flight edge smoothing',1,camera);
      }else if(edgeSmoothing){
        edgeSmoothing.dispose(camera);
        edgeSmoothing=undefined;
      }
      discharge.setQuality(feelSettings.quality);shieldShells.setQuality(feelSettings.quality);hyperScene?.setQuality(feelSettings.quality);
      if(!feelSettings.cameraMotion){cameraFeel={trauma:0,fov:0,seconds:.2};recoil={offset:0,speed:0,pitch:0};}
    },
    // Diagnostics for validation: live discharge particles, glow-tracked meshes and camera impulse.
    weaponFeelStats() {return {stationBreakup:stationBreakups.stats(),particles:discharge.liveParticles,glowMeshes:weaponGlow.active,glowRegistered:weaponGlow.tracked,glowOccluders:weaponGlow.occluders,glowEnabled:weaponGlow.enabled,trauma:cameraFeel.trauma,fovKick:cameraFeel.fov,quality:feelSettings.quality,trail:discharge.liveTrail,shells:shieldShells.live,recoil:recoil.offset,scorches:hullScorches.stats(),shipBreakup:impactEffects.shortBreakupStats(),propulsionWash:propulsionWash.stats,spill:discharge.spillStats,stellarLighting:environmentLighting.stats(),sunShadows:sunShadows.stats()};},
    setResolution(value) { if ([0,720,1080].includes(value)) {resolution=value;resize();} },
    dispose() { window.removeEventListener('resize',resize); engine.stopRenderLoop();arrivalPreload.dispose();driveRefraction.dispose();propulsionWash.dispose();spaceDust.dispose();vortexFx.dispose();bodyStrikes.dispose();hullVeil.dispose();chargeBeams.dispose();stationBreakups.dispose();cripples.dispose();cloak.dispose();shrouds.dispose();missionScenery.dispose();hullLights.dispose();presentDefeat(undefined);targetModel.dispose();sunShadows.dispose();scene.dispose();engine.dispose(); }
  };
  return sceneApi;
}
