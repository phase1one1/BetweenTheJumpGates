// Case 4 (chapter 4): The word for Mars (docs/plans/scripts/case-4.md). Its mission is side-mars-air.
// The order: each stop hands the woman something, and the next stop sees it. The scarf puts Ruth before Pavel, the dressing puts Pavel before
// Luz, the cap puts Luz before Aya. `mars-bought` is the crane crew's old piece, which they changed. Joss Harrow has the ledger, asks no names
// and sits under a lamp that buzzes: his own greeting says so (word-for-mars.test.mjs runs both proofs on the real text).
const shut={faction:'civilian',amount:-2};
const heard='That wasn’t it. Somebody in the bar was listening.';
const lampRoom={stationId:'new_harbor',zone:'lampRoom'};

export default {
  id:'word-for-mars',chapter:4,years:[2261,2261],opens:{all:[{resolved:'side-proxima'},{not:{resolved:'ch4-endgame'}}]},
  title:'The word for Mars',
  question:'People smuggled off Mars learn an answer on the way, one piece at each stop. At the end somebody asks them, “How was the trip?” What do they say, from first to last, and who is asking?',
  clues:[
    {id:'mars-crane',from:'Ruth Paredes',title:'“Dusty.”',ask:'Do you ever lift anything that isn’t on the tally?',
      words:'“There’s thirty-one of us on this crane, and not one of us saw her. She came up from Mars in an ore tub, under the sheet, four hours in a breather. She’d burned her left hand on the lid. We’d no dressing on the deck, so I tied my scarf round it, the red one with the crane on. Then she got our piece. They ask you how was the trip, you say, ‘Dusty.’ It used to be a different one. One of our own sold that to the Nightwatch for forty credits, and we voted in a new one the same night.”',
      note:'Ruth Paredes’s crane crew at Io lifts people off Mars. One was a woman who had just burned her hand. Ruth tied her own red scarf round it, and taught her to say “Dusty.” The crew’s earlier piece was sold to the Nightwatch, and they changed it.',
      about:'what comes up from Mars in the ore tubs',
      rethink:'“You’ve laid it out by the map, haven’t you? We don’t move people by the map. The map’s what the Nightwatch has got. Ask what she had on her when each of them got her.”'},
    {id:'mars-sleeper',from:'Pavel Nass',title:'“I slept the whole way.”',ask:'Have you ever had a passenger you didn’t write down?',
      words:'“One, Captain, and I’d be obliged if you would forget her. She was carried aboard as somebody’s aunt. She had a red scarf knotted round one hand, with a little crane on it, and she wouldn’t be parted from it. I had to cut the knot. One can’t go into the cold in wool. I put on a proper ship’s dressing, white with a blue stripe, and I told her what I had been asked to tell her. If they ask about the trip, ‘I slept the whole way.’ And she did, poor soul. She never stirred.”',
      note:'Pavel Nass at Deneb put a woman into a cold berth without writing her down. She came to him with a red scarf round her hand. He changed it for a ship’s dressing, white with a blue stripe, and taught her to say “I slept the whole way.”',
      about:'a sleeper who was never on the list',
      rethink:'“I wonder if you have asked yourself when I met her. People suppose I must come at the end, being so far out of the way. I should look at what I took off her hand, and at what I put on it.”'},
    {id:'mars-packer',from:'Luz Havel',title:'“The food was cold.”',ask:'Whose is the empty hook, with no cap on it?',
      words:'“Mine. I gave it away. She came in on a grain boat in the middle of the night, and her hair was still wet from one of those cold berths, and she couldn’t stop shivering, so I put my cap on her. She’d a ship’s bandage, white, with a blue stripe. I changed it and it was healing, it really was! She packed berries with us for nine days. She was hopeless at it. I had one thing to teach her, and it was, ‘The food was cold.’ I said, that’s so rude. They said, teach her anyway.”',
      note:'Luz Havel at Proxima took in a woman who had just come out of a cold berth, with a ship’s dressing on her hand, white with a blue stripe. Luz gave her a knitted packer’s cap and taught her to say “The food was cold.”',
      about:'a very bad berry packer',
      rethink:'“Everybody thinks she came to us first, because we’re next door to Mars. She couldn’t have! We were still shut in when she left. Nobody could land here till after the fleet came. Think about her hand. I still do.”'},
    {id:'mars-breaker',from:'Aya Shiro',title:'“Somebody ought to fix that door.”',ask:'Is that your cut? It doesn’t look like yours.',
      words:'“It’s hers. I had somebody for a week. See how it wanders, and then there, it stops wandering? That’s day three. She had on a packer’s cap, all over berry juice, and she wouldn’t take it off for the torch. Both hands, too. There’s a pink patch across the left one, new skin, and it didn’t slow her down. I was to teach her to say, ‘Somebody ought to fix that door.’ Which door? I went round and looked at all of mine. Then I put her on a parts boat, and told her to find the old man with the ledger. He wouldn’t ask her name, they said.”',
      note:'Aya Shiro at Orion had a helper for a week, a woman in a packer’s cap whose burned hand had healed. Aya taught her to say “Somebody ought to fix that door,” and sent her on to an old man with a ledger who wouldn’t ask her name.',
      about:'somebody else’s cut on a hull at Orion',
      rethink:'“Take it apart. What did she have when she got to me, and who’d put it on her? All right, now do the same with that one. It only comes apart in one order. I tried the others.”'},
    {id:'mars-bought',from:'Commander Mae Calder',title:'“The company was good.”',ask:'How does Earthforce catch people leaving Mars?',
      words:'“Rarely. I’ll tell you what we have, Captain, since the whole of this building knows it. There is a question, ‘How was the trip?’ The answer is in pieces. The Nightwatch bought one piece from a man on the crane crew. ‘The company was good.’ They sent an agent to say it in every bar between here and Epsilon. He was served a great many drinks.”',
      note:'Commander Calder says that the Nightwatch paid a crane hand at Io for one piece of the answer, “The company was good.” It has never got them anywhere.',
      about:'what the Nightwatch paid a crane hand for',
      rethink:'“Ask yourself when that man was paid, and what his workmates did the next morning. I did. I left it out of my report. That will be all.”'},
    {id:'mars-lamp',from:'Colm Ridley',title:'A message with a noise in it',ask:'What’s that you’re playing over and over?',
      words:'“It’s a voice message. There’s no name on it, and no port. She just says, ‘I’m here. He asked me, and I knew all of it.’ I should have passed it on by now. But there’s a noise behind her, and I started to wonder. It’s a lamp. It’s a bad one, it buzzes all the way through. And there’s tugs going by. I could look up where it was sent from. I’ve thought about it, and I don’t think I should.”',
      note:'Somebody who had finished the trip sent a message to say so. Behind her voice there is a lamp that buzzes, and tugs going past.',
      about:'a message with a noise behind it',
      rethink:'“I think people only listen to the words. You sit in a lot of bars, don’t you? More than I do. Which of them has something wrong with the light?”'},
    // From 4.4 on he is on Mars.
    {id:'mars-cards',from:'Dr. Stephen Franklin',title:'Two stolen cards',ask:'How did you and Marcus get onto Mars?',when:{not:{resolved:'ch4-darkness-light'}},
      words:'“On two stolen identicards, from a man who’d promised to look after us. You want to know who we were? Newlyweds. Marcus told a customs officer how we met. And the man who gave us the cards, who do you suppose was giving him his orders? He couldn’t say no to them, and he hated it. He died getting free of it. So you run the resistance on Mars. You’re Number One. Do you ever trust a card again? She doesn’t. Now everybody who carries you gives you a piece, and you’d better have them in the order you got them.”',
      note:'Dr. Franklin and Marcus Cole went to Mars for Sheridan and were betrayed through false cards. Since then Number One, who leads the resistance there, trusts a spoken answer, given in the order of the trip.',
      about:'a honeymoon on Mars',
      rethink:'“What can you steal? A card. A sentence. What can’t you steal? Having been there. So stop telling me what she said. Where had she been?”'},
  ],
  needs:4,
  answer:{where:'person',to:'Joss Harrow',listeners:['Oren Pike','Bridie Cobb','Commander Mae Calder'],greeting:['Joss Harrow'],
    warning:'The door you are looking for moves, and the Nightwatch hears that a pilot was asking. Civilian standing −2, and more patrols later. You can try again after you next dock.',
    picks:[{ask:'“How was the trip?” What do you say first?',from:'clues'},{ask:'And then?',from:'clues'},{ask:'And after that?',from:'clues'},{ask:'And last?',from:'clues'}],
    right:['mars-crane','mars-sleeper','mars-packer','mars-breaker']},
  outcomes:{
    right:{text:'Joss Harrow asks it without looking up. “How was the trip?”\n\nYou tell him. He listens with his head on one side, like a man running a chain through his hands to find the bad link. Then he reaches up and raps the lamp with his knuckles, and it stops buzzing. Behind the tool rack somebody draws a bolt.\n\n“You’ve never been smuggled anywhere in your life,” he says. “But you went and asked everyone who had a hand in it, and you listened. That’ll do me. Shop’s through there. And there’s work, if you’ll have it. Ruth Paredes, at Io. Tell her the lamp’s off.”',
      note:'Joss Harrow is the man at the end of the trip. The Lamp Room behind his pier is open to you, and Ruth Paredes at Io has work.',
      access:lampRoom,standing:{faction:'civilian',amount:3},remember:{contactId:'pier_warden',mark:'+'}},
    late:{text:'“You again.” Joss Harrow shuts the ledger on his thumb. “Go on, then. How was the trip?”\n\nYou tell him. When you have finished he goes on waiting, in case there is more. “That’s the one,” he says. He raps the lamp, and it stops buzzing. “I had four men up all night shifting that shop, after last time. It’s through there. And Ruth Paredes wants a pilot, at Io. You’d best know there’s more Nightwatch out that way than there was.”',
      note:'Joss Harrow is the man at the end of the trip. The Lamp Room is open to you. Ruth Paredes at Io has work, and the Nightwatch is on its guard.',
      access:lampRoom},
    wrong:{text:'The answer gets a laugh, a real one, and nothing else. You are told that it sounds like a rotten trip.\n\nWhen you look back from the door, a man you hadn’t noticed has put down his drink and is writing something on his hand.',note:heard,standing:shut},
    near:[
      {to:'Joss Harrow',picks:['mars-crane','mars-packer','mars-sleeper','mars-breaker'],text:'Joss doesn’t laugh. “You’ve the right parts there, and they’re bolted up wrong. You had your dinner before your sleep, did you? She didn’t. Have a think, pilot. And have it somewhere else, that fella’s looking.”',note:heard,standing:shut},
      {to:'Joss Harrow',picks:['mars-bought',null,null,null],text:'“Where’d you buy that?” Joss is on his feet. “A lad of nineteen got lifted off the crane deck over that. Don’t you say it in here again.”',note:heard,standing:shut},
      {to:'Commander Mae Calder',text:'“I was reading, Captain. I didn’t hear you.” She turns the page over. It is blank on both sides. “There are two officers on this deck. I would find out which one you are talking to, another time.”',note:'That wasn’t it. Commander Calder says that she didn’t hear you.'},
      {to:'Oren Pike',text:'“I’m sorry, is that a complaint? I can take a complaint. It has to go to whoever ran the ship. … You don’t know who ran the ship. Then I’m afraid I don’t know what I’d write.”',note:heard,standing:shut},
      {to:'Bridie Cobb',text:'“Oh, you poor love, what a horrible journey, and nobody gave you anything hot? You sit there. I’ve soup on, it’s only from a packet, but it’s hot.” It is very good soup. She has no idea what you are talking about.',note:'That wasn’t it. Bridie Cobb gave you soup.'},
    ],
  },
};
