// A planet strike (packages/sim/body-strike.mjs), drawn on the system's planet. Two inputs from the pilot's own snapshot:
//   state.bodyStrikes   [{id, kind:'shatter'|'bombard', charge, age, from?, wound?, city?}]  a strike under way, only for the run's members in the system
//   state.bodyShattered {name, wound?}                                        a debris field, for a pilot whose flags list the system
//   state.bodyStrikeAhead [x,y,z]                                            the pilot's mission will shatter the planet: build the scene now, in idle time
// A shatter is drawn by shatter-view.js: the charge, the beam, the crust failing, the break, and the field that stays. Bombard: the beam charges,
// then impact flashes scatter over the night side while the strike lasts. With `city` (a direction from the planet's centre) they fall there
// instead, and that place burns: fires lying on the ground, under a red glow. While a strike charges, a HUD alert counts down and points at the planet.
// Everything is cosmetic. Meshes, materials, textures and the HUD elements are created once on first use and disposed with the view.
import {createGlassStrikeView} from './glass-strike-view.js';
import {planetKillerFocus} from '../../packages/sim/vorlon-ships.mjs';
import {strikeMuzzle} from './strike-presentation.mjs';
import {createCityFires} from './city-fires.js';
import {createGroundHits} from './ground-hits.js';
import {createShatterView} from './shatter-view.js';
import {BREAK,settled,shatterAt} from './shatter-plan.mjs';
import {seeded} from './body-strike-layout.js';
const FLASHES=10,DEFAULT_WOUND=[.3,.9,-.3],AHEAD_RANK=5; // the wound where nothing says where the beam came from
const clamp=value=>Math.max(0,Math.min(1,value));

