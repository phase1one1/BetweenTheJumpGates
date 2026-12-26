// What becomes of the battles the game announces: announced, followed, seen fighting, reached. A battle counts as seen fighting when the
// pilot's own view shows two or more of its ships large enough to make out, with a shot or a hit between them on the same screen.
import {page,VIEW} from './browser.mjs';
import {markRange} from './hands.mjs';
import {isCapitalHull} from '../../packages/sim/capital-hulls.mjs';

const PIXELS=3;      // a ship drawn smaller than this across is a speck
const REACHED=6000;  // metres from the mark: the player is among them
const perRadian=VIEW.height/2/Math.tan(VIEW.fov/2);
const inView=at=>at&&!at.behind&&at.x>0&&at.y>0&&at.x<VIEW.width&&at.y<VIEW.height;
const apart=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

export const battleCount=()=>{
  const rows=new Map(),offered=new Set();
  return {id:'battle-count',title:'Battles',chances:0,findings:[],numbers:{},rows,offered,
    look({screen,player,truth,time}){
      // The radio offers a course to a battle, by the ship or place it names.
      for(const button of screen.buttons)if(/^Set intercept course/.test(button.text)&&screen.view==='flight')offered.add(button.text.replace(/^Set intercept course\W*/,'')||'unnamed');
      const at=screen.marks.battle,cue=truth.state.battleCue;
      if(!at||!cue)return;
      const key=cue.id+'';let row=rows.get(key);
      if(!row)rows.set(key,row={system:truth.state.systemId,announced:Math.round(time),big:false,followed:false,nearestKm:Infinity,seenKm:null,fightingSeconds:0,reached:false});
      const range=markRange(at);row.nearestKm=Math.min(row.nearestKm,Math.round(range/100)/10);
      if(player.following?.mark==='battle'||player.goal?.kind==='travel'&&screen.line('routeStripText'))row.followed=true;
      if(range<REACHED)row.reached=true;
      const own=truth.state.pilots.find(pilot=>pilot.id===truth.pilotId),ships=[...(truth.state.traffic??[]),...(truth.state.targets??[])].filter(ship=>!ship.destroyed&&(ship.hull??1)>0&&apart(ship,cue)<9000);
      if(ships.some(ship=>isCapitalHull(ship.hullId)))row.big=true;
      const drawn=ships.filter(ship=>2*(ship.radius??12)*perRadian/Math.max(1,apart(ship,own))>=PIXELS&&inView(page.scene.projectContact(ship)));
      if(drawn.length<2)return;
      const fire=[...(truth.state.shots??[]),...(truth.state.impacts??[])].some(row=>Number.isFinite(row.x)&&apart(row,cue)<9000&&row.ownerId!==truth.pilotId&&inView(page.scene.projectContact(row)))||drawn.some(ship=>ship.beamActive||ship.beams?.length||ship.laserActive);
      if(fire){row.fightingSeconds+=.2;row.seenKm??=Math.round(range/100)/10;}
    }};
};
