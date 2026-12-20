import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration.js';
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex.js';

export function missileScale(progress,pixelsPerMetre){
  const t=Math.max(0,Math.min(1,(progress-.36)/.32));
  const pixels=39-13*t*t*(3-2*t);
  return Math.min(800,pixels/Math.max(.001,pixelsPerMetre));
}

export function createDeathCloudMissiles(B,scene){
  const material=new ShaderMaterial('Death Cloud missile alloy',scene,{
    vertexSource:`precision highp float;
      attribute vec3 position;
      attribute vec4 color;
      uniform mat4 viewProjection;
      #include<instancesDeclaration>
      varying vec4 face;
      varying float lengthwise;
      void main(){
        #include<instancesVertex>
        gl_Position=viewProjection*finalWorld*vec4(position,1.);
        face=color;
        lengthwise=position.z;
      }`,
    fragmentSource:`precision highp float;
      uniform float phase;
      varying vec4 face;
      varying float lengthwise;
      void main(){
        float edge=min(face.y,face.z);
        float pixel=clamp(max(fwidth(face.y),fwidth(face.z))*.66,.02,.23);
        float silver=1.-smoothstep(0.,pixel,edge);
        float glint=exp(-abs(lengthwise-(.07+.13*sin(phase*3.)))*25.);
        vec3 dark=vec3(.055,.064,.084)*(.56+face.a);
        vec3 alloy=mix(dark,vec3(.75,.82,.92),silver*(.77+.23*glint));
        gl_FragColor=vec4(alloy,1.);
      }`,
  },{attributes:['position','color'],uniforms:['world','viewProjection','phase']});
  material.backFaceCulling=false;
  const outline=[[.075,0,0],[0,.075,0],[-.075,0,0],[0,-.075,0]];
  function shape(mesh,length){
    const positions=[],colors=[],indices=[];
    for(const side of [-1,1])for(let i=0;i<outline.length;i++){
      const a=outline[i],b=outline[(i+1)%outline.length];
      const points=side>0?[[0,0,.5],a,b]:[[0,0,-.5],b,a];
      const shade=[.8,.26,.55,.39][(i+(side<0?1:0))%4];
      points.forEach((point,index)=>{
        positions.push(...point.map(value=>value*length));
        colors.push(Number(index===0),Number(index===1),Number(index===2),shade);
        indices.push(indices.length);
      });
    }
    // The color channels hold barycentric weights and a face shade.
    // Vertex alpha stays out of blending so the silhouettes remain opaque.
    Object.assign(new B.VertexData(),{positions,colors,indices}).applyToMesh(mesh);
    mesh.hasVertexAlpha=false;
    mesh.material=material;
    mesh.isPickable=false;
    return mesh;
  }
  const p=new B.Vector3(),d=new B.Vector3();
  return {
    make(){return shape(new B.Mesh('Death Cloud missile',scene),1);},
    styleSwarm(mesh){
      mesh.geometry?.releaseForMesh(mesh,true);
      shape(mesh,30);
      mesh.thinInstanceRefreshBoundingInfo(true);
    },
    pose(mesh,from,delta,progress){
      mesh.position.copyFrom(from).addInPlace(p.copyFrom(delta).scaleInPlace(progress));
      d.copyFrom(delta).normalize();
      mesh.lookAt(p.copyFrom(mesh.position).addInPlace(d),0,0,Math.PI/8);
      const camera=scene.activeCamera;
      if(camera){
        const view=camera.getViewMatrix();
        B.Vector3.TransformCoordinatesToRef(mesh.position,view,p);
        if(p.z<=camera.minZ){mesh.setEnabled(false);return;}
        B.Vector3.TransformNormalToRef(d,view,d);
        const pixelsPerMetre=360*camera.getProjectionMatrix().m[5]*
          Math.hypot(d.x-p.x/p.z*d.z,d.y-p.y/p.z*d.z)/p.z;
        mesh.scaling.setAll(missileScale(progress,pixelsPerMetre));
      }
      mesh.setEnabled(true);
    },
    frame(seconds,reduced){material.setFloat('phase',reduced?0:seconds);},
    dispose(){material.dispose();},
  };
}
