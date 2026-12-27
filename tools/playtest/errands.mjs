// A job that wants goods the berth does not sell: cut them from an asteroid, or shop for them in another system.
// Everything comes from the screen: the star chart's own words about a system, the flight actions panel and the ore line.
import {markRange} from './hands.mjs';
import {inTransit} from './screen.mjs';

const plain=text=>text.toLowerCase().replace(/[^\p{L} ]/gu,' ');
/** The words that name the goods: “Tungsten concentrate” is found under “tungsten” as well. */
export const goodsWords=name=>plain(name).split(/\s+/).filter(word=>word.length>2&&!['bulk','the','units','memory'].includes(word));
/** Which system to try next. The chart's words about the goods count most, then the fewest jumps. `rows`: [{value,jumps,text}]. */
export function nextShop(rows,name,visited){
  const words=goodsWords(name),says=row=>words.some(word=>new RegExp('\\b'+word).test(plain(row.text)))&&!/shortage/.test(row.text);
  return rows.filter(row=>row.jumps>0&&!visited.has(row.value)).sort((a,b)=>(says(b)-says(a))*4+a.jumps-b.jumps)[0]??null;
}

const rockMark=screen=>[screen.marks.waypoint,screen.marks.mission].find(mark=>/ore asteroid|bearing asteroid/i.test(mark?.label??''));
/** The marker of the job, or the course that was set, stands on an ore asteroid. */
export const onRock=screen=>!!rockMark(screen);

export function createErrand(hands,note,most=4){
  const me={on:false,visited:new Set(),rows:[],plan:null,name:'',at:-9};let step=0,mined=null,asked=0;
  const pause=(time,seconds)=>{if(time-me.at<seconds)return true;me.at=time;return false;};
  /** Goods still missing and looked for at a berth, or `rock`: the job's own marker stands on an ore asteroid. The errand starts. It ends when
   * they are aboard, or after `most` ports. */
  me.wants=(need,time,rock=false)=>{
    const wanted=!!need&&!need.done&&(need.missing?.size>0||rock||me.on)&&need.count>0&&me.visited.size<=most&&!me.failed;
    if(wanted&&!me.on){me.on=true;me.name=need.name;me.plan=null;note(time,'goes to look for '+need.name);}
    if(!wanted&&me.on){me.on=false;mined=null;me.back=true;}
    return me.on;
  };
  /** The chart and the flight actions panel. True when this dialog belongs to the errand. */
  me.dialog=(seat,screen,time)=>{
    if(!me.on)return false;
    if(screen.view==='dialog:flightActivities'){
      if(pause(time,1.2))return true;
      const vein=screen.buttons.find(row=>/^Plot .*(asteroid|vein)/i.test(row.text));
      if(vein&&!mined){mined='asteroid';seat.click(vein);note(time,'presses “'+vein.text+'”');}else{mined??='none';seat.press('Escape');}
      return true;
    }
    if(screen.view!=='dialog:atlas')return false;
    if(pause(time,.8))return true;
    const list=screen.lists.find(row=>row.node.id==='atlasSystems');if(!list){seat.press('Escape');return true;}
    // Looks at every system on the chart once, as a person clicks around the map.
    if(step>0&&step<=list.options.length)me.rows.push({value:list.options[step-1].value,name:list.options[step-1].text,jumps:screen.line('atlasCourse').split('→').length-1,text:['atlasBrief','atlasTrafficOutlook','atlasInfluence','atlasObservation'].map(id=>screen.line(id)).join(' ')});
    if(step<list.options.length){seat.type([list.label,list.options[step++].value]);return true;}
    if(!me.plan){
      me.plan=nextShop(me.rows,me.name,me.visited);
      if(!me.plan){me.failed=true;seat.press('Escape');return true;}
      note(time,`picks ${me.plan.name} on the chart: “${me.plan.text.slice(0,120)}”`);seat.type([list.label,me.plan.value]);return true;
    }
    seat.press('Escape');return true;
  };
  function mine(seat,screen,time){
    const course=screen.buttons.find(row=>row.id==='oreCourse'),mark=/chunk/i.test(screen.marks.waypoint?.label??'')?screen.marks.waypoint:rockMark(screen)??screen.marks.waypoint,chunk=/chunk/i.test(mark?.label??'');
    if(course&&/chunk/i.test(course.text)&&!chunk&&!pause(time,1.5)){seat.click(course);note(time,course.text);return true;}
    if(!mark||mined==='chunk'&&!chunk&&!course){if(!pause(time,3)){mined=null;seat.press('Digit4');}return true;}
    if(chunk)mined='chunk';
    const range=markRange(mark),on=hands.point(seat,mark);
    if(range>500&&!chunk){hands.cease(seat);seat.steer(0,0);seat.hold('KeyG','KeyW');return true;}
    const speed=+(/([\d.]+)/.exec(screen.line('speed'))?.[1]??0);
    seat.trigger(!chunk&&on&&screen.weaponCharge>.2);
    seat.hold(...(chunk?on&&speed<45?['KeyW']:speed>60||!on?['KeyB']:[]:range<140?['KeyB']:[]));
    return true;
  }
  /** In flight. True while the errand has the stick; false hands it back to the ordinary travel. */
  me.fly=(seat,screen,time)=>{
    if(!me.on){
      if(me.back){me.back=false;const job=screen.buttons.find(row=>row.id==='resumeObjective');if(job){seat.click(job);note(time,job.text);}}
      return false;
    }
    if(/\bore\b|concentrate/i.test(me.name)&&mined!=='none'){
      if(!mined&&onRock(screen))mined='asteroid'; // the job has marked the rock itself: nothing to look up
      if(!mined){if(!pause(time,3))seat.press('Digit4');seat.hold();return true;}
      return mine(seat,screen,time);
    }
    const here=/([A-Z0-9’' -]+) SYSTEM/.exec(screen.line('page'))?.[1]?.trim()??'',there=me.plan&&here===me.plan.name.toUpperCase();
    if(!me.plan){hands.cease(seat);seat.hold();if(!pause(time,3)){seat.press('KeyM');if(++asked>6)me.failed=true;}return true;}
    if(!there)return screen.line('routeStripText')||inTransit(screen)?false:(pause(time,20)||(me.plan=null),true);
    if(inTransit(screen))return false;
    // In the right system: picks the port among the waypoints, then the approach key.
    const mark=screen.marks.waypoint,dock=screen.line('dock');
    if(/^Request docking|^Land at/.test(dock)){if(!pause(time,2)){me.visited.add(me.plan.value);me.plan=null;seat.hold();seat.press('KeyX');note(time,dock.split('·')[0].trim());}return true;}
    if(/Brake to/.test(dock)){seat.hold('KeyB');return true;}
    if(!mark||/gate|asteroid|beacon|unknown|ship\b/i.test(mark.label)){if(!pause(time,1)){seat.press('KeyV');}seat.hold();return true;}
    seat.steer(0,0);seat.hold('KeyG','KeyW');return true;
  };
  return me;
}
