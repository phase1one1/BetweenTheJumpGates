// Personal weapon-feel settings: VFX quality, weapon camera shake, and story shots with
// the jump effects. Storage access is injected so the module is pure and testable.
export const feelKeys={quality:'epsilon.vfxQuality',cameraMotion:'epsilon.weaponCameraMotion',storyMotion:'epsilon.storyMotion'};
export const vfxQualities=['low','medium','high'];

export function loadFeelSettings(read,prefersReducedMotion=false){
  const get=key=>{try{return read(key);}catch{return null;}};
  const quality=get(feelKeys.quality);
  const motion=get(feelKeys.cameraMotion);
  return {
    quality:vfxQualities.includes(quality)?quality:'high',
    // Operating-system "reduce motion" turns the shake off until the pilot opts in. Story shots play until the pilot turns them off (owner 2026-12-26).
    cameraMotion:motion==='true'?true:motion==='false'?false:!prefersReducedMotion,
    storyMotion:get(feelKeys.storyMotion)!=='false',
  };
}

export function saveFeelSettings(write,settings){
  const put=(key,value)=>{try{write(key,value);}catch{/* storage can be unavailable */}};
  put(feelKeys.quality,vfxQualities.includes(settings.quality)?settings.quality:'high');
  put(feelKeys.cameraMotion,String(!!settings.cameraMotion));
  put(feelKeys.storyMotion,String(settings.storyMotion!==false));
}
