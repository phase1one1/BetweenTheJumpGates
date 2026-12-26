// Hull-licence vendors: the vendor id is the station system whose shipyard sells that faction’s hulls.
export const factionVendors = {
  centauri_prime:{faction:'Centauri'},
  narn:{faction:'Narn'},
  minbar:{faction:'Minbari'},
  zhabar:{faction:'Drazi'},
};
// The faction whose standing counts at each vendor's yard.
export const vendorFaction={narn:'narn',centauri_prime:'centauri',minbar:'minbari',drazi:'drazi',zhabar:'drazi'};
export const alienPackages=[
  ['sentri','Sentri','centauri_prime',2,520,80,'houseEmitter',86,71,300,'#d3a6de'],
  ['frazi','Frazi','narn',2,780,70,'heavyParticle',106,81,270,'#accd71'],
  ['flyer','Flyer','minbar',2,115,50,'precisionEmitter',95,62,285,'#9edcef'],
  ['sky_serpent','Sky Serpent','zhabar',2,680,70,'closeEscort',88,74,310,'#a6cf64'],
  ['nial','Nial','minbar',4,550,150,'precisionEmitter',100,77,345,'#9fb9ef'],
].map(([id,name,vendor,level,price,retrofit,emitter,armor,hull,speed,accent])=>({id,name,vendor,level,price,retrofit,emitter,armor,hull,speed,accent}));
