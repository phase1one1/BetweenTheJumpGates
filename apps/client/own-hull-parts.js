// Hull parts of its own for one ship. Ships of a class share GPU instances (hull-templates.js), and an instance keeps its source's material and
// visibility whatever is set on it. A look for one ship alone (the Shadow fade, the shroud) hides the shared parts and draws copies instead.
//   const own=createOwnHullParts(cloneTree)   cloneTree(node,parent,name) copies a part with its children (capital-breakup.js cloneWreckTree)
//   own.take(root) -> the copies, made once a root; own.has(root); own.give(root) puts the shared parts back; own.sweep() forgets ships that left; own.clear()
// The copies hang under the ship's model and go with it. Materials stay owned by their builders.
export function createOwnHullParts(cloneTree){
  const taken=new Map();// root -> {shared, parts}
  const give=root=>{
    const entry=taken.get(root);if(!entry)return;
    taken.delete(root);if(root.isDisposed?.())return;
    for(const part of entry.parts)part.dispose(false,false);
    for(const node of entry.shared)node.setEnabled(true);
  };
  return {
    take(root){
      const known=taken.get(root);if(known)return known.parts;
      const shared=root.getChildren().filter(node=>node.isEnabled(false)),parts=shared.map(node=>cloneTree(node,root,node.name)).filter(Boolean);
      taken.set(root,{shared,parts});
      for(const node of shared)node.setEnabled(false);
      return parts;
    },
    has:root=>taken.has(root),
    get size(){return taken.size;},
    give,
    sweep(){for(const root of [...taken.keys()])if(root.isDisposed?.())taken.delete(root);},
    clear(){for(const root of [...taken.keys()])give(root);},
  };
}
export const meshesOf=parts=>parts.flatMap(part=>[part,...part.getChildMeshes()]).filter(mesh=>'visibility' in mesh);
