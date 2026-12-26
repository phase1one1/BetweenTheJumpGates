import {finishTexture} from './surface-finishes.js';
import {seeded} from './body-strike-layout.js';
import {palaceLayout} from '../../packages/sim/palace-site.mjs';
import {avenues,built,inPrecinct,landFar,landNear,palaceHouses,plazas,quay,ripple} from './palace-city.mjs';

// Every painted surface of the palace and its capital (palace-court.js): ground, lights, walls, roofs. Square maps seen from above use
// `area` {x, z, span}: the middle and width in metres, with +z at the bottom of the canvas (uvOf turns a place into its texture point).
export const CITY={x:-20,z:-140,span:2100},BEYOND={x:0,z:0,span:5000},PRECINCT={x:palaceLayout.pad.x,z:-112,span:520};
export const uvOf=({x,z,span},px,pz)=>[.5+(px-x)/span,.5-(pz-z)/span];
const step=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function plan(scene,name,area,size){
  const texture=finishTexture(scene,name,size,size),c=texture.getContext(),k=size/area.span;
  c.setTransform(k,0,0,k,size/2-area.x*k,size/2-area.z*k);
  return {texture,c,size,done(){c.setTransform(1,0,0,1,0,0);texture.update();return texture;}};
}
function glowSpot(color){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const c=canvas.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,`rgba(${color},1)`);g.addColorStop(.25,`rgba(${color},.42)`);g.addColorStop(1,`rgba(${color},0)`);
  c.fillStyle=g;c.fillRect(0,0,64,64);return canvas;
}
const spot=(c,image,x,z,radius,alpha)=>{c.globalAlpha=alpha;c.drawImage(image,x-radius,z-radius,2*radius,2*radius);c.globalAlpha=1;};
const line=(c,points)=>{c.beginPath();points.forEach(([x,z],i)=>i?c.lineTo(x,z):c.moveTo(x,z));c.stroke();};
function along(points,gap,visit){
  let left=gap/2;
  for(let i=1;i<points.length;i++){const [a,b]=[points[i-1],points[i]],length=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
    let t=left;for(;t<length;t+=gap)visit(a[0]+dx*t,a[1]+dz*t,dx,dz);left=t-length;}
}

// The lane a house stands on, and the cross lane at the end of its block.
const lanesOf=h=>{if(h.plaza)return [];const c=Math.cos(h.turn),s=Math.sin(h.turn),place=(u,v)=>[h.x+u*c+v*s,h.z-u*s+v*c],a=h.width/2+1.5,b=h.depth/2+3.2;return [[place(-a,b),place(a,b)],...(h.corner?[[place(h.corner*(a+2),b),place(h.corner*(a+2),-h.depth/2-1)]]:[])];};

