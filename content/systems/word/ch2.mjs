// Word of mouth, chapter 2 (2259). Rules, data shape and writing standard: content/systems/venue-word.mjs, docs/plans/word-of-mouth.md and
// docs/plans/word-of-mouth-seasons.md.
// Order of the year: The Geometry of Shadows (2x03), The Coming of Shadows (2x09, the war starts), In the Shadow of Z'ha'dum (2x16,
// Nightwatch recruits on Babylon 5), Confessions and Lamentations (2x18, the Markab), The Long, Twilight Struggle (2x20, the Narn
// surrender), The Fall of Night (2x22). 2.1 is 2x03, 2.2 is 2x09 and 2.3 opens on 2x20, so 2x16 and 2x18 fall between 2.2 and 2.3.
import {flag,told,won,lost,recentUntil} from './when.mjs';

const warBegun={resolved:'ch2-geometry'};// 2.2 opens on the day of the attack
const afterWarStart={resolved:'ch2-coming-of-shadows'};
const surrendered=flag('canon.narnSurrender');
// As in ch4.mjs: a pilot who skipped The Long Night never set the first flag.
const narnFree={any:[flag('canon.narnFreed'),flag('canon.ancientsDeparted')]};
const quadrantRecord='Quadrant 14 gate recorder. Every gun platform around the colony stops transmitting, all within six minutes. No attacking ship identified. Two hours later a Centauri squadron arrives. Its commander, on an open channel: “The guns are already dead. Who else is here?” Narn patrol ships come in behind it, see the Centauri, and open fire.';

