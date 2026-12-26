// Word of mouth, chapter 4 (2261). Rules, data shape and writing standard: content/systems/venue-word.mjs, docs/plans/word-of-mouth.md and
// docs/plans/word-of-mouth-seasons.md.
// The year has two halves. Until canon.ancientsDeparted (4.2 Into the Fire) the Vorlons and the Shadows are fighting over everybody's heads.
// After it, Earth is at war with itself until canon.clarkDead (4.5 Endgame). Every row below belongs to one half and says so in `when`/`until`.
import {flag,told,won,lost,recentUntil} from './when.mjs';

const ancientsGone=flag('canon.ancientsDeparted'),clarkFell={resolved:'ch4-endgame'};
// Narn is freed in The Long Night, or by the end of Into the Fire; an older save past that has only the ancients’ flag.
const narnFree={any:[flag('canon.narnFreed'),ancientsGone]};
// 4.3 opens after Garibaldi has hit Sheridan and gone to Mars. A save already past that opening has only the mission.
const leftForMars={any:[flag('canon.garibaldiOnMars'),{resolved:'side-proxima'}]};

const proximaRecord='Proxima gate recorder. Refugee convoy, outbound: “We are carrying wounded. We are not armed. Please respond.” Earthforce destroyer, by transponder: “No ship leaves.” Weapons fire. No other warship in range. Dated eleven days before Sheridan’s fleet arrived.';

