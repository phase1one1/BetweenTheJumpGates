// Runs in the page before the game: times frames, passes on the graphics card, draws and shader links. Read by frame-cost-edge.mjs.
(()=>{const P=WebGL2RenderingContext.prototype,G=window.__g={frames:null,seg:null,main:null,draws:0};
const label=new WeakMap(),shader=new WeakMap(),marks=[['strike ground','ring>.002'],['strike walls','coreLight'],['strike core','vec3 slag'],['strike beam','float strands'],['strike front','float within'],['strike rays','vUV.x*1.3'],['strike embers','ember(vHeat)'],['strike fires','vUV*2.6'],['strike puffs','vUV*2.3'],['strike slabs','vec3(.5,.44,.42)'],['strike sweep','(1.-abs(vUV.x))*(1.'],['hyper sky','swirl('],['hyper mist','uniform sampler2D puff'],['planet ground','groundMap'],['atmosphere','float column'],['nebula/milky way','sampleAt'],['sun-shadow maps','uniform vec4 cut'],['stars','gl_PointCoord'],['dust','gritShift'],['lit hulls','sunDepth'],['blur','BlurWeight'],['blur','texelSize'],['fxaa','FxaaPixelShader']];
const wrap=(n,f)=>{const o=P[n];P[n]=function(...a){return f.call(this,o,a);};};
wrap('shaderSource',function(o,a){const m=marks.find(([,k])=>a[1].includes(k));if(m)shader.set(a[0],m[0]);return o.apply(this,a);});
wrap('attachShader',function(o,a){const m=shader.get(a[1]);if(m&&!label.has(a[0]))label.set(a[0],m);return o.apply(this,a);});
wrap('linkProgram',function(o,a){G.links=(G.links??0)+1;return o.apply(this,a);});
window.__mark=function gfxMark(){const s=performance.now();while(performance.now()-s<30);return s;};
let prog=null,fbo=null,vp=[0,0],cur=null,q=null,gl=null,ext=null;
wrap('useProgram',function(o,a){prog=a[0];return o.apply(this,a);});
wrap('bindFramebuffer',function(o,a){fbo=a[1];return o.apply(this,a);});
wrap('viewport',function(o,a){vp=[a[2],a[3]];return o.apply(this,a);});
const close=()=>{if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);G.seg.push([cur,q]);q=null;cur=null;}};
function draw(o,a){G.draws++;if(G.seg&&this.canvas?.id==='space'){const n=(fbo?'target '+vp.join('x')+' ':'screen ')+((prog&&label.get(prog))||'other');
 if(n!==cur){gl=this;ext??=gl.getExtension('EXT_disjoint_timer_query_webgl2');close();q=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,q);cur=n;}
 (G.count[n]??=0);G.count[n]++;}return o.apply(this,a);}
for(const n of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])wrap(n,draw);
const raf=window.requestAnimationFrame.bind(window);
window.requestAnimationFrame=cb=>raf(function gfxFrame(t){const s=performance.now(),d=G.draws,l=G.links??0;let tq=null,c;
 if(G.total){c=document.querySelector('#space')?.getContext('webgl2');if(c){ext??=c.getExtension('EXT_disjoint_timer_query_webgl2');tq=c.createQuery();c.beginQuery(ext.TIME_ELAPSED_EXT,tq);}}
 try{cb(t);}finally{close();if(tq){c.endQuery(ext.TIME_ELAPSED_EXT);G.total.push(tq);}
 if(G.frames&&G.draws>d)G.frames.push([s,performance.now()-s,G.draws-d,(G.links??0)-l]);if(G.seg)G.segFrames+=G.draws>d?1:0;}});
G.start=m=>{G.frames=[];G.total=m==='total'?[]:null;G.seg=m==='seg'?[]:null;G.count={};G.segFrames=0;};
G.stop=async()=>{const f=G.frames,T=G.total,S=G.seg,count=G.count,n=G.segFrames;G.frames=G.total=G.seg=null;await new Promise(r=>setTimeout(r,600));
 const c=document.querySelector('#space').getContext('webgl2'),ms=x=>c.getQueryParameter(x,c.QUERY_RESULT_AVAILABLE)?c.getQueryParameter(x,c.QUERY_RESULT)/1e6:null;
 const gpu=(T??[]).map(ms).filter(x=>x!==null),seg={};for(const [k,x] of S??[]){const v=ms(x);if(v!==null)seg[k]=(seg[k]??0)+v;}
 for(const k in seg)seg[k]=[+(seg[k]/n).toFixed(3),+(count[k]/n).toFixed(1)];return JSON.stringify({f,gpu,seg});};
})();
