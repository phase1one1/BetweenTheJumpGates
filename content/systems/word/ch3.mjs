// Word of mouth, chapter 3 (2260). Rules, data shape and writing standard: content/systems/venue-word.mjs, docs/plans/word-of-mouth.md and
// docs/plans/word-of-mouth-seasons.md.
// Order of the year: Point of No Return (3x09, martial law), Severed Dreams (3x10, Babylon 5 breaks away), Sic Transit Vir (3x12), Ship of Tears
// (3x14), Shadow Dancing (3x21), Z'ha'dum (3x22). 3.1 is 3x09 and 3x10, 3.2 is 3x14, 3.3 is 3x21 and 3x22, and 3.3 turns the year to 2261.
// Knowledge gate: nobody here says "Shadows" before canon.shadowsRevealed (3.3), and nobody says what the missing telepaths are for.
import {flag,told,won,lost,recentUntil} from './when.mjs';

const brokeAway={resolved:'ch3-severed-dreams'};
const sleepersFound={resolved:'ch3-ship-of-tears'};
const danced={resolved:'ch3-shadow-dancing'};
const clarkFell=flag('canon.clarkDead');
const ancientsGone=flag('canon.ancientsDeparted');
const epsilonRecord='Epsilon gate recorder. First signal, the Earth destroyer Agrippa: the station is to give up its command and take boarding parties. Babylon 5 refuses, and calls the order unlawful. Second signal, Agrippa: lower your defences. The firing starts after that.';