export const venueWord=[
  {
    // The occupation of Narn space, 2259 to 2261 (The Long, Twilight Struggle, S2, to The Long Night, S4). The drill is original.
    id:'leak-drill',title:'The leak bell',from:'Va’Leth',years:[2261,2261],until:{any:[{resolved:'ch4-apotheosis'},ancientsGone]},
    ask:'How do you move people when somebody’s listening?',
    text:'“We ring the leak bell. Two years ago the Centauri were coming to count our lower bay, and four hundred people in it were on no list. So we called a leak drill. Everyone walks to the locks with one bag, because the drill says one bag. The Centauri listened to all of it, and they heard a leak drill. By the time they came, the bay was empty.”',
    why:'“If you tell a crowd that there is danger, it runs. It calls its cousins, and then every thief with a receiver knows where the crowd is. If you tell a miner that there is a leak, he picks up his bag. He has done it every month of his life. The cooperative at Ventari keeps the same drill. Kel’Rosh, the weighmaster there, has charge of the bell.”',
    note:'Narn crews can empty a dock by calling a routine leak drill: everyone walks to the ships with one bag, and anyone listening hears only a drill. The Ventari cooperative runs the same one.',
  },
  {
    // The Summoning and Falling Toward Apotheosis (S4): the Vorlons destroy every world the Shadows have touched. The Hour of the Wolf (S4):
    // Shadow ships over the Centauri capital, so it is on the list (Into the Fire, S4). The Minbari served the Vorlons from the last war on.
    id:'quiet-worlds',title:'The worlds that went quiet',from:'Irell',years:[2261,2261],until:ancientsGone,
    ask:'What have you been listening to?',
    text:'“To endings. A living world makes a great deal of noise, Captain, and it does not stop all at once. Five have stopped all at once since the new year. I set them in order on the plot. Each was a place the Shadows had used. I have marked the three that come next.”',
    why:'“The Vorlons were our teachers. For a thousand years we have told the younger races that the Vorlons stand for order, and would protect us from the Shadows. It is the Vorlons who are doing this. There is a word for it that I have not yet said aloud. The people on those three worlds do not know that they are marked.”',
    note:'The Vorlons, the oldest and strongest power most people know, are destroying every world their enemies the Shadows have used. A Minbari listener has worked out which three come next.',
    tell:[
      {to:'Ves’Tara',label:'Give Ves’Tara the three names',
        wants:'Young Narn who runs refugee transports out of Mokafa. She wants ships waiting before the warning comes. She has too few for all three worlds, so the poorest one goes first.',
        reply:'“Three. I’ve got transports for one and a half.” She sits down, and the whole bar looks round. “The half goes to whoever’s got no ships of their own. Somebody on that rock is going to call me a liar this week. Fine. They can do it from inside the hold.”',
        standing:{faction:'narn',amount:2},remember:{contactId:'vestara',mark:'+'}},
      {to:'Voria Pellano',label:'Sell Voria Pellano the three names',
        wants:'Usher at the arrivals hall on Centauri Prime, the Centauri capital, which is one of the three worlds. She will sell the warning to noble families so they can leave first. Nobody will tell the rest of the city.',
        reply:'“Ah. There we are, third from the top. One had wondered. By tonight four great houses will have discovered a passion for the countryside. Your fee, Captain. If anybody should enquire, you and I discussed the settee.”',
        credits:160,standing:{faction:'centauri',amount:1}},
    ],
  },
  {
    // Epiphanies (S4): after the Shadow War Garibaldi gets a message made only of light, and resigns. The Summoning (S4): found in a life pod after
    // two weeks, he remembers nothing. That a second message came at the counter, and what Franklin and Ivanova do about it, is original; neither
    // finds anything. Knowledge gate: until 4.4 nobody guesses that anyone controls him. Franklin and Marcus leave for Mars in Racing Mars, later.
    id:'light-message',title:'The message with no words',from:'Sera Imani',years:[2261,2261],when:ancientsGone,until:leftForMars,
    ask:'How’s Garibaldi?',
    text:'“He’s quit! He ran security here for three years, and the Shadow War was hardly over before he handed it all in. He’s not been right since he went missing. He was gone two weeks, and they found him in a life pod, and he can’t tell anybody where he was. He used to eat standing up so he could watch the door, and he’d have a joke for everyone, and now he sits with his back to it and he snaps at people.”',
    askWhy:'Did something happen before he quit?',
    why:'“Yes, the day before! A message came for him while he was eating. It was only coloured lights, no words, and he watched it right to the end and then he wiped it. So I asked him who it was from, and he said, ‘Who was what from?’ He wasn’t teasing me, he didn’t remember it! Somebody had him for those two weeks, and I think they frightened him, and I think whoever it was sent him that message. Would you tell someone? They won’t listen to me, I sell lunch.”',
    note:'Michael Garibaldi, Babylon 5’s head of security, was missing for two weeks and remembers none of it. The day before he resigned he watched a message made only of coloured lights, wiped it, and forgot it at once.',
    tell:[
      {to:'Dr. Stephen Franklin',label:'Tell Dr. Franklin about the message',
        wants:'Chief of medicine on Babylon 5, and Garibaldi’s friend. He will go and ask him about it in private. If he presses too hard, Garibaldi may stop talking to him as well.',
        reply:'“Lights, and no words, and then he didn’t remember it? I tested him for everything when he came home. You know what I found? Nothing. He isn’t staff anymore, so I can’t order him back in for more. I’ll go and see him tonight, as his friend. Michael will tell me to mind my own business, and I’ll ask him again.”',
        standing:{faction:'civilian',amount:1},remember:{contactId:'canon_franklin',mark:'+'}},
      {to:'Susan Ivanova',label:'Tell Commander Ivanova about the message',
        wants:'Second in command of Babylon 5. She will have the station’s message records searched. If Garibaldi finds out that his old station is checking on him, he will trust people here even less.',
        reply:'“What day was this? What time?” She writes both down. “All right. I’ll pull the message records myself. Garibaldi trained every officer who could do it for me, and one of them would tell him. So I’ll be doing it alone, at three in the morning. Don’t discuss this with anyone else, Civilian.”',
        standing:{faction:'civilian',amount:1},remember:{contactId:'canon_ivanova',mark:'+'}},
    ],
  },
  {
    // Whatever Happened to Mr. Garibaldi? (S4): G'Kar asks after Garibaldi in a tavern, a reward is out for him, and he is taken in his sleep. The
    // episode page does not say who sold him, so Ta'Ren only believes it. The Long Night (S4): Cartagia brings him to Narn to be killed in public.
    // That the anchorage has not heard, and what it does, is original. Nobody in a bar knows of Londo's bargain with him.
    id:'gkar-in-chains',title:'G’Kar in chains',from:'Ta’Ren',years:[2261,2261],when:{resolved:'ch4-apotheosis'},until:narnFree,
    ask:'Is there news of G’Kar?',
    text:'“He is a prisoner on Narn. The Centauri took him while he was going from port to port to ask for Mr. Garibaldi. They had offered a reward for G’Kar, and I believe that somebody in one of those ports took it. Mr. Garibaldi has been found since. He is safe, and he is home, and G’Kar does not know it.”',
    askWhy:'What will they do to him?',
    why:'“The Centauri Emperor means to have him killed, on our own world, in front of our own people. The Emperor is called Cartagia. He is young, and his own court is afraid of him. He believes that when G’Kar is dead the rest of us will give up. Our people at the Narn relief anchorage have not been told. They should hear it from a Narn, before they hear it from a Centauri guard. There is also Ha’Rin, at Mokafa. She needs a pilot to carry medicine to the clinic on Narn. If you want to help us, go to her.”',
    note:'The Centauri occupy Narn. They have captured G’Kar, the last free Narn leader, and their Emperor, Cartagia, has come to Narn to have him killed in public. Ha’Rin at Mokafa needs a pilot to take medicine to Narn.',
    tell:[
      {to:'Mar’Tesh',label:'Tell Mar’Tesh about G’Kar',
        wants:'Runs the ration line at the Narn relief anchorage. He will tell people a few at a time, so that nobody attacks the Centauri guards and is shot. The Centauri will see no protest.',
        reply:'“I will go from table to table tonight, and tell them quietly. If they all hear it together, they will run at the guards, and the guards will shoot. I would rather that they wept here beside me.” He puts out more cups than he needs. “I thank you for bringing it to me first.”',
        standing:{faction:'narn',amount:2}},
      {to:'Keth’Var',label:'Tell Keth’Var about G’Kar',
        wants:'Liaison for the Narn relief fleet, at the same port. He will have everybody stop work on the day, to show the Centauri that the Narn have not given up. The guards will beat people for it. He pays 60 credits for bringing the news.',
        reply:'“Then on that day no crate moves. We stand on the loading deck, all of us, and we look at them. They will beat some of us. I will stand in front, so that they begin with me. Take this. You carried word for the fleet, and the fleet pays.”',
        credits:60,standing:{faction:'narn',amount:2}},
    ],
  },
  {
    // The Long Night (S4): Cartagia dies, and the Centauri leave Narn at once. The nine are original.
    id:'left-behind',title:'Nine at the end of the line',from:'Mar’Tesh',years:[2261,2261],when:narnFree,
    ask:'Who’s that at the end of the ration line?',
    text:'“Nine Centauri. Clerks, a cook, one with a baby. Their fleet left in a single night, and nobody counted heads. They stand at the end and hold up their slips like everyone else. I fill their cups to the same mark as the others. My cousin has stopped speaking to me.”',
    why:'“You should know what a Centauri clerk was here. He never held a whip. He wrote down who went to the camps. So some of my line want these nine brought before a council, and some want them put out of the airlock. I think about the baby. I think also about what those clerks remember. My brother’s name may be in it.”',
    note:'The Centauri occupied Narn for more than a year and sent Narn to labour camps. When they left, nine Centauri were forgotten at the relief anchorage, clerks and a cook among them. Some Narn want them tried, and some want them dead.',
    tell:[
      {to:'Keth’Var',label:'Tell Keth’Var about the nine',
        wants:'Liaison for the Narn relief fleet, at the same port. He wants the clerks held until they say where prisoners were sent. He promises them a hearing. He does not promise to send them home.',
        reply:'“A council, with benches, and the names read out. That is more than they gave us.” He has started a list of his own. “The cook can go. The child goes with whoever it holds on to. The clerks will sit and remember, for as long as remembering takes.”',
        credits:60,standing:{faction:'narn',amount:2}},
      {to:'Pava Astini',label:'Tell Pava Astini about the nine',
        wants:'Centauri customs interpreter at Beta Hydri. He can bring them over the border on papers that call them farm workers. Once they are home, no Narn will ever be able to ask them where the prisoners went.',
        reply:'“The office told us everyone was home. It was read out. People clapped.” He is filling in cards, very neatly. “Occupation, agricultural. Occupation, agricultural.” He stops at the last card. “I have never written one for a baby. I shall put that she was born at home. It is nearly kind.”',
        standing:{faction:'centauri',amount:2}},
    ],
  },
  {
    // Moments of Transition (S4): an Earthforce destroyer shot down unarmed transports leaving Proxima III, over ten thousand wounded refugees
    // who had said what they were; Ivanova put the pictures on the Voice of the Resistance. ISN has been Clark's since Severed Dreams (S3).
    // That ISN blamed the rebels is original, after The Illusion of Truth (S4).
    id:'convoy-rebels',title:'The refugee ships: Earth’s account',from:'Dina Holt',years:[2261,2261],when:ancientsGone,until:clarkFell,conflict:'convoy-loyalists',
    ask:'Where’s the rest of your crew?',
    text:'“Enlisting! Twenty-two of them, the idiots. You saw it, didn’t you? Ships full of people coming out of Proxima, and Sheridan’s rebels just cut them up. They had pictures. And I can’t stand Clark, and I’ve never believed that news man in my life, but that was a kid’s shoe. Just floating there. I can’t stop seeing it.”',
    why:'“They want to go and shoot whoever did that. So do I! I’d have gone too, only somebody’s got to mind the wheel. They ship out at the end of the week. And if that picture’s not what they were told it is, I want to know now. Not after. After’s no damn good to anybody.”',
    note:'Earth’s news says rebels under Captain Sheridan of Babylon 5 destroyed refugee ships leaving the Proxima III colony. Earth’s President Clark is at war with Sheridan and controls the news.',
    settle:{systemId:'proxima',hail:proximaRecord,
      note:'Settled, and this account is false: the gate record shows an Earthforce destroyer firing on unarmed refugee ships, with no rebels anywhere near.'},
  },
  {
    id:'convoy-loyalists',title:'The refugee ships: Proxima’s account',from:'Luz Havel',years:[2261,2261],when:{resolved:'side-proxima'},until:clarkFell,conflict:'convoy-rebels',
    ask:'Who fired on the people leaving here?',
    text:'“We did. I mean Earth did. I keep saying ‘we’.” She puts the seedlings down. “My neighbour was on the second ship. They called out that they had wounded aboard, they kept on saying it, and a destroyer fired on them. We had it on the packing shed radio. Everybody in that shed had somebody out there. There weren’t any rebels! Nobody had come to help us yet.”',
    why:'“Proxima said no when President Clark put soldiers in charge of everything, so he shut off our food, and people tried to leave. That’s all they did. They left. And now Earth’s been told that Sheridan killed them, and they believe it! There are kids over there joining up because of it. I can’t listen to it any more. Our gate keeps a recorder. Go and ask it.”',
    note:'Colonists at Proxima III say Earth’s own warships fired on the refugee ships, and that no rebels were there.',
    settle:{systemId:'proxima',truth:true,hail:proximaRecord,
      note:'Settled, and this account is true: the gate record shows an Earthforce destroyer firing on refugee ships that had said they were unarmed.'},
    tell:[
      {to:'Dina Holt',label:'Show Dina Holt the gate record',
        wants:'Drill fitter at Vega Drillworks, who told you Earth’s version. Twenty-two of her crew have joined Earthforce because of it. She will play this to them before they leave. Earthforce arrests people who talk recruits out of going.',
        reply:'“‘We are not armed.’” She stops it there. She has to have two goes at starting it again. “That’s one of ours. That’s a destroyer, I’ve put rivets in those.” She’s already got her coat half on. “They’re in the canteen having their photo taken. Somebody get the door. I’m going to be loud.”',
        standing:{faction:'civilian',amount:2}},
      {to:'Susan Ivanova',until:{any:[flag('canon.ivanovaWounded'),{resolved:'ch4-darkness-light'}]},label:'Give Ivanova the gate record',
        wants:'Second in command of Babylon 5. She runs the Voice of the Resistance, the one broadcast Clark does not control, and she wants every crew that still obeys him to hear this tonight. Earth blocks her broadcasts at Vega, so Dina Holt’s twenty-two won’t hear it before they sail.',
        reply:'“Date, transponder, and a man’s own voice saying it. I’ve already run the pictures. Clark’s people say we faked them. Fine. Let’s see them fake a gate.” She is being extremely calm. “It goes out in an hour. I’ll try to keep it fit for family viewing. I make no promises after the first sentence.”',
        standing:{faction:'earth',amount:2},remember:{contactId:'canon_ivanova',mark:'+'}},
    ],
  },
  {
    // No Surrender, No Retreat (S4): the Vesta's crew overrule their new captain, and the Heracles' first officer relieves Captain Hall, who fears
    // a tribunal. Defections from Earthforce were in the news (Moments of Transition). This crew is original.
    id:'sleeping-choir',title:'The choir in the cold berths',from:'Pavel Nass',years:[2261,2261],when:ancientsGone,until:clarkFell,
    ask:'Why are fifteen of your sleepers still under?',
    text:'“Because they asked me, Captain. They came in on a grain boat, with very short hair and very clean boots. I asked the first one what time it was on his ship, as I ask everyone, and he said he hadn’t got a ship any more. They’d been told to fire on a colony. So they locked their captain in his cabin, put the guns on safe and took to the boats. They’re only boys.”',
    why:'“Earth shoots people for that. If one crew gets away with it, the next crew starts to wonder if they could, and I think that’s what frightens President Clark. I’ve put them on my list as a choir. It was the first thing that came to me. Now people have begun to ask when the choir will sing, and I’m not a good liar, Captain.”',
    careful:'Fifteen Earthforce sailors refused an order from President Clark and deserted. If Earthforce learns where they are, they can be shot.',
    note:'Fifteen sailors who refused to fire on a colony for Earth’s President Clark are hidden among the cold-sleep passengers at Deneb IV. They can’t stay there much longer.',
    tell:[
      {to:'Joss Harrow',label:'Ask Joss Harrow to hide the fifteen deserters',
        wants:'Warden of the workers’ pier at New Harbor. He answers to the dockers, not to Earth. He will put the fifteen on the night gang under other names.',
        reply:'“Fifteen. Can they lift?” He turns to a fresh page in the ledger and doesn’t ask for a single name. “Night gang’s at ten. Tell ’em to scuff those boots first, and no saluting. I’ll split ’em up after a week, so they’re not all seen together. Does any of ’em cook?”',
        standing:{faction:'civilian',amount:2},remember:{contactId:'pier_warden',mark:'+'}},
      {to:'Commander Mae Calder',label:'Report the fifteen deserters to Commander Calder',
        wants:'Earthforce officer at Io. She pays the reward for deserters, and she has to send them back to Earth. She says a court is better than what Clark’s loyalty police would do to them. The sentence can be the same.',
        reply:'She signs the chit before she reads the page. “They’ll have counsel. I’ll see to that much myself. It’s more than they’d get from anyone else who’s looking for them.” She stops at one of the names. “This one was on my first ship. That will be all, Captain.”',
        credits:180,standing:{faction:'earth',amount:1},leak:{standing:{faction:'civilian',amount:-2},text:'The fifteen will be taken, and the docks will learn who reported them.'}},
    ],
  },
  // The missing ships. Wren Addy, the Penny Plain and Inez Havel are original. After Into the Fire everyone knows the ancients have gone, and what
  // they had shut away starts to drift out. Nobody here knows what happened to the crews; Ship of Tears (S3) is chapter 3's ground.
  {
    id:'whole-hulls',title:'The ships with nothing wrong',from:'Aya Shiro',when:ancientsGone,thread:'missing-ships',chapter:4,
    ask:'Why is that hull moored off by itself?',
    text:'“I can’t find what killed it. I break dead ships, and there’s always something, a crack or a burn. Put your hand here. Nothing. That one drifted in with full tanks and the cabin lights still on a timer. Beds made. Boots in a row by the lock. It’s the fourth since the old powers left, and I haven’t cut any of them. What if somebody comes back for it?”',
    why:'“If you’re finished with a ship, you strip it. If you’re scared in one, you wreck it getting out. Look at the inside of that door. Not a scratch. And I looked up the numbers, and every one’s been on a missing list for years. I think somebody had them shut away. Then the Vorlons and the Shadows went, and there was nobody left to keep them in.”',
    note:'Since the Vorlons and the Shadows left in 2261, four long-lost ships have drifted back undamaged, with nobody aboard.',
  },
  {
    // Chapter 2 (two-ships-standing): she went to Sector 14. The lost ships are let go wherever they were kept, so hers comes out at Quadrant 14.
    id:'wren-boat',title:'The boat at Quadrant 14',from:'Va’Leth',when:ancientsGone,thread:'missing-ships',chapter:4,
    ask:'What’s drifting about out there, where the colony was?',
    text:'“Ice. Doors. And one night a parts boat, so slow that I took her for a rock. Our medics went across with a stretcher, and they came back carrying it folded. There was nobody. There was a mug in the galley with the spoon still in it. The number on her side is Wren Addy’s. Tau Ceti has written to us about that number for two years.”',
    why:'“She filed for Sector 14. A boat does not drift here from there in three years, so somebody brought her. She had a tow line out behind her, and the far end was cut. Cut clean. So she had been made fast to another ship, and she was pulling it home. I showed that to the Drazi who towed her to Krindar. They told me it was a nice boat. They did not look at the line.”',
    note:'The boat of Wren Addy, a pilot missing since 2258, has come out at Quadrant 14, far from where she was lost, empty and trailing a tow line that had been cut. A Drazi crew has towed it to Krindar.',
  },
  {
    id:'wren-log',title:'A message from 2258',from:'Colm Ridley',when:ancientsGone,thread:'missing-ships',chapter:4,
    ask:'What’s that recording you keep playing?',
    text:'“It’s a voice log. Sent in ’58, and it’s only turned up this week. It’s for Cutter Anchorage. I’m only meant to play the first minute, so I know where to send it.” He looks at the machine. “I played all of it. She says, ‘I’ve found one of them. They’re answering. I’m putting a line on.’ Then she’s counting metres, and she sounds cheerful, and it stops. I let it run on, in case there was more.”',
    why:'“I didn’t know what she meant by one of them, so I asked around. Two boats used to undercut her, and some man in a suit got her to say she wanted them gone, and they went. So she went looking for them on her own. And she found one, the Penny Plain, with Inez Havel aboard, and Inez was alive. She could have gone home and nobody would have known. I don’t think I’d have gone looking.”',
    note:'Wren Addy’s last log, stuck in a relay since 2258, says she went back for the Penny Plain, one of the two rival ships she had wished away. She found the crew alive and put a tow line on.',
  },
];

