// Work written in steps: a generator that yields between its steps and returns the result. The caller either runs it to its end at once or
// spreads it over many frames (build-queue.js); the result is the same.

/** Run stepped work to its end now. */
export function finish(steps) {
  let step;
  do step=steps.next();while(!step.done);
  return step.value;
}
/** A builder written as a generator: call it for the result, or call `.steps` with the same arguments to do it in slices. */
export const stepped=steps=>Object.assign((...args)=>finish(steps(...args)),{steps});
/** The steps of any builder; one that was not written in steps is a single step. */
export function* stepsOf(build,...args) {return build.steps?yield* build.steps(...args):build(...args);}
/** Stepped work without arguments that is done once; its result is kept. */
export function kept(steps) {
  let made;
  return stepped(function*() {if(!made){const result=yield* steps();made??=result;}return made;});
}