/** Country, coast, streets and house shadows: opaque round the city, fading into the painted globe, clear at sea. */
export function paintLand(scene){
  const {texture,c,size,done}=plan(scene,'Palace city ground',CITY,2048),small=document.createElement('canvas'),n=480;small.width=small.height=n;
  const s=small.getContext('2d'),image=s.createImageData(n,n),px=image.data;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=CITY.x+(i/n-.5)*CITY.span,z=CITY.z+(j/n-.5)*CITY.span,wave=ripple(x,z),land=landNear(x,z);
    // Fields and woods: patches in the greens the globe itself has here.
    const patch=Math.sin(Math.floor((x+z*.3)/46)*12.9+Math.floor((z-x*.3)/34)*78.2)*.5+.5,wood=step(.1,.5,Math.sin(x*.009+1.7)*Math.sin(z*.011-.6)+.25*wave);
    let color=mix(mix([68,70,40],[84,80,48],patch),[32,43,30],wood*.85);
    color=mix(color,[60,54,45],Math.min(1,built(x,z)*1.5)*.86);// the town's own ground
    if(inPrecinct(x,z,24))color=mix(color,patch>.5?[46,58,34]:[38,50,31],inPrecinct(x,z,16)?.9:.6);// the park under the palace walls
    color=mix(color,[126,114,86],step(.74,.55,land)*.8);
    const shore=step(.44,.56,land),shallow=step(.02,.46,land)*(1-shore)*.42,fade=1-step(640,960,Math.hypot((x+20)*.92,(z+110)*1.12));
    if(shore<1)color=mix([44,116,122],color,shore);
    const k=4*(j*n+i);px[k]=color[0]+9*wave;px[k+1]=color[1]+9*wave;px[k+2]=color[2]+6*wave;px[k+3]=255*fade*Math.min(1,shore*.94+shallow);
  }
  s.putImageData(image,0,0);
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,size,size);c.drawImage(small,0,0,size,size);
  const k=size/CITY.span;c.setTransform(k,0,0,k,size/2-CITY.x*k,size/2-CITY.z*k);
  const dust=glowSpot('78,70,57');for(const h of palaceHouses())spot(c,dust,h.x,h.z,20,.6);
  c.lineCap=c.lineJoin='round';
  c.strokeStyle='#7b705b';c.lineWidth=3.4;for(const h of palaceHouses())for(const ends of lanesOf(h))line(c,ends);
  for(const [half,points] of avenues){c.strokeStyle='#3d382f';c.lineWidth=half*2+3;line(c,points);c.strokeStyle='#7b705b';c.lineWidth=half*2-2;line(c,points);c.strokeStyle='#4f5233';c.lineWidth=2.2;line(c,points);}
  for(const {x,z,radius} of plazas)for(const [k,color] of [[1.04,'#3d382f'],[.97,'#857a62'],[.8,'#4a5232'],[.62,'#857a62'],[.5,'#5a2a30'],[.46,'#857a62']]){c.fillStyle=color;c.beginPath();c.arc(x,z,radius*k,0,7);c.fill();}
  // The landing stage: paving from the sea terrace to the water.
  c.fillStyle='#625948';for(let x=-108;x<132;x+=4)for(let z=112;z<175&&landNear(x,z)>.54;z+=4)c.fillRect(x,z,4.2,4.2);
  // The sun stands low over the sea, so every shadow runs inland.
  c.fillStyle='rgba(14,15,18,.42)';
  for(const h of palaceHouses()){c.save();c.translate(h.x,h.z);c.rotate(-h.turn);c.fillRect(-h.width/2-.8,-h.depth/2-.8,h.width+1.6,h.depth+1.6);c.restore();
    c.fillRect(h.x-h.width*.5,h.z-h.depth/2-h.height*1.3,h.width,h.height*.9);}
  c.strokeStyle='#2c2a26';c.lineWidth=6;for(const points of quay())line(c,points);
  c.strokeStyle='#8a7f68';c.lineWidth=3;for(const points of quay())line(c,points);
  // The last roads fade out with the ground they lie on.
  c.globalCompositeOperation='destination-in';c.save();c.translate(-20,-110);c.scale(1/.92,1/1.12);
  const edge=c.createRadialGradient(0,0,760,0,0,960);edge.addColorStop(0,'#000');edge.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=edge;c.fillRect(-2000,-2000,4000,4000);c.restore();
  texture.hasAlpha=true;return done();
}

