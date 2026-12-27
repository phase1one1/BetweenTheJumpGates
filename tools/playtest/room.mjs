// The real server room (apps/server/main.mjs) in this process: no sockets, no save, no clock of its own.
// A pilot is only ever moved by what its client sends. The harness never writes to the world.
import crypto from 'node:crypto';
import {existsSync} from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import {randomFrom} from './session.mjs';

// With B5_ROOM_LOG the game writes its own play log of the flight into that folder (parity/steps.mjs).
const env={...(process.env.B5_ROOM_LOG?{B5_PLAYTEST_DIR:process.env.B5_ROOM_LOG}:{B5_PLAYTEST_LOG:'0'}),B5_DIAG_LOG:'0',B5_DIAG_DIR:'/tmp/b5-playtest'};

/** The game has two sources of chance that its own seeds do not reach: one draw of Math.random for a part of the world made later, and the secret
 * and the names the server draws from node:crypto, from which prizes are rolled. Unseeded, the same seed gave different runs of a boarding. */
function seedChance(seed){
  Math.random=randomFrom(seed*104729);
  const random=randomFrom(seed*15485863),fill=bytes=>{for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(random()*256);return bytes;};
  const uuid=()=>{const hex=Buffer.from(fill(new Uint8Array(16))).toString('hex');return `${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20)}`;};
  crypto.randomBytes=size=>Buffer.from(fill(new Uint8Array(size)));crypto.randomUUID=uuid;crypto.randomInt=(low,high)=>high===undefined?Math.floor(random()*low):low+Math.floor(random()*(high-low));
  syncBuiltinESMExports();
  globalThis.crypto.randomUUID=uuid;globalThis.crypto.getRandomValues=list=>{fill(new Uint8Array(list.buffer,list.byteOffset,list.byteLength));return list;};
}

/** Opens a new campaign. `clock` is browser.mjs's: it must be installed first, because the server reads Date.now().
 * `save`: true for a new campaign that is saved, or the text of a save to go on from. The room then loads and stores it as a named host does,
 * with every load-time migration; the storage is `saved()`, not a file. */
export async function openRoom({seed=1,clock,save}){
  seedChance(seed);
  const {createFlightRoom}=await import('../../apps/server/main.mjs');
  const {createArrivalPasses}=await import('../../apps/server/arrival-passes.mjs');
  const {seedSimRandom}=await import('../../packages/sim/sim-random.mjs');
  const {focusSystems}=await import('../../packages/sim/regional.mjs');
  const {tick}=await import('../../packages/sim/flight.mjs');
  let stored=typeof save==='string'?save:null;
  const saves=save?await import('../../apps/server/sortie-save.mjs'):undefined;
  const campaign=save?saves.openStorageCampaign('playtest',{saved:stored?JSON.parse(stored):undefined,write:text=>{stored=text;}}):undefined;
  const errors=[],arrivals=createArrivalPasses();let frame=0,stream=seed*7919,away=null,flown=null;
  /** One room: {room, handlers, step}. */
  const made=Room=>{
    const room=Object.create(Room.prototype),handlers=new Map(),row={room,handlers,step:null};
    // Colyseus keeps these behind getters that need a live server.
    for(const name of ['patchRate','roomId','clients','clock'])Object.defineProperty(room,name,{value:undefined,writable:true,configurable:true});
    Object.assign(room,{clients:[],onMessage:(type,run)=>handlers.set(type,run),setFixedTimestep:run=>{row.step=run;},broadcast(type,message){for(const client of this.clients)client.send(type,message);}});
    return row;
  };
  const seeded=region=>{
    seedSimRandom(region,stream);
    for(const world of region.values())seedSimRandom(world,++stream);
    region.measureFocus=true; // systems nobody is near run once a second below, not thirty times
  };
  // A flight that stands apart from the campaign has a room of its own. The campaign stands still until its pilot is home. An older game has none.
  const {createFlightDesk}=existsSync(new URL('../../packages/sim/apart-flight.mjs',import.meta.url))?await import('./private-flight.mjs'):{};
  const desk=createFlightDesk?.({
    opened(context){away=made(createFlightRoom(null,null,undefined,saves,arrivals,'playtest-'+seed,undefined,undefined,env,desk,true));Object.assign(away.room,{roomId:'apart',replayKey:context.key,replayContexts:new Map()});return 'apart';},
    closed(row){away=null;flown=row;}});
  const main=made(createFlightRoom(null,null,campaign,saves,arrivals,'playtest-'+seed,undefined,undefined,env,desk)),{room,handlers}=main,here=()=>away?.room.region?away:main;
  room.setup();seeded(room.region);
  return {get region(){return here().room.region;},errors,
    /** The last private flight that came home: {missionId, status}. */
    get flown(){return flown;},
    /** The save as it was last stored. A pilot who has left is in it. */
    saved:()=>stored,
    get frame(){return frame;},
    connect({name,loadoutId},receive){
      const client={sessionId:name.toLowerCase().replace(/\W+/g,'-'),auth:{name,loadoutId,...(save&&{seatKey:saves.saveSeatKey('b5'.repeat(32))})},send:receive};
      room.clients.push(client);room.onJoin(client,{name,loadoutId});
      return {sessionId:client.sessionId,send:(type,message)=>handlers.get(type)?.(client,message),leave:()=>{room.clients=room.clients.filter(row=>row!==client);room.onLeave?.(client);}};
    },
    /** Into the room of a private flight, with the word the campaign's room gave for it. The pilot has the same name in both. */
    join(link,receive){
      const into=away;if(!into)throw Error('There is no such room.');
      const client={sessionId:link.sessionId,auth:{key:'apart'},send:receive};
      into.room.clients.push(client);into.room.onJoin(client);stream+=1000;seeded(into.room.region);
      return {sessionId:client.sessionId,send:(type,message)=>into.handlers.get(type)?.(client,message),leave:()=>{into.room.clients=[];into.room.onLeave(client);}};
    },
    /** One server step (1/30 s). `look` asks for a snapshot; the room sends one on even step numbers only. */
    tick(look){
      if(look!==((frame+1)%2===0))frame++;
      frame++;clock.advance(1000/30);
      const {region}=this;here().step({dt:1/30,tick:frame});
      if(++this.steps%30===0){
        const near=focusSystems(region);
        for(const world of region.values())if(!near.has(world.systemId)){world.tick--;try{tick(world,1);}catch(error){errors.push(error);}}
      }
    },
    steps:0,
  };
}
