// Whether the red hyperspace scene is drawn this frame. A ship that is down during an ambush (the defeat phases run while the
// combat world still holds the pilot) keeps the hyperspace backdrop until recovery moves the pilot out; outside a fight a defeat
// phase still shows the ordinary defeat scene.
export function hyperSceneWanted({view,isPreview=false,defeatPhase,fight=false}) {
  return !!view && !isPreview && (!defeatPhase || fight);
}