/** Street light over the same ground, drawn as light only. */
export function paintLights(scene){
  const {c,done}=plan(scene,'Palace city lights',CITY,2048),half=CITY.span/2;
  c.fillStyle='#000';c.fillRect(CITY.x-half,CITY.z-half,CITY.span,CITY.span);c.globalCompositeOperation='lighter';
  const warm=glowSpot('255,176,92'),pale=glowSpot('255,214,150'),random=seeded(77);
  c.lineCap='round';c.strokeStyle='rgba(255,158,74,.13)';c.lineWidth=5;for(const h of palaceHouses())for(const ends of lanesOf(h))line(c,ends);
  for(const h of palaceHouses()){spot(c,warm,h.x,h.z,19,.12);const end=lanesOf(h)[0]?.[1];if(end&&random()>.3)spot(c,warm,end[0],end[1],3.6,.6+.4*random());}
  for(const [wide,points] of avenues){c.strokeStyle='rgba(255,170,84,.16)';c.lineWidth=wide*2.2;line(c,points);
    along(points,11,(x,z,dx,dz)=>{if(landNear(x,z)>.6)for(const side of [-1,1])spot(c,pale,x-dz*side*wide*.8,z+dx*side*wide*.8,3.1,.85);});}
  for(const {x,z,radius} of plazas){spot(c,warm,x,z,radius*1.5,.4);for(let i=0;i<14;i++)spot(c,pale,x+radius*.9*Math.cos(i*.4488),z+radius*.9*Math.sin(i*.4488),3.4,.9);}
  quay().forEach(([a,b],i)=>{if(i%3===0)spot(c,pale,(a[0]+b[0])/2,(a[1]+b[1])/2,3.4,.8);});
  return done();
}
/** Towns and coast roads beyond the city: points of light on the land the globe shows there. */
export function paintBeyond(scene){
  const {c,done}=plan(scene,'Palace country lights',BEYOND,1024),half=BEYOND.span/2,random=seeded(5150),warm=glowSpot('255,182,104');
  c.fillStyle='#000';c.fillRect(-half,-half,BEYOND.span,BEYOND.span);c.globalCompositeOperation='lighter';
  const towns=Array.from({length:44},()=>[(random()-.5)*4400,(random()-.62)*4000,40+110*random()]);
  const put=(x,z,radius,alpha)=>{if(landFar(x,z)>.75&&built(x,z)<.2){const away=1-step(1300,2350,Math.hypot(x,z));if(away>0)spot(c,warm,x,z,radius,alpha*away);}};
  for(const [x,z,wide] of towns){put(x,z,wide*1.5,.2);for(let i=0;i<wide*.8;i++){const a=random()*6.283,r=wide*random()**.7;put(x+r*Math.cos(a),z+r*Math.sin(a),7+5*random(),.5+.5*random());}}
  for(let i=0;i<towns.length;i++){const a=towns[i],b=towns.reduce((best,t)=>t!==a&&Math.hypot(t[0]-a[0],t[1]-a[1])<Math.hypot(best[0]-a[0],best[1]-a[1])?t:best,[1e6,1e6]);along([a,b],34,(x,z)=>put(x,z,7,.5));}
  for(const [,points] of avenues){const [a,b]=points.slice(-2),d=Math.hypot(b[0]-a[0],b[1]-a[1]);along([b,[b[0]+(b[0]-a[0])/d*900,b[1]+(b[1]-a[1])/d*900]],30,(x,z)=>put(x,z,8,.7));}
  // Fishing places all along the shore.
  for(let i=0;i<1500;i++){const x=(random()-.5)*4600,z=(random()-.5)*4600,land=landFar(x,z);if(land>.5&&land<.95)put(x,z,8,.75);}
  return done();
}
/** Burning quarters: fire in the streets round each centre {x, z, radius}, brightest in the middle; and the `palace`'s own burning places. */
export function paintEmbers(scene,centres,palace){
  const {c,done}=plan(scene,'Palace city embers',CITY,2048),half=CITY.span/2,random=seeded(66),red=glowSpot('255,72,16'),hot=glowSpot('255,150,58');
  c.fillStyle='#000';c.fillRect(CITY.x-half,CITY.z-half,CITY.span,CITY.span);c.globalCompositeOperation='lighter';
  for(const {x,z,radius} of centres)spot(c,red,x,z,radius*1.9,.5);
  for(const h of palaceHouses()){
    const near=Math.min(...centres.map(f=>Math.hypot(h.x-f.x,h.z-f.z)/f.radius));if(near>1.15)continue;
    spot(c,red,h.x,h.z,20,.34*(1.2-near));if(random()>.35+.4*near)spot(c,hot,h.x+(random()-.5)*14,h.z+(random()-.5)*14,5+8*random(),.85*(1.15-near));
  }
  for(const {x,z,radius} of palace){
    spot(c,red,x,z,radius*1.35,.42);spot(c,red,x,z,radius*.7,.26);
    for(let i=0;i<radius*1.5;i++){const a=random()*6.283,r=radius*.95*random()**.75;spot(c,hot,x+r*Math.cos(a),z+r*Math.sin(a),1.4+3.4*random(),.4+.5*random());}
  }
  return done();
}