export const venueWord=[
  {
    // The Coming of Shadows (S2): the Shadows destroyed the colony’s defences, and the small Centauri squadron that followed took the credit.
    // Nobody outside Londo’s circle knows. Voria’s nephew and the recorder’s wording are original.
    id:'quadrant-14-victory',title:'Quadrant 14: the Centauri account',from:'Voria Pellano',years:[2259,2260],when:warBegun,conflict:'quadrant-14-burned',
    ask:'What are the banners for?',
    text:'“For Quadrant 14, Captain! The largest colony the Narn had, taken in one morning by one small squadron. My sister’s boy was aboard. He has a medal, and three houses that never returned her calls have asked her to dinner. One had quite forgotten what good news sounds like.”',
    why:'“When I was a girl this gallery was full of ships coming home. Colonies given up, garrisons recalled, and always somebody explaining that it was wisdom. If one squadron of ours can do this, then we are still the Centauri. I have not asked my nephew how it was done. He does not seem to want me to.”',
    note:'The Centauri say one small squadron of theirs destroyed the Narn defences at Quadrant 14, in the attack that started the war between the two peoples.',
    settle:{systemId:'gthar_approach',hail:quadrantRecord,
      note:'Settled, and this account is false: the colony’s guns were already silent two hours before the Centauri squadron arrived. Everybody blames the Centauri because Narn patrol ships found them there. The record does not show who silenced the guns.'},
  },
  {
    // Sheridan got the Narn civilians released after the attack (The Coming of Shadows), which is how Va’Leth is free to tell it.
    id:'quadrant-14-burned',title:'Quadrant 14: the Narn account',from:'Va’Leth',years:[2259,2260],when:warBegun,conflict:'quadrant-14-victory',
    ask:'Were you here when the war started?',
    text:'“In the shelter, with nine patients. The guns stopped, and nobody had called an attack. We sat two hours in the dark. Then the Centauri ships came, and their officer walked down our street looking at the fires. I have seen men who have won something. He looked as if he had come to the wrong house.”',
    why:'“Our patrol ships came and found the Centauri standing over us, so every Narn alive knows who did it. I have cause to hate them. I would gladly give them this as well. But I counted the hours, because one patient needed turning in each, and the hours are wrong. If the Centauri came late, somebody else was early, and I would like to know who to be afraid of. The gate writes down everything that passes it.”',
    note:'A Narn who survived the attack on Quadrant 14 says the colony’s guns fell silent two hours before any Centauri ship arrived.',
    settle:{systemId:'gthar_approach',truth:true,hail:quadrantRecord,
      note:'Settled, and this account is true: the colony’s guns were silent two hours before the Centauri arrived. Everybody blames the Centauri because Narn patrol ships found them there. The gate could not identify the ships that silenced the guns.'},
    tell:[
      {to:'Ta’Ren',label:'Give Ta’Ren the gate record',
        wants:'Narn elder on Babylon 5, who cares for the refugees from that colony. He wants to tell the families the truth, even if the truth is that nobody knows who did it.',
        reply:'“Six minutes. My cousin commanded one of those platforms. They ask me who to curse, Captain, and now I must go and tell a widow that I do not know. She will be angry with me. Let her. It will do her good to shout at somebody who is there.”',
        standing:{faction:'narn',amount:2},remember:{contactId:'taren',mark:'+'}},
      {to:'Voria Pellano',label:'Show Voria Pellano the gate record',
        wants:'Usher at the arrivals hall on Centauri Prime, who told you about the victory. She wants to know what her nephew will not tell her. She will pay for her copy and keep quiet about it.',
        reply:'“‘Who else is here.’ That is his commander. He has dined with us. So somebody else burned the house, and we were found standing in it, and I put up the banners. No, I shall not tell my sister. She has only just been asked to sit down.”',
        credits:90,standing:{faction:'centauri',amount:1}},
      {to:'Morden',label:'Sell Morden the gate record',years:[2259,2260],
        wants:'A courteous man at the Babylon 5 bar who buys secrets for employers he will not name. He wants your copy, and he wants you to forget that there was one.',
        reply:'“Six quiet minutes and a frightened officer. It isn’t much of a recording, is it?” It goes inside his jacket. “People would only argue about it. They’d want to know who, and then they’d want to know why, and they’re so tired already. You look tired yourself, Captain. Is there something I can get you?”',
        credits:180,leak:{standing:{faction:'narn',amount:-1},text:'The families from the colony will be told that the gate record is gone, and that you had the last copy.'}},
    ],
  },
  {
    // 2.3, the decoy. A wreck that reads as a ship in hiding is original.
    id:'warm-wreck',title:'The wreck that is still warm',from:'Ka’Teth',years:[2259,2259],
    ask:'Have you ever lost a tow?',
    text:'“Once, and I do not discuss it. The front half of a Narn heavy cruiser, bound for scrap. The cable parted a little way past Babylon 5. Nobody had drained its reactor, so it is out there still, dark and warm. A scout would swear on his mother’s grave that it was a whole ship, hiding.”',
    why:'“I told the claims clerk that it burned up, so you did not hear this here. But scouts are lazy, Captain. They look for heat and weight, and when they find some they stop looking. I once watched a patrol spend half a day calling on a cargo hold to surrender. It never did. I was very proud of it.”',
    note:'Half a Narn cruiser is adrift near Babylon 5 with its reactor still warm, and on a scanner it looks like a whole ship in hiding.',
  },
  {
    // 2.2, the third way to fill Ka'Dar.
    id:'two-to-a-bunk',title:'Two to a bunk',from:'Rath Geln',
    ask:'How do you sleep on a long run?',
    text:'“In pairs! One bunk, two Drazi. I sleep, he flies. He sleeps, I fly. Bunk never gets cold. Green crew laughed at us. Green crew carried six. We carried twelve, same ship, same air. We win!”',
    why:'“Humans count beds. Wrong! Count air. Short run, a freighter has air for twice its bunks, if nobody brings boxes. Boxes are heavy. Heavy ship is slow, slow ship runs out of air. So leave the boxes and bring the people. People will complain. Good! Dead people do not complain.”',
    note:'On a short run two people can take turns in one bunk, so a transport can carry far more passengers if their belongings stay behind.',
    tell:[
      {to:'Keth’Var',years:[2259,2261],label:'Tell Keth’Var how two share a bunk',
        wants:'Liaison for the Narn relief fleet, who moves refugees out of the war. He has too few ships, and he will use this on every one of them.',
        reply:'“In turns. My father’s shift slept so, in the mines.” He starts rubbing out the numbers on his wall and writing larger ones. “They will have to leave everything. Their grandmothers’ chests, the temple bowls. I shall be the one who tells them. Finish your drink elsewhere, Captain. It is going to be loud in here.”',
        standing:{faction:'narn',amount:2}},
      {to:'Kessa Dorn',label:'Tell Kessa Dorn how two share a bunk',
        wants:'Dispatcher for the rescue cutters at Tau Ceti. Her crews often find more survivors than they have berths for, and she wants a rule they can use. She will pay for it from the training fund.',
        reply:'“Two to a litter. We’ve done it, when it was bad, and the crews reported it as if they’d broken something. Say the numbers again. Air first, then bunks, and no boxes. Right. That goes in the book tonight, and every cutter flies with it from tomorrow.”',
        credits:60,standing:{faction:'civilian',amount:1}},
    ],
  },
  {
    // One missing person, the third way to find Sera.
    id:'hiring-board',title:'The card on the hiring board',from:'Joss Harrow',
    ask:'How do you find somebody who’s gone off?',
    text:'“You don’t. You let ’em find you. Every port’s got a hiring board, and anybody who’s walked off one job reads it each morning looking for the next. Pin up a card with something on it only they’d know. No name. Then leave it be. If they want finding, there’ll be an answer on the back.”',
    why:'“Folk go off for a reason. Bad boss, bad husband, some office with a form. Ask after ’em by name and you’ve told whoever it is that they’re worth chasing. A card doesn’t tell anybody anything. It’s slow, mind. I waited six weeks once for a crane man. Turned out he’d got married.”',
    note:'You can reach someone in hiding without naming them: pin a card on the ports’ hiring boards, with something only they would know, and let them decide whether to answer.',
  },
  {
    // Earth stays neutral and refuses the Narn military aid (Acts of Sacrifice, S2). Nightwatch pays fifty credits a week (In the Shadow of
    // Z'ha'dum, S2). The mechanics and the berth are original.
    id:'night-repairs',title:'The leak on berth nine',from:'Edda Pell',years:[2259,2260],when:afterWarStart,until:{resolved:'ch3-severed-dreams'},
    ask:'What are you working on so late?',
    text:'“Pumps. Not ours. There’s Narn relief tugs coming in with their cooling shot, and the harbour office won’t let us touch them. Earth’s neutral, see. So four of us do it after shift, and it goes in the book as a leak on berth nine. There isn’t a leak. If anybody asks you, though, there’s a leak.”',
    why:'“’Cause they’re carrying sick people. I don’t know. Somebody ought to. But I’ve got two kids and a supervisor, and there’s folk going round now in black armbands who get paid to write down what you say. My two think I’m on lates. So, you know. Mind where you say it.”',
    careful:'Earth is neutral in the war, and the port forbids work on Narn ships. A new group called Nightwatch pays people to report the disloyal. If it hears about this, four mechanics could lose their jobs or be arrested.',
    note:'Four New Harbor mechanics secretly repair Narn relief ships at night, against the port’s neutrality rules.',
    tell:[
      {to:'Va’Leth',label:'Give Va’Leth the berth number',
        wants:'Clinic runner at the Quadrant 14 relief platform. The tugs that bring her medicine keep breaking down on the way, and she will tell their pilots by word of mouth, never in writing.',
        reply:'“Berth nine, after their late bell. I shall say it to the pilots and to nobody else. Two tugs did not come this month, and one of them had my drips aboard. Do not carry our thanks to your mechanic, Captain. A thank-you is evidence.”',
        standing:{faction:'narn',amount:2}},
      {to:'Colm Ridley',label:'Report the night repairs to Colm Ridley',
        wants:'Relay technician at Procyon. He has joined Nightwatch, which pays him to write down things like this and send them to Earth. Nightwatch pays for a good report.',
        reply:'“Four of them, in an Earth port? After hours?” He writes it slowly and asks you how to spell ‘coolant’. “They’re not in trouble, Captain. It’s nothing like that. Somebody sits down with them and explains. There’s a box at the bottom here for whether they seemed sorry.”',
        credits:140,standing:{faction:'earth',amount:1},leak:{standing:{faction:'civilian',amount:-2},text:'The four mechanics will be questioned, and New Harbor’s dockers will hear that you reported them.'}},
    ],
  },
  {
    // Confessions and Lamentations (S2): the Markab government hid the plague out of shame, and the deaths on Babylon 5 were certified as
    // natural causes. Franklin and Dr. Lazarenn find the cure too late. Word here only sends Franklin to ask the question he asks anyway.
    id:'burial-cloth',title:'The order for burial cloth',from:'Daven Sol',years:[2259,2259],when:afterWarStart,until:surrendered,
    ask:'You look tired. Is everything all right?',
    text:'“It is kind of you to ask, and I would rather you had not. We have had an order from home, for burial cloth. A great deal of it. When I asked what had happened, I was told that the accounts are in good health. One does not say that of accounts.”',
    why:'“There is a word we do not use in front of visitors. Long ago some people behaved badly, and then they were taken from us, every one. So if that word is said now, everybody wonders what you have done. Nobody at home will be the first to say it. I am only a supply nurse, and I have perhaps said too much. Please do wash, before you go.”',
    note:'The Markab, one of the smaller League peoples, are ordering burial cloth in bulk and will not say why. A Markab nurse fears a sickness that his people are too ashamed to name.',
    tell:[
      {to:'Dr. Stephen Franklin',label:'Tell Dr. Franklin about the order',
        wants:'Chief doctor on Babylon 5, where many Markab live. He wants to know whether they are ill. He will ask it openly. That shames them, and once the word is out, other people on the station may turn on them.',
        reply:'“Burial cloth. How much? No, don’t tell me, I can guess. I’ve had Markab die on this station lately, and every certificate says natural causes. I didn’t like it the first time. There’s a Markab doctor here I’ve known for years. I’m going to go ask him, and I’m going to stand there until he tells me.”',
        standing:{faction:'civilian',amount:2},remember:{contactId:'canon_franklin',mark:'+'}},
      {to:'Bridie Cobb',label:'Warn Bridie Cobb about the order',
        wants:'Stores keeper at Mokafa, a freeport where every crew eats from one kitchen. She wants to keep them safe, so she will turn away every Markab crew, sick or well, and they will have to find food and air somewhere else. She will pay you for the warning.',
        reply:'“Oh, those poor people. Only there’s sixty here drink out of the same cups, and I’ve a Markab crew due Thursday, nice lads, they bring me biscuits. I can’t let them in, can I? I’ll have to go down to the airlock and say it to them myself.”',
        credits:60,standing:{faction:'civilian',amount:1}},
    ],
  },
  {
    // Wren Addy: ch1.mjs missing-pilot. She filed for Sector 14 and was never seen again. Her boat comes back in chapter 4, at Quadrant 14.
    id:'two-ships-standing',title:'Two ships, standing still',from:'Tesa Ol',years:[2259,2262],thread:'missing-ships',chapter:2,
    ask:'Has anyone paid you to look for a ship?',
    text:'“One human paid for two searches. W. Addy, parts pilot, in your year 2258. She wished to know where two ships had last been measured, and she knew the mass of both without looking it up. We refunded one search. It was the same place. Sector 14, side by side, and neither one was moving.”',
    why:'“A lost ship drifts. These did not drift, by any measurement we own. Something was holding them. We wrote this to the rescue service, and they replied that nothing is there and we had made an error. It is true that nothing is there. We have weighed it again since, to be sure. She did not say thank you. She was already walking.”',
    note:'Wren Addy, a parts pilot missing since 2258, learned from the Vree that the two ships she was looking for stood still in empty space at Sector 14, as if held. She went there, and did not come back.',
  },
  {
    id:'two-claims',title:'Claims that come in pairs',from:'Mova Kur',thread:'missing-ships',chapter:2,when:afterWarStart,
    ask:'What kind of claim worries you?',
    text:'“The kind that arrives in pairs. A freighter goes missing, and the owner files. Some days later a Narn depot that it had flown past is burned to the ground, and the depot files. I already have two such pairs from this war. Both times, the ship went first.”',
    why:'“Acts of war are excluded from every policy I write. My office says the Centauri did both, so we need pay for neither. It is a pleasing argument. But no admiral sinks a small freighter days early. He would be announcing himself. Somebody did not want those crews to mention what they had passed.”',
    note:'Two freighters vanished near Narn depots, and each depot was destroyed some days later. Both times, the ship vanished first.',
  },
  {
    id:'not-on-the-list',title:'The ships nobody boasts about',from:'Keth’Var',thread:'missing-ships',chapter:2,when:afterWarStart,
    ask:'Who do you think is taking your freighters?',
    text:'“I wanted it to be the Centauri. They print their victories, did you know? Every ship they kill, with the name of the noble who did it and how he was dressed. My officers buy the lists. We have already lost four freighters, and I have looked for them in the lists. Not one is there.”',
    why:'“A Centauri will put his name to a ship that hit a rock. If he had killed four of ours there would have been a dinner. So somebody is taking our ships and saying nothing. Either the Centauri do not know about it, or they know and are ashamed. I have been a pilot for twenty years, and I do not like either of those.”',
    note:'Four Narn freighters lost in the war are missing from every Centauri list of victories, so the Centauri may not be the ones taking them.',
  },
];

