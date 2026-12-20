import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {authorizedLocation} from '../../packages/sim/regional.mjs';

export function createArrivalPasses() {
  const passes=new Map();
  const valid=(world,pilot)=>world.privatePort && world.pilots.get(pilot.id)===pilot && pilot.docked &&
    pilot.portId===world.privatePort.id && authorizedLocation(pilot.account,world.permit);
  const socialId=world=>world.privatePort.services.bar?.venue?.artId;
  function clear(id){passes.delete(id);}
  function serve(kind,folder) {
    const root=fileURLToPath(new URL('./'+folder+'/',import.meta.url));
    return (req,res)=>{
      const record=Array.from(passes.values()).find(pass=>pass[kind]?.token===req.params.token);
      res.set('Cache-Control','private, no-store');
      if(!record)return res.sendStatus(404);
      if(!valid(record.world,record.pilot)){
        clear(record.pilot.id);
        return res.sendStatus(404);
      }
      const art=record[kind];
      if(kind==='social' && socialId(record.world)!==art.id)return res.sendStatus(404);
      return res.sendFile(art.id+'.jpg',{root,cacheControl:false});
    };
  }
  return {
    clear,
    urls(world,pilot) {
      if(!valid(world,pilot)){clear(pilot.id);return {};}
      let record=passes.get(pilot.id);
      const id=socialId(world);
      if(record?.world!==world || record.pilot!==pilot || record.social?.id!==id) {
        record={
          world,pilot,
          arrival:{id:world.systemId,token:randomBytes(24).toString('hex')},
          social:id ? {id,token:randomBytes(24).toString('hex')} : undefined,
        };
        passes.set(pilot.id,record);
      }
      const urls={arrivalArt:'/game/arrival/'+record.arrival.token};
      if(record.social)urls.socialArt='/game/social/'+record.social.token;
      return urls;
    },
    serveArrival:serve('arrival','arrival-art'),
    serveSocial:serve('social','social-art'),
  };
}
