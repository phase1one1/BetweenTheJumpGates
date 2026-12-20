// A recording 2D context for radar tests: logs every fill and stroke with the style, alpha and line width in force, and counts path calls.
export function recordingContext() {
  const log=[],counts={};
  let state={fillStyle:'',strokeStyle:'',globalAlpha:1,lineWidth:1};
  const stack=[];
  const count=name=>()=>{counts[name]=(counts[name]??0)+1;};
  const c={
    get fillStyle() {return state.fillStyle;},set fillStyle(v) {state.fillStyle=v;},
    get strokeStyle() {return state.strokeStyle;},set strokeStyle(v) {state.strokeStyle=v;},
    get globalAlpha() {return state.globalAlpha;},set globalAlpha(v) {state.globalAlpha=v;},
    get lineWidth() {return state.lineWidth;},set lineWidth(v) {state.lineWidth=v;},
    save() {stack.push({...state});},restore() {state=stack.pop() ?? state;},
    fill() {log.push({op:'fill',style:state.fillStyle,alpha:state.globalAlpha,width:state.lineWidth});},
    stroke() {log.push({op:'stroke',style:state.strokeStyle,alpha:state.globalAlpha,width:state.lineWidth});},
    clearRect() {},setLineDash() {},
  };
  for(const name of ['beginPath','moveTo','lineTo','closePath','arc','ellipse','rect']) c[name]=count(name);
  return {c,log,counts};
}