// The missing ships. Knowledge gate (docs/reviews/b5-season-story-bible.md): in 2259 nobody outside Sheridan's and Delenn's circle has a name for it,
// and these two takers do not share what they suspect. Sheridan lost his wife Anna with the Icarus (Revelations, S2).
export const threads={'missing-ships':{chapter:2,
  intro:'The war gets the blame for every ship that vanishes now. Three people have noticed something the war does not explain, and one of them has news of Wren Addy, a parts pilot missing since 2258.',
  tell:[
    {to:'John Sheridan',years:[2259,2260],label:'Give Captain Sheridan all three reports',
      wants:'Commands Babylon 5. He wants proof that somebody other than the Centauri is taking these ships. He can’t say so in public until he has it.',
      reply:'“So the ship goes first, and then the place it could’ve warned.” He reads it again from the bottom up. “That’s not bad luck. That’s somebody clearing the road. I lost someone on a ship that didn’t come home, Captain, so I’m going to read every one of these names. Then I’m going to go wake somebody up.”',
      credits:100,standing:{faction:'earth',amount:1},remember:{contactId:'canon_sheridan',mark:'+'}},
    {to:'Commodore Tavio Rell',years:[2259,2260],label:'Sell Commodore Rell all three reports',
      wants:'Naval liaison on Centauri Prime. If somebody else has been helping his side win, he does not want it known. He will pay for the reports and for the names of the three people who made them.',
      reply:'“I served thirty years in a navy that only went backwards. Now we win. I have not asked why, and I notice that the officers who do ask are sent to posts without windows. So. Half of this is for carrying the pages, Captain. The other half is for forgetting them.”',
      credits:220,standing:{faction:'centauri',amount:1},leak:{standing:{faction:'narn',amount:-2},text:'The Narn will not be warned that somebody else is taking their ships, and they will learn who sold the proof.'}},
  ],
  done:'You put the three reports from 2259 together and passed them on. Somebody is removing the ships that might have given a warning, and it does not seem to be the Centauri. Nobody can say who it is.'}};