export const venueWord=[
  {
    // Severed Dreams (S3): ISN is shut down during the episode and comes back as Clark's mouthpiece. The rigger and her son are original.
    id:'station-fired-first',title:'Babylon 5: what Earth says',from:'Ruth Paredes',years:[2260,2261],when:brokeAway,until:clarkFell,conflict:'ultimatum-heard',
    ask:'What are they saying about Babylon 5?',
    text:'“It’s on the big screen over the lift, every hour, so we can’t miss it. Earth sends two ships to Babylon 5 to talk, and the station opens fire without a word. One of our riggers has a boy on the Roanoke. Have they told her if he’s alive? They have not. We’ve asked three times. She’s still on shift.”',
    why:'“Management’s been lying to us all my life, so we know how it goes. First they tell you who started it. Then, if you ask, they tell you who got hurt. Well, we’re asking. That’s one of our kids. If the station did shoot first, we want whoever gave the order to stand up and say why. And if it didn’t, we want that said on the same screen.”',
    note:'Earth’s news says that Babylon 5 fired without warning on two Earth ships that had come to talk.',
    settle:{systemId:'epsilon',hail:epsilonRecord,
      note:'Settled, and this account is false: there was a warning, and it came from the Earth ships. They told the station to give itself up and let soldiers aboard before any shot was fired.'},
  },
  {
    id:'ultimatum-heard',title:'Babylon 5: what Kilo heard',from:'Nessa Boyd',years:[2260,2261],when:brokeAway,until:clarkFell,conflict:'station-fired-first',
    ask:'Did you hear the battle at Babylon 5?',
    text:'“I had both of them in my headphones, dear. The Earth captain spoke first, and it wasn’t hello. He told them to hand over the station and let his soldiers in. Captain Sheridan said that was against the law, and would he please think again. You don’t ask a man to think again when you’ve just shot at him.”',
    why:'“The news has it the other way round. I wrote mine in the station log, with the times, and by morning the page was gone. Cut out, very neatly. Forty-two years I’ve kept a log, and nobody’s ever touched it. I’m so angry I could spit, dear. So now I tell it to anyone who sits down.”',
    note:'A radio operator at Kilo says the Earth ships ordered Babylon 5 to give itself up before any shot was fired.',
    settle:{systemId:'epsilon',truth:true,hail:epsilonRecord,
      note:'Settled, and this account is true: the Earth ships ordered the station to give itself up and let soldiers aboard, and the firing started after that.'},
    tell:[
      {to:'Ruth Paredes',label:'Give Ruth Paredes the gate record',
        wants:'Shop steward for the crane crews at Io, who told you Earth’s version. One of her riggers has a son on an Earth ship that was there. She wants the crews to hear what was really said, whatever it costs her.',
        reply:'She plays it with her hand over the speaker. “Hand it over, and here come my lads to collect. That’s not talking. We’ve had that meeting.” She looks up at the lift. “Shift changes in ten minutes. Somebody’s going to get this onto the yard horn by accident, Captain, and I’m going to be furious about it.”',
        standing:{faction:'civilian',amount:2}},
      {to:'Commander Mae Calder',label:'Hand Commander Calder the gate record',
        wants:'Earthforce officer at Io. Her orders are to read Earth’s version aloud to the crews each morning. She will pay for your copy and lock it away, because she thinks a riot on the docks would get people shot.',
        reply:'She listens to all of it standing up. “I know that captain’s voice. We had the same instructor.” The drawer takes two keys, and she has both of them. “Six hundred people on that dock, and a platoon that’s never been shot at. I can keep them alive or I can keep them informed. Go on. Say it.”',
        credits:160,standing:{faction:'earth',amount:1},leak:{standing:{faction:'civilian',amount:-2},text:'The crane crews will go on hearing Earth’s version, and they will learn that you had the proof and sold it.'}},
    ],
  },
  {
    // 3.2, the third answer to Tamsin Roke. Colm Ridley joined Nightwatch in chapter 2. That he leaves it is original.
    id:'seal-count-sender',title:'Seal, count and sender',from:'Colm Ridley',when:brokeAway,
    ask:'What happened to your armband?',
    text:'“I handed it in. I’ve left Nightwatch. They wanted a list of everybody who gets calls from Babylon 5, with the names. And I thought, that can’t be right, because I sign for sealed freight here, and I know what goes on it. It’s the seal, the count and the sender. If it’s got those three, it’s legal anywhere, and there’s no space on it for names. So I showed them the form. They weren’t pleased with me.”',
    why:'“When it was just people grumbling, I didn’t mind it. Fifty credits a week. Then I got to thinking what a name’s for, and it’s for finding somebody. That’s all they wanted them for. But you can send a sealed crate right across the galaxy, and any inspector will pass it on the count, and he never gets to ask who’s in it. I should have thought of that before I wrote any of them down.”',
    note:'A sealed cargo manifest stays legal with the names cut out, as long as it still shows the seal, the number of items and the sender.',
    tell:[
      {to:'Bridie Cobb',label:'Tell Bridie Cobb names can be left off',
        wants:'Stores keeper at Mokafa, a freeport where people stop on their way out of Earth’s reach. She has to file a passenger list for every ship, and she would like to stop putting their names on it.',
        reply:'“So I needn’t put names? Not any? There was a lad sat where you are this morning and he wouldn’t tell me his, and I said, it’s only for the cup, love, and he still wouldn’t, he’d gone quite white. A count. Well, I can do a count, I count all day long. I do wish you’d come this morning.”',
        standing:{faction:'civilian',amount:2}},
      {to:'Commander Mae Calder',label:'Tell Commander Calder names can be left off',
        wants:'Earthforce officer at Io, who has orders to find deserters and runaway telepaths. She will have the rule changed so that names must be shown. She will pay for the tip.',
        reply:'“Twelve years I’ve been reading those forms, and I never saw it. The notice goes up tonight. Names to be shown.” She caps the pen. “I have orders to find these people, Captain. I didn’t write them.”',
        credits:130,standing:{faction:'earth',amount:1},leak:{standing:{faction:'civilian',amount:-1},text:'People running from Earth will have one way less to travel, and the freeports will know who closed it.'}},
    ],
  },
  {
    // side-pier, the third answer to Nightwatch.
    id:'every-towman',title:'Every towman there ever was',from:'Vesk Nor',
    ask:'Has anyone ever asked you for a crew list?',
    text:'“Once! Big office, very rude. Every name, they said, leave out one and we take the docks. So we sent every name. Every Drazi who ever pulled a cable here. Grandfathers. Grandfathers’ brothers. Ten thousand names, and four hundred of them are Vesk.”',
    why:'“A short list, they read in one day, and they come for you in the night. A long list, they must check. Is this Vesk alive? Go and look. Is that Vesk his uncle? Go and look. And nobody can say we left one out! They are still looking. Last month one came and asked for my grandfather. I showed him where he is buried.”',
    note:'One way to answer a demand for names is to give too many: the living and the dead together, with nobody left out, so that the list takes years to check.',
    tell:[
      {to:'Ruth Paredes',label:'Tell Ruth Paredes about the long list',
        wants:'Shop steward for the crane crews at Io. Earth’s loyalty police, Nightwatch, has asked her for the name of every union member.',
        reply:'“Everybody who ever paid dues.” It’s the first time you’ve heard her laugh. “That’s ninety years. That’s my mother. There’s a fellow in the first book who signed with a drawing of a crane.” She’s already reaching for the cabinet key. “They said nobody left out. Well, I wouldn’t want to be in breach.”',
        credits:60,standing:{faction:'civilian',amount:2}},
    ],
  },
  {
    // Sic Transit Vir (S3): Vir signs Narn out of the occupation as dead, under the invented name Abrahamo Lincolni, about two thousand in all.
    // It comes out without the captain's help, and Vir loses his post. The estate's sixty are original.
    id:'dead-on-paper',title:'Sixty dead men’s bread',from:'Sella Varn',years:[2260,2260],when:brokeAway,until:sleepersFound,
    ask:'What’s wrong with the count?',
    text:'“Sixty Narn were to come here for the harvest. Labour, the office calls it. They are prisoners. Then a form came to say they had all died of fever on the way. I was sorry, and I took sixty off the bread. Now I have the ship’s own account. It went on feeding sixty for a week, all the way to Minbar.”',
    why:'“I count things, Captain. It is all anybody wants from me. The form is signed by one Abrahamo Lincolni, and I know every house that has ever signed for a sack. There is no such house. Somebody is being very brave with a pen. If the office upstairs should ever learn to count, those sixty will die a second time.”',
    careful:'Centauri troops now occupy the Narn homeworld. If the Centauri learn that these sixty are alive, they will hunt them, and whoever forged the deaths will be caught.',
    note:'Sixty Narn prisoners recorded as dead of fever are alive on Minbar. Someone on the Centauri side is forging deaths, under the name Abrahamo Lincolni, to get Narn to safety.',
    tell:[
      {to:'Mar’Tesh',label:'Tell Mar’Tesh that they are alive',
        wants:'Ration officer at the Narn relief anchorage. The families of the sixty have been told they are dead. He will tell each family in private, and write nothing down.',
        reply:'“Sixty.” He takes down a sheet he had closed, and opens it again. “I shall enter it as a mistake in my arithmetic. I have never made one. They will be very surprised.” He has to look for his pen, and it is in his hand. “There is a woman here who sings for her husband in the evenings. I must go and interrupt her.”',
        standing:{faction:'narn',amount:3}},
      {to:'Commodore Tavio Rell',label:'Sell the name to Commodore Rell',
        wants:'Naval liaison on Centauri Prime. He has orders to find out why so many Narn prisoners are dying on the way to Minbar. He will pay for the false name and for the ship’s account.',
        reply:'“Lincolni.” He tries it again, slowly, as if it might improve. “I have dined with every house there is. Somebody in one of our embassies has been kind, Captain, and careless about it. I am obliged to find him. I shall begin with the spelling. That ought to take until spring.”',
        credits:200,standing:{faction:'centauri',amount:1},leak:{standing:{faction:'narn',amount:-2},text:'Centauri inspectors will start counting the passengers on every ship to Minbar, and the Narn will hear why.'}},
    ],
  },
  {
    // Wren Addy and the two rival ships: ch1.mjs missing-pilot and ch2.mjs two-ships-standing. Chapter 4 finds the other ship, the Penny Plain.
    id:'cabin-cut-out',title:'The ship with no cabin',from:'Aya Shiro',thread:'missing-ships',chapter:3,
    ask:'Is that storm damage?',
    text:'“That’s what the broker wrote. Come round this side. Look. Someone has cut all the way round the crew cabin and lifted it out. One pass. See the corners? No second try. I’ve been cutting for nine years, and I couldn’t do that line. And there, behind it, that’s the cargo, still strapped down. Forty new pumps, worth more than the ship.”',
    why:'“A raider wants the pumps. This one wanted the people. What for? I sent the hull number to Cutter Anchorage, because that’s the rule, and the dispatcher called me back herself. Fair Copy, missing since 2258. She wanted to know about the crew. So I went over it again with a lamp, and there’s nothing here I can tell her.”',
    note:'Fair Copy, one of the two rival ships that the missing pilot Wren Addy was looking for, has been sold for scrap at Orion. Whoever took it cut out the crew cabin and left the cargo.',
  },
  {
    id:'eleven-open-berths',title:'Eleven places at breakfast',from:'Pavel Nass',when:sleepersFound,thread:'missing-ships',chapter:3,
    ask:'Who are the empty places for?',
    text:'“For eleven of my passengers, Captain. A sleeper liner left here with sixty people in cold berths, and it reached the next port with forty-nine. Eleven lids open, no alarm, and their bags all there. I had put every one of them under myself. I say the same thing to each of them, last thing they hear. ‘Stay in your berth, and I’ll see you at breakfast.’”',
    why:'“There was a lady’s jewel case aboard, and nobody had touched it, so it wasn’t thieves. I went down the list to see what the eleven had in common. They had all come aboard in gloves and a little badge. They were telepaths. I wrote to the Psi Corps, and I was told there were no such passengers. But there were, Captain. I have their names, and what each of them asked for at breakfast.”',
    note:'Eleven passengers were taken out of their cold-sleep berths between ports, and nothing else was touched. All eleven were telepaths. The steward’s last words to them were: “I’ll see you at breakfast.”',
  },
  {
    // Ship of Tears (S3): telepaths are being wired into ships as a living control. Irell does not know that, and nobody here says it.
    id:'voice-with-no-cabin',title:'A voice where nobody lives',from:'Irell',when:brokeAway,thread:'missing-ships',chapter:3,
    ask:'What is the strangest thing you have heard?',
    text:'“A dark ship passed, very far out. I listened for a crew, and it had none. There were no steps and no air moving. It had no room for a person. But there was a man’s voice on it, human, and slow, as one speaks in sleep. He said, ‘I’ll see you at breakfast.’ He said it for four minutes.”',
    why:'“My teacher says that a weak signal borrows words from a stronger one. It may be so. But a borrowed voice does not grow tired, and this one did. By the end he was leaving out words. I have told four people. Each of them asked me kindly whether I had slept.”',
    note:'A Minbari watcher at Sector 83 heard a human voice on a dark ship that had no room for a crew. It kept repeating one sentence: “I’ll see you at breakfast.”',
  },
];

