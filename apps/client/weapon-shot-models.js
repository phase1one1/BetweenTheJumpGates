import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {shotLook} from './signature-fx.mjs';
import {beamCone} from '../../packages/sim/beam-aim.mjs';
import {createBeamSheath} from './beam-sheath.js';
import {beamLayers,beamStyle,sheathWidth} from './beam-range.mjs';

export function createWeaponShotFactory(scene){
  function finish(name,tint,lit=false){
    const m=new StandardMaterial(name,scene);
    m.diffuseColor=Color3.FromHexString(tint);
    if(lit){m.emissiveColor=m.diffuseColor;m.disableLighting=true;}
    return m;
  }
  const white=finish('white-hot laser core','#fff5e2',true),metal=finish('missile casing','#737d86');
  metal.specularColor=Color3.FromHexString('#525a65');
  const band=finish('guidance and sabot band','#485564');
  const palette=new Map(),forward=Matrix.RotationX(Math.PI/2);
  function cylinder(name,length,base,tip,material,root,z=0){
    const mesh=MeshBuilder.CreateCylinder(name,{height:length,diameterTop:tip,diameterBottom:base,tessellation:10},scene);
    mesh.bakeTransformIntoVertices(forward);mesh.position.z=z;mesh.parent=root;mesh.material=material;mesh.isPickable=false;
    return mesh;
  }
  function motorPlume(root,r,material){
    const positions=[],indices=[],colors=[];
    // Bright throat, two compression cells, then a ragged transparent tail.
    const sections=[[0,.30,.97],[.42,.46,.67],[.95,.21,.78],[1.52,.34,.39],[2.10,.15,.49],[2.76,.22,.19],[3.7,.11,0]];
    for(const [j,[distance,width,opacity]] of sections.entries()){
      for(let k=0;k<12;k++){
        const a=k*Math.PI/6,edge=1+.1*Math.sin(3*a+distance*2);
        positions.push(Math.cos(a)*width*r*edge,Math.sin(a)*width*r*edge,-r*(1.75+distance));
        colors.push(1,1-distance*.095,1-distance*.15,opacity);
        if(j>0){const b=(j-1)*12+k,c=(j-1)*12+(k+1)%12;indices.push(b,c,c+12,b,c+12,b+12);}
      }
    }
    const data=new VertexData();data.positions=positions;data.indices=indices;data.colors=colors;
    const mesh=new Mesh('missile exhaust',scene);data.applyToMesh(mesh);
    mesh.material=material;mesh.hasVertexAlpha=true;mesh.parent=root;mesh.isPickable=false;
  }
  // A paired winding around the bore line; the frame loop spins it.
  function filaments(root,r,turns,material){
    const strips=[];
    for(const phase of [0,Math.PI]){
      const paths=[[],[]];
      for(let i=0;i<=60;i++){
        const t=i/60,angle=turns*Math.PI*2*t+phase;
        const radius=r*(.4+2.3*Math.sin(t*Math.PI));
        for(let side=0;side<2;side++){
          const a=angle+.38*side;
          paths[side].push(new Vector3(radius*Math.cos(a),radius*Math.sin(a),t-.5));
        }
      }
      strips.push(MeshBuilder.CreateRibbon('field filament',{pathArray:paths,sideOrientation:Mesh.DOUBLESIDE},scene));
    }
    const strands=Mesh.MergeMeshes(strips,true);strands.parent=root;strands.material=material;strands.isPickable=false;
    return strands;
  }
  // Diameters in metres for the held beams of the two canon ships: the White Star's is wide and clean,
  // the Shadow's thinner and braided.
  const sustainedLook={
    rangerNeutron:{core:1.1,body:3.2,sheath:8},
    rangerPatrolNeutron:{core:1.1,body:3.2,sheath:8},
    shadowSlicer:{core:.8,body:2.4,sheath:7,filaments:3},
  };
  // Any other held beam is drawn as wide as its hit width at the muzzle (beam-aim.mjs): the halo is the hit diameter.
  const aimLook=weapon=>{const sheath=2*(beamCone(weapon)?.base ?? 1.5);return {core:sheath*.15,body:sheath*.4,sheath};};
  // Everything the factory reads from a shot: two shots with the same key build identical meshes, so a spent one can be reused (scene.js pool).
  const make=shot=>{
    const weapon=weapons[shot.weaponId],r=weapon?.radius??1,tint=shotLook(weapon,shot)?.color??'#ffc579';
    // A weapon Unique names its own core colour (signatureFx.coreColor); the palette is keyed by both colours.
    const coreTint=weapon?.signatureFx?.coreColor??'#fff5e2',key=tint+'|'+coreTint;
    if(!palette.has(key)){
      const hot=finish('emitter '+tint,tint,true),halo=hot.clone('emitter halo '+tint),whiteCore=coreTint==='#fff5e2'?white:finish('core '+coreTint,coreTint,true);
      halo.alpha=.32;halo.alphaMode=Constants.ALPHA_ADD;halo.disableDepthWrite=true;
      const pulseBody=new ShaderMaterial('pulse body '+tint,scene,{
        vertexSource:`precision highp float;
          attribute vec3 position; attribute vec3 normal; attribute vec2 uv;
          uniform mat4 worldViewProjection; uniform mat4 worldView;
          varying float facing; varying float axial;
          void main(){
            vec3 eye=-(worldView*vec4(position,1.)).xyz;
            facing=abs(dot(normalize(mat3(worldView)*normal),normalize(eye)));
            axial=uv.y;
            gl_Position=worldViewProjection*vec4(position,1.);
          }`,
        fragmentSource:`precision mediump float;
          uniform vec3 tint; uniform vec3 coreTint; varying float facing; varying float axial;
          void main(){
            float glow=pow(clamp(facing,0.,1.),1.6);
            vec3 body=tint*(.32+.65*glow);
            float tip=smoothstep(.57,.90,axial)*pow(glow,3.);
            gl_FragColor=vec4(mix(body,coreTint,tip*.92),1.);
          }`},{attributes:['position','normal','uv'],uniforms:['worldViewProjection','worldView','tint','coreTint']});
      pulseBody.setColor3('tint',Color3.FromHexString(tint));
      pulseBody.setColor3('coreTint',Color3.FromHexString(coreTint==='#fff5e2'?'#fff8e0':coreTint));
      palette.set(key,{hot,halo,pulseBody,whiteCore});
    }
    const {hot,halo,pulseBody,whiteCore}=palette.get(key);
    if(weapon?.pointDefense && shot.primitive==='burst_projectile'){
      const root=new TransformNode('point defense tracers',scene);
      // The server resolves the burst immediately. Show separated tracer rounds
      // along the intercept bearing during its brief flash.
      const rounds=[-.36,-.08,.2,.43].map(z=>cylinder('tracer',.085,r*.9,r*.5,hot,null,z));
      const mesh=Mesh.MergeMeshes(rounds,true);mesh.parent=root;mesh.isPickable=false;
      return root;
    }
    if(shot.sustained){
      // A held beam is drawn once and thickened by the frame loop: bright core, coloured body, wide halo.
      const family=weapon?.baseWeaponId??shot.weaponId??'';
      const look=sustainedLook[family] ?? aimLook(weapon);
      const root=new TransformNode('sustained beam',scene);
      const core=cylinder('laser core',1,look.core,look.core,whiteCore,root);
      const body=cylinder('colored discharge body',1,look.body,look.body,halo,root);
      const gas=palette.get(key).gas??=createBeamSheath(scene,hot.emissiveColor);
      const style=beamStyle(shot.weaponId,weapon),width=sheathWidth(style,look.sheath);
      const sheath=cylinder('laser sheath',1,width,width,gas,root);
      sheath.metadata={seconds:0,style,ignition:0};
      const layers=beamLayers(core,body,sheath,look.core,look.body,width,true,true);
      layers.tint=hot.emissiveColor;
      layers.diameter=look.body;
      root.metadata={sustained:layers,beam:layers};
      if(look.filaments){
        const strands=filaments(root,look.body*.5,look.filaments,hot);
        root.metadata.strands=strands;
      }
      return root;
    }
    if(shot.primitive==='beam'){
      const root=new TransformNode('pulse beam',scene);
      if(shot.weaponId==='shadowSlicer'){root.scaling.x=.4;root.scaling.y=.4;}
      const capital=['omegaLaser','hybridSpinal','sharlinNeutron','shadowRay','shadowSlicer'].includes(shot.weaponId);
      const coreWidth=r*(capital?1.7:1.23),bodyWidth=r*4.5;
      const core=cylinder('laser core',1,coreWidth,coreWidth,whiteCore,root);
      const body=capital?cylinder('colored discharge body',1,bodyWidth,bodyWidth,hot,root):null;
      // Short pulses use a fixed profile for their entire flash. The same
      // material can be shared even by two different families of one tint.
      const style=beamStyle(shot.weaponId,weapon);
      const width=style<0?(capital?16:12):style===2?8:style===3?11:style===4?7:capital?r*10:Math.max(r*2.8,2*(beamCone(weapon)?.base??0));
      const gas=style<0?(palette.get(key).gas??=createBeamSheath(scene,hot.emissiveColor)):
        style>=2?(palette.get(key).pulseGas??=createBeamSheath(scene,hot.emissiveColor,true)):halo;
      const sheath=cylinder('laser sheath',1,width,width,gas,root);
      if(gas!==halo)sheath.metadata={seconds:0,style,ignition:0};
      root.metadata=weapon.pointDefense?{}:{beam:beamLayers(core,body,sheath,coreWidth,bodyWidth,width,false,capital||weapon.damage>=20)};
      if(weapon.damageType==='particle' || ['shadowRay','shadowSlicer'].includes(shot.weaponId)){
        // A paired winding around the true bore line gives the survey lance and
        // Shadow cutter a signature while keeping their contact on the reticle.
        const turns=['shadowRay','shadowSlicer'].includes(shot.weaponId) ? 3 : 5;
        root.metadata.strands=filaments(root,r,turns,hot);
      }
      return root;
    }
    if(shot.kind==='missile'){
      const root=new TransformNode('guided missile',scene);
      const casing=cylinder('missile body',r*3.5,r,r*.86,metal,null);
      const nose=cylinder('missile seeker',r*1.5,r*.86,r*.12,metal,null,r*2.5);
      const pieces=[casing,nose];
      for(let i=0;i<3;i++){
        const a=i*2*Math.PI/3;
        const fin=MeshBuilder.CreateBox('steering fin',{width:r*.8,height:r*.1,depth:r*1.1},scene);
        fin.rotation.z=a;fin.position.set(Math.cos(a)*r*.65,Math.sin(a)*r*.65,-r*1.18);fin.material=metal;
        pieces.push(fin);
      }
      const body=Mesh.MergeMeshes(pieces,true);body.name='missile body';body.parent=root;body.isPickable=false;
      cylinder('guidance band',r*.29,r*.94,r*.92,band,root,r*1.48);
      motorPlume(root,r,hot);
      cylinder('motor throat',r*.86,r*.12,r*.56,white,root,-r*2.13);
      return root;
    }
    if(shot.kind==='kinetic'){
      const root=new TransformNode('metal penetrator',scene);
      cylinder('sabot core',r*8,r,r*.4,metal,root);
      cylinder('heated sabot heel',r*.45,r*.92,r*.9,hot,root,-r*3.9);
      cylinder('incandescent wake',r*10,0,r*.72,halo,root,-r*9);
      return root;
    }
    const pulse=new TransformNode('energy bolt',scene);
    // Local +Z is the nose. The broad front lobe cools to a tapered filament.
    const profile=[[-5.8,0],[-3,.25],[-1,.62],[.35,.95],[.95,.84],[1.4,.51],[1.62,0]];
    pulse.metadata={pulse:{diameter:r*.46*.95*2,length:r*.76*(1.62+5.8)}};
    const shape=profile.map(([z,radius])=>new Vector3(radius*r*.46,z*r*.76,0));
    const body=MeshBuilder.CreateLathe('pulse body',{shape,tessellation:16,sideOrientation:Mesh.DOUBLESIDE},scene);
    body.bakeTransformIntoVertices(forward);body.parent=pulse;body.material=pulseBody;body.isPickable=false;
    if(weapon?.damageType==='blast'||weapon?.damageType==='nuclear'){
      // Compact plasma clots tumble around a cooler, unstable gas envelope.
      for(let i=0;i<3;i++){
        const a=i*Math.PI*2/3;
        const knot=MeshBuilder.CreateIcoSphere('plasma knot',{radius:r*.55,subdivisions:1},scene);
        knot.parent=pulse;knot.position.set(Math.cos(a)*r*.7,Math.sin(a)*r*.7,-r*.22);
        knot.material=hot;knot.isPickable=false;
      }
    }else if(weapon?.damageType==='thermal'){
      const wake=cylinder('pulse afterimage',r*1.7,0,r*.82,hot,pulse,-r*1.35);
      wake.visibility=.72;
    }
    return pulse;
  };
  make.key=shot=>{
    const weapon=weapons[shot.weaponId];
    return [shot.weaponId,shot.primitive,shot.kind,!!shot.sustained,shotLook(weapon,shot)?.color,weapon?.signatureFx?.coreColor].join('|');
  };
  return make;
}