export const threads={'missing-ships':{chapter:4,
  intro:'Lost ships are coming home with nobody in them. One belongs to Wren Addy. In 2258 she told a polite stranger that she wanted two rival ships gone. They vanished, and then she did.',
  tell:[
    {to:'Luz Havel',years:[2261,2262],label:'Give Luz Havel the log',
      wants:'Packer at Proxima III. Her sister Inez flew the Penny Plain, one of the two ships Wren Addy wished away. She wants the log, though it will tell her that Inez was still alive when help came.',
      reply:'“She answered. She was alive, and somebody came.” She winds it back to the counting. “I’ve hated that woman for three years. I never met her. I heard she’d wished my sister gone, and I thought, well, you got it.” It plays through again. “And she went out there on her own to get her back. I don’t know what to do with that. Leave it with me. Please.”',
      standing:{faction:'civilian',amount:2}},
    {to:'Vesk Nor',years:[2261,2262],label:'Sell Vesk Nor the log',
      wants:'Dispatcher for the Drazi tow crews at Krindar. His crew brought the boat in, and eleven families are waiting to be paid for it. If the log proves that she was lost during a rescue, the boat goes to her home port and they get nothing. He wants the log gone.',
      reply:'“Log is lost. Very sad! It happens, with old relays.” He pays the whole sum, and this time nothing amuses him. “Eleven families. You think I like this? The old woman at Tau Ceti will call me and ask. I will say it was an empty boat. It was an empty boat.”',
      credits:200,standing:{faction:'drazi',amount:1},leak:{standing:{faction:'civilian',amount:-2},text:'The rescue crews at Tau Ceti will hear that there was a log, and that you had it.'}},
  ],
  done:'Wren Addy’s boat came home without her. Her last log said she had gone back for one of the two ships she had wished away, and had found it.'}};

