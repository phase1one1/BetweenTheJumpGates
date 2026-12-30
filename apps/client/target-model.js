import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Viewport} from '@babylonjs/core/Maths/math.viewport.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {TARGET_MODEL_LAYER} from './render-layers.mjs';

// The Target lock card shows the actual flight meshes of the selected ship, looked at down the pilot-to-contact line, in their current
// attitude. Nothing is read back: a second orthographic camera joins scene.activeCameras and draws straight into the main canvas through a
// viewport laid over the card's model area (the card's background has a matching window, see flight.css). The ship's meshes carry one extra
// layer bit that only this camera has, and a dark backdrop plane on that layer alone gives the window its background.
const BIT=TARGET_MODEL_LAYER,REFRESH_MS=100;
// Where the card's window stands is a layout read. It is taken again at once for a new subject, another host box or a resized window or
// card, and otherwise four times a second, which follows a panel that moves the card.
const LAYOUT_MS=250;
export const SPACE_BACKDROP='#0a1a24',HYPER_BACKDROP='#2a0807'; // the card's model window: normal space, and the dark red of hyperspace (owner 2026-12-05)
export function createTargetModel(scene,canvas,readSelection,roots,mainCamera){
  let camera,backdrop,subject,tagged=new Set(),nextRefresh=0,viewport,radius=0;
  let nextLayout=0,placedHost,placedSize,resized=false,watched;
  const sizes=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(()=>{resized=true;});
  function watch(next){
    if(next===watched)return;
    watched=next;sizes?.disconnect();
    if(next)for(const element of [next,canvas,document.querySelector('.chase-stores')])if(element?.nodeType===1)sizes?.observe(element);
  }
  const forward=new Vector3(),right=new Vector3(),screenUp=new Vector3(),offset=new Vector3(),view=new Matrix(),radii=new WeakMap();
  const engine=scene.getEngine();
  // The canvas lives in the Target lock card, or in the Flight law & boarding panel while that panel shows a disabled prize (space-law.js
  // moves it). Whichever box holds it gets the background window.
  let host,hx,hy,hw,hh,fit;
  function untag(){
    for(const mesh of tagged)if(!mesh.isDisposed()&&mesh.layerMask!==0)mesh.layerMask&=~BIT;
    tagged=new Set();
  }
  function hole(rect,next){
    if(host!==next){
      if(host){host.style.setProperty('--hw','0px');host.style.setProperty('--hh','0px');}
      hx=hy=hw=hh=undefined;
    }
    host=next;
    if(!host)return;
    const box=host.getBoundingClientRect();
    const x=rect.left-box.left-host.clientLeft,y=rect.top-box.top-host.clientTop;
    if(hx!==x)host.style.setProperty('--hx',(hx=x)+'px');
    if(hy!==y)host.style.setProperty('--hy',(hy=y)+'px');
    if(hw!==rect.width)host.style.setProperty('--hw',(hw=rect.width)+'px');
    if(hh!==rect.height)host.style.setProperty('--hh',(hh=rect.height)+'px');
  }
  // Keep the card's bottom edge above the Weapons & wing panel: the model window gives up height first (4:3, never under 140 px tall).
  // The narrow layout (650 px and under) keeps its own CSS sizing.
  function fitHeight(host){
    let modelBox=canvas?.getClientRects()[0];
    if(!canvas)return modelBox;
    const viewportWidth=window.innerWidth;
    const panel=host?.id==='targetCard' && viewportWidth>650 && modelBox
      ? document.querySelector('.chase-stores') : undefined;
    let panelBox=panel?.getClientRects()[0];
    let cardBox=panelBox && host.getBoundingClientRect();
    // Retain the fitted width while the surrounding layout is stable. Resetting it just to measure again
    // forces a layout even when the card and panel haven't moved.
    if(fit && panelBox && canvas.style.width===fit.width && viewportWidth===fit.viewportWidth
      && cardBox.bottom===fit.bottom && cardBox.right===fit.right && panelBox.top===fit.panelTop && panelBox.left===fit.panelLeft
      && canvas.parentElement.getBoundingClientRect().width===fit.parentWidth
      && modelBox.height===fit.height)return modelBox;
    fit=undefined;
    if(canvas.style.width){
      canvas.style.width='';
      modelBox=canvas.getClientRects()[0];
      panelBox=panel?.getClientRects()[0];
      if(panelBox)cardBox=host.getBoundingClientRect();
    }
    if(!modelBox || !panelBox)return modelBox;
    const limit=panelBox.top-8;
    if(cardBox.bottom<=limit||cardBox.right<panelBox.left)return modelBox;
    const tall=Math.max(140,modelBox.height-(cardBox.bottom-limit));
    if(tall>=modelBox.height)return modelBox;
    canvas.style.width=Math.floor(tall*4/3)+'px';
    modelBox=canvas.getClientRects()[0];
    cardBox=host.getBoundingClientRect();
    panelBox=panel.getClientRects()[0];
    if(modelBox && panelBox)fit={width:canvas.style.width,viewportWidth,parentWidth:canvas.parentElement.getBoundingClientRect().width,
      bottom:cardBox.bottom,right:cardBox.right,panelTop:panelBox.top,panelLeft:panelBox.left,height:modelBox.height};
    return modelBox;
  }
  function stop(){
    if(!subject&&!viewport)return;
    subject=undefined;viewport=undefined;placedHost=undefined;untag();hole(null);watch(null);
    if(camera)camera.setEnabled(false);
    if(backdrop)backdrop.setEnabled(false);
    if(scene.activeCameras?.length){scene.activeCameras=[];scene.activeCamera=mainCamera;}
  }
  function create(){
    camera=new FreeCamera('targeting scope',Vector3.Zero(),scene);
    camera.mode=FreeCamera.ORTHOGRAPHIC_CAMERA;camera.minZ=.1;camera.layerMask=BIT;
    camera.rotationQuaternion=Quaternion.Identity();camera.updateUpVectorFromRotation=true;
    backdrop=MeshBuilder.CreatePlane('target view backdrop',{size:1},scene);
    const paint=new StandardMaterial('target view backdrop',scene);
    paint.emissiveColor=Color3.FromHexString(tint);paint.disableLighting=true;paint.backFaceCulling=false;paint.disableDepthWrite=false;
    backdrop.material=paint;backdrop.layerMask=BIT;backdrop.isPickable=false;backdrop.alwaysSelectAsActiveMesh=true;
    backdrop.rotationQuaternion=Quaternion.Identity();
  }
  // Called every frame, before scene.render().
  function frame(now,pilotPosition,pilotUp,off){
    // A mission beat fades the HUD (mission-beat.css), and CSS cannot fade a portrait drawn on the flight canvas: take it down for the beat.
    if(off || globalThis.document?.body?.classList.contains('beat-live')){stop();return;}
    const contact=readSelection()?.selected;
    // `false` (an ore rock or chunk selected) must not reach `root?.isEnabled()`: optional chaining does not guard `false`, and the throw
    // stopped every frame before scene.render (owner's asteroid freeze, 2026-11-28).
    const root=contact && !contact.entity.oreRock && contact.group!=='chunks' ? roots[contact.group]?.get(contact.entity.id) : undefined;
    if(typeof root?.isEnabled!=='function' || !root.isEnabled() || scene.activeCamera!==mainCamera){stop();return;}
    if(!camera)create();
    if(now>=nextRefresh || subject!==root){
      nextRefresh=now+REFRESH_MS;
      const nextHost=canvas?.closest('#targetCard,#flightLaw'),size=window.innerWidth+'x'+window.innerHeight;
      if(!viewport || resized || subject!==root || nextHost!==placedHost || size!==placedSize || now>=nextLayout){
        nextLayout=now+LAYOUT_MS;placedHost=nextHost;placedSize=size;resized=false;
        const rect=fitHeight(nextHost);
        if(!rect){stop();return;}
        const frameRect=engine.getRenderingCanvasClientRect();
        viewport??=new Viewport(0,0,0,0);
        viewport.x=(rect.left-frameRect.left)/frameRect.width;
        viewport.y=1-(rect.bottom-frameRect.top)/frameRect.height;
        viewport.width=rect.width/frameRect.width;
        viewport.height=rect.height/frameRect.height;
        camera.aspect=rect.width/rect.height;hole(rect,nextHost);watch(nextHost);
      }
      if(subject!==root){untag();radius=0;}
      subject=root;
      const meshes=root.getChildMeshes(false,mesh=>mesh.isVisible && mesh.isEnabled() && !mesh.material?.disableDepthWrite);
      const keep=new Set(meshes);
      for(const mesh of tagged)if(!keep.has(mesh)&&!mesh.isDisposed()&&mesh.layerMask!==0)mesh.layerMask&=~BIT;
      for(const mesh of meshes)if(mesh.layerMask!==0)mesh.layerMask|=BIT;
      tagged=keep;
      let cached=radii.get(root);
      if(!cached || cached.meshes.size!==keep.size || meshes.some(mesh=>!cached.meshes.has(mesh)) || !cached.scale.equals(root.scaling)){
        // A snapshot can move a newly selected root before Babylon updates its children's world bounds.
        // Recalculate when deferred hull parts or LOD meshes appear, not on every camera refresh.
        root.computeWorldMatrix(true);
        let farthest=0;
        for(const mesh of meshes){
          if(/exhaust|plume|flame|glow|shield|beacon|halo|flash/i.test(mesh.name))continue;
          mesh.computeWorldMatrix(true);
          for(const corner of mesh.getBoundingInfo().boundingBox.vectorsWorld)farthest=Math.max(farthest,Vector3.Distance(corner,root.position));
        }
        cached={meshes:keep,scale:root.scaling.clone(),radius:farthest};
        if(farthest>0)radii.set(root,cached);
      }
      radius=cached.radius;
    }
    if(!viewport||!radius){stop();return;}
    camera.viewport=viewport;
    camera.setEnabled(true);backdrop.setEnabled(true);
    if(scene.activeCameras?.length!==2||scene.activeCameras[1]!==camera)scene.activeCameras=[mainCamera,camera];
    root.position.subtractToRef(pilotPosition,forward);
    if(forward.lengthSquared()<.0001)forward.copyFromFloats(0,0,1);
    forward.normalize();
    Vector3.CrossToRef(pilotUp,forward,right);
    if(right.lengthSquared()<.0001)Vector3.CrossToRef(Math.abs(forward.y)<.9?Vector3.UpReadOnly:Vector3.RightReadOnly,forward,right); // at the pole the projected up has no length
    right.normalize();
    Vector3.CrossToRef(forward,right,screenUp);
    const aspect=camera.aspect||4/3,half=Math.max(1,radius)*1.03,distance=Math.max(10,radius*3);
    camera.orthoTop=half;camera.orthoBottom=-half;camera.orthoRight=half*aspect;camera.orthoLeft=-camera.orthoRight;
    camera.maxZ=distance*2+radius*2;
    forward.scaleToRef(distance,offset);
    root.position.subtractToRef(offset,camera.position);
    Matrix.LookAtLHToRef(camera.position,root.position,screenUp,view);view.invert();
    Quaternion.FromRotationMatrixToRef(view,camera.rotationQuaternion);
    // The backdrop sits behind the hull, facing the camera, and covers the whole window.
    forward.scaleToRef(radius*1.4,offset);
    root.position.addToRef(offset,backdrop.position);
    backdrop.rotationQuaternion.copyFrom(camera.rotationQuaternion);
    backdrop.scaling.set(half*aspect*2.02,half*2.02,1);
  }
  // The window's colour follows the space around it (a hex string; null is normal space).
  let tint=SPACE_BACKDROP;
  function setBackdrop(hex){
    const next=hex||SPACE_BACKDROP;
    if(next===tint)return;
    tint=next;
    if(backdrop)backdrop.material.emissiveColor=Color3.FromHexString(tint);
  }
  return {frame,setBackdrop,dispose(){stop();sizes?.disconnect();backdrop?.material?.dispose();backdrop?.dispose();camera?.dispose();}};
}