// Who's who. Sources:
//   Technomages: The Geometry of Shadows (S2). They use science to appear as magic, and all leave for a hiding place.
//   The war: The Coming of Shadows (S2). Emperor Turhan came to Babylon 5 to apologise to the Narn, collapsed, and died on the station.
//   Nightwatch: In the Shadow of Z'ha'dum and The Fall of Night (S2): the Ministry of Peace, fifty credits a week, black armbands.
export const primers=[
  {id:'technomages',from:'Oren Pike',title:'Technomages',years:[2259,2259],ask:'What is a technomage?',
    text:'“I can only tell you what I’ve observed. They will show you a trick, and tell you that it’s done with science, and you’ll never find the machine. They keep to themselves. I have checked in eight crates for them this week, and I have a receipt in my own handwriting for a ninth, which I don’t remember. They’re leaving, all of them at once. I asked one of them what from, and he said, ‘You’ll know.’ I haven’t liked to ask again.”'},
  {id:'narn-centauri-war',from:'Sera Imani',title:'The Narn–Centauri War',years:[2259,2260],when:warBegun,until:surrendered,ask:'How did the war start?',
    text:'“It was the Centauri. They hit the biggest colony the Narn have, out at Quadrant 14, and their own Emperor was a guest on this station when they did it. He was an old man, and they say he’d come to make peace, and he died here. So now the Centauri want their empire back, and the Narn remember being slaves in it. Earth’s neutral, so I serve both of them, and I’ve got one lot singing and the other lot crying.”'},
  {id:'refugees',from:'Mar’Tesh',title:'What a refugee is owed',years:[2259,2261],when:warBegun,until:narnFree,ask:'What happens to the people who get out?',
    text:'“They stand in a line. If a station takes them, they are refugees, and somebody must feed them. If it does not, they are passengers who have not paid. They have no papers, because the office that printed the papers is a hole. Babylon 5 takes ours. Most ports ask first whether the Centauri will mind. So whoever boards, boards for a place in the good line.”'},
  {id:'nightwatch',from:'Colm Ridley',title:'Nightwatch',years:[2259,2259],when:afterWarStart,ask:'What’s the armband for?',
    text:'“It’s Nightwatch. It’s new. It’s the Ministry of Peace, so it’s all official, straight from Earth. How it works is, you get fifty credits a week for keeping your ears open, and if people are saying things that stir folk up, you write it down and you send it in. And I’m up all night with the relay anyway, so I thought, why not me? It isn’t spying. I did ask them that. They were very clear about it.”'},
];

