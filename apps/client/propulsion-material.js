import {Constants} from '@babylonjs/core/Engines/constants.js';
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {transitPlane} from './transit-plane.mjs';

// Plume envelope and incandescent filament colours, in display RGB.
const civilian={plasma:[.28,.60,1],filament:[.79,.92,1],rate:.84,roughness:.88};
const earth={plasma:[.075,.42,1],filament:[.67,.91,1],rate:1,roughness:.71};
const narn={plasma:[.025,.83,.97],filament:[.55,1,.96],rate:1.19,roughness:1.24};
const centauri={plasma:[1,.43,.065],filament:[1,.83,.50],rate:1.06,roughness:.62};
const minbari={plasma:[.31,.26,1],filament:[.73,.76,1],rate:.73,roughness:.37};
const drazi={plasma:[.048,.73,.58],filament:[.61,1,.86],rate:.93,roughness:1.05};
const raider={plasma:[1,.62,.075],filament:[1,.90,.54],rate:1.14,roughness:1.42};
const vorlon={plasma:[.35,.75,.18],filament:[.88,1,.68],rate:.68,roughness:.54};
const hullPalettes=new Map([
  [earth,['artemis','aurora','hyperion','nova','olympus','omega','omega-hybrid','psi-starfury','starfury','thunderbolt']],
  [narn,['dagkar','frazi','gquan','thentus','tloth']],
  [centauri,['maximus','octurion','sentri','vorchan']],
  [minbari,['flyer','nial','sharlin','tinashi','torotha','white-star']],
  [drazi,['sky_serpent','sun-hawk']],
  [raider,['salt-jackal']],
  [vorlon,['vorlon-fighter','vorlon-planet-killer','vorlon-transport']],
].flatMap(([palette,hulls])=>hulls.map(id=>[id,palette])));
export const drivePalette=(id,isRaider)=>id==='kestrel'&&isRaider?raider:hullPalettes.get(id)??civilian;

const vertexSource=`
  precision highp float;
  attribute vec3 position;
  attribute vec2 uv;
  uniform mat4 world, worldView, worldViewProjection;
  varying vec3 vProfile;
  varying vec2 vShell;
  varying vec3 vWorld;
  void main(){
    // A side-facing sheet stays facing the eye as the ship rolls. A disc
    // takes over only near the axis, where the sheet would collapse.
    vec3 eye=-worldView[3].xyz;
    vec2 across=vec2(dot(normalize(worldView[0].xyz),eye),dot(normalize(worldView[1].xyz),eye));
    float reach=length(across);
    vec2 side=vec2(-across.y,across.x)/max(.0001,reach);
    float angle=reach/max(.0001,length(eye));
    float sideView=smoothstep(.025,.21,angle);
    vec3 point=position;
    if(uv.x<.5)point.xy=side*position.x;
    gl_Position=worldViewProjection*vec4(point,1.);
    vWorld=(world*vec4(point,1.)).xyz;
    vProfile=vec3(position.x*2.,position.y*2.,position.z);
    vShell=vec2(uv.x,uv.x<.5?sideView:1.-smoothstep(.18,.56,angle));
  }
`;

const fragmentSource=`
  precision highp float;
  uniform vec4 motion, gateCut; // time, phase, intensity, ignition
  uniform vec3 plasma, filament;
  uniform vec2 quality; // detail, roughness
  varying vec3 vProfile;
  varying vec2 vShell;
  varying vec3 vWorld;
  void main(){
    if(dot(vWorld,gateCut.xyz)+gateCut.w>0. || vShell.y<.001)discard;
    float z=vProfile.z;
    float heat=motion.z;
    float phase=motion.x+motion.y;
    vec3 light;
    if(vShell.x>.5){
      float r=length(vProfile.xy);
      float mouth=1.-smoothstep(.45,.99,r);
      float bore=1.-smoothstep(.06,.53,r);
      light=plasma*mouth*.82+filament*bore*(.64+.41*motion.w);
    }else{
      float flow=z*35.-phase;
      float rough=quality.y;
      float roll=sin(flow+.95*rough*sin(z*15.-phase*.58));
      float taper=max(.001,1.-z);
      float spread=taper*(.92+.055*rough*roll*z);
      float r=abs(vProfile.x);
      float mist=1.-smoothstep(spread*.38,spread,r);
      float throat=(1.-smoothstep(.02,.22,z))*(1.-smoothstep(.39,.96,r));
      float endFade=1.-smoothstep(.61,.99,z);
      float density=(.74+.21*roll)*mist*endFade;
      float core=(1.-smoothstep(spread*.06,spread*.45,r))*(1.-smoothstep(.10,.66,z));
      if(quality.x>.5){
        float fold=sin(z*49.-phase*1.37+vProfile.x*6.);
        float twist=(.05*roll+.047*fold)*rough*z*taper;
        float strand=abs(vProfile.x-twist);
        core=(1.-smoothstep(spread*.06,spread*.39,strand))*(1.-smoothstep(.13,.78,z));
        density*=.86+.14*fold;
        if(quality.x>1.5){
          float shear=sin(z*80.-phase*1.78-vProfile.x*11.);
          float thread=1.-smoothstep(spread*.018,spread*.12,abs(vProfile.x+twist*.67));
          density+=mist*endFade*(.27+.18*shear)*(1.-mist);
          core+=thread*(.14+.13*shear)*(1.-smoothstep(.27,.85,z));
        }
      }
      light=plasma*(1.28*density+.55*throat)+filament*(.67*core+(.19+.39*motion.w)*throat);
    }
    // Add radiance without writing depth or muting the background.
    gl_FragColor=vec4(light*heat*vShell.y,0.);
  }
`;