// The precinct from above: paving, the sunburst that holds the landing pad, gardens, canals. One map for every terrace top.
export function paintPrecinct(scene){
  const {pad,terraces,galleries,hall}=palaceLayout,{c,done}=plan(scene,'Palace precinct',PRECINCT,2048),random=seeded(404);
  const rect=(color,x,z,w,d)=>{c.fillStyle=color;c.fillRect(x-w/2,z-d/2,w,d);},ring=(color,r,wide,x=pad.x,z=pad.z)=>{c.strokeStyle=color;c.lineWidth=wide;c.beginPath();c.arc(x,z,r,0,7);c.stroke();};
  rect('#75694f',PRECINCT.x,PRECINCT.z,PRECINCT.span,PRECINCT.span);
  for(const t of terraces){
    rect('#6f6550',t.x,t.z,t.width,t.depth);
    for(let x=t.x-t.width/2;x<t.x+t.width/2;x+=6)for(let z=t.z-t.depth/2;z<t.z+t.depth/2;z+=6){c.fillStyle=random()>.5?'rgba(255,240,205,.07)':'rgba(40,30,20,.09)';c.fillRect(x,z,5.8,5.8);}
    c.strokeStyle='#4b2a2a';c.lineWidth=1.4;c.strokeRect(t.x-t.width/2+4,t.z-t.depth/2+4,t.width-8,t.depth-8);
  }
  const lawn=(x,z,w,d)=>{rect('#857a5d',x,z,w+2,d+2);rect('#27311f',x,z,w,d);rect('#333f27',x,z,w-2.4,d-2.4);for(let i=0;i<w*d/9;i++){c.fillStyle=random()>.5?'rgba(70,82,44,.35)':'rgba(20,28,18,.35)';c.fillRect(x+(random()-.5)*(w-5),z+(random()-.5)*(d-5),2,2);}};
  // Clipped hedges in a pattern, with beds of wine-red flowers.
  const parterre=(x,z,w,d)=>{lawn(x,z,w,d);const n=Math.max(1,Math.round(w/d));for(let i=0;i<n;i++){const px=x+(i-(n-1)/2)*w/n,r=Math.min(w/n,d)/2-2;
    for(const [k,color,wide] of [[.95,'#1d2618',1.5],[.68,'#7b7156',1.2],[.5,'#1d2618',1.3]])ring(color,r*k,wide,px,z);c.strokeStyle='#7b7156';c.lineWidth=1.1;for(let a=0;a<4;a++){c.beginPath();c.moveTo(px+r*.5*Math.cos(a*1.571+.785),z+r*.5*Math.sin(a*1.571+.785));c.lineTo(px+r*1.35*Math.cos(a*1.571+.785),z+r*1.35*Math.sin(a*1.571+.785));c.stroke();}
    c.fillStyle='#5a1d2b';c.beginPath();c.arc(px,z,r*.3,0,7);c.fill();for(let a=0;a<8;a++){c.beginPath();c.arc(px+r*.82*Math.cos(a*.785),z+r*.82*Math.sin(a*.785),r*.09,0,7);c.fill();}}};
  const water=(x,z,w,d)=>{rect('#8f8464',x,z,w+3,d+3);rect('#17323c',x,z,w,d);rect('#1f4650',x,z,w-2.4,d-2.4);};
  // Forecourt: long rays of paler stone run from the pad to the edge of the terrace.
  const fore=terraces.find(t=>t.id==='forecourt');c.save();c.beginPath();c.rect(fore.x-fore.width/2+5,fore.z-fore.depth/2+5,fore.width-10,fore.depth-10);c.clip();
  for(let i=0;i<32;i++){c.fillStyle=i%2?'#8c8064':'#6a5f49';c.beginPath();c.moveTo(pad.x,pad.z);c.arc(pad.x,pad.z,150,i*Math.PI/16,(i+1)*Math.PI/16);c.fill();}
  for(const r of [50,66,84])ring('rgba(75,42,42,.75)',r,1.6);
  c.restore();
  ring('#a68242',37.5,1.6);
  for(let i=0;i<4;i++)for(let k=0;k<24;k++){c.fillStyle=(k+i)%2?'#837658':'#776a50';c.beginPath();c.moveTo(pad.x,pad.z);c.arc(pad.x,pad.z,34-i*7,k*Math.PI/12,(k+1)*Math.PI/12);c.fill();}
  c.fillStyle='#a07a34';for(let i=0;i<16;i++){c.save();c.translate(pad.x,pad.z);c.rotate(i*Math.PI/8);c.beginPath();c.moveTo(-1.9,9);c.lineTo(0,i%2?19:27);c.lineTo(1.9,9);c.fill();c.restore();}
  c.fillStyle='#a8823a';c.beginPath();c.arc(pad.x,pad.z,9,0,7);c.fill();c.fillStyle='#571c2c';c.beginPath();c.arc(pad.x,pad.z,7,0,7);c.fill();ring('#b48c42',33,.9);ring('#b48c42',4.6,.8);
  // Garden: a long canal between parterres.
  const mid=pad.x;water(mid,-222,16,112);ring('#a2946f',15,3,mid,-222);c.fillStyle='#1f4650';c.beginPath();c.arc(mid,-222,14,0,7);c.fill();rect('#a2946f',mid,-222,5,5);
  for(const side of [-1,1]){
    for(let i=0;i<4;i++)parterre(mid+side*54,-176-i*30.5,56,24);
    for(const [z,deep] of [[2,84],[-108,96]]){const x=mid+side*190,h=(deep-34)/2;for(const s of [-1,1])for(const t of [-1,1])parterre(x+s*22.5,z+t*(h/2+2),39,h-1);if(z===2)water(x,z,13,13);}
    lawn(mid+side*180,-232,114,126);for(let i=0;i<3;i++){c.strokeStyle='#7d7354';c.lineWidth=2;ring('#7d7354',18+i*17,2,mid+side*180,-232);}
    water(mid+side*121,80,6,84);parterre(mid+side*78,86,62,26);
  }
  return done();
}
/** The same paving after the bombardment: craters, soot and scattered stone round each place {x, z, radius}. */
export function paintScorched(scene,clean,places){
  const {c,done}=plan(scene,'Palace scorched precinct',PRECINCT,2048),half=PRECINCT.span/2,random=seeded(911),soot=glowSpot('10,8,8');
  c.drawImage(clean.getContext().canvas,PRECINCT.x-half,PRECINCT.z-half,PRECINCT.span,PRECINCT.span);
  c.fillStyle='rgba(24,20,20,.38)';c.fillRect(PRECINCT.x-half,PRECINCT.z-half,PRECINCT.span,PRECINCT.span);// ash over everything
  const crater=(x,z,r)=>{for(let i=0;i<4;i++)spot(c,soot,x,z,r*2.6,.9);for(let i=0;i<14;i++){const a=random()*6.283,far=r*(1.6+2.4*random());c.strokeStyle='rgba(12,10,10,.55)';c.lineWidth=.7+1.6*random();line(c,[[x+r*.5*Math.cos(a),z+r*.5*Math.sin(a)],[x+far*Math.cos(a),z+far*Math.sin(a)]]);}
    c.fillStyle='#0d0b0b';c.beginPath();c.arc(x,z,r*.7,0,7);c.fill();c.strokeStyle='#4a4238';c.lineWidth=r*.16;c.beginPath();c.arc(x,z,r*.8,0,7);c.stroke();};
  for(const {x,z,radius} of places){for(let i=0;i<5;i++)spot(c,soot,x,z,radius*1.9,.8);for(let i=0;i<3;i++){const a=random()*6.283;crater(x+radius*.8*Math.cos(a),z+radius*.8*Math.sin(a),3+3.5*random());}}
  for(const [x,z,r] of [[-42,-34,6],[60,-48,5],[-30,48,5.5],[88,20,6.5],[30,-190,6],[-70,-70,5],[190,-120,6],[-160,-90,6.5]])crater(x,z,r);
  for(let i=0;i<900;i++){c.fillStyle=random()>.5?'#5a5146':'#1c1918';c.fillRect(PRECINCT.x+(random()-.5)*500,PRECINCT.z+(random()-.5)*470,.6+1.5*random(),.6+1.5*random());}
  return done();
}
/** Lamplight on the terraces, as light only. */
export function paintPrecinctLights(scene){
  const {pad,terraces,galleries,hall}=palaceLayout,{c,done}=plan(scene,'Palace precinct lamplight',PRECINCT,1024),half=PRECINCT.span/2,warm=glowSpot('255,176,88');
  c.fillStyle='#000';c.fillRect(PRECINCT.x-half,PRECINCT.z-half,PRECINCT.span,PRECINCT.span);c.globalCompositeOperation='lighter';
  for(let i=0;i<20;i++){const a=(i+.5)*Math.PI/10;spot(c,warm,pad.x+34*Math.cos(a),pad.z+34*Math.sin(a),5,.7);}
  for(const g of [hall,...galleries]){const {x,z,width:w,depth:d}=g;for(const s of [-1,1]){along([[x-w/2,z+s*d/2],[x+w/2,z+s*d/2]],8,(px,pz)=>spot(c,warm,px,pz,6,.42));along([[x+s*w/2,z-d/2],[x+s*w/2,z+d/2]],8,(px,pz)=>spot(c,warm,px,pz,6,.42));}}
  for(const t of terraces)for(const s of [-1,1])along([[t.x-t.width/2+3,t.z+s*(t.depth/2-3)],[t.x+t.width/2-3,t.z+s*(t.depth/2-3)]],13,(x,z)=>spot(c,warm,x,z,4,.5));
  for(let z=-168;z>-280;z-=9)for(const s of [-1,1])spot(c,warm,pad.x+s*11,z,4,.6);
  return done();
}