export const threads={'missing-ships':{chapter:3,
  intro:'Whoever takes the ships leaves the cargo behind. Three people have seen what is kept, and one of them has found a ship that Wren Addy was looking for when she disappeared in 2258.',
  tell:[
    {to:'Dr. Stephen Franklin',years:[2260,2262],label:'Give Dr. Franklin all three reports',
      wants:'Chief doctor on Babylon 5. He is treating telepaths who were found frozen in the hold of a ship. He wants to know where the others are, and what is being done to them.',
      reply:'“‘I’ll see you at breakfast.’” He lays the steward’s page beside the watcher’s and doesn’t say anything for a while. “I can’t tell you what I’ve got in my cold room. I can tell you I believe her. They don’t want ships, Captain. They want people. Get me that steward’s list. I’d like to know who I’m listening to.”',
      standing:{faction:'civilian',amount:2},remember:{contactId:'canon_franklin',mark:'+'}},
    {to:'Mova Kur',years:[2260,2262],label:'Sell Mova Kur all three reports',
      wants:'Insurance clerk at Brakir, buying for a client. The client is the Psi Corps, which controls Earth’s telepaths. It has been losing them, and it does not want anyone to know.',
      reply:'“The client has read it. He asks that the eleven be listed as never having travelled. It is a short form, and I have done it. Here is your fee. When you are next near anybody in gloves, Captain, please do not think of me.”',
      credits:240,leak:{psiHeat:3,text:'The Psi Corps will learn that you know its telepaths are being taken, and it will watch you more closely.'}},
  ],
  done:'You put the three reports from 2260 together and passed them on. Somebody is taking people, not ships, and telepaths most of all. One of them may have been heard, on a ship with no room for a crew.'}};

