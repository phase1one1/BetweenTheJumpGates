// Each theme owns its public wire copy, private callback and paired opening/thanks variants.
// The persisted event only needs the theme id. Never put the full catalog on the wire.
export const encounterStories={
  'ragesh-seed':{
    confidential:false,
    radio:[
      ['I’m carrying next season’s seed from Ragesh. My neighbours saved it one sack at a time.', 'My neighbours will have something to sow because you showed up. Thank you.'],
      ['I can replace a hull plate. I can’t replace the planting stock behind it.', 'The seed sacks came through intact. I owe you a walk through those fields when they come in.'],
    ],
    callback:'Remember those sacks of seed from Ragesh? Let’s get you home for planting.',
    safe:['Seed shipment saved','The growers’ seed shipment is out of danger. Next season’s planting stock is intact.'],
    delivery:['Growers open their food reserve','Growers released preserved food from their reserve after securing the seed for next season.'],
    loss:['Seed shipment lost','Growers are holding preserved food in reserve to cover the next planting.']
  },
  'sealed-research':{
    confidential:true,
    radio:[
      ['I was due to meet a survey ship. It never checked in, and I’m sitting here with our only sealed consignment.', 'The seal held. Whatever happened to that survey crew, we’ve still got a lead.'],
      ['I’ve got a survey team overdue and a case I can’t leave drifting.', 'Thanks for coming out for one sealed case. I wish the survey crew could hear you on this channel.'],
    ],
    callback:'You stopped for a survey crew nobody else was looking for. I can stop for you.',
    safe:['Power restored to overdue freighter','A civilian freighter that went quiet has power again. Traffic control picked up its beacon.'],
    loss:['Beacon lost on freight lane','Traffic control logged the loss of an overdue civilian freighter.']
  },
  'displaced-passengers':{
    confidential:false,
    radio:[
      ['I’ve got families strapped into freight seats. What they could carry is under their feet.', 'One of the children just asked if we can unbuckle. It felt good to say yes. Thank you.'],
      ['We left in a hurry. The passengers grabbed coats and medicine. I need to get them somewhere they can breathe.', 'The woman by the hatch hasn’t let go of her bag since we left. She finally put it down. Thanks for that.'],
    ],
    callback:'Remember the families in my freight bay? Now I’ve got room to help you.',
    safe:['Families’ transport clears danger','Families travelling with only hand luggage are safe aboard their transport.'],
    loss:['Families’ transport lost','The displaced families aboard are still unaccounted for.']
  },
  'border-medical':{
    confidential:false,
    radio:[
      ['I’m running dressings to the Narn border clinics. One nurse told me she’s cutting the last packets in half.', 'I told the clinic I’d look after those dressings. Thank you for helping me keep that promise.'],
      ['Our aid crates are still strapped down. The clinics can’t stretch their dressings through another shift.', 'I can radio the clinics that their stock survived. You’ve given me good news to pass on.'],
    ],
    callback:'You kept my clinic run flying. I owe you a clear lane.',
    safe:['Relief ship clears border lane','The runner is safe. Border clinics are rationing dressings while they wait for supplies.'],
    delivery:['Relief cargo reaches border clinics','Border clinics rationing dressings have received the medical shipment.'],
    loss:['Border clinics lose relief shipment','Nurses at border clinics have begun rationing dressings.']
  },
  'border-families':{
    confidential:false,
    radio:[
      ['A mother here keeps tracing the route to her son on my chart. The fighting put them on opposite sides.', 'She’s still holding that route chart. Thanks for giving her another chance to see her son.'],
      ['My passengers have relatives on both sides of the line. One of them won’t take his brother’s number off the comm display.', 'We can try his brother’s number again now. Thank you for giving us the time.'],
    ],
    callback:'We were trying to reach family across the lines when you found us. Hang on.',
    safe:['Border convoy ship reaches safety','A convoy ship carrying families separated by the fighting made it out of danger.'],
    loss:['Border convoy ship lost','Relatives on both sides of the border are waiting for news of the families aboard.']
  },
  'resistance-courier':{
    confidential:true,
    radio:[
      ['I’ve got a satchel that has to stay sealed. Somebody’s been waiting a long time for what’s in it.', 'Some of these families haven’t had a word since the surrender. Thank you for giving their letters another chance.'],
      ['I made a promise about the little case beside my seat. I need enough power to get moving again.', 'I kept the seals shut and the names to myself. I appreciate you letting me do it my way.'],
    ],
    callback:'You kept those letters out of the wrong hands. Let me return the favour.',
    safe:['Civilian ship restarts on border lane','A stalled ship regained power on the border lane after an assist.'],
    loss:['Civilian ship lost on border lane','Traffic control recorded the loss of a stalled ship on the border lane.']
  },
  'nightwatch-witness':{
    confidential:true,
    radio:[
      ['I have a passenger asking me to leave the roster off the radio. I can do that if I can get the drive back.', 'They heard you agree to help without asking for a name. That meant more than the power link. Thank you.'],
      ['My passenger still flinches when the radio says ID check. Can you reach us on this channel?', 'My passenger’s been listening for another inspection hail. Yours was the first voice that let them unclench.'],
    ],
    callback:'You never asked who was aboard after that inspection. I haven’t forgotten.',
    safe:['Stalled transport regains power','A civilian transport was able to restart its drive after outside assistance.'],
    loss:['Civilian transport lost','A call for help from a civilian transport ended with the loss of the vessel.']
  },
  'league-relief':{
    confidential:false,
    radio:[
      ['One shipment for three League clinics. They’ve already divided the packing list.', 'Three families packed those clinic crates with me. I can tell them you kept their work from going to waste.'],
      ['We pooled what the clinics could spare. I’ve got the boxes marked so everyone gets a share.', 'The labels are still on the clinic boxes. Thank you for keeping everyone’s share within reach.'],
    ],
    callback:'The League clinics had one ship between them. You kept her flying.',
    safe:['League relief ship makes it through','League clinics are sharing dwindling stores. The relief ship has reached safety.'],
    delivery:['League clinics receive relief cargo','Clinic stores are being replenished with medical supplies for displaced League communities.'],
    loss:['League clinics lose relief cargo','Clinics serving displaced League communities are sharing their remaining medical supplies.']
  },
  'raid-recorder':{
    confidential:true,
    radio:[
      ['I’ve got a recorder wrapped in a spare flight suit. Those last few seconds are all we’ve got.', 'I can still play the last few seconds. Thank you for giving us time to listen.'],
      ['I’ve been holding this recorder in my lap since we pulled it out. There may be something left on it.', 'My deckhand went out on a tether for that recorder. Thanks for making sure it stays recoverable.'],
    ],
    callback:'You gave us time to hear those last few seconds on the recorder. My turn.',
    safe:['Disabled vessel pulled clear','Assistance restored a disabled civilian vessel’s drive. Its beacon is back on the board.'],
    loss:['Disabled vessel lost','A disabled civilian vessel was lost after its beacon called for assistance.']
  },
  'coriana-refugees':{
    confidential:false,
    radio:[
      ['The families we took aboard for the Coriana evacuation keep watch at the window. Every one of them is waiting for my all clear.', 'I finally got to give them the all clear for our ship. You should have heard the cabin. Thank you.'],
      ['We left in a hurry. Now my passengers ask every time I touch the switch if it’s safe to stand.', 'I got to switch off the cabin alarm. For a second everyone just listened to the quiet. Thanks.'],
    ],
    callback:'You got our evacuation ship clear. This time I’ll give you the all clear.',
    safe:['Evacuation transport clears danger','An evacuation transport carrying families away from the fighting has cleared the danger.'],
    loss:['Evacuation transport lost','Passenger reports from the evacuation ship are unconfirmed.']
  },
  'league-returning-evacuees':{
    confidential:false,
    radio:[
      ['One of my passengers brought a key to the shop she closed when the evacuation order came. We’re trying to get her back to that door.', 'I told her we’re under way again. She put the key back round her neck. Thank you.'],
      ['We’re on the homeward run. My passengers have spent months waiting for that word. Now all they hear is the drive alarm.', 'The drive’s back and the cabin’s quiet. I can finally tell them we’re going home.'],
    ],
    callback:'You got those families moving again. Tell me where you are and I’ll see what I can do.',
    safe:['Homeward charter regains power','The civilian charter carrying returning evacuees was able to restart its drive.'],
    loss:['Homeward charter lost','Traffic control has asked relatives ashore to check in after the loss of a civilian charter.']
  },
  'league-convoy-repairs':{
    confidential:false,
    radio:[
      ['I’ve got drive spares for three merchant ships. Naturally, mine is the one that stops.', 'Power’s holding. I can tell those three engineers the parts are on their way again.'],
      ['The repair crews split the cost of this load down to the last seal. I’d rather they didn’t have to buy it twice.', 'The crates are still sealed. Thanks for keeping the repair crews from having to start over.'],
    ],
    callback:'You kept those spares on their way to the yards. I can spare a minute to help you.',
    safe:['Repair freighter restarts','The League freighter carrying drive spares regained power after a civilian assist.'],
    delivery:['Drive spares reach repair crews','Merchant crews have received parts for ships still awaiting drive repairs.'],
    loss:['Repair cargo lost','Merchant crews are looking for replacement drive spares after the loss of a League freighter.']
  },
  'proxima-defectors':{
    confidential:true,
    radio:[
      ['I’ve got half a watch aboard in borrowed civilian clothes. We’re keeping their names off the air.', 'My passengers walked away from orders to fire on their own. You gave them a chance to stick to that. Thank you.'],
      ['I’ve pulled the name strips down from the seats. We need a clean way through.', 'The junior officer who turned in her sidearm finally asked for a cup of tea. Thank you for getting us this far.'],
    ],
    callback:'You stood by a crew that refused to fire on its own people. We stand by you.',
    safe:['Transport clears pursuit','A civilian transport made it clear of pursuit with outside assistance.'],
    loss:['Transport lost under pursuit','A civilian transport was lost while under pursuit. Traffic records confirm the loss of the ship.']
  },
  'liberation-repairs':{
    confidential:false,
    radio:[
      ['I’ve got machine spares for a yard that just reopened. They’re still borrowing tools to keep the lights on.', 'They can still use those spares at the yard. Thanks for giving the people there a chance to finish what they started.'],
      ['The first shift back at the yard is sharing one good pump. I’ve got the parts for the second one.', 'I can tell the yard the pump parts are still in one piece. Thanks for helping the next shift.'],
    ],
    callback:'You got our drive back on the run to the rebuilding yards. Help’s coming.',
    safe:['Reconstruction hauler restarts','A hauler carrying spare parts for the rebuilding yards regained drive power.'],
    delivery:['Rebuilding yard releases spare parts','The rebuilding yard released spare parts to local traders after taking delivery.'],
    loss:['Rebuilding yards lose spare parts','The rebuilding yards need replacement machine spares to continue repairs.']
  },
  'surrendered-crew':{
    confidential:false,
    radio:[
      ['I’m taking surrendered crews home. A man in the back has been carrying his address on a scrap of paper.', 'He’s still got his address in his hand. Thanks for keeping home within reach.'],
      ['I took their sidearms at the hatch. I told them the war was over and we were going home.', 'Some of those crew used to be on the other side. I appreciate that you heard a distress call and came anyway.'],
    ],
    callback:'You stopped for us even after you heard who’d surrendered. We remember.',
    safe:['Repatriation transport resumes passage','A transport carrying former combatants regained drive power. The crews can continue their journey home.'],
    loss:['Repatriation transport lost','The whereabouts of the former combatants aboard are unconfirmed.']
  },
  'shipping-attacks':{
    confidential:true,
    radio:[
      ['We pulled a log from a crippled freighter. Nobody saw who hit her.', 'Their log is still readable. Thanks for giving that crew a chance to find out what happened.'],
      ['Another freighter hit. The attackers remain unidentified. We got her log out before the drive failed.', 'The merchant who put that log in my hand asked me to look after it. Thanks for helping me do that.'],
    ],
    callback:'You saved the ship carrying that merchant’s last log. I recognised your signal.',
    safe:['Merchant vessel restarts','A merchant vessel that called for help regained drive power.'],
    loss:['Merchant vessel lost','Traffic control confirmed the loss of a civilian merchant vessel after a distress call.']
  },
  'telepath-asylum':{
    confidential:true,
    radio:[
      ['I’ve got passengers who’ll only answer to their berth numbers over the radio. I could use a quiet escort.', 'Somebody asked if you needed a list of names. When I said you just answered the hail, they finally sat down. Thank you.'],
      ['I promised my passengers a quiet passage. They’ve got their bags packed in case I have to break that promise.', 'We got this far without reading anyone’s name into a microphone. You helped me keep my word.'],
    ],
    callback:'You kept our passenger list off the air. All I need now is your position.',
    safe:['Passenger vessel clears danger','A passenger ship shook off pursuit. Traffic control has withheld the manifest.'],
    loss:['Passenger vessel lost on public lane','Traffic control confirmed the loss of a passenger vessel after a distress call.']
  },
  'stranded-merchants':{
    confidential:false,
    radio:[
      ['I’ve got merchant crews who lost their berths when the Centauri routes closed. They signed on here as passengers.', 'One of the mates has kept his old route card folded in his pocket. Thanks for giving him somewhere else to go.'],
      ['My passengers are used to working their passage. Their routes dried up and now they just need a ride.', 'The crew from the shuttered run just asked where they can pitch in. Thanks for giving them room to try again.'],
    ],
    callback:'You found us a way forward after the Centauri routes closed. We owe you one.',
    safe:['Merchant crews’ transport restarts','The transport carrying crews stranded by the route closures regained its drive.'],
    loss:['Transport for stranded crews lost','With the merchant routes closed, crews still waiting for passage have few alternatives.']
  },
};

export const storyFor=id=>Object.hasOwn(encounterStories,id)?encounterStories[id]:undefined;
export const isSensitive=id=>storyFor(id)?.confidential===true;
