import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {hullBuilder,SIDES,ATLAS} from './original-hull-kit.js';

// Meridian, civilian shuttle. Metres, +Z forward. The continuous pressure case follows the
// simulation loft. Shoulders, dorsal services and exhausts occupy the existing overhangs.
const CASE=[
  [-14.85,2.94,-1.65,1.45,.53],[-12.8,4,-2,1.9,.8],[-8.5,5.34,-2,2.47,1.65],
  [-6,5.32,-1.95,2.48,1.8],[3.8,5.32,-1.95,2.48,1.8],[7.3,4.65,-1.7,1.8,1.38],
  [11,4.05,-1.55,1.22,1.05],[13.28,3.46,-1.43,.71,.64],
  [14.66,3.09,-1.31,.4,.43],[15.45,2.94,-1.2,.22,.32],
];
const plate=['hull','hull','grey','machinery','belly','machinery','grey','hull'];
const span=(x,r)=>[x-r,x+r];

function bridge(B){
  // Raised visor, with a projecting sun shield and a separate light behind each pane.
  B.prism(plate,[[5.4,1.66,1.63,2.58,.35],[8,2.06,1.4,2.44,.35],[11.85,1.83,.88,1.82,.19]],
    {caps:[null,'dark']});
  B.prism('hull',[[8,2.08,2.2,2.49,.1],[12.03,1.87,1.72,1.85,.05]]);
  for(const s of SIDES){
    B.box('glass',span(s*.88,.78),[1.18,1.71],[11.84,11.89]);
    B.box('windows',span(s*.88,.67),[1.39,1.62],[11.89,11.91]);
    B.box('machinery',span(s*1.55,1.1),[-.96,-.06],[15.42,15.56]);
    B.strip(ATLAS.grille,[s*1.55,-.5,15.57],[.9,0,0],[0,.32,0],[0,0,1]);
    B.box('windows',span(s*2.22,.24),[-.15,.005],[15.56,15.61]);
    // Twin lines hug the broadening cheeks. Leave the flank pads clear at z=6.5.
    for(const y of [-.84,-.55]){
      B.rod('machinery',[s*3.32,y,14.25],[s*4.14,y,11],.17);
      B.rod('machinery',[s*4.14,y,11],[s*4.61,y,8],.17);
    }
    for(const [x,z] of [[3.32,14.25],[4.14,11],[4.61,8]]){
      B.box('dark',span(s*x,.18),[-1.04,-.32],span(z,.18));
      B.box('grey',span(s*x,.2),[-.41,-.29],span(z,.17));
    }
    B.box('machinery',span(s*4.61,.21),[-1.38,-.68],[5.8,7.2]);
  }
  B.prism('machinery',[[12.8,.69,-1.65,-1,.14],[15.45,.51,-1.62,-.94,.1]]);
}

