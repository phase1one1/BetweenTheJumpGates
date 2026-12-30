import {makeStationBuilder,seeded,vadd,vsub,vscale,vunit,vcross} from './station-kit.js';
import {yedorMaterials} from './minbar-mineral.js';
import {makeArcades} from './minbar-arcades.js';
import {stepped} from './build-queue.js';

// Yedor Delegation Anchorage. Twinned crystals grow on three oblique axes. The
// longer twin carries the great hall, the shorter pair cradle the +Z portico.
export const buildMinbarHero=stepped(function*(scene,root,material){
  const B=makeStationBuilder(scene),m=yedorMaterials(scene,material),r=seeded(2263);
  const {rib,sweep,hall,dock,bridge}=makeArcades(B,root,m);

  yield;
  // Uneven hexagonal prisms with fractured shoulders and asymmetric terminations.
  // Use the same axes along a growth so its long polished faces survive the breaks.
  function growth(a,b,w,d,phase=0){
    const axis=vsub(b,a),u=vunit(vcross(axis,[0,0,1])),v=vcross(vunit(axis),u);
    const pts=[a],faces=[],n=7,angles=Array.from({length:n},(_,i)=>phase+(i+r()*.26)*Math.PI*2/n);
    const rings=[[.18,.67,.17],[.43,1,.09],[.69,.86,.08],[.82,.59,.13]];
    for(const [j,[t,size,skew]] of rings.entries()){
      for(let i=0;i<n;i++){
        const angle=angles[i]+j*.035,f=size*(.9+.17*r()),o=vadd(a,vscale(axis,t+skew*(r()-.5)));
        pts.push(vadd(o,vadd(vscale(u,w*Math.cos(angle)*f),vscale(v,d*Math.sin(angle)*f))));
        const k=j*n+1+i,l=j*n+1+(i+1)%n;
        if(!j)faces.push([0,k,l]);
        else if(r()>.5)faces.push([k,l,k-n],[l,l-n,k-n]);
        else faces.push([k,l,l-n],[k,l-n,k-n]);
        if(j===rings.length-1)faces.push([k,l,1+n*rings.length]);
      }
    }
    pts.push(b);B.tris(root,m.crystal,pts,faces,vscale(vadd(a,b),.5),143);
  }
  for(const crystal of [
    [[222,-184,34],[-177,235,13],76,74,.46],
    [[174,-108,88],[-87,191,16],40,37,.32],
    [[111,-161,5],[-163,111,-68],43,39,.8],
    [[194,147,11],[-161,-99,-36],57,61,.33],
    [[151,123,-23],[-51,-79,-88],40,38,.1],
    [[-172,-64,111],[76,42,-138],60,48,.81],
    [[-24,112,-180],[43,-85,86],60,58,.3],
    [[95,25,-152],[-121,-86,57],36,43,.6],
    [[-153,90,91],[93,-71,47],35,27,.13],
    [[173,-91,146],[-52,32,35],34,30,.78],
    [[-155,-57,143],[42,-50,34],40,35,.42],
    [[-57,125,46],[69,-35,66],34,29,.26],
    [[77,63,94],[-72,-110,-43],29,32,.79],
    [[-27,-136,-43],[44,54,5],34,27,.3]
  ])growth(...crystal);

  yield;
  // Load-bearing sweeps split around the galleries and return into the quartz.
  rib([[202,-160,45,.2],[65,10,143,16],[-142,-60,137,10],[-163,211,16,.15]]);
  bridge([[144,-91,115,.15],[69,-78,131,5],[-75,-106,99,6],[-167,-67,108,.18]],
    [[144,-91,115,.15],[58,-113,119,2.4],[-76,-132,82,2.6],[-167,-67,108,.18]],9);
  yield;
  rib([[-168,-65,111,.16],[-30,-14,166,12],[140,-103,120,13],[179,132,12,.14]]);
  bridge([[187,138,13,.15],[75,23,83,9],[-76,28,145,10],[-162,201,8,.18]],
    [[187,138,13,.15],[70,67,82,3],[-50,72,116,3],[-162,201,8,.18]],10);
  yield;
  rib([[110,-107,42,2],[154,-38,23,12],[147,123,-68,12],[26,174,-49,.15]]);
  rib([[-122,130,-26,.13],[-188,2,-70,12],[-97,-102,-93,15],[96,-124,1,.18]]);
  yield;
  rib([[-32,109,-171,.25],[54,47,-190,12],[151,5,-91,11],[161,94,5,.25]]);
  rib([[156,-85,32,.25],[79,-29,-164,17],[-42,20,-174,10],[-125,163,-61,.25]]);
  rib([[42,-113,-11,2],[-86,-177,32,9],[-165,-15,71,11],[-124,94,56,.2]]);
  yield;
  for(const p of [
    [[142,-94,102,.2],[85,-37,117,10],[122,21,101,7],[141,76,65,.2]],
    [[-118,112,33,.1],[-63,54,102,7],[-62,-34,125,8],[-115,-56,97,.1]],
    [[74,6,94,.1],[139,4,91,7],[132,79,64,5],[125,153,21,.1]],
    [[-41,-63,96,.1],[-86,-54,109,8],[-111,-78,62,6],[-105,-121,3,.1]],
    [[-105,73,54,.1],[-83,76,62,7],[-65,95,46,6],[-67,147,1,.1]],
    [[110,-89,96,.1],[68,-58,96,7],[35,-93,75,6],[32,-139,14,.1]]
  ])sweep(p);
  yield;
  hall([-59,34,105],-.21,32,77,62,13);
  yield;
  hall([77,4,99],.48,34,61,62,13);
  yield;
  hall([-74,-49,128],-.36,26,43,62,11);
  yield;
  hall([41,-76,113],.18,27,40,62,11);
  yield;
  hall([106,-34,21],1.37,41,69,60,15);
  yield;
  hall([-106,-14,-32],-1.76,37,67,57,15);
  yield;
  hall([8,1,-119],3.32,43,74,62,15);
  yield;
  hall([49,-53,-83],2.48,26,47,61,11);
  yield;
  // The great branching arch climbs from the lower tongue to the high choir.
  rib([[156,-87,112,.1],[43,20,125,12],[-116,-16,99,13],[-78,174,44,.1]]);
  bridge([[124,-58,94,.25],[42,1,106,9],[42,87,100,5],[29,183,35,.1]],
    [[124,-58,94,.25],[57,-14,104,2],[61,58,87,2.5],[29,183,35,.1]],6);
  yield;
  rib([[-50,36,94,.1],[-111,45,92,10],[-141,100,43,6],[-133,179,18,.2]],24);
  bridge([[-35,30,116,.1],[-113,17,121,12],[-130,155,70,6],[-121,214,42,.12]],
    [[-35,30,116,.1],[-128,-40,102,3],[-156,124,65,3],[-121,214,42,.12]],7);
  yield;
  B.at(undefined,[0,0,16],1,dock);
  return {meshes:yield* B.buildSteps(),rotating:[],animate(t){m.guide.emissiveColor.g=.82+.16*Math.sin(t*2.6);},
    detail:{target:[0,6,146],dir:[.24,.11,1],dist:116}};
});
