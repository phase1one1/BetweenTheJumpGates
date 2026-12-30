import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {canvasTexture} from './hull-canvas.js';
import {seeded} from './station-kit.js';

// An opaque optical illusion. Two different depths of inclusions slide against each
// other as a pilot passes the crystal. No transparent sort, second pass or environment map.
const vertexSource=`
precision highp float;
attribute vec3 position,normal;
attribute vec2 uv;
uniform mat4 worldViewProjection,worldView;
varying vec3 p,n,eye;
varying vec2 plane;
void main(){
  p=position;
  n=mat3(worldView)*normal;
  eye=-(worldView*vec4(position,1.)).xyz;
  plane=uv;
  gl_Position=worldViewProjection*vec4(position,1.);
}`;
const fragmentSource=`
precision highp float;
varying vec3 p,n,eye;
varying vec2 plane;
uniform sampler2D faults;
void main(){
  vec3 N=normalize(n),V=normalize(eye),R=reflect(-V,N);
  float grazing=pow(1.-abs(dot(N,V)),3.);
  vec2 q=plane+N.xy*.067;
  vec3 nearLayer=texture2D(faults,q).rgb;
  vec3 deep=texture2D(faults,q*.54+R.xy*.044+.37).rgb;
  // Broad cleavage faces are calm. Only splintered bands scatter the small highlights.
  float broken=smoothstep(.26,.54,deep.r+.13*sin(.037*p.y+.025*p.x)-.08*N.y);
  nearLayer=mix(vec3(.31,.35,.015),nearLayer,.16+.84*broken);
  deep.b*=.21+.79*broken;
  float hue=.5+.27*sin(dot(p,vec3(.024,.012,.015)))+.23*sin(p.z*.032-p.y*.03)+.22*N.x;
  vec3 dark=mix(vec3(.035,.05,.19),vec3(.15,.036,.23),hue);
  vec3 body=mix(vec3(.07,.27,.74),vec3(.47,.14,.71),hue);
  vec3 glow=mix(vec3(.37,.85,1.),vec3(1.,.62,1.),hue);
  float flash=abs(dot(R,normalize(vec3(.33,.8,-.42))));
  float rim=pow(max(0.,1.-abs(flash-.53)),14.);
  float fire=pow(max(0.,dot(R,normalize(vec3(-.58,.62,-.54)))),24.);
  float prism=abs(dot(N,normalize(vec3(.43,.82,-.28))));
  float depth=.10+.39*prism+.27*R.y+.60*(nearLayer.r-.4)+.58*(deep.g-.4);
  vec3 colour=dark+body*max(.02,depth);
  colour+=glow*(deep.b*.42+nearLayer.b*.41+rim*.34+grazing*.36);
  colour+=vec3(.83,.88,1.)*(fire*.76+nearLayer.b*deep.b+.15*pow(nearLayer.r,4.));
  gl_FragColor=vec4(colour,1.);
}`;

// Colour channels store independent cleavage planes, diffused colour pockets and
// narrow chips. All marks wrap at the tile edge, including the large buried planes.
function* inclusions(ctx,w,h){
  const r=seeded(15804);
  ctx.fillStyle='#595808';ctx.fillRect(0,0,w,h);
  for(let i=0;i<2700;i++){
    if(i%450===0)yield;
    const x=r()*w,y=r()*h,L=(i<160?120+i%8*38:i<690?30+r()*120:5+r()*52);
    const a=[-.93,.49,-.34,1.29][i%4]+(r()-.5)*.6;
    const dx=L*Math.cos(a),dy=L*Math.sin(a),s=(.025+r()**2*.58)*(r()>.5?1:-1);
    const t=r(),j=r(),bright=i>155&&r()>.72,c=Math.floor(r()*255);
    const ink=bright?'215,229,255':c+','+Math.floor(r()*255)+',18';
    for(const u of [x,x<w/2?x+w:x-w])for(const v of [y,y<h/2?y+h:y-h]){
      if(u< -L*1.3||v< -L*1.3||u>w+L*1.3||v>h+L*1.3)continue;
      const g=ctx.createLinearGradient(u,v,u+dx,v+dy);
      g.addColorStop(0,'rgba('+ink+',0)');g.addColorStop(1,'rgba('+ink+','+(.18+j*.60)+')');
      ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(u+dx,v+dy);ctx.lineTo(u+t*dx-s*dy,v+t*dy+s*dx);ctx.closePath();
      ctx.fillStyle=g;ctx.fill();
      if(bright){ctx.strokeStyle='rgba(240,247,255,.29)';ctx.lineWidth=.5+j;ctx.stroke();}
    }
  }
}