function radiator(B,s){
  // The chamfer forms a recessed duct. Each triangular web runs from its lower
  // sill up to the raised cowling with a bright strip along its exposed edge.
  const point=(u,z,h=0)=>[s*(3.52+u+h),2.48-u+h,z];
  const normal=[s,1,0];
  const rim=(u,v,z0,z1,h,mat)=>B.slab(mat,[point(u,z0,h),point(v,z0,h),point(v,z1,h),point(u,z1,h)],normal,.23,'machinery');
  B.prism(plate,[[-5.08,.52,2.12,2.58,.1,s*3.56],[-4.68,.56,2.09,3.09,.1,s*3.86],
    [3.41,.56,2.09,3.09,.1,s*3.86],[3.78,.53,2.07,2.49,.1,s*3.55]]);
  rim(1.57,1.8,-4.65,3.55,.08,'hull');
  for(let i=0;i<=6;i++){
    const z=-4.65+i*1.32;
    const crest=point(.18,z,.75),foot=point(1.66,z,.06);
    B.slab('dark',[point(.18,z),foot,crest],[0,0,1],.23,'grey');
    B.rod('hull',crest,foot,.15);
    if(i<6)rim(.98,1.46,z+.22,z+1.1,-.045,'machinery');
  }
  // Lower hull ribs step inwards under the cargo holds.
  for(const z of [-5.35,-3.45,-1.55,.35,2.25]){
    B.prism(plate,[[z,.4,-1.88,.43,.27,s*5.14],[z+1.54,.4,-1.88,.43,.27,s*5.14]]);
    B.box('dark',span(s*5.53,.12),[-1.34,.31],[z+.12,z+.45]);
    B.prism('machinery',[[z+.08,.32,-1.42,.2,.15,s*5.48],[z+.4,.32,-1.42,.2,.15,s*5.48]]);
    B.box('hull',span(s*5.76,.13),[-.49,-.27],[z+.06,z+.42]);
    B.box('belly',span(s*5.32,.29),[-1.75,-1.26],[z+.41,z+1.54]);
  }
  B.sideQuad('atlas',s*5.55,[-3,-2.06],[-.94,-.14],s,ATLAS.cargoDoor);
  B.box('machinery',span(s*5.38,.28),[.3,.7],[-5.7,3.4]);
  B.sideQuad('atlas',s*5.67,[-2,1.1],[.32,.68],s,ATLAS.regMeridian);
  B.box(s<0?'navRed':'navGreen',span(s*5.61,.12),[.59,.8],[2.9,3.22]);
}

function serviceDeck(B){
  // Long saddle with a recessed raceway on either side of the central access panels.
  B.prism(k=>k===0?'machinery':'grey',[
    [-12.2,1.92,1.62,2.95,.32],[-9.6,2.3,2.2,3.5,.4],[3.7,2.27,2.22,3.14,.36],
    [6.6,1.88,1.76,2.81,.27],[8.4,1.54,1.55,2.39,.2],
  ]);
  B.prism(plate,[[-12.75,1.36,1.67,3.15,.25],[-10.9,1.26,2.7,3.8,.22],
    [-8.4,.93,3.3,3.96,.18],[-7.65,.83,3.25,3.66,.15]]);
  B.strip(ATLAS.grille,[0,3.893,-9.64],[.76,0,0],[0,.067,1.05],[0,1,0]);
  for(const z of [-7.6,-5.52,-3.44,-1.36]){
    const y=3.5-(z+9.6)*.027;
    B.prism(plate,[[z,.8,y-.1,y+.45,.13],[z+1.93,.8,y-.2,y+.4,.13]]);
    B.box('machinery',[-.38,.38],[y+.39,y+.55],[z+.27,z+.57]);
  }
  for(const s of SIDES){
    // Two pipes jog inboard together, then slope down behind the bridge.
    for(const d of [-.19,.19]){
      const path=[[1.49,3.66,-9],[1.49,3.36,1.1+d],[.78,3.32,1.81+d],[.78,3.22,3.72],[.78,2.79,7.1]]
        .map(([x,y,z])=>[s*(x+d),y,z]);
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],axis=b.map((v,j)=>v-a[j]);
        B.lathe('machinery',a,axis,[[-.07,.14],[Math.hypot(...axis)+.07,.14]],8);
      }
    }
    for(const [x,y,z] of [[1.49,3.66,-9],[1.49,3.51,-4.45],[1.49,3.38,.36],[.78,3.27,2.83],[.78,2.8,7.06]]){
      B.box('dark',span(s*x,.43),[y-.32,y+.22],span(z,.2));
      B.box('grey',span(s*x,.32),[y+.21,y+.26],span(z,.13));
    }
    B.topQuad('atlas',span(s*2.88,.43),2.49,[-5.68,-2.8],ATLAS.grille);
    B.box('hull',span(s*2.87,.43),[2.44,2.57],[-2.55,2.46]);
  }
}

