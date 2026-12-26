// Turn a light off without blanking what it lit. Babylon treats a light that is switched off like one that was disposed:
// it will not draw a mesh with its old shader while the shader without that light compiles, so hulls, stations and the
// planet vanish for a few frames. A light that still exists keeps valid data, so the old shader may finish the job.
// Fade the light to nothing first, or its last brightness holds until the new shader is ready.
export function switchLight(light,on){
  if(on===light.isEnabled(false))return;
  if(on){light.setEnabled(true);return;}
  const defines=[];
  for(const mesh of light.getScene().meshes)for(const sub of mesh.subMeshes??[])for(const wrapper of sub._drawWrappers??[]){
    // Leave a mesh alone if a light that is really gone is still pending on it.
    // (Shaders with a fixed set of defines keep them as text and have no such flag.)
    if(wrapper?.defines?._areLightsDisposed===false)defines.push(wrapper.defines);
  }
  light.setEnabled(false);
  for(const define of defines)define._areLightsDisposed=false;
}