const cache=new WeakMap();
export function yedorMaterials(scene,material){
  if(cache.has(scene))return cache.get(scene);
  const crystal=new ShaderMaterial('Yedor • twinned quartz',scene,{vertexSource,fragmentSource},{
    attributes:['position','normal','uv'],uniforms:['worldViewProjection','worldView'],samplers:['faults']
  });
  crystal.setTexture('faults',canvasTexture(scene,'Yedor • cleavage layers',1024,1024,inclusions,true));
  const finish=(name,diffuse,emission,specular,power=42)=>{
    const m=material('Yedor • '+name,diffuse,emission,specular);m.specularPower=power;return m;
  };
  const m={
    crystal,
    pearl:finish('moon silver','#625c72','#211f35','#928da9',32),
    edge:finish('polished lips','#80768b','#362e43','#c4bed0',54),
    shadow:finish('oxidised flutes','#28263f','#0b0e21','#5a5c94'),
    gold:finish('pale electrum','#806148','#3b2820','#c8b394'),
    void:finish('bay lining','#161831','#08091c','#435a9e'),
    lamp:finish('clerestory light','#663e14','#db9961','#997356'),
    ice:finish('ice light','#526492','#537bd0','#b6baff'),
    guide:finish('berth guides','#89ffff','#61eaff','#b5ffff')
  };
  // Baked light falloff for the deep lancet glass, shared by all eight halls.
  m.glass=finish('opal lightwells','#100e26','#04020a','#261f4e');
  m.glass.emissiveTexture=canvasTexture(scene,'Yedor • opal lancets',256,512,(ctx,w,h)=>{
    const g=ctx.createRadialGradient(w*.52,h*.89,3,w*.5,h*.75,h*.67);
    for(const [t,c] of [[0,'#ffc57c'],[.17,'#fab590'],[.5,'#7c65bb'],[1,'#161033']])g.addColorStop(t,c);
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    const r=seeded(9425);
    for(let i=0;i<180;i++){
      ctx.strokeStyle=i%3?'#bcdbff1e':'#2c1b5329';ctx.lineWidth=r()*2;
      ctx.beginPath();ctx.moveTo(r()*w,h);ctx.quadraticCurveTo(r()*w,h*.46,w*.5,0);ctx.stroke();
    }
  },false);
  // Rows of inhabited rooms on the vault sides. The lamps and dark spacers are
  // baked as a strip so they mip down cleanly beyond the docking distance.
  m.frieze=finish('vault galleries','#282339','#0c0810','#555174');
  m.frieze.emissiveTexture=canvasTexture(scene,'Yedor • recessed colonnades',1024,128,(ctx,w,h)=>{
    const r=seeded(9147);
    ctx.fillStyle='#080916';ctx.fillRect(0,0,w,h);
    for(let i=0;i<32;i++){
      const x=i*32+16;
      ctx.fillStyle=i%8<5?'#312947':'#20223b';ctx.fillRect(x-15,6,30,114);
      for(let j=0;j<2;j++){
        const y=55+j*54;
        ctx.fillStyle=r()<.22?'#463e57':r()>.3?'#eca76a':'#8597ec';
        ctx.beginPath();ctx.moveTo(x-8,y);ctx.lineTo(x-8,y-19);ctx.quadraticCurveTo(x-7,y-32,x,y-43);
        ctx.quadraticCurveTo(x+7,y-32,x+8,y-19);ctx.lineTo(x+8,y);ctx.fill();
        ctx.fillStyle='#141630';ctx.fillRect(x-1,y-28,2,30);
      }
    }
    for(const y of [2,59,115]){ctx.fillStyle='#9b7a55';ctx.fillRect(0,y,w,2);}
  },true);
  cache.set(scene,m);return m;
}