function stern(B){
  // Narrow gaps between the two shoulder fairings and the loading ramp expose
  // the drive collars. Red service panels repeat the nose band in the chase view.
  B.prism(plate,[[-15.32,2.66,-1.62,1.5,.53],[-14.4,2.88,-1.8,1.74,.57],[-12.2,2.71,-1.78,2.3,.48]],
    {caps:['machinery',null]});
  B.prism('dark',[[-15.38,2.11,-1.25,1.25,.35],[-15.3,2.24,-1.34,1.32,.36]]);
  B.strip(ATLAS.grille,[0,.8,-15.4],[-1.72,0,0],[0,.28,0],[0,0,-1]);
  B.strip(ATLAS.hazard,[0,-1.05,-15.4],[-1.76,0,0],[0,.1,0],[0,0,-1]);
  for(const x of [-1.12,0,1.12])B.bell(x,-.19,-15.38,.46,{len:.42,sides:12});
  for(const s of SIDES){
    const cx=s*4.33;
    const pod=[[-15,1.46,-1.58,1.54,.57],[-14.15,1.65,-1.69,2.64,.55],
      [-11.85,1.6,-1.7,2.85,.58],[-11.12,1.57,-1.69,2.89,.55],
      [-8.55,1.45,-1.64,2.69,.51],[-8.44,1.25,-1.48,2.46,.46],[-7.98,1.25,-1.48,2.46,.46],
      [-7.88,1.48,-1.63,2.77,.46],[-6.2,1.32,-1.51,2.56,.52],[-5.14,.8,-1.16,1.85,.38]];
    B.prism((k,i)=>i===2||i===0&&[0,1,7].includes(k)?'red':i===5?'dark':i===8?'machinery':plate[k],
      pod.map(row=>[...row,cx]),{caps:['dark','machinery']});
    B.lathe('machinery',[cx,-.14,-15],[0,0,-1],[[0,1.32],[.19,1.32],[.33,1.18,'grey'],[.33,1],[.07,.95,'dark']],16);
    B.bell(cx,-.14,-15,1,{len:.8});
    B.prism('machinery',[[-14.29,.8,2.1,2.78,.14,cx],[-13.8,.88,2.45,3.06,.15,cx],
      [-9.8,.88,2.45,3.06,.15,cx],[-8.88,.79,2.39,2.77,.15,cx]]);
    B.topQuad('dark',span(cx,.68),3.07,[-13.68,-9.91]);
    for(let j=0;j<8;j++)B.box('grey',span(cx,.63),[3.06,3.17],span(-13.47+j*.47,.11));
    B.box('red',span(cx,.61),[1.09,1.47],[-15.07,-14.91]);
    B.box('windows',span(cx,.28),[1.22,1.33],[-15.09,-15.07]);
    for(const z of [-13.86,-12.79,-10.21,-9.14]){
      B.box('machinery',span(s*5.78,.21),[-.84,1.78],[z,z+.31]);
    }
    B.box('dark',span(s*5.70,.14),[-.85,1.68],[-7.82,-6.4]);
    B.sideQuad('atlas',s*5.86,[-7.74,-6.48],[-.7,1.56],s,ATLAS.grille);
    B.rod('grey',[s*2.28,-1.04,-15.4],[s*2.28,.91,-15.4],.17);
    B.box('grey',span(s*2.65,.28),[1.47,1.89],[-14.05,-11.94]);
  }
}

export function buildMeridian(scene,F){
  const B=hullBuilder();
  B.prism((k,i)=>{
    if(i===7)return 'red';
    if(i===3&&(k===1||k===7))return 'dark';
    return plate[k];
  },CASE,{caps:['machinery','grey']});
  bridge(B);
  for(const s of SIDES)radiator(B,s);
  serviceDeck(B);
  stern(B);
  // Share the existing panel map. Only the template gets this painted finish.
  const red=new StandardMaterial('Meridian vermilion plating',scene);
  red.diffuseTexture=F.hull.diffuseTexture;
  red.diffuseColor.set(1.34,.26,.16);
  red.specularColor.copyFrom(F.hull.specularColor);
  return B.build(scene,'Meridian',{...F,red});
}