// Reactions. Old news stops being news: nobody greets a pilot with 2259 after 2260.
const recent=recentUntil(2261);
const not=test=>({not:test});
// Daven Sol after Confessions and Lamentations. ISN reports the homeworld dead; a few Markab in isolated places may have lived. He is never
// cheerful about it and never names it. He has no end year: it does not stop being so.
const markabGone=(...tests)=>({all:[surrendered,...tests]});
export const reactions=[
  // 2.1, the technomages' road
  {id:'road-burned',from:'Oren Pike',when:recent(won('ch2-geometry'),flag('ch2.navLog','burned')),
    text:'“A broker’s man was in, asking which way the technomages went, and whether you had kept a record of it. I said that to the best of my knowledge there was nothing in your nav log. I trust that was correct?”'},
  {id:'road-kept',from:'Oren Pike',when:recent(won('ch2-geometry'),flag('ch2.navLog','kept')),
    text:'“There’s a broker buying flight logs, and he is offering a month’s pay for yours in particular. I told him that I only deal with crates. He had your hull number, Captain, and he didn’t get it from me. Somebody has told him you had something to sell.”'},
  {id:'mages-lost',from:'Sera Imani',when:recent(lost('ch2-geometry')),
    text:'“You remember that tall fellow in the robe, who used to sit by the noodle stall? His people left in a dreadful hurry, and one of their ships was in a bad way when it went, and nobody has heard a word since. I do hope they’re all right. Did he say anything to you?”'},
  // 2.2, the relief transport
  {id:'boarded-list',from:'Mar’Tesh',when:recent(won('ch2-coming-of-shadows'),flag('ch2.berths','list'),not(flag('ch2.berthsShared'))),
    text:'“Your two hundred were counted off at Babylon 5. I have the slip. The other two hundred ate here this morning. They asked me your name, and whether you were coming back. I said yes. Was I right?”'},
  {id:'boarded-shared',from:'Mar’Tesh',when:recent(won('ch2-coming-of-shadows'),flag('ch2.berthsShared')),
    text:'“Three hundred people, from a ship with two hundred bunks. Their bags are piled on that wall as high as the window. No one has touched them. I have found a cloth to keep off the dust.”'},
  {id:'boarded-varo',from:'Mar’Tesh',when:recent(won('ch2-coming-of-shadows'),flag('ch2.berths','varo')),
    text:'“The passengers who bought their bunks have sent us a crate of wine. The families who gave them up are at that table. I have not told them where it came from. Would you like it?”'},
  {id:'relief-lost',from:'Mar’Tesh',when:recent(lost('ch2-coming-of-shadows')),
    text:'“Ves’Tara read the names of Ka’Dar’s people from that step. It took her until the second shift. Come in, Captain. Some of them will want to look at you and be angry. They will do it quietly, and then they will pass you the bread.”'},
  {id:'lane-war',from:'Va’Leth',when:recent(won('ch2-coming-of-shadows'),flag('ch2.lane','warLane')),
    text:'“You scanned a burned freighter on your way home. The pilot’s sister came to me for the reading. Now she knows which deck he was on. I would not have thought that was a thing to want.”'},
  {id:'lane-posted',from:'Va’Leth',when:recent(won('ch2-coming-of-shadows'),flag('ch2.lane','posted')),
    text:'“You went home by the neutral lane, as you were told. My tug pilots call that dull. I sewed two of them up last week. I was glad to see you come in whole.”'},
  {id:'deserter-spared',from:'Kel’Rosh',when:recent(flag('secret.ch2.deserterSpared',true)),
    text:'“There was a Narn flying with raiders at the anchorage. You shot out his engines and left him breathing. He works my night shift now. He weighs everything twice, and he won’t say where he’s from.”'},
  {id:'deserter-killed',from:'Kel’Rosh',when:recent(flag('secret.ch2.deserterSpared',false)),
    text:'“One of those raiders had a Narn transponder, and a mother on Ta’Ren’s list. She asked me whether her son died flying for us. I said the record was unclear. Please don’t make it any clearer.”'},
  // 2.3, the crate and the cruiser
  {id:'crate-smuggled',from:'Va’Leth',when:recent(flag('ch2.clinicCargo','smuggled'),flag('ch2.clinicOpen',true)),
    text:'“The clinic on Narn has everything on its list, down to the sutures. Ha’Rin will not tell me how it got past the Centauri, and I have not asked twice. This week they can put a patient to sleep before they cut. Last week they could not.”'},
  {id:'crate-declared',from:'Va’Leth',when:recent(flag('ch2.clinicCargo','declared'),flag('ch2.clinicOpen',true)),
    text:'“The Centauri kept a third of your crate, and now it is for sale in the market on Narn. My cousin bought back a roll of your bandage. The rest did reach us, Captain. It is being used.”'},
  {id:'crate-lost',from:'Va’Leth',when:recent(flag('ch2.clinicOpen',false)),
    text:'“Ha’Rin’s clinic is boiling its bandages and using them twice. Yours was the only relief ship that even tried last month. Sit by the heater. I shall take the cold end.”'},
  {id:'fleet-gone',from:'Ka’Teth',when:recent(surrendered),
    text:'“You will have heard. Our fleet came here to win, and now it is salvage. I have had four offers this week to price it. I served on one of those ships when I was young. Let somebody else be first.”'},
  {id:'wreck-sold',from:'Ka’Teth',when:recent(flag('ch2.sanctuaryDecoy')),
    text:'“A Centauri patrol put nine torpedoes into my lost tow. Nine! They filed it as a victory. Now their clerk has called to ask who the owner was, and I have never wanted so badly to call a clerk back.”'},
  {id:'wings-in-the-garden',from:'Sera Imani',when:recent(flag('canon.vorlonsRevealed')),
    text:'“They caught Captain Sheridan when he fell. Something did. I’ve had nine people on that stool tell me what it was, and I’ve got two gods, an angel and a trick of the light, and you were there, and I’ve been dying to ask. Was it as bright as they say?”'},
  {id:'cruiser-escaped',from:'Sera Imani',when:recent(flag('ch2.sanctuaryCruiser','escaped'),not(flag('ch2.sanctuaryBounty','taken'))),
    text:'“Every Narn on this station wants to buy you a drink for getting that cruiser away, and most of them haven’t the price of one, so you take it, and I’ll see to the money after. They’re so proud of you, and so am I.”'},
  {id:'cruiser-escaped-sold',from:'Sera Imani',when:recent(flag('ch2.sanctuaryCruiser','escaped'),flag('ch2.sanctuaryBounty','taken')),
    text:'“They say somebody sold that Narn cruiser to the Centauri, and it got away anyhow, thank goodness. Ivanova’s been to every counter in the Zócalo asking who’s come into money. There were two hundred people on it! What sort of person does that?”'},
  {id:'cruiser-stranded',from:'Keth’Var',when:recent(flag('ch2.sanctuaryCruiser','stranded')),
    text:'“Captain Na’Kal waited at that gate for hours with two engines and no escort, and then he went through alone. I would have sent him my name as a character reference. The Centauri want my head also, so it might not have helped him.”'},
  {id:'cruiser-lost',from:'Sera Imani',when:recent(flag('ch2.sanctuaryCruiser','lost'),not(flag('ch2.sanctuaryBounty','taken'))),
    text:'“I send soup down to Medlab for those eleven Narn, and today there was a note came back with the pot, from one of them, and it’s for you, really. He says you stayed with their ship until it couldn’t fight any more, and he wanted somebody to tell you.”'},
  {id:'cruiser-lost-sold',from:'Sera Imani',when:recent(flag('ch2.sanctuaryCruiser','lost'),flag('ch2.sanctuaryBounty','taken')),
    text:'“They took a hundred dead home on that cruiser and left eleven here with us, and one of them can walk now, that’s him, at the end table. He asks everybody the same thing, who sold us, and what do I say to him? He’ll get to you.”'},
  // Side stories
  {id:'sera-through-corps',from:'Bridie Cobb',when:recent(won('side-missing'),flag('side.missing','liaison')),
    text:'“A woman in gloves came about Nella’s friend Sera, from the Psi Corps, and all the while she was talking she was reading my shift board, every name on it, and I never thought to cover it. It’s turned to the wall now. I could kick myself.”'},
  {id:'sera-through-fixer',from:'Bridie Cobb',when:recent(won('side-missing'),flag('side.missing','fixer'),not(flag('side.missingBoard'))),
    text:'“You found Sera, and I’m glad. Only that fixer on Babylon 5 has got the girl’s whole file now, and she called here to check how Nella spells her surname. Now what would she want with Nella’s name? I don’t like it.”'},
  {id:'sera-by-card',from:'Bridie Cobb',when:recent(won('side-missing'),flag('side.missingBoard')),
    text:'“That card of yours is still on my board, the one with the kettle drawn on it, because Nella won’t have it taken down. And now there’s two more gone up beside it, no names on them, and one’s a fish. I’ve moved the board nearer the light.”'},
  {id:'sera-away',from:'Kessa Dorn',when:recent(won('side-missing'),flag('side.sera','fled')),
    text:'“You went out through the gate on time, with Nella’s friend Sera aboard. Her old boss’s man stood here an hour asking where you were bound. I told him I give out positions on missing ships. You weren’t missing.”'},
  {id:'sera-stayed',from:'Kessa Dorn',when:recent(won('side-missing'),flag('side.sera','lawful')),
    text:'“That girl Sera walked down to the Psi Corps by herself. She stopped here and asked me the way. She knew the way. I gave her directions and she thanked me. I think she wanted somebody to say don’t, and I didn’t say it.”'},
  {id:'sera-lost',from:'Kessa Dorn',when:recent(lost('side-missing')),
    text:'“No word of Sera since she left here. The Corps doesn’t post a list. Nella messages every shift change to ask. I answer every time. The answer’s short.”'},
  {id:'brother-rite',from:'Sera Imani',when:recent(won('side-body'),flag('side.body','rite')),
    text:'“That Minbari girl from maintenance, Shaal, she came to fix my drain, and then she sat and talked about her brother for an hour, and I’d never heard her laugh before. He collected spoons, from every ship he worked on! I gave her one of mine.”'},
  {id:'brother-claimed',from:'Sera Imani',when:recent(won('side-body'),flag('side.body','claim')),
    text:'“The Minbari warriors have made a hero out of Shaal’s brother, and there’s a speech, and they keep playing it. And she came in and asked me, ever so quietly, could I turn that screen off. So it’s off, and anybody who minds can argue with me.”'},
  {id:'brother-lost',from:'Sera Imani',when:recent(lost('side-body')),
    text:'“Shaal still comes by to do my pipes, but she used to hum while she worked and now she doesn’t. I don’t know if I should say something about her brother. She did ask if you were all right.”'},
  // Side-kindness, taken and not yet flown: she has met this pilot.
  {id:'procyon-crated',from:'Edda Pell',when:{all:[flag('side.kindnessLoop'),{not:{resolved:'side-kindness'}}]},
    text:'“It’s crated. Mind the fittings. They dent.”'},
  {id:'procyon-thanks',from:'Edda Pell',when:recent(won('side-kindness'),flag('side.kindness','family')),
    text:'“They sold the drive part. Two rooms, and a door that shuts. The girl drew you their heater. It looks like a cow. I said I’d see that you got it. That was a decent thing you did, Captain.”'},
  {id:'procyon-home',from:'Colm Ridley',when:recent(won('side-kindness'),flag('side.kindness','family')),
    text:'“That family you helped has taken rooms on the warm side. The kids send messages to themselves, to see how long they take to go out to Tau Ceti and come back. I could just tell them. But they like to wait for it, so I let them wait.”'},
  {id:'procyon-kept',from:'Colm Ridley',when:recent(won('side-kindness'),flag('side.kindness','kept')),
    text:'“The old technician’s still got five people sleeping in his workshop, but it’s warm in there, since your heating loop went in. He asked me if what you got out of that case was any good, and I didn’t know, so I said I’d ask you. Is it?”'},
  {id:'procyon-cold',from:'Colm Ridley',when:recent(lost('side-kindness')),
    text:'“That family’s up in the relay room with me at night, because the racks throw off heat. It’s against the rules, I looked it up. But the rule doesn’t say what to do if they’re cold. So they’re staying.”'},
  // Who was told
  {id:'told-quadrant-taren',from:'Va’Leth',when:recent(told('quadrant-14-burned','Ta’Ren')),
    text:'“Ta’Ren read your gate record to the families on Babylon 5. Somebody asked him who they ought to hate now. He told them to go and eat. Two of them have written to ask me what I heard in the shelter.”'},
  {id:'told-quadrant-voria',from:'Voria Pellano',when:recent(told('quadrant-14-burned','Voria Pellano')),
    text:'“My nephew came through on leave, Captain. He had left his medal off. I did not mention it, and he thanked me for not mentioning it. We had a very good lunch. I paid. A hero, it turns out, is still on a lieutenant’s wages.”'},
  {id:'told-quadrant-morden',from:'Va’Leth',when:recent(told('quadrant-14-burned','Morden')),
    text:'“The gate office says its record of that morning is damaged, and that an outside pilot took the last copy. So it is only my word again, and I was counting hours in the dark. I had thought you would bring it to somebody.”'},
  {id:'told-bunk-kessa',from:'Kessa Dorn',when:recent(told('two-to-a-bunk','Kessa Dorn')),
    text:'“We brought in nineteen off a yacht yesterday. Ten litters aboard. Two to a litter, taking turns, the way you told me. All nineteen walked off. Without that, I’d have had to send back for nine of them.”'},
  {id:'told-bunk-kethvar',from:'Mar’Tesh',when:recent(told('two-to-a-bunk','Keth’Var')),
    text:'“Keth’Var’s ships go out twice as full now, and everyone shouts at him about the bags. He has begun to shout back in Drazi. Nobody has told him what it means.”'},
  {id:'told-berth-valeth',from:'Oren Pike',when:recent(told('night-repairs','Va’Leth')),
    text:'“The plumbers have been sent to that leak on berth nine eight times this month, and I’ve stamped every order. I went down to look at it myself. It’s bone dry. I’ve stamped the next one, and I’ve mentioned it to nobody but you.”'},
  {id:'told-berth-emil',from:'Oren Pike',when:recent(told('night-repairs','Colm Ridley')),
    text:'“Four pump mechanics were asked upstairs, one at a time. They’re back, and they don’t eat together any more. Somebody had filled in a form about them, Captain. It came across my counter, and I passed it on. I ought to have asked what it was.”'},
  {id:'told-ships-sheridan',from:'Kessa Dorn',when:recent(told('missing-ships:2','John Sheridan')),
    text:'“Captain Sheridan sent me a message about Wren Addy, and it wasn’t a form. He’d read all of it. The Vree told us about those two ships last year, and somebody here wrote back that they’d miscounted. He asked who. It was me, Captain. I’ve sent two cutters to look again.”'},
  {id:'told-ships-rell',from:'Mar’Tesh',when:recent(told('missing-ships:2','Commodore Tavio Rell')),
    text:'“Keth’Var’s list of lost freighters has turned up on a Centauri officer’s desk. He has moved his family to another platform. He told very few people about those ships, and he has asked me to help him count them.”'},
  // The Markab. One of the three always applies once the year's end has come.
  {id:'markab-medicine',from:'Daven Sol',when:markabGone(told('burial-cloth','Dr. Stephen Franklin')),
    text:'“We shut our doors the day after you came. It was thought shameful. Then your doctor on Babylon 5 sent medicine. For home it was too late. For nineteen of us it was not. Please, sit where you like. The corridor stool is not needed.”'},
  {id:'markab-turned-away',from:'Daven Sol',when:markabGone(told('burial-cloth','Bridie Cobb')),
    text:'“The freeport would not let our crew in. They were very offended. They stayed aboard, and so they are alive. Nobody answers from home. I have written to thank the lady, and there is no one left to ask whether that is proper.”'},
  // Who is writing it down? (the case who-writes)
  {id:'soup-no-more',from:'Edda Pell',when:recent({remembers:{id:'len_tarrow',remember:'-'}}),
    text:'“We bring our own sandwiches now. On nights. It’s fine. It isn’t the same, though, is it? Len still asks after my two.”'},
  {id:'soup-it-was-pia',from:'Edda Pell',when:recent({case:{id:'who-writes',is:'solved'}}),
    text:'“It was Pia. I’d never have … She came and told us herself. All four of us, stood in a row. I was that angry, and then she said what they’d paid her. I’ve spent more than that on shoes.”'},
  {id:'governor-fetched',from:'Dina Holt',when:recent({case:{id:'who-writes',is:'solved'}}),
    text:'“Somebody came for the governor! Took them long enough! She said sorry about six times. What for? It’s a governor!”'},
  {id:'markab-silent',from:'Daven Sol',when:markabGone({not:{any:[told('burial-cloth','Dr. Stephen Franklin'),told('burial-cloth','Bridie Cobb')]}}),
    text:'“We are twelve, at this end. We had closed the corridor to save face, and it saved the twelve of us. Nobody has called from home. The League has written to ask who speaks for the Markab now. I suppose that it is me. Forgive me, would you sit a little nearer?”'},
];