// One bay of a palace wall: a round arch between half columns under a gold frieze. The arch is the only thing that gives light.
export function paintArcade(scene){
  const wall=finishTexture(scene,'Palace arcade',256,256),light=finishTexture(scene,'Palace arcade light',256,256),c=wall.getContext(),g=light.getContext();
  c.fillStyle='#463d30';c.fillRect(0,0,256,256);g.fillStyle='#000';g.fillRect(0,0,256,256);
  c.fillStyle='#4a4133';for(let y=60;y<256;y+=24)c.fillRect(0,y,256,2);
  const arch=(ctx,inset)=>{ctx.beginPath();ctx.moveTo(58+inset,256);ctx.lineTo(58+inset,128);ctx.arc(128,128,70-inset,Math.PI,0);ctx.lineTo(198-inset,256);ctx.closePath();};
  c.fillStyle='#5e523f';arch(c,-9);c.fill();c.fillStyle='#d9b37c';arch(c,0);c.fill();c.fillStyle='#2a1c10';c.fillRect(124,58,8,198);c.fillRect(58,150,140,5);
  const fade=g.createLinearGradient(0,60,0,256);fade.addColorStop(0,'#2c1a0b');fade.addColorStop(.55,'#6e451c');fade.addColorStop(1,'#a87437');
  g.fillStyle=fade;arch(g,5);g.fill();g.fillStyle='#120a04';g.fillRect(124,58,8,198);g.fillRect(58,150,140,5);
  const shaft=c.createLinearGradient(0,0,34,0);shaft.addColorStop(0,'#6f624c');shaft.addColorStop(1,'#443a2c');
  for(const x of [-17,239]){c.fillStyle=shaft;c.save();c.translate(x,0);c.fillRect(0,52,34,204);c.restore();}
  c.fillStyle='#6e4d1e';c.fillRect(0,0,256,36);c.fillStyle='#8c6628';c.fillRect(0,4,256,5);c.fillRect(0,28,256,5);
  c.fillStyle='#4a1622';for(let i=0;i<4;i++){c.beginPath();c.arc(32+i*64,18,6,0,7);c.fill();}
  wall.update();light.update();return {wall,light};
}
/** Gilded ribs, darker in the joints and toward the eaves. */
export function paintGilding(scene){
  const texture=finishTexture(scene,'Palace gilding',128,128),c=texture.getContext(),random=seeded(18);
  c.fillStyle='#b9b0a0';c.fillRect(0,0,128,128);
  for(let i=0;i<4;i++){const g=c.createLinearGradient(i*32,0,i*32+32,0);g.addColorStop(0,'#5d5344');g.addColorStop(.18,'#fff6e2');g.addColorStop(.6,'#c4b9a4');g.addColorStop(1,'#6b6050');c.fillStyle=g;c.fillRect(i*32,0,32,128);}
  for(let y=0;y<4;y++){c.fillStyle='rgba(40,28,10,.4)';c.fillRect(0,y*32,128,2);}
  for(let i=0;i<160;i++){c.fillStyle=`rgba(60,40,14,${.14*random()})`;c.fillRect(random()*128,random()*128,3,9);}
  texture.update();return texture;
}
export function paintTiles(scene){
  const texture=finishTexture(scene,'Palace roof tiles',128,128),c=texture.getContext(),random=seeded(9);
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){const v=random();c.fillStyle=`rgb(${74+26*v},${27+10*v},${30+10*v})`;c.fillRect(x*16,y*16,16,16);c.fillStyle='rgba(0,0,0,.35)';c.fillRect(x*16,y*16+13,16,3);c.fillRect(x*16,y*16,1.5,16);}
  texture.update();return texture;
}

