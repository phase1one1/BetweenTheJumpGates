import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {paintLater,paintSteps} from './hull-canvas.js';
export {finish,stepped,stepsOf} from './steps.mjs';

// Construction in slices: a ship's template, a station or a town is built over many frames instead of in one. The builds are written in
// steps (steps.mjs); this is the queue that runs them. No step should take more than about 10 ms: the clock is read only between steps.

/**
 * The same build, out of sight and with its painting in steps of its own: until the end everything it makes hangs under a disabled node.
 * `last(result)`: steps once everything is made and painted, still out of sight.
 * An interrupted build leaves no node or mesh behind. Materials and textures stay: builders share them, and one still unpainted is painted when it is first drawn.
 */
export function* outOfSight(scene,steps,last) {
  const shed=new TransformNode('under construction',scene),unpainted=[];
  shed.setEnabled(false);
  let done=false;
  try {
    for(;;) {
      const before=new Set(scene.rootNodes);
      let step;
      try {step=paintLater(unpainted,()=>steps.next());}
      finally {for(const node of [...scene.rootNodes])if(!before.has(node))node.parent=shed;}
      if(step.done) {
        for(const texture of unpainted)yield* paintSteps(texture);
        if(last)yield* last(step.value);
        done=true;
        return step.value;
      }
      yield;
    }
  } finally {
    if(done)for(const node of shed.getChildren())node.parent=null;
    else steps.return?.();
    shed.dispose(false,false);
  }
}

/** Steps that have the shaders of these meshes compiled now, one mesh a step, not when they first come into view. Give them their material plugins first. */
export function* compileSteps(meshes) {
  for(const mesh of meshes)if(mesh.material&&mesh.getTotalVertices()) {
    const engine=mesh.getEngine(),pass=engine.currentRenderPassId;
    engine.currentRenderPassId=mesh.getScene().activeCamera?.renderPassId??pass; // the flight camera's own copy
    try {mesh.isReady(true);} finally {engine.currentRenderPassId=pass;}
    yield;
  }
}

/** Jobs of this rank or more are done ahead of need: they run only while the caller allows it. The lowest rank goes first. */
export const AHEAD=10;

export function createBuildQueue({budgetMs=4,clock=()=>performance.now(),onError=(error,key)=>console.error('build failed: '+key,error)}={}) {
  const jobs=new Map(); // key -> {key, steps, rank, budget, done, over}
  let used=0;
  function close(job,built) {jobs.delete(job.key);job.over(built);}
  // The one place where a job can fail: it is reported and gone, the rest go on.
  function step(job) {
    try {
      const {done,value}=job.steps.next();
      if(!done)return;
      jobs.delete(job.key);
      job.done?.(value);
      close(job,true);
    } catch(error) {close(job,false);onError(error,job.key);}
  }
  function cancel(key) {
    const job=jobs.get(key);
    if(!job)return;
    close(job,false);
    try {job.steps.return?.();} catch(error) {onError(error,key);}
  }
  return {
    /**
     * Queue a build. `done(result)` runs in its last step. The promise tells whether it was built; it never rejects.
     * One job a key: a second one with the same key is not taken, use `want` to move the first.
     */
    add(key,steps,{rank=0,budget=budgetMs,done}={}) {
      if(jobs.has(key))return jobs.get(key).promise;
      const job={key,steps,rank,budget,done};
      job.promise=new Promise(over=>{job.over=over;});
      jobs.set(key,job);
      return job.promise;
    },
    has:key=>jobs.has(key),
    /** Move a job: its rank, and the milliseconds a frame may take for it. */
    want(key,{rank,budget=budgetMs}) {const job=jobs.get(key);if(job)Object.assign(job,{rank,budget});},
    /** Build the rest of it now. */
    finish(key) {const job=jobs.get(key);while(job&&jobs.get(key)===job)step(job);},
    cancel,
    /** Time already spent on construction in this frame; it comes off the budget. */
    spent(ms) {used+=ms;},
    /** Once a frame. */
    frame({ahead=false}={}) {
      const start=clock()-used;
      used=0;
      for(;;) {
        let next=null;
        for(const job of jobs.values())if((ahead||job.rank<AHEAD)&&(!next||job.rank<next.rank))next=job;
        if(!next||clock()-start>=next.budget)return;
        step(next);
      }
    },
    stats:()=>({jobs:[...jobs.keys()]}),
    dispose() {for(const key of [...jobs.keys()])cancel(key);},
  };
}

const queues=new WeakMap();
/** The scene's one queue, so that all construction in it shares one budget. The render loop runs it. */
export function sceneBuilds(scene,options) {
  if(!queues.has(scene)) {
    const queue=createBuildQueue(options);
    queues.set(scene,queue);
    scene.onDisposeObservable.addOnce(()=>queue.dispose());
  }
  return queues.get(scene);
}
