import {hullSpatialScale} from '../../packages/sim/capital-hulls.mjs';

// Leave the root in game metres. Transit clipping, shields and effects use the
// simulation's already-scaled coordinates. Transform only the built geometry
// and the drive sockets that the effects system reads after construction.
export function scaleHullGeometry(root,id){
  const factor=hullSpatialScale(id);
  if(factor===1)return root;
  for(const node of root.getChildren()){
    node.position.scaleInPlace(factor);
    node.scaling.scaleInPlace(factor);
  }
  for(const key of ['driveSockets','brakeSockets','maneuverBanks']){
    const sockets=root.metadata?.[key];
    if(sockets)root.metadata[key]=sockets.map(socket=>socket.map(v=>v*factor));
  }
  return root;
}
