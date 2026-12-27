// What a person in a venue says first: a reaction to what the pilot has done (packages/sim/venue-word.mjs `greet`), or nothing, and then their
// usual greeting stands. A reaction stays for the visit. One that comes up while the pilot is with them, for example because he has just taken
// their job, is said at once and takes the place of the last. Pure: social-venue.js draws it and tells the sim that it was heard.
export function createVenueGreetings(){
  const people=new Map();
  return {
    text:name=>people.get(name)?.text,
    /** The reaction to say now, if there is a new one. `opened`: the pilot has just turned to this person. `answering`: they are answering a
     * question of his, which a reaction doesn't cut short; it is there when he comes back to them. */
    look(name,reaction,{opened=false,answering=false}={}){
      const known=people.get(name)??{};people.set(name,known);
      const before=known.waiting;known.waiting=reaction?.id;
      if(!reaction)return;
      // Once a reaction has been heard the sim offers the one before it. That is old news in this visit, and nobody goes back to it.
      const fresh=reaction.id!==before&&(before===undefined||before!==known.said);
      if(!(fresh&&!answering)&&!(opened&&known.text===undefined))return;
      known.said=reaction.id;known.text=reaction.text;
      return reaction;
    }
  };
}