// `onShake(trauma)` is optional: the scene turns it into a camera shake (and drops it when the pilot turned camera motion off).
export function createBodyStrikeView(B,scene,{planet,atmosphere,body,sunDirection,onShake}){
  const centre=new B.Vector3(body.x,body.y,body.z),radius=body.radius;
  const breaking=createShatterView(B,scene,{planet,atmosphere,centre,radius,sunDirection,onShake});
  const glass=createGlassStrikeView(B,scene,{body,onShake});// the failure cinematic (kind 'glass'): its own small meshes, built on its first strike
  const fires=createCityFires(B,scene,{centre,radius});
  const ground=createGroundHits(B,scene,{centre});// hits on the ground from the ships' own guns
  const materials=[],textures=[],meshes=[];
  let built=false,alerts=false,state=null,beam,beamMaterial,beamAura,muzzle,beamParticles=[],alertElement,markerElement,pool=[],hullLight=null;
  let markerMode='',alertText='',alertLive=false,reducedMotion=false;
  const seen=new Map();// strike id -> {age, at, shook, way}

  function material(name,color,{additive=true,alpha=1}={}){
    const mat=new B.StandardMaterial(name,scene);
    mat.disableLighting=true;mat.diffuseColor=B.Color3.Black();mat.emissiveColor=B.Color3.FromHexString(color);mat.alpha=alpha;mat.backFaceCulling=false;mat.disableDepthWrite=true;
    if(additive)mat.alphaMode=B.Engine.ALPHA_ADD;
    materials.push(mat);return mat;
  }
  function glowTexture(name,stops){
    const texture=new B.DynamicTexture(name,{width:128,height:128},scene,true),ctx=texture.getContext(),gradient=ctx.createRadialGradient(64,64,0,64,64,64);
    for(const [at,color] of stops)gradient.addColorStop(at,color);
    ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);texture.update();texture.hasAlpha=true;textures.push(texture);return texture;
  }
  function buildAlert(){
    if(alerts||typeof document==='undefined')return;
    alerts=true;
    // In the warning row (flight.css), which keeps the comms card below it.
    alertElement=document.createElement('div');alertElement.id='strikeWarning';alertElement.setAttribute('role','alert');alertElement.hidden=true;
    (document.querySelector('#flightWarnings')??document.body).appendChild(alertElement);
    markerElement=document.createElement('div');markerElement.setAttribute('aria-hidden','true');
    Object.assign(markerElement.style,{position:'fixed',display:'none',pointerEvents:'none',zIndex:'6',left:'0',top:'0'});document.body.appendChild(markerElement);
  }
  function build(){
    if(built)return;
    built=true;
    beamMaterial=material('strike beam','#ffe9c4');
    beam=B.MeshBuilder.CreateBox('strike beam',{width:1,height:1,depth:1},scene);beam.material=beamMaterial;beam.isPickable=false;beam.setEnabled(false);meshes.push(beam);
    beamAura=B.MeshBuilder.CreateBox('strike beam aura',{width:1,height:1,depth:1},scene);
    beamAura.material=material('strike beam aura','#ff9b42',{alpha:.22});beamAura.isPickable=false;beamAura.setEnabled(false);meshes.push(beamAura);
    const flareTexture=glowTexture('strike energy glow',[[0,'rgba(255,255,255,1)'],[.18,'rgba(255,244,185,.95)'],[.45,'rgba(255,145,48,.5)'],[1,'rgba(255,90,20,0)']]);
    const flareMaterial=material('strike energy glow','#ffffff');flareMaterial.emissiveTexture=flareTexture;flareMaterial.opacityTexture=flareTexture;flareMaterial.emissiveColor=B.Color3.Black();
    const glow=name=>{const mesh=B.MeshBuilder.CreateDisc(name,{radius:1,tessellation:24,sideOrientation:B.Mesh.DOUBLESIDE},scene);mesh.material=flareMaterial;mesh.isPickable=false;mesh.billboardMode=B.Mesh.BILLBOARDMODE_ALL;mesh.setEnabled(false);meshes.push(mesh);return mesh;};
    muzzle=glow('strike muzzle flare');
    beamParticles=Array.from({length:18},()=>glow('strike energy particle'));
    const haloTexture=glowTexture('debris halo',[[0,'rgba(255,236,190,1)'],[.25,'rgba(255,150,60,.6)'],[1,'rgba(255,90,20,0)']]);
    for(let i=0;i<FLASHES;i++){
      const mat=material('impact flash '+i,'#ffffff');mat.emissiveTexture=haloTexture;mat.opacityTexture=haloTexture;mat.emissiveColor=B.Color3.Black();
      const disc=B.MeshBuilder.CreateDisc('impact flash',{radius:1,tessellation:16,sideOrientation:B.Mesh.DOUBLESIDE},scene);disc.material=mat;disc.isPickable=false;disc.billboardMode=B.Mesh.BILLBOARDMODE_ALL;disc.setEnabled(false);meshes.push(disc);
      pool.push({disc,born:-99,life:.9,size:0});
    }
  }
  function impactDirection(from){
    const toward=from?new B.Vector3(from[0],from[1],from[2]).subtract(centre):new B.Vector3(.3,.9,-.3);
    return toward.lengthSquared()>1?toward.normalize():new B.Vector3(0,1,0);
  }
  function setBeam(from,impact,width,intensity,age=0,reduced=false){
    const top=centre.add(impact.scale(radius*1.002)),start=from?new B.Vector3(from[0],from[1],from[2]):centre.add(impact.scale(radius*3.4)),length=B.Vector3.Distance(start,top);
    if(!(length>1)){hideBeam();return;}
    beam.position.copyFrom(start.add(top).scale(.5));beam.scaling.set(width,width,length);beam.lookAt(top);
    beam.visibility=clamp(intensity);beam.setEnabled(intensity>.01);
    beamAura.position.copyFrom(beam.position);beamAura.rotation.copyFrom(beam.rotation);beamAura.scaling.set(width*3,width*3,length);beamAura.visibility=clamp(intensity);beamAura.setEnabled(intensity>.01);
    muzzle.position.copyFrom(start);muzzle.scaling.setAll(width*4.5);muzzle.visibility=clamp(intensity);muzzle.setEnabled(intensity>.01);
    const axis=top.subtract(start);
    beamParticles.forEach((particle,i)=>{
      const t=((i/beamParticles.length)+(reduced?0:age*.12))%1;
      particle.position.copyFrom(start.add(axis.scale(t)));
      particle.scaling.setAll(width*(1.3+(i%3)*.45));particle.visibility=clamp(intensity)*(reduced?.35:.7);particle.setEnabled(intensity>.01);
    });
  }
  function hideBeam(){beam.setEnabled(false);beamAura.setEnabled(false);muzzle.setEnabled(false);for(const particle of beamParticles)particle.setEnabled(false);}
  function showGlobe(on){planet.isVisible=on;atmosphere.isVisible=on;}
  // HUD alert: count-down text, and a ring on the planet when it is on screen or an arrow at the screen edge pointing to it.
  const MARKER={
    ring:{width:'76px',height:'76px',margin:'-38px 0 0 -38px',border:'2px solid #ffb060',borderRadius:'50%',boxShadow:'0 0 14px #ff6a20',borderTop:'2px solid #ffb060',borderBottom:'2px solid #ffb060',borderLeft:'2px solid #ffb060',borderRight:'2px solid #ffb060'},
    arrow:{width:'0',height:'0',margin:'-14px 0 0 -14px',border:'0',borderRadius:'0',boxShadow:'none',borderTop:'14px solid transparent',borderBottom:'14px solid transparent',borderLeft:'28px solid #ffb060',borderRight:'0'},
  };
  function updateAlert(seconds){
    if(!alertElement)return;
    if(!alertLive){alertElement.hidden=true;markerElement.style.display='none';return;}
    alertElement.hidden=false;alertElement.style.opacity=reducedMotion?'1':String(.8+.2*Math.sin(seconds*6));
    const camera=scene.activeCamera,canvas=scene.getEngine().getRenderingCanvas();
    if(!camera||!canvas){markerElement.style.display='none';return;}
    const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height,v=B.Vector3.TransformCoordinates(centre,camera.getViewMatrix()),t=Math.tan(camera.fov/2);
    const ndcx=v.x/(v.z*t*(w/h)),ndcy=v.y/(v.z*t);
    let mode,x,y,angle=0;
    if(v.z>1&&Math.abs(ndcx)<.92&&Math.abs(ndcy)<.92){mode='ring';x=(ndcx+1)/2*w;y=(1-ndcy)/2*h;}
    else{
      mode='arrow';let dx=v.x,dy=-v.y;const l=Math.hypot(dx,dy);if(l<1e-6){dx=0;dy=1;}else{dx/=l;dy/=l;}
      const k=Math.min((w/2-70)/Math.max(1e-6,Math.abs(dx)),(h/2-70)/Math.max(1e-6,Math.abs(dy)));x=w/2+dx*k;y=h/2+dy*k;angle=Math.atan2(dy,dx);
    }
    if(mode!==markerMode){Object.assign(markerElement.style,MARKER[mode]);markerMode=mode;}
    markerElement.style.transform='translate('+Math.round(rect.left+x)+'px,'+Math.round(rect.top+y)+'px) rotate('+angle+'rad)';
    markerElement.style.opacity=alertElement.style.opacity;markerElement.style.display='block';
  }
  function setAlert(text){
    alertLive=!!text;
    if(alertElement&&text&&text!==alertText){alertElement.textContent=text;alertText=text;}
  }
  function hideEffects(){setAlert(null);if(!built)return;hideBeam();for(const spark of pool)spark.disc.setEnabled(false);}
  function nightPoint(random){
    const sun=sunDirection().normalize();// the direction the light travels: the night side faces along it
    for(let tries=0;tries<12;tries++){
      const u=random()*2-1,theta=random()*Math.PI*2,s=Math.sqrt(1-u*u),d=new B.Vector3(s*Math.cos(theta),u,s*Math.sin(theta));
      if(B.Vector3.Dot(d,sun)>.25)return d;
    }
    return sun;
  }
  let lastNightFlash=-9;
  function bombard(strike,age,now,reduced){
    const p=impactDirection(strike.from);
    const charge=clamp(age/Math.max(1,strike.charge));
    setBeam(strike.from,p,radius*.004*(.3+charge),age<strike.charge?.2+.5*charge:.0);
    setAlert(age<strike.charge?'PLANET BOMBARDMENT · '+(strike.name??'planet')+' · '+Math.max(0,Math.ceil(strike.charge-age))+' s':null);
    if(age<strike.charge)return;
    const interval=reduced?1.3:.45;
    if(now-lastNightFlash>=interval){
      lastNightFlash=now;const random=seeded(Math.floor(now*100)+7),spark=pool.reduce((a,b)=>a.born<b.born?a:b);
      const d=strike.city?fires.pointNear(strike.city,random):nightPoint(random);spark.disc.position.copyFrom(centre.add(d.scale(radius*1.004)));spark.born=now;spark.size=radius*(.05+random()*.07)*(strike.city?.35:1);spark.disc.setEnabled(true);
    }
  }
  function tickSparks(now){
    for(const spark of pool){
      const t=(now-spark.born)/spark.life;
      if(t<0||t>=1){spark.disc.setEnabled(false);continue;}
      spark.disc.scaling.setAll(spark.size*(.4+t));spark.disc.visibility=(1-t)*(1-t);spark.disc.setEnabled(true);
    }
  }
  function shatter(strike,age,seconds,reduced,mark){
    if(strike.wound)mark.way=B.Vector3.FromArray(strike.wound).normalize();
    else if(!mark.way||strike.age<strike.charge)mark.way=impactDirection(strike.from); // the wound stays where the beam struck, whatever the ship does later
    // While the ship charges, the server already names the wound: the planet is cut once, before the beam, and not again as it breaks.
    breaking.prepare(strike.wound??[mark.way.x,mark.way.y,mark.way.z],{rank:0,exact:!!strike.wound&&strike.age>=strike.charge});
    const left=strike.charge+BREAK-age,muzzle=strikeMuzzle(strike.from,state.traffic,body,planetKillerFocus[2]);
    setAlert(left>0?'PLANET STRIKE · '+(strike.name??'planet')+' · '+Math.ceil(left)+' s':null);
    const now=shatterAt(age,strike.charge,{still:reduced});
    breaking.show(now,seconds,{muzzle,reduced,mark});
    hullLight={ship:strike.ship,charge:Math.max(now.charge,.6*now.beam),flow:now.flow};
  }
  return {
    sync(now,seconds,reduced=false){
      state=now;reducedMotion=reduced;hullLight=null;
      const realspace=!state.hyper && !state.combatSpace;
      const rows=realspace?state.bodyStrikes??[]:[];
      ground.sync(realspace?state.impacts:[],seconds,reduced);
      const strikes=rows.filter(strike=>!['glass','burning'].includes(strike.kind)),shattered=realspace && state.bodyShattered;
      glass.sync(rows,seconds,reduced);fires.sync(rows.find(strike=>['bombard','burning'].includes(strike.kind)&&strike.city&&strike.age>=strike.charge)?.city??null,seconds,reduced);
      if(realspace&&state.bodyStrikeAhead&&!shattered&&!strikes.length)breaking.prepare(state.bodyStrikeAhead,{rank:AHEAD_RANK});
      if(!strikes.length&&!shattered){
        breaking.hide(seconds,!(realspace&&state.bodyStrikeAhead)&&!state.hyper);showGlobe(true);hideEffects();updateAlert(seconds);
        seen.clear();return;
      }
      buildAlert();
      if(strikes.some(strike=>strike.kind!=='shatter'))build();
      const live=new Set();let drawn=false;
      for(const strike of strikes){
        live.add(strike.id);
        let mark=seen.get(strike.id);
        if(!mark||mark.age!==strike.age){mark={age:strike.age,at:seconds,shook:mark?.shook,way:mark?.way};seen.set(strike.id,mark);}
        const age=strike.age+Math.min(.35,seconds-mark.at);
        if(strike.kind==='shatter'){shatter(strike,age,seconds,reduced,mark);drawn=true;}
        else{breaking.hide();showGlobe(true);bombard(strike,age,seconds,reduced);drawn=true;}
      }
      for(const id of [...seen.keys()])if(!live.has(id))seen.delete(id);
      if(!drawn&&shattered){
        if(built)hideBeam();
        breaking.prepare(shattered.wound??DEFAULT_WOUND,{rank:0,exact:true});breaking.show(settled(),seconds,{reduced});setAlert(null);
      }
      else if(!strikes.some(strike=>strike.kind==='bombard'))for(const spark of pool)spark.disc.setEnabled(false);
      tickSparks(seconds);
    },
    // Every frame, after the camera is placed: split the small stones by camera distance again (only when it moved or time passed) and place the alert marker.
    frame(seconds){
      breaking.frame(seconds);
      updateAlert(seconds);
    },
    /** The light of a planet that is being destroyed on the ships around (environment-lighting.js). */
    glow:()=>breaking.glow(),
    /** The charge that runs along the firing ship (hull-veil.js): {ship, charge, flow}, or null. */
    hullLight:()=>hullLight,
    state:()=>({globeVisible:planet.isVisible,...breaking.stats(),built:built||breaking.built(),meshesEnabled:meshes.filter(mesh=>mesh.isEnabled()).length,alert:alertLive?alertText:''}),
    dispose(){
      breaking.dispose();glass.dispose();fires.dispose();ground.dispose();
      planet.isVisible=true;atmosphere.isVisible=true;
      for(const mesh of meshes)mesh.dispose(false,true);
      for(const mat of materials)mat.dispose(false,true);for(const texture of textures)texture.dispose();
      alertElement?.remove();markerElement?.remove();alertElement=markerElement=null;alerts=false;
      meshes.length=0;materials.length=0;textures.length=0;pool=[];built=false;alertLive=false;alertText='';markerMode='';
    },
  };
}
