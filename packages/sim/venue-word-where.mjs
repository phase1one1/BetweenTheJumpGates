// Word of mouth: where each venue contact lives. Light on purpose (only the port list), so the client can use it too.
import {portById} from './port-services.mjs';

let index;
// Venue contact name -> {portId,systemId,contact}; only a name that is unique across every venue resolves.
export function whereIs(name){
  if(!index){
    index=new Map();
    for(const port of portById.values())for(const contact of port.services?.bar?.venue?.contacts??[]){
      const rows=index.get(contact.name)??[];rows.push({portId:port.id,systemId:port.systemId,contact});index.set(contact.name,rows);
    }
  }
  const rows=index.get(name);
  return rows?.length===1?rows[0]:undefined;
}