// Who's who. Sources:
//   What the two old powers wanted: Z'ha'dum (S3), Into the Fire (S4). Both are told to leave in Into the Fire.
//   Clark and martial law: Severed Dreams (S3): Mars bombed, the Senate closed, Proxima III, Orion VII and Babylon 5 break away. Santiago's death:
//   Chrysalis (S1); the recording: All Alone in the Night and Hunter, Prey (S2), Voices of Authority (S3).
//   The offer to the beaten captains, go home or join: No Surrender, No Retreat (S4).
//   Garibaldi on Earth's news, and the blow: Racing Mars (S4); his work on Mars: Conflicts of Interest; the trap: The Face of the Enemy. That he did
//   it for money is Sera's honest mistake: nobody in a venue knows better until 4.4.
//   G'Kar breaks his chains, the Emperor dies, G'Kar refuses to rule: The Long Night (S4). His eye: Falling Toward Apotheosis (S4). Who killed the
//   Emperor, and Londo's bargain, are not known here; Ta'Ren only notices what G'Kar will not say.
export const primers=[
  {id:'two-old-powers',from:'Sera Imani',title:'What the Vorlons and the Shadows want',years:[2261,2261],when:{resolved:'ch4-apotheosis'},until:ancientsGone,ask:'What do the Vorlons and the Shadows want from us?',
    text:'“Nobody could tell us till Sheridan came back from the Shadows’ own world and said it out loud. The Vorlons want us to behave, that’s do as you’re told and you’ll be looked after, and the Shadows want us to fight, that’s set everyone at each other’s throats and whoever’s left will be stronger for it. They’ve had that argument since before there were people, and they have it with us, as if we were plates! And now the Vorlons are burning whole worlds to win it. I’ve fed people off two of them, and nobody’s ever told me what they did wrong.”'},
  {id:'told-to-leave',from:'Bridie Cobb',title:'Why the old powers left',years:[2261,2262],when:ancientsGone,ask:'Is it true somebody told the Vorlons and the Shadows to go?',
    text:'“It was Sheridan, with Delenn beside him and every ship he could borrow, that’s how I heard it. The Vorlons had been telling us all to obey, and the Shadows had been telling us all to fight, and he asked them what either one was for, after all this time, and neither of them could say. And it put me in mind of when you’re small, and you work out that your parents are only quarrelling, and it was never about you. Well, he told them both to get out, and they went. I still look up, love. I can’t help it.”'},
  {id:'earth-civil-war',from:'Oren Pike',title:'Why Earth is fighting itself',years:[2261,2261],when:ancientsGone,until:clarkFell,ask:'Why are humans shooting at humans?',
    text:'“I’ll give it to you in order. Earth’s President Clark had the president before him killed, and there’s a recording. When the Senate asked about it, he shut the Senate and put soldiers in charge. He bombed Mars when Mars complained. Babylon 5, Proxima and Orion then declared that they weren’t his any more. He has been starving Proxima, and now Sheridan is taking a fleet home to stop him. I’ve been sent three sets of forms for who owns this pier, and I’m afraid to sign any of them.”'},
  {id:'standing-down',from:'Luz Havel',title:'What happens to a crew that gives up',years:[2261,2261],when:{resolved:'side-proxima'},ask:'Why does it matter how a beaten crew gets treated?',
    text:'“There’s always another crew behind it. Half the ships round here stopped shooting once Sheridan promised they could go home or come with him. If the first ones to quit get robbed or locked up, then the next ones hear, and they’ll fight till they’re dead and take some of us with them. They’re kids from Earth. They’d been told we were traitors. I didn’t want to feed them. I did, though. One of the gunners couldn’t stop crying, and then I couldn’t.”'},
  {id:'garibaldi-turned',from:'Sera Imani',title:'What Garibaldi did to Sheridan',years:[2261,2261],when:{all:[flag('canon.garibaldiOnMars'),{resolved:'side-proxima'}]},until:{resolved:'ch4-darkness-light'},ask:'Is it true about Garibaldi?',
    text:'“He handed Captain Sheridan over to Clark. They’d been friends for two years! First he went on Earth’s news and said we all treat Sheridan like a god, and then he hit him, out there in the open with everybody watching, and he went off to work for some rich man on Mars. And then he got Sheridan to come to Mars, and Clark’s people were waiting. Earth’s news has been thanking him by name. The day before he quit here he got a message that was only coloured lights, and I keep thinking about it, but lights don’t make a man sell his friend, do they? So it was for money, it must have been. I stuck up for him, to everyone who sat here, and I was wrong. I’ve thrown his mug out.”'},
  {id:'gkar-refused',from:'Ta’Ren',title:'How Narn went free',years:[2261,2262],when:narnFree,ask:'Is it true that Narn is free?',
    text:'“It is true. The Centauri brought G’Kar out in chains, before their Emperor, and he broke the chains. The Emperor is dead and the Centauri have left. They had taken one of G’Kar’s eyes. Our people asked him to rule them, and he refused. He said that we did not need another master. Nobody will tell me how the Emperor died. The Centauri ambassador, Mollari, was there, and I mean to ask G’Kar about that. I told G’Kar not to go and look for Mr. Garibaldi. If he had obeyed me, he would not have been on Narn that day. I was wrong.”'},
];