// Who's who. Sources:
//   Clark: Chrysalis (S1), Hunter, Prey (S2), Messages from Earth and Point of No Return (S3).
//   The break: Severed Dreams (S3). Clark's forces bomb Mars; Sheridan declares independence; Delenn's ships turn Earth's away.
//   Rangers: The Coming of Shadows (S2), Matters of Honor (S3). Delenn leads them once Sinclair is gone (War Without End, S3).
//   The Shadows: In the Shadow of Z'ha'dum (S2), Z'ha'dum (S3).
//   Garibaldi flies out and does not come back: Z'ha'dum (S3). G'Kar goes to look for him, alone: The Hour of the Wolf and Whatever Happened to
//   Mr. Garibaldi? (S4). The Kha'Ri under arrest: The Long, Twilight Struggle (S2). What Sera and Ta'Ren make of it is original.
export const primers=[
  {id:'president-clark',from:'Dina Holt',title:'President Clark',years:[2260,2260],ask:'What’s martial law?',
    text:'“It’s where the army runs everything and you’re not allowed to mind. President Santiago’s ship blew up, the New Year before last, and his deputy got the job. That’s Clark. Then somebody got a recording onto the news, and it was Clark, planning it. Planning it! So the Senate’s going to ask him, and what does he do? Shuts the Senate and sends in the soldiers.”'},
  {id:'b5-broke-away',from:'Sera Imani',title:'Why Babylon 5 broke away',years:[2260,2260],when:brokeAway,ask:'Is this still an Earth station?',
    text:'“No, it isn’t, not since Clark dropped bombs on Mars, on people’s houses, and Captain Sheridan came up on every screen we’ve got and said he wouldn’t take orders from that. So Earth sent warships to fetch us, and the Minbari came and stood in the way. The Minbari! Twelve years ago they were coming to kill us all. So we’re our own country now, and I’m proud of it, and I’m frightened to death, and I’d say so to anybody.”'},
  {id:'the-rangers',from:'Sera Imani',title:'The Rangers',years:[2260,2261],when:brokeAway,ask:'Who are the ones with the green brooch?',
    text:'“Those are the Rangers, that’s humans and Minbari, trained together, and they answer to Ambassador Delenn. They carry news out of places where the news has been stopped, and sometimes they carry people. That’s what the brooch is, it’s a human on one side and a Minbari on the other, holding up the same stone. Most of them hardly say a word to me, but you’ll have met Marcus, and I could listen to him all day, I really could.”'},
  {id:'the-shadows',from:'Tirenn',title:'The Shadows',years:[2260,2261],when:{any:[flag('canon.shadowsRevealed'),danced]},until:ancientsGone,ask:'What are the Shadows?',
    text:'“They are older than any of us, and they had been sleeping. A thousand years ago my people fought them, with the Vorlons at our side. They do not arrive as enemies. Someone courteous comes first, and asks what you want. Then your neighbour’s house is burning, and he has been told that you did it. They believe that war makes a people strong. I have served families after a war, Captain. It is not true.”'},
  {id:'garibaldi-missing',from:'Sera Imani',title:'What happened to Garibaldi',years:[2261,2261],when:flag('canon.captainAndChiefMissing'),until:flag('canon.captainAndChiefReturned'),ask:'Where’s Garibaldi?',
    text:'“Nobody knows! The Shadows had their ships all round the station, you could see them out of every window, and he got into a fighter and went out with the other pilots to face them. And then they left, all at once, and the others came back and he didn’t. He’s run security here since the place opened, and he’s in here every day, and now there’s no wreck and no body and no ship to spare to go and look. So Ambassador G’Kar’s gone to look for him, all on his own. You ask Ta’Ren about that. He won’t show it, but he’s furious!”'},
  {id:'gkar-goes-alone',from:'Ta’Ren',title:'Why G’Kar left the station',years:[2261,2261],when:flag('canon.captainAndChiefMissing'),until:flag('canon.captainAndChiefReturned'),ask:'Why has G’Kar gone to look for Garibaldi?',
    text:'“He says that he owes him. Mr. Garibaldi treated him as a friend, when he had no rank and no world. So he has taken one bag and gone from port to port to ask for him, alone. The Centauri hold Narn. They arrested the Kha’Ri, who governed us. G’Kar is the only one of our leaders who is still free, and the Centauri want him also. I told him that one human is not worth it. He heard me to the end. Then he went.”'},
];