// The houses' sheet: walls with lit windows in the top half, roofs and leaves below. Cells are [u0, v0, u1, v1].
const cell=(x,y,w,h)=>[(x+3)/512,1-(y+h-3)/512,(x+w-3)/512,1-(y+3)/512];
export const SHEET={walls:[cell(0,0,256,128),cell(256,0,256,128),cell(0,128,256,128)],tower:cell(256,128,256,128),
  flat:cell(0,256,128,128),tile:cell(128,256,128,128),court:cell(256,256,128,128),lamp:cell(128,384,64,64),gold:cell(384,256,128,128),leaf:cell(0,384,128,128)};
export function paintHouses(scene){
  const wall=finishTexture(scene,'Palace city houses',512,512),light=finishTexture(scene,'Palace city windows',512,512),c=wall.getContext(),g=light.getContext(),random=seeded(31);
  c.fillStyle='#544b3e';c.fillRect(0,0,512,512);g.fillStyle='#000';g.fillRect(0,0,512,512);
  const front=(x0,y0,across,floors,odds)=>{
    c.fillStyle='#5b5143';c.fillRect(x0,y0+118,256,10);c.fillStyle='#7a6d59';c.fillRect(x0,y0,256,7);
    const w=256/across,h=118/floors;
    for(let f=0;f<floors;f++){c.fillStyle='rgba(0,0,0,.16)';c.fillRect(x0,y0+8+f*h,256,2);for(let i=0;i<across;i++){
      const x=x0+(i+.5)*w,y=y0+12+f*h,ww=w*.34,hh=h*.62;c.fillStyle='#2b2620';c.beginPath();c.arc(x,y+ww/2+2,ww/2,Math.PI,0);c.rect(x-ww/2,y+ww/2+2,ww,hh-ww/2);c.fill();
      if(random()<odds){const v=.5+.5*random();g.fillStyle=`rgb(${255*v},${190*v},${104*v})`;c.fillStyle='#e8c48a';for(const ctx of [g,c]){ctx.beginPath();ctx.arc(x,y+ww/2+2,ww/2-1,Math.PI,0);ctx.rect(x-ww/2+1,y+ww/2+2,ww-2,hh-ww/2-1);ctx.fill();}}
    }}
  };
  front(0,0,6,2,.55);front(256,0,8,3,.5);front(0,128,5,2,.4);front(256,128,5,5,.5);
  c.fillStyle='#6f6552';c.fillRect(0,256,128,128);c.fillStyle='#5a5142';c.fillRect(0,256,128,9);c.fillRect(0,375,128,9);c.fillRect(0,256,9,128);c.fillRect(119,256,9,128);c.fillRect(30,290,22,16);c.fillStyle='#47505a';c.fillRect(76,330,18,14);
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){const v=random();c.fillStyle=`rgb(${70+26*v},${40+16*v},${34+14*v})`;c.fillRect(128+x*8,256+y*8,8,8);c.fillStyle='rgba(0,0,0,.3)';c.fillRect(128+x*8,256+y*8+6,8,2);}
  c.fillStyle='#343f27';c.fillRect(256,256,128,128);c.fillStyle='#6f6552';c.fillRect(300,300,40,40);
  c.fillStyle='#7a5a22';c.fillRect(384,256,128,128);for(let i=0;i<8;i++){c.fillStyle='#93702e';c.fillRect(384+i*16,256,7,128);}
  c.fillStyle='#ffffff';c.fillRect(128,384,64,64);g.fillStyle='#ffc06a';g.fillRect(128,384,64,64);
  for(let i=0;i<300;i++){c.fillStyle=['#2b3a22','#37482a','#222f1c'][i%3];c.fillRect(random()*120,384+random()*120,8,8);}
  wall.update();light.update();return {wall,light};
}
