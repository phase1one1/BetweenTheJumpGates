// Route tests run the production HUD, input, room and flight simulation. This camera
// projects authoritative positions for those tests without allocating WebGL models.
export function createFlightScene(canvas,frame) {
  let pilot;
  function project(point) {
    const dx=point.x-pilot.x,dy=point.y-pilot.y,dz=point.z-pilot.z;
    const y=Math.cos(pilot.yaw),s=Math.sin(pilot.yaw),p=Math.cos(pilot.pitch),q=Math.sin(pilot.pitch);
    const right=dx*y-dz*s,forward=dx*s+dz*y,up=dy*p-forward*q,depth=dy*q+forward*p;
    const roll=pilot.roll || 0,c=Math.cos(roll),r=Math.sin(roll);
    const scale=canvas.clientHeight/(2*Math.tan(.4)*Math.max(.1,Math.abs(depth)));
    return {x:canvas.clientWidth/2+(right*c+up*r)*scale,y:canvas.clientHeight/2-(up*c-right*r)*scale,behind:depth<=0};
  }
  function draw(){
    if(pilot)frame(project,canvas.clientWidth,canvas.clientHeight,{x:canvas.clientWidth/2,y:canvas.clientHeight/2});
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
  return {update(state,id){pilot=state.pilots.find(p=>p.id===id);},setPreviewHull(){},setResolution(){},setCamera(){},resetMotion(){},input(){},pickContact(){return null;}};
}