const recent=recentUntil(2262);
const colony=value=>flag('ch4.colony',value),drilled=flag('ch4.leakDrill');
export const reactions=[
  // Ventari
  {id:'ventari-full',from:'Kessa Dorn',when:recent(won('ch4-apotheosis'),flag('ch4.coopSurvivors','full'),{not:drilled}),
    text:'“Eight hundred off Ventari, all accounted for. I’ve got forty cots, so they’re sleeping in shifts. I’m short of blankets. If you’re going out again, bring some.”'},
  {id:'ventari-drill',from:'Kessa Dorn',when:recent(won('ch4-apotheosis'),flag('ch4.coopSurvivors','full'),drilled),
    text:'“Your Ventari people walked off those ships in a line, one bag each, and asked me where the muster point was. No injuries. I’ve never had that before. One of them still thought it was a drill, so I told him.”'},
  {id:'ventari-half',from:'Kessa Dorn',when:recent(won('ch4-apotheosis'),flag('ch4.coopSurvivors','half')),
    text:'“I’d made up beds for eight hundred off Ventari, and there are empty ones. Three people have asked me if there’s another ship behind yours. There’s nothing on the board. Is there one, Captain?”'},
  {id:'ventari-lost',from:'Kessa Dorn',when:recent(lost('ch4-apotheosis')),
    text:'“I had cutters out all night for those Ventari transports, every lamp lit. The last one docked an hour ago. They found nobody. Come in, Captain. I’m not going to ask you anything.”'},
  {id:'ventari-bell',from:'Va’Leth',when:recent(drilled),
    text:'“They rang the leak bell at Ventari. It was my aunt who first thought of that. She said that a Centauri would listen to a plumber all day and not hear one word. I have written to tell her how many people she has saved.”'},
  {id:'ventari-untold',from:'Va’Leth',when:recent(won('ch4-apotheosis'),{any:[colony('silent'),colony('jammed')]}),
    text:'“Half the bunks out of Ventari flew empty. The people who reached us say that nobody warned the rest. You were docked there that morning. I hear a good deal of talk about it, Captain. I would sooner hear it from you.”'},
  {id:'ventari-paying',from:'Va’Leth',when:recent(won('ch4-apotheosis'),colony('paying')),
    text:'“There is a man here who bought his bunk out of Ventari, and he tells everyone the price. Sit by me, Captain. They will be polite to you if you are sitting by me.”'},
  // G'Kar a prisoner: what the anchorage did with the news, until Narn is free
  {id:'told-gkar-martesh',from:'Mar’Tesh',when:recent(told('gkar-in-chains','Mar’Tesh')),until:narnFree,
    text:'“I have told them all about G’Kar, a few at each table. Some of them wept, and one old man asked me whether he is being fed. Nobody has gone near the guards. They come and sit with me in the evening now, more of them each day.”'},
  {id:'told-gkar-kethvar',from:'Mar’Tesh',when:recent(told('gkar-in-chains','Keth’Var')),until:narnFree,
    text:'“Keth’Var has told the whole loading deck about G’Kar. On the day they bring him out, nobody will work. The guards have heard of it, and two of my line were beaten this morning. I have kept their bread for them. I am proud of them, and I wish that they would not do it.”'},
  // The Long Night
  {id:'registry-read',from:'Mar’Tesh',when:recent(flag('ch4.longNight','council')),
    text:'“They are still reading out the names from the camps. People bring their supper and stand. Then somebody puts down his cup, and we all know why, and we make room for him.”'},
  {id:'registry-sold',from:'Mar’Tesh',when:recent(flag('ch4.longNight','fee')),
    text:'“The clerk who kept the list of the camps has got home to Centauri Prime, and his list with him. A human pilot flew him there, for money. Here is your cup, Captain. The people behind you had brothers on that list. Do not stay long.”'},
  {id:'registry-burned',from:'Mar’Tesh',when:recent(won('ch4-long-night'),{not:{any:[flag('ch4.longNight','council'),flag('ch4.longNight','fee')]}}),
    text:'“The medicine reached us, and the Centauri list of who went to the camps did not. So we are making our own, by asking. If you ever carried a Narn out of the war, please write down who it was, and which way you were going.”'},
  {id:'medicine-seized',from:'Mar’Tesh',when:recent(lost('ch4-long-night')),
    text:'“The clinic never saw that crate. They boiled their sheets and managed. The Centauri left that same night, and the whole city was in the street. I am told that only four patients came in. All four had fallen off something, singing.”'},
  // Into the Fire
  {id:'coriana-won',from:'Sera Imani',when:recent(won('ch4-into-the-fire')),
    text:'“They say you flew beside Sheridan’s own ship while he told those two monsters to go home! Lunch is on me, and you start at the beginning and don’t leave anything out. Did they really just go?”'},
  {id:'coriana-lost',from:'Sera Imani',when:recent(lost('ch4-into-the-fire')),
    text:'“I know how it went for you out there. But the Vorlons and the Shadows are gone, and I got through to my family and they’re alive, every one of them, and that’s what I’m holding on to. So you come and sit here whenever you want.”'},
  {id:'coriana-sworn',from:'Bridie Cobb',when:recent(flag('ch4.patronAnswer','obeyed')),
    text:'“You flew for one of the old powers, didn’t you, right up to the day they left? People here don’t know what to think about that, and I don’t either, if I’m honest. But you look worn out, love, so sit down.”'},
  {id:'coriana-footage',from:'Bridie Cobb',when:recent(flag('ch4.coriana','bounty')),
    text:'“Two Drazi have been showing your gun pictures from Coriana on that wall, and every time Sheridan’s ship gets hit they stop it and have another look. Ves’Tara walked out, and I’d have gone with her, only it’s my shop.”'},
  // Garibaldi and the message of lights. Nobody finds anything.
  {id:'told-lights-franklin',from:'Sera Imani',when:recent(told('light-message','Dr. Stephen Franklin')),until:leftForMars,
    text:'“Dr. Franklin went and asked Garibaldi about those lights, and then he asked him again, and Garibaldi said it was nothing and shut the door on him. The doctor came and told me himself, wasn’t that good of him? He says he can’t make Garibaldi talk. And then he went off without eating, the doctor did, and he never leaves his lunch.”'},
  {id:'told-lights-ivanova',from:'Sera Imani',when:recent(told('light-message','Susan Ivanova')),until:leftForMars,
    text:'“Commander Ivanova came down here and asked me about that message, and then she said there’s nothing in the records and that’s the end of it. Well, I know what I saw! And Garibaldi came in for his lunch while she was asking, and he saw the two of us, and he knew it was about him. He walks straight past me now.”'},
  {id:'told-lights-nobody',from:'Sera Imani',when:recent({word:'light-message'},{not:told('light-message')},flag('canon.garibaldiOnMars')),until:{resolved:'ch4-darkness-light'},
    text:'“I did tell security about that message of Garibaldi’s, in the end. They wrote it down and they were very polite, and nobody ever came back to me. And now he’s gone to Mars. I keep thinking I should have made more of a fuss.”'},
  // Proxima
  {id:'marrow-home',from:'Luz Havel',when:recent(flag('side.proxima','surrendered')),
    text:'“The crew off the Furies eat with us now. They heard that frigate gave up and got to fly home, and nobody laid a hand on her people. I can’t sit at their table yet. But I’m glad they’re not dead. I am glad.”'},
  {id:'marrow-prize',from:'Luz Havel',when:recent(flag('side.proxima','prize')),
    text:'“Marrow Point’s crew came through here in their shirtsleeves. They’d surrendered, and they got boarded for it. I was pleased. For about a minute. The other ships will have heard by now, and why would any of them give up after that?”'},
  {id:'proxima-lost',from:'Luz Havel',when:recent(lost('side-proxima')),
    text:'“They say it went badly for you out on the screen. Well, we’re free, and you came. Nobody came for months, and you came. These are the last of the berries from before. Take them, go on.”'},
  // The word for Mars (a gossip case) and its mission, Air for Mars
  {id:'mars-cap-back',from:'Luz Havel',when:recent(won('side-mars-air')),
    text:'“I got my cap back! It came on a parts boat, washed. There’s a scorch mark on it. She must have worn it to weld in.”'},
  {id:'mars-scarf-back',from:'Pavel Nass',when:recent(won('side-mars-air')),
    text:'“A lady sent me a red scarf, Captain. The knot had been cut, and she has mended it. There was no message. I should so like to have known her name.”'},
  {id:'mars-lamp-still',from:'Joss Harrow',when:recent({case:{id:'word-for-mars',is:'missed'}},{not:{case:{id:'word-for-mars',is:'solved'}}}),
    text:'“Still here, are you? Lamp’s still buzzing. I’ll get round to it.”'},
  // Between the Darkness and the Light. Ivanova is hurt in this mission.
  {id:'darkness-franklin',from:'Sera Imani',when:recent(flag('ch4.darkness','franklin')),
    text:'“There’s a telepath in Medlab they cut out of one of those black destroyers, and they tell me it was you who brought her in. She managed some soup today! I thought you’d like to know that.”'},
  {id:'darkness-corps',from:'Sera Imani',when:recent(flag('ch4.darkness','corps')),
    text:'“That telepath out of the black destroyer went straight back to the Psi Corps, and their people signed for her like a parcel. Did anybody ask her? I can’t stop thinking about it.”'},
  {id:'darkness-lost',from:'Sera Imani',when:recent(lost('ch4-darkness-light'),flag('canon.ivanovaWounded')),
    text:'“The White Stars came home full of holes, and they carried Commander Ivanova off on a stretcher. Nobody at this counter’s blaming you. They’re quiet because they’re scared for her, and so am I.”'},
  // Endgame
  {id:'mars-held',from:'Ruth Paredes',when:recent(flag('ch4.mars','held')),
    text:'“They’re reading the Mars payroll out in court. Everybody who took the Nightwatch’s money to inform on his neighbours. Two were on our crane crew. I don’t want them jailed. I want them down here, saying it to our faces.”'},
  {id:'mars-payroll',from:'Ruth Paredes',when:recent(flag('ch4.mars','payroll')),
    text:'“The man who paid Clark’s informers on Mars got away with his list wiped. So we’ll never know who talked, and they’ll never have to say. We’ve got people who won’t work the same cable now. That’s what he did to us.”'},
  {id:'earth-free',from:'Ruth Paredes',when:recent(won('ch4-endgame')),
    text:'“All three shifts went up on the lift deck to see the guns round Earth go dark. Nobody clocked out, and nobody had the nerve to dock us for it. Two years we’ve waited for that.”'},
  {id:'earth-mourning',from:'Ruth Paredes',when:recent(lost('ch4-endgame')),
    text:'“It’s over. Clark’s dead. We’ve put the casualty lists up on the board, both sides, because they all worked for a living. People stop to read them. Nobody’s going to hurry them along while I’m steward.”'},
  // Who was told
  {id:'told-worlds-vestara',from:'Irell',when:recent(told('quiet-worlds','Ves’Tara')),
    text:'“The Narn convoy organiser has written to me. She writes as if she were running. She says that one world on my list had ships waiting. I have drawn a circle beside it. I had no sign for that until now.”'},
  {id:'told-worlds-voria',from:'Irell',when:recent(told('quiet-worlds','Voria Pellano')),
    text:'“Four noble families left the Centauri capital in one night. I am told that no one else there had been warned. I gave you three names, Captain. I would like to know what I was paid for them.”'},
  {id:'told-nine-kethvar',from:'Mar’Tesh',when:recent(told('left-behind','Keth’Var')),
    text:'“The council sat those clerks down, and they talked. We have found forty people, on a moon that I had not heard of. They are alive. I have counted them myself, three times. The cook is still with us. Some of my line have begun to bid him good morning.”'},
  {id:'told-nine-pava',from:'Mar’Tesh',when:recent(told('left-behind','Pava Astini')),
    text:'“My line is nine shorter, and it is easier to fill. One of those clerks knew my brother’s name. I saw it in his face. I had meant to ask him again, when he was a little less afraid of me.”'},
  {id:'told-choir-joss',from:'Pavel Nass',when:recent(told('sleeping-choir','Joss Harrow')),
    text:'“The choir has sent me a message, with fifteen new names on it. They say they’re being fed properly. I’m so glad, Captain. I had been worrying about them.”'},
  {id:'told-choir-calder',from:'Pavel Nass',when:recent(told('sleeping-choir','Commander Mae Calder')),
    text:'“They came for the choir. They woke them one at a time, and asked each one what time it was on his ship. That’s my question. I ask it so people won’t be frightened.”'},
  {id:'told-convoy-dina',from:'Dina Holt',when:recent(told('convoy-loyalists','Dina Holt')),
    text:'“Nineteen of them took the uniform off again, right there in the canteen. Three went anyway, the stupid fools. I got two nights in a cell for it, and the nineteen stood outside and sang the whole time, badly. I cried like a baby. Sit down, I’m buying!”'},
  {id:'told-convoy-dina-late',from:'Dina Holt',when:recent(told('convoy-loyalists','Susan Ivanova')),
    text:'“My lot heard it on the troop ship. They’d already been sworn in. One of them wrote to me. Most of it’s blacked out, and what’s left says ‘you were right to stay’. I wasn’t right! I should’ve stood in the door. Why couldn’t we have had it sooner?”'},
  {id:'told-convoy-ivanova',from:'Luz Havel',when:recent(told('convoy-loyalists','Susan Ivanova')),
    text:'“Commander Ivanova played our gate record, and then she read out everyone who was on the second ship. Every one. She got my neighbour’s name right. I had to go outside.”'},
  // Wren Addy's log
  {id:'ships-luz',from:'Kessa Dorn',when:recentUntil(2263)(told('missing-ships:4','Luz Havel')),
    text:'“Luz Havel played me Wren’s log down the line. All of it, to where it stops. I’d always wondered if she was frightened. She wasn’t. She was working. I’ve put that in her file.”'},
  {id:'ships-vesk',from:'Kessa Dorn',when:recentUntil(2263)(told('missing-ships:4','Vesk Nor')),
    text:'“Wren’s boat came in at Krindar. Vesk Nor reported it. Empty, he says, and no log. I’ve worked with him nine years, and he’s never made a report that short. There’s something left out of it. Do you know what, Captain?”'},
];
