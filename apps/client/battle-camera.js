const clamp01=value=>Math.max(0,Math.min(1,value));
const smooth=value=>{const t=clamp01(value);return t*t*(3-2*t);};
const distanceSq=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;

export function battleSubjects(contacts,focus){
  let lead=null,nearest=Infinity;
  for(const contact of contacts){
    const distance=distanceSq(contact.position,focus);
    const transport=contact.kind==='freighter',leadIsTransport=lead?.kind==='freighter';
    if(!lead || transport && !leadIsTransport || transport===leadIsTransport && distance<nearest){
      lead=contact;nearest=distance;
    }
  }
  if(!lead)return [];

  let partner=null,bestRank=-1,bestGap=Infinity;
  for(const contact of contacts){
    if(contact===lead || contact.kind==='freighter')continue;
    const engaging=contact.status==='Engaging '+lead.name;
    const opposing=contact.faction && lead.faction && contact.faction!==lead.faction;
    const rank=engaging?2:opposing?1:0;
    if(lead.kind==='freighter' && rank===0 && contact.faction && lead.faction)continue;
    const gap=distanceSq(contact.position,lead.position);
    if(rank>bestRank || rank===bestRank && gap<bestGap){partner=contact;bestRank=rank;bestGap=gap;}
  }
  return partner?[lead,partner]:[lead];
}

// Vertical half-angle tangents are proportional to image scale for a fixed camera position.
export function battleHalfTan(baseTan,distance,extentTan){
  const magnification=1+1.5*smooth((distance-300)/3200);
  return Math.min(baseTan,Math.max(baseTan/magnification,extentTan/.76));
}

export function createBattleCamera(B,resolve){
  const {Vector3,Quaternion,Matrix}=B;
  const baseDir=new Vector3(),wanted=new Vector3(),other=new Vector3(),direction=new Vector3();
  const tracked=new Vector3(),side=new Vector3(),baseUp=new Vector3(),screenUp=new Vector3(),relative=new Vector3();
  const axis=new Vector3(),rotation=new Quaternion(),matrix=new Matrix();
  let active=false,lift=0,lens=0;

  function turn(from,to,reference,amount){
    const dot=Math.max(-1,Math.min(1,Vector3.Dot(from,to)));
    Vector3.CrossToRef(from,to,axis);
    if(axis.lengthSquared()<1e-12){
      if(dot>=0){direction.copyFrom(to);screenUp.copyFrom(reference);return;}
      axis.copyFrom(reference);
    }
    Quaternion.RotationAxisToRef(axis,Math.acos(dot)*amount,rotation);
    rotation.toRotationMatrix(matrix);
    Vector3.TransformNormalToRef(from,matrix,direction);
    Vector3.TransformNormalToRef(reference,matrix,screenUp);
  }

  function subjectExtent(subject,eye,look,aspect){
    subject.position.subtractToRef(eye,relative);
    const near=Vector3.Dot(relative,look)-subject.radius;
    const horizontal=(Math.abs(Vector3.Dot(relative,side))+subject.radius)/aspect;
    const vertical=Math.abs(Vector3.Dot(relative,screenUp))+subject.radius;
    return near>0?Math.max(horizontal,vertical)/near:Infinity;
  }

  function bearing(eye,focus,subjects,baseTan,aspect){
    if(!subjects.length){
      wanted.copyFromFloats(focus.x-eye.x,focus.y-eye.y,focus.z-eye.z);
      wanted.normalize();
      return Math.sqrt(distanceSq(focus,eye));
    }
    subjects[0].position.subtractToRef(eye,wanted);
    let distance=wanted.length();
    wanted.normalize();
    if(subjects.length===2){
      subjects[1].position.subtractToRef(eye,other);
      distance=Math.min(distance,other.length());
      other.normalize();
      // Equal angular weight even when one ship is much closer than the other.
      if(Vector3.Dot(wanted,other)>-.99)wanted.addInPlace(other).normalize();
      turn(baseDir,wanted,baseUp,1);
      Vector3.CrossToRef(screenUp,wanted,side);
      const leadExtent=subjectExtent(subjects[0],eye,wanted,aspect);
      // If the spread would put the lead hull outside even the unzoomed view,
      // bias the shot back toward it as the ships diverge.
      if(leadExtent>baseTan){
        relative.normalize();
        Vector3.LerpToRef(wanted,relative,smooth((leadExtent/baseTan-1)/.5),wanted).normalize();
      }
    }
    return distance;
  }

  return {
    reset(){active=false;lift=0;lens=0;},
    apply(eye,aim,up,pilot,pilotRadius,focus,weight,fov,aspect,dt){
      aim.subtractToRef(eye,baseDir).normalize();
      // Chase up can contain a component along the aim; use its projected direction.
      Vector3.CrossToRef(up,baseDir,side).normalize();
      Vector3.CrossToRef(baseDir,side,baseUp);
      const baseTan=Math.tan(fov/2);
      if(focus){
        const contacts=[];
        for(const id of focus.members??[]){
          const contact=resolve(id);
          if(contact)contacts.push(contact);
        }
        const subjects=battleSubjects(contacts,focus);
        bearing(eye,focus,subjects,baseTan,aspect);
        if(wanted.lengthSquared()<1e-8)return fov;

        turn(baseDir,wanted,baseUp,1);
        Vector3.CrossToRef(screenUp,wanted,side);
        pilot.subtractToRef(eye,relative);
        const depth=Vector3.Dot(relative,wanted);
        const clearance=pilotRadius+Math.max(0,depth)*.13;
        const occlusion=smooth(1-Math.max(0,Math.abs(Vector3.Dot(relative,side))-clearance)/Math.max(1,clearance));
        const room=occlusion*smooth(depth/Math.max(1,pilotRadius));
        const nextLift=room*Math.max(0,clearance+Vector3.Dot(relative,screenUp));
        lift=active?lift+(nextLift-lift)*(1-Math.exp(-12*dt)):nextLift;
        eye.addInPlaceFromFloats(screenUp.x*lift*weight,screenUp.y*lift*weight,screenUp.z*lift*weight);
        const distance=bearing(eye,focus,subjects,baseTan,aspect);
        if(wanted.lengthSquared()<1e-8)wanted.copyFrom(baseDir);

        if(!active)tracked.copyFrom(wanted);
        else Vector3.LerpToRef(tracked,wanted,1-Math.exp(-12*dt),tracked).normalize();
        if(tracked.lengthSquared()<1e-8)tracked.copyFrom(wanted);
        turn(baseDir,tracked,baseUp,1);
        Vector3.CrossToRef(screenUp,tracked,side);
        let extent=0;
        for(const subject of subjects)extent=Math.max(extent,subjectExtent(subject,eye,tracked,aspect));
        const nextLens=battleHalfTan(baseTan,distance,extent);
        lens=active?lens+(nextLens-lens)*(1-Math.exp(-(nextLens>lens?22:9)*dt)):nextLens;
        active=true;
      }else if(active){
        turn(baseDir,tracked,baseUp,1);
        eye.addInPlaceFromFloats(screenUp.x*lift*weight,screenUp.y*lift*weight,screenUp.z*lift*weight);
      }
      if(!active)return fov;
      turn(baseDir,tracked,baseUp,weight);
      aim.copyFrom(eye).addInPlace(direction.scaleInPlace(80));
      up.copyFrom(screenUp);
      return 2*Math.atan(baseTan+(lens-baseTan)*weight);
    },
  };
}