// Reactions. Old news stops being news: nobody greets a pilot with 2260 after 2261.
const recent=recentUntil(2262);
const not=test=>({not:test});
export const reactions=[
  // 3.1, the day the station broke away
  {id:'station-stands',from:'Sera Imani',when:recent(won('ch3-severed-dreams')),
    text:'“They’re telling it in here like they were all out there with you. The fellow who does my bread says he fired a gun, and he was under that counter with me, holding my hand. I let him tell it. We were so frightened, and here we all are!”'},
  {id:'station-scarred',from:'Sera Imani',when:recent(lost('ch3-severed-dreams')),
    text:'“The Minbari came, or there’d be no counter here for you to lean on. But it was so many people, wasn’t it? Dr. Franklin’s not been in since. I send his lunch down and it comes back up with the lid on, and I worry about him, and I worry about you.”'},
  {id:'stamp-cleared',from:'Oren Pike',when:recent(flag('ch3.cutter','disabled'),brokeAway),
    text:'“Garibaldi sent me some pages out of that Nightwatch cutter’s archive, to check the stamps. There are forty orders with Tomas Rusk’s stamp on them, and he didn’t sign one. I’ve told him so, and I’ve kept two copies, in case anybody should dispute it.”'},
  {id:'stamp-burned',from:'Oren Pike',when:recent(flag('ch3.cutter','destroyed'),brokeAway),
    text:'“Tomas Rusk called. He wanted to know if any paper came off that cutter before it blew up. One page would do him. It had his old stamp on it, you see, on orders that he never signed, and without a page he can’t prove it. I told him I’d ask you.”'},
  {id:'starfury-boarded',from:'Dina Holt',when:recent(won('ch3-severed-dreams'),flag('ch3.lane','boarded')),
    text:'“Is it right you climbed inside a dead Starfury with two fleets shooting over your head? What for? No, don’t tell me, I’ve got a bet on. Oh, go on, tell me. Was it for the parts? I said it was the parts.”'},
  // 3.2, the list of sleepers
  {id:'list-to-bester',from:'Bridie Cobb',when:recent(flag('ch3.manifest','bester')),
    text:'“Nella’s heard about that list, love, and who you gave it to. She’ll still pour for you, she’s a good girl, only she won’t look up while she does it. I told her you’d have had a reason, and then I couldn’t think what it was. Did you have one?”'},
  {id:'list-kept',from:'Bridie Cobb',when:recent(flag('ch3.manifest','kept'),not(flag('ch3.manifestCut'))),
    text:'“Nella hid that list of yours in my flour bin, and I wasn’t supposed to know. Then two Psi Corps men came through and turned out all my cupboards, and one of them went into the flour right up to his elbow, and I thought I’d faint. And it wasn’t there! She’d moved it the night before, and never said a word to me.”'},
  {id:'list-cut',from:'Colm Ridley',when:recent(flag('ch3.manifestCut')),
    text:'“You cut the names out? And they had to take it?” He has to sit down on a crate. “Only I’d worked it out, you see, but I’d never tried it. I didn’t know if it was true. And it’s true.”'},
  {id:'courier-gone',from:'Kessa Dorn',when:recent(lost('ch3-ship-of-tears')),
    text:'“You used my relay to tell Garibaldi that courier got away. He called back an hour after you’d gone. He didn’t mention you. He asked what the weather was like on a planet, any planet. I read him the forecast for Geneva. He sounded tired, Captain.”'},
  // 3.3, six ways through it
  {id:'line-held',from:'Irell',when:recent(won('ch3-shadow-dancing'),flag('ch3.patronRoute','formation')),
    text:'“I heard the battle as a wall of sound, and your engine was one steady note in it. It did not move. I wrote down the time. Later I learned that a hospital ship had been calling. Did you hear that too?”'},
  {id:'line-broken',from:'Irell',when:recent(won('ch3-shadow-dancing'),flag('ch3.patronRoute','broke')),
    text:'“One engine left the line, and I thought, that one is afraid. Then Third Mercy came in with every lamp lit, and you were beside her. I have corrected my log. I should like to apologise for the first entry.”'},
  {id:'case-delivered',from:'Ka’Teth',when:recent(won('ch3-shadow-dancing'),flag('ch3.patronRoute','delivered')),
    text:'“You went out past my window with a black courier, guarding a man with a case. There was a ferry full of people behind you. I do not know what was in the case. I hope that it was heavy.”'},
  {id:'ferry-covered',from:'Ka’Teth',when:recent(won('ch3-shadow-dancing'),flag('ch3.patronRoute','turned')),
    text:'“A child on Last Light drew you a picture, and the purser sent it here. Your ship has legs, for some reason. I have hung it over the scales, and that is where it stays.”'},
  {id:'pods-home',from:'Irell',when:recent(won('ch3-shadow-dancing'),flag('ch3.patronRoute','rescue')),
    text:'“Your pods each had a beacon, and I could hear them all, every one a little out of time. Then they went quiet, one after another, because you had lifted them in. I had not known that silence could be good.”'},
  {id:'wrecks-first',from:'Irell',when:recent(won('ch3-shadow-dancing'),flag('ch3.patronRoute','salvage')),
    text:'“You were scanning the wrecks while the pods were calling. I could hear both. I kept telling myself you had not heard them. Please do not tell me whether I was right. Come in from the stair.”'},
  {id:'dance-lost',from:'Irell',when:recent(lost('ch3-shadow-dancing')),
    text:'“I still have the recording of that day. My teacher says I should put it away, and that everyone who flew has their own. There is tea. It is for anyone who was there, and you do not have to say what you did.”'},
  {id:'sheridan-gone',from:'Sera Imani',years:[2261,2261],when:recent(danced),until:{resolved:'ch4-apotheosis'},
    text:'“They say Captain Sheridan’s dead, out on some planet I can’t pronounce, and nobody here will say it out loud, so I’m saying it. They come in and order a dinner and then they sit and look at it, and I don’t know what to do for any of them. Sit with me a minute, would you? You don’t have to talk.”'},
  // Side stories
  {id:'pier-sat-tight',from:'Edda Pell',when:recent(won('side-pier'),flag('side.pier','held')),
    text:'“My youngest has drawn all the tugs across the pier mouth, with you in the middle. It’s good, it is. She wanted to take it to school, and I said no, and she cried. I couldn’t tell her why. Not this year.”'},
  {id:'pier-filed',from:'Edda Pell',when:recent(won('side-pier'),flag('side.pier','petition'),not(flag('side.pierList'))),
    text:'“Our petition’s gone to a second committee. Harrow’s that pleased. It means Nightwatch can’t touch the leases, not for now. They still stand about and count us, though. I’ve started walking home the other way.”'},
  {id:'pier-listed',from:'Edda Pell',when:recent(won('side-pier'),flag('side.pierList')),
    text:'“Two fellows with armbands came looking for my gran. She’s on the pier list, like everybody who ever worked here. She’s been dead since I was little. I told them she’s on nights. My hands were shaking after.”'},
  {id:'pier-signed',from:'Edda Pell',when:recent(lost('side-pier')),
    text:'“There’s a Nightwatch man on the pier gate now, and he’s learned all our names. Says good morning, Edda. Asked after my kids, yesterday. I never told him I’d got kids.”'},
  {id:'trainees-through',from:'Tirenn',when:recent(flag('rangers.quietCargo','held'),{completed:'ranger-quiet-cargo'}),
    text:'“The young Rangers you brought have been given to me to feed. One is human, and he asked what the spoon was for. I gave him my own teacher’s answer. I had not thought about it for fifty years, and I am no longer certain that it is right.”'},
  {id:'trainees-sold',from:'Tirenn',when:recent(flag('rangers.quietCargo','sold')),
    text:'“The trainees arrived, but somebody had been told to expect them. They will not say who sold the route. They are being very careful to say it only when you are not in the room. I thought that you should know.”'},
  {id:'watch-held',from:'Tirenn',when:recent(flag('rangers.longWatch','held'),{completed:'ranger-long-watch'}),
    text:'“I am told that you could have caught the man who set that trap, and that you ran for the gate, because you had been asked to. The young ones find it dull. I have told them that you kept your word, and that they should think about that while they eat.”'},
  {id:'watch-hunted',from:'Tirenn',when:recent(flag('rangers.longWatch','hunted'),{completed:'ranger-long-watch'}),
    text:'“The Rangers say that you were told to run for the gate, and that you went after that man Kell first. Two of them argued about you through a whole meal, and raised their voices. That is not done at my table. I do not think they have settled it.”'},
  // The nine at Procyon (the case quiet-road and its mission side-quiet-road)
  {id:'nine-vesk',from:'Vesk Nor',when:recent({case:{id:'quiet-road',is:'solved'}}),
    text:'“Two black ships, all evening at my window. Nine telepaths, they say, where are they? I say, do they need a tow? No? Then mooring is by the hour.”'},
  {id:'nine-mova',from:'Mova Kur',when:recent({case:{id:'quiet-road',is:'solved'}},not({case:{id:'quiet-road',is:'missed'}})),
    text:'“The client says that your ferry had nine empty berths. I told him that the berths were real. So they were. I have not refunded him.”'},
  {id:'nine-pavel',from:'Pavel Nass',when:recent({case:{id:'quiet-road',is:'missed',to:'Pavel Nass'}}),
    text:'“I have said nothing to anybody about your nine, Captain. I did put by nine breakfasts, in case they came this way. They kept very well.”'},
  {id:'nine-cup',from:'Colm Ridley',when:recent(won('side-quiet-road')),
    text:'“Somebody’s left a cup on my rack. Washed. It wasn’t there before they came. I haven’t moved it.”'},
  {id:'nine-taken',from:'Colm Ridley',when:recent(lost('side-quiet-road')),
    text:'“I put the rack back. I still say good night to it. I don’t suppose that does any harm.”'},
  // Who was told
  {id:'told-record-ruth',from:'Nessa Boyd',when:recent(told('ultimatum-heard','Ruth Paredes')),
    text:'“Somebody played the Agrippa’s captain over a loudspeaker at Io, dear, right across the yard. They’ve docked the whole shift a day’s pay for it. But it was a good clean copy, and they heard every word he said.”'},
  {id:'told-record-calder',from:'Nessa Boyd',when:recent(told('ultimatum-heard','Commander Mae Calder')),
    text:'“I had a visit. A young man, very nicely spoken. He knew I’d been telling people what I heard, and he wanted to see my eyesight certificate. My eyesight, dear. For the radio. I’ve to be out by the spring.”'},
  {id:'told-sixty-martesh',from:'Mar’Tesh',when:recent(told('dead-on-paper','Mar’Tesh')),
    text:'“That singer you made me interrupt has had a message from Minbar. It gives no name, and it complains about the food. She says nobody else in the world complains like that. She has read it to the whole tent.”'},
  {id:'told-sixty-rell',from:'Mar’Tesh',when:recent(told('dead-on-paper','Commodore Tavio Rell')),
    text:'“The Centauri count every passenger for Minbar now. They count them again at the gate, and they cut open the bread. Two ships were turned round. I do not know what they were told, Captain, or by whom. I have stopped saying any numbers aloud.”'},
  {id:'told-count-mina',from:'Colm Ridley',when:recent(told('seal-count-sender','Bridie Cobb')),
    text:'“There’s a list come through from Mokafa. ‘Passengers, nine, assorted. One sticky.’ It’s got the seal, the count and the sender, so I passed it. That’s nine people. I had to go and stand in the corridor for a bit.”'},
  {id:'told-count-calder',from:'Colm Ridley',when:recent(told('seal-count-sender','Commander Mae Calder')),
    text:'“New forms are in. There’s a box for names on everything sealed now, and it won’t go through without it. I only told the one person. Was it you, Captain? I thought you were asking because you were interested.”'},
  {id:'told-names-ruth',from:'Ruth Paredes',when:recent(told('every-towman','Ruth Paredes')),
    text:'“We took them ninety years of members, on a cargo lift. Paper, every sheet, and Nightwatch had to sign for the weight. Now they want us to tell them which ones are alive. That went to a vote. The vote was no.”'},
  {id:'told-breakfast-franklin',from:'Pavel Nass',when:recent(told('missing-ships:3','Dr. Stephen Franklin')),
    text:'“Your doctor called me for the names of my eleven, and what each of them had ordered for breakfast. He’d like to say it back to them, he told me. I’m so very glad that somebody will. Would you thank him for me?”'},
  {id:'told-breakfast-mova',from:'Pavel Nass',when:recent(told('missing-ships:3','Mova Kur')),
    text:'“A gentleman from the Psi Corps came and took away the liner’s passenger list, and he has left me another one. Forty-nine names. He asked if I was certain I’d ever counted sixty. I have been counting sleepers for thirty-one years, Captain. I was certain. But I went and looked up my own tally when he’d gone, and it upset me very much that I had to.”'},
  // Colm Ridley and the four mechanics (ch2.mjs night-repairs).
  {id:'emil-apology',from:'Colm Ridley',when:recent(brokeAway,told('night-repairs','Colm Ridley')),
    text:'“You remember those four mechanics you told me about. I sent them a message to say sorry. It came back marked ‘nobody of that name here’. But I run the relay, so I know there is. They just didn’t want it. Should I try again?”'},
];