export function createDrivePlume(scene){
  const material=new ShaderMaterial('flowing drive plasma',scene,{vertexSource,fragmentSource},{
    attributes:['position','uv'],uniforms:['world','worldView','worldViewProjection','motion','gateCut','plasma','filament','quality'],
    needAlphaBlending:true,
  });
  material.disableDepthWrite=true;
  material.backFaceCulling=false;
  material.alphaMode=Constants.ALPHA_PREMULTIPLIED_PORTERDUFF;
  material.onBindObservable.add(mesh=>{
    const {palette,clock,phase,intensity,ignition,detail}=mesh.metadata;
    const effect=material.getEffect();
    effect.setFloat4('motion',clock,phase,intensity,ignition);
    effect.setFloat4('gateCut',...transitPlane(mesh.parent));
    effect.setFloat3('plasma',...palette.plasma);
    effect.setFloat3('filament',...palette.filament);
    effect.setFloat2('quality',detail,palette.roughness);
  });
  // The tapered sheet and end disc fit the unit proxy. The disc's bounding
  // corners also enclose the side sheet at every camera angle.
  const data=new VertexData();
  data.positions=[-.5,0,0,.5,0,0,.05,0,1,-.05,0,1, -.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0];
  data.uvs=[0,0,0,0,0,0,0,0, 1,0,1,0,1,0,1,0];
  data.indices=[0,1,2,0,2,3, 4,5,6,4,6,7];
  // Create the shared geometry on first use. Keep its template off-scene
  // so making a factory never allocates hardware for distant contacts.
  let geometry;
  return (root,name,x,y,z,phase,palette)=>{
    const mesh=new Mesh(name,scene);
    if(geometry && !geometry.isDisposed())geometry.applyToMesh(mesh);
    else{
      data.applyToMesh(mesh);
      geometry=mesh.geometry;
    }
    mesh.parent=root;
    mesh.position.set(x,y,z);
    mesh.material=material;
    mesh.isPickable=false;
    mesh.metadata={palette,phase,clock:0,intensity:0,ignition:0,detail:0};
    mesh.setEnabled(false);
    return mesh;
  };
}

// Colour the actual collar geometry, so hull depth keeps the light on the
// adjacent metal at grazing angles. The scene owns one opaque alloy material.
export class DriveCowling extends MaterialPluginBase {
  constructor(material){
    super(material,'Drive cowling',170,{DRIVECOWL:false});
    this.registerForExtraEvents=true;
    this._enable(true);
  }
  prepareDefines(defines){defines.DRIVECOWL=true;}
  getUniforms(){return {externalUniforms:['cowlLight']};}
  hardBindForSubMesh(buffer,scene,engine,subMesh){
    subMesh.effect?.setFloat4('cowlLight',...subMesh.getMesh().metadata.cowlLight);
  }
  getCustomCode(stage){
    if(stage==='vertex')return {
      CUSTOM_VERTEX_DEFINITIONS:'varying float cowlFacing;',
      CUSTOM_VERTEX_MAIN_BEGIN:'#ifdef NORMAL\ncowlFacing=normal.y;\n#else\ncowlFacing=0.;\n#endif',
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:'uniform vec4 cowlLight; varying float cowlFacing;',
      CUSTOM_FRAGMENT_BEFORE_FOG:'color.rgb+=cowlLight.rgb*(.24+.76*smoothstep(-.36,.85,cowlFacing*cowlLight.w));',
    };
  }
}
