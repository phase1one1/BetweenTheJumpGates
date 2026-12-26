// A check of the staging, not a pilot: a ship moved by script at the speed, distance and share of sidestepping the log gives for the person,
// that never shoots. If it is hit far more than the person was, the staging or the game differs; if not, the difference is in the flying.
const TURN=60*Math.PI/180; // a fighter's turn, radians a second
export function createGhost(fight,random){
  const range=fight.movement.meanRange??1500,speed=fight.movement.meanSpeed,side=Math.min(.95,fight.movement.strafeSeconds/fight.seconds);
  let out=false,sign=1,turnAt=0,stepping=false,yaw=null,pitch=0;
  return function move(pilot,foes,time){
    const near=foes.filter(ship=>!ship.destroyed&&ship.hull>0).map(ship=>({ship,far:Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)})).sort((a,b)=>a.far-b.far)[0];if(!near)return;
    if(near.far<Math.max(fight.movement.minRange??0,range*.5))out=true;else if(near.far>range*1.5)out=false;
    const way=out?-1:1,dx=(near.ship.x-pilot.x)*way,dy=(near.ship.y-pilot.y)*way,dz=(near.ship.z-pilot.z)*way,to=Math.atan2(dx,dz),rise=Math.atan2(dy,Math.hypot(dx,dz));
    yaw??=pilot.yaw;const most=TURN/30,bend=Math.atan2(Math.sin(to-yaw),Math.cos(to-yaw));yaw+=Math.max(-most,Math.min(most,bend));pitch+=Math.max(-most,Math.min(most,rise-pitch));
    if(time>turnAt){stepping=random()<side;sign=random()<.5?-1:1;turnAt=time+.5+random();}
    const slip=stepping?90*sign:0;
    Object.assign(pilot,{yaw,pitch,vx:Math.sin(yaw)*Math.cos(pitch)*speed+Math.cos(yaw)*slip,vy:Math.sin(pitch)*speed,vz:Math.cos(yaw)*Math.cos(pitch)*speed-Math.sin(yaw)*slip,speed});
  };
}
