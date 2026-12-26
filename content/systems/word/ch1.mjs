// Word of mouth, chapter 1 (2258). Rules, data shape and writing standard: content/systems/venue-word.mjs and docs/plans/word-of-mouth.md.
import {flag,told,won,lost,recentUntil} from './when.mjs';

export const venueWord=[
  {
    id:'casting-fault',title:'The split governors',from:'Dina Holt',years:[2258,2259],
    ask:'What happened to the skip wheel?',
    text:'“Governor let go! That’s the lump that stops the wheel running away with itself. Split right down the casting seam. You could’ve got your thumb in the hole where the metal never filled. Third damn one off that batch! I chalked the number on the foreman’s door. And New Harbor’s got the same ones on their loaders. You know anybody there? Well, tell them!”',
    why:'“’Cause when a loader gets away and has somebody’s hand, the first form out of the drawer says operator error. So it’s your fault! Your hand, your fault, your doctor’s bill. If it’s a bad casting, the foundry that poured it pays. Our office called me a liar, so I made them put a thumb in it.”',
    note:'Loader governors from one faulty foundry batch have split at Vega Drillworks, and New Harbor’s loaders use the same batch.',
    tell:[
      {to:'Oren Pell',label:'Give Oren Pell the batch number',
        wants:'Foreman of the repair foundry at Weather Station Kilo. He has the same part on his freight lift and wants to pull it before it breaks.',
        reply:'“Same batch? That’s on my freight lift. I’ve got a crew under that.” He shouts a name over his shoulder, and somebody starts running. “I can’t pay you for this. I won’t forget it, though.”',
        standing:{faction:'civilian',amount:2},remember:{contactId:'oren_pell',mark:'+'}},
      {to:'Mova Kur',label:'Sell Mova Kur the batch number',
        wants:'Insurance clerk at Brakir. She wants to make the foundry pay for these accidents instead of her office. She warns only her paying clients. Weather Station Kilo uses the same part and is not one of them, so nobody there will be warned.',
        reply:'“A batch number. Good. That moves eleven open claims off our side of the book. Kilo? Kilo let its cover lapse. I do not send warnings to lapsed accounts.”',
        credits:70},
    ],
  },
  {
    // Midnight on the Firing Line (S1): the Narn were selling the raiders heavy weapons, and a Narn agent travelled with them. The bond shed and
    // the receipt are original.
    id:'sealed-crates',title:'The sealed crates',from:'Oren Pike',years:[2258,2258],
    ask:'Anything in the bonded store you didn’t like?',
    text:'“Six crates, left with us for safe keeping. They had Narn markings and a diplomatic seal, which means I’m not permitted to scan them or open them, and I did neither. They were then signed out to a freighter I had never heard of, with a human crew, and one Narn who wouldn’t leave the crates alone. I kept the bond receipt, and I’d like you to have a copy. I want it known that I wrote it down.”',
    why:'“A seal like that is meant for an ambassador’s papers. It’s a promise that nobody looks inside. Now, the raiders on this lane have got military guns, and people ask how thieves come to buy those. I’m a bond clerk, I’m not permitted to guess. I can state that there were six crates, that they were very heavy, and that the seal was some embassy’s. If somebody draws a conclusion from that, it wasn’t me.”',
    note:'Six Narn crates left New Harbor unopened under a diplomatic seal, on an unknown freighter with a human crew and one Narn watching over them, and you have a copy of the bond receipt.',
    tell:[
      {to:'Pava Astini',label:'Sell Pava Astini the bond receipt',
        wants:'Interpreter for Centauri customs at Beta Hydri. The Centauri and the Narn are old enemies, and he wants proof that sealed Narn freight should be opened and searched.',
        reply:'“Six, under an ambassador’s seal. That’s what we needed. Every Narn crate gets opened from tonight, and I’m the one who explains it to the queue. In Narn. My accent is dreadful.”',
        credits:80,standing:{faction:'centauri',amount:1},
        leak:{standing:{faction:'narn',amount:-1},text:'Narn freight crews will learn that the receipt came from you.'}},
      {to:'Kel’Rosh',label:'Give Kel’Rosh the bond receipt',
        wants:'Weighmaster of a Narn mining cooperative at Ventari. He wants to know who is misusing Narn seals, and he will keep it among the Narn.',
        reply:'“Our own embassy’s seal, on a thief’s ship. We dig for what we eat, and somebody is selling off our name. This stays with us. My crews will hear yours.”',
        standing:{faction:'narn',amount:2}},
    ],
  },
  {
    id:'customs-shift-number',title:'The customs shift number',from:'Kessa Dorn',years:[2258,2258],
    ask:'What’s the number on that customs stamp?',
    text:'“It’s a shift number. Every crate through Tau Ceti customs gets one. The officer signs the top sheet, and that’s the only place his name goes. The shift number’s on every page under it. If we tow in a wreck and there’s no crew left to ask, I read that number and I know which watch cleared the cargo.”',
    why:'“It proves three things. These crates, this port, this watch. It doesn’t say who. A name gets somebody a visit, from lawyers or from whoever sends the lawyers. So if those three things are all you need to prove, leave the top sheet off. I know the people down that corridor. I’d like them left alone.”',
    note:'A Tau Ceti customs stamp carries a shift number, so a record can prove which crates were cleared, and when, without naming the officer.',
  },
  {
    // Signs and Portents (S1): Morden asks people what they want. Wren Addy is original. Kessa never learns his name or who he works for.
    id:'missing-pilot',title:'The pilot who was asked',from:'Kessa Dorn',thread:'missing-ships',chapter:1,
    ask:'Is there anybody you’re still waiting on?',
    text:'“One. Wren Addy, parts pilot, flew alone. A man in a dark suit got talking to her in a bar and asked her what she wanted. Very polite. She said she wanted the two ships undercutting her gone. Inside a month neither of them was coming in. It made her ill. She filed for Sector 14 and left, and there’s no arrival. I’ve kept her berth open.”',
    why:'“That makes three ships. No wreckage, no distress call, and a call would come to this desk. Maybe he had nothing to do with it. But she told one stranger one thing, and then it happened. She said he was lovely about it. If a man like that asks you what you want, don’t tell him. Call me, and tell me where he is.”',
    note:'Pilot Wren Addy told a man in a dark suit that she wanted two rival ships gone, both vanished, and then she disappeared on the way to Sector 14.',
  },
  {
    id:'second-signal',title:'The signal under the voice',from:'Nessa Boyd',thread:'missing-ships',chapter:1,
    ask:'Did you ever go back over those recordings?',
    text:'“Twice, with my good glasses. There’s a second signal under the controller’s voice. So I pulled the old tapes, and it’s under three other calls too. Those three never made their next port. Nobody’s shouting on them, dear. The pilot’s reading off his heading, that thing comes up underneath, and he stops.”',
    why:'“Raiders are chatty. They want your cargo, so they tell you to hand it over, and after it there’s a hull to tow. These three left nothing. And nobody’s put them together, because each one’s a late ship on a different desk. Forty years I’ve done this. I can tell you the make of a radio from its hiss, and I don’t know what that is.”',
    note:'Weather Station Kilo recorded the same unknown signal under the last calls of three ships that never reached port.',
  },
  {
    // Babylon 4 vanished from Sector 14 in 2254 (Babylon Squared, S1): the first thing anybody local would say.
    id:'covered-star',title:'The star that went out',from:'Mikel Saint',thread:'missing-ships',chapter:1,
    ask:'Did you get your second set of readings?',
    text:'“Yes. The source is fine. It’s a dead star, it ticks, it can’t switch itself off. For eleven minutes something was in front of it. No lights and no transponder. A survey boat was filed through that piece of sky for that hour, and it’s nine days late. And before you say it, everybody here says Babylon 4, the station that vanished. This was nowhere near where that went.”',
    why:'“I aim the receiver by that star, so I know to the second when it should be there. Anything large enough to cover it ought to have been on every scope in the sector. It was on none. I wrote ‘obstruction’ in the log. My relief wanted to write something else, and I took the pencil away from him.”',
    note:'Something large and unlit blocked a star from Sector 14’s receiver for eleven minutes, and a survey boat due in that area never arrived.',
  },
  {
    // Midnight on the Firing Line (S1): Carn Mollari, Londo's nephew, says on a broadcast that the Narn were invited to Ragesh III; he was
    // forced, and the attack was unprovoked. The captain only confirms it from a gate record; Sinclair's evidence settles it on the station.
    // The episode closes the question, so both halves close when the next mission does.
    id:'ragesh-invited',title:'Ragesh III: the Narn account',from:'Kel’Rosh',years:[2258,2258],until:{resolved:'ch1-mind-war'},conflict:'ragesh-seized',
    ask:'What are the Narn doing at Ragesh III?',
    text:'“What we were asked to do. The colonists invited us. One of them said so on the broadcast, the Centauri ambassador’s own nephew, with his own mouth. Those farmers work for a court that never learned their names, so they sent for us. My crews drank to it. My grandmother wouldn’t have believed it.”',
    why:'“Ragesh was ours before the Centauri came. Ask any Narn. But there are farmers on it now. If we took it from them with guns, we did what was done to us, and I’d have to hear a Centauri say so. If they asked for us, we’re not that. I believe they asked. I’d still like to see it weighed.”',
    note:'The Narn say the colonists of Ragesh III, a Centauri farm world, invited Narn troops in, and one colonist said the same on a broadcast. The ambassadors will settle it soon, so this won’t stay news for long.',
    settle:{systemId:'vesari_gate',
      hail:'Beta Hydri gate recorder. Grain lighter Corvena, last ship out of Ragesh III. Master’s remark: “Narn warships are firing on the orbital station. Colony office is calling them, asking why.” Dated one day before the broadcast.',
      note:'Settled, and this account is false: the gate record shows the Narn warships came in firing, and nobody on Ragesh III knew why.'},
  },
  {
    id:'ragesh-seized',title:'Ragesh III: the Centauri account',from:'Pava Astini',years:[2258,2258],until:{resolved:'ch1-mind-war'},conflict:'ragesh-invited',
    ask:'What did you make of the Ragesh broadcast?',
    text:'“I interpret for a living, and I know when somebody’s reading aloud. The young man on that broadcast is our own ambassador’s nephew. He said the colonists of Ragesh III had invited the Narn in, and his eyes went left to right the whole time. Somebody wrote that for him. I think the Narn took our colony by force and made him say otherwise. I’m Centauri, so of course I’d say so. But I’ve watched it four times.”',
    why:'“If the colonists did invite the Narn, no law’s been broken and the other governments can stay out of it. If they didn’t, it was an attack on farmers, and the ambassadors will have to do something. The last grain ship out of Ragesh III came through our gate, and its captain’s report is still in the gate recorder. I’m not cleared to read it. You can fly up close and hear it for yourself.”',
    note:'The Centauri say the Narn took Ragesh III, a Centauri farm world, by force, and that the colonist on the broadcast was made to say otherwise. The ambassadors will settle it soon, so this won’t stay news for long.',
    settle:{systemId:'vesari_gate',truth:true,
      hail:'Beta Hydri gate recorder. Grain lighter Corvena, last ship out of Ragesh III. Master’s remark: “Narn warships are firing on the orbital station. Colony office is calling them, asking why.” Dated one day before the broadcast.',
      note:'Settled, and this account is true: the gate record shows Narn warships firing at Ragesh III a day before the broadcast, with the colony asking why.'},
    tell:[
      {to:'Mirello Rast',label:'Sell Mirello Rast the gate record',
        wants:'Centauri auction reader at Delta Pavonis. He wants to read it aloud to a full hall, to show everyone that the Narn lied, and he will name you as the source.',
        reply:'“‘Asking why.’ Oh, the poor clerk. That is exquisite. I shall give it tonight, between the silks and the porcelain, with a long pause after. And then your name, Captain. One always credits the source.”',
        credits:60,standing:{faction:'centauri',amount:2},
        leak:{standing:{faction:'narn',amount:-1},text:'The Narn will hear your name read out in a Centauri hall.'}},
      {to:'Kel’Rosh',label:'Show Kel’Rosh the gate record',
        wants:'Narn weighmaster at Ventari, who told you the Narn were invited. He wants to know the truth even if it shames his side, and he will tell only his own crews.',
        reply:'“This comes from a Centauri gate. I wanted it to be a lie.” He reads it again with one finger under the words. “They asked us why. I told my crews to drink to this. Tonight I tell them what they drank to. Go now, please.”',
        standing:{faction:'narn',amount:2}},
      {to:'Michael Garibaldi',label:'Give Garibaldi the gate record',
        wants:'Chief of security on Babylon 5. Narn and Centauri are close to a riot in the station’s market, and he wants facts he can show both sides.',
        reply:'“Time stamp and everything. It’s one freighter captain’s word, so it won’t count for much in council. But I’ve got three guys in holding over this since breakfast, and one of ’em bit somebody. Both sides get the same piece of paper. Let ’em yell at a gate recorder.”',
        credits:40,standing:{faction:'earth',amount:1},remember:{contactId:'canon_garibaldi',mark:'+'}},
    ],
  },
  {
    // The Quality of Mercy (S1): Franklin runs an unlicensed free clinic in Down Below. Bridie doesn't know who the doctor is. Psi Corps law: see
    // the psi-corps primer. Morden never says he wants telepaths, and the Corps learns nothing certain in 2258: it only links the telepath
    // railroad to Babylon 5 in 2259 (A Race Through Dark Places, S2).
    id:'down-below-clinic',title:'The clinic in Down Below',from:'Bridie Cobb',years:[2258,2259],
    ask:'Where do people go when they can’t pay a doctor?',
    text:'“Babylon 5, if they can get there. Down Below, that’s the bottom of the station, where you end up when you can’t afford the ticket home. There’s a clinic, my grandson told me, or was it the lad with the crates? Anyway, the doctor doesn’t ask for your identicard, and he doesn’t ask if you’re a telepath either. I send them bandages, and I put them in the book as pump seals, and then I lie awake about the book.”',
    why:'“Well, a telepath who won’t join the Psi Corps is breaking Earth law, so the ones in hiding don’t dare see a doctor, because a proper doctor has to write it down. And if the Corps hears there’s one who doesn’t, they’ll sit outside his door, won’t they, and wait. You will look hard at who’s asking, love?”',
    careful:'Earth law puts the Psi Corps in charge of telepaths, people who can read minds. If the wrong person hears about this clinic, telepaths who go there for help can be caught.',
    note:'A free clinic in Down Below on Babylon 5 treats people without checking who they are, including telepaths hiding from the Psi Corps.',
    tell:[
      {to:'Oren Pike',label:'Tell Oren Pike about the clinic',
        wants:'Bond clerk at New Harbor. He knows a telepath who is ill and afraid of doctors, and he will tell her and nobody else.',
        reply:'“No card at all? You’re quite sure?” He puts the pen down, and he writes everything down. “There’s a person on nights here. She has had a fever since Tuesday, and she believes I haven’t noticed. There’s a shuttle at six. I’d be obliged if we had never discussed it.”',
        standing:{faction:'civilian',amount:2}},
      {to:'Morden',label:'Sell Morden the clinic’s location',
        wants:'A well-dressed man at the Babylon 5 bar. He pays well for things people would rather keep quiet, and he will not say who he is buying for.',
        reply:'“A doctor who doesn’t ask questions. And people trust him. That’s rare.” He sets a chit beside your glass. “I know some people who’ll be glad to hear of it. You’ve done something for me, Captain. Isn’t there anything you’d like?”',
        credits:150,leak:{psiHeat:3,text:'Strangers will come looking for the clinic, and the Psi Corps will watch you more closely.'}},
    ],
  },
];

// The missing ships. Knowledge gate (docs/reviews/b5-season-story-bible.md): in 2258 nobody can name or explain what is out there.
export const threads={'missing-ships':{chapter:1,
  intro:'Ships are vanishing with no distress call and no wreckage. Three people near Babylon 5 have each noticed something, and none of them knows about the others.',
  tell:[
    {to:'Michael Garibaldi',years:[2258,2258],label:'Give Garibaldi all three reports',
      wants:'Chief of security on Babylon 5. He wants the reports in one file, because each office has been treating its own missing ship as an accident.',
      reply:'“A noise, a star that went out and a guy in a suit with nice manners. You know how many guys in suits I’ve got on this station?” He doesn’t give them back. “I’ve got four more like this in my desk. I sent ’em to Earthdome. You know what I got back? Nothing. Not even a form. That bothers me.”',
      credits:100,standing:{faction:'earth',amount:1},remember:{contactId:'canon_garibaldi',mark:'+'}},
    {to:'Morden',years:[2258,2258],label:'Sell Morden all three reports',
      wants:'A courteous man in a dark suit at the Babylon 5 bar. He wants to know who has noticed the missing ships, and he will not say why.',
      reply:'“Three people, and not one of them knew about the others. You found that by yourself?” He reads each name once and hands the pages back. “No, you keep them. I have what I need. Such careful people, Captain. Somebody really ought to thank them.”',
      credits:200,leak:{standing:{faction:'civilian',amount:-2},text:'The three people who told you will be pressed to stop asking, and the docks will hear that it started with you.'}},
    {to:'Delenn',years:[2259,2259],label:'Give Delenn all three reports',
      wants:'Speaks for the Minbari on Babylon 5. She wants the names of the missing, and she will not say how much she already knows.',
      reply:'“You have not asked me what happened to them. I am grateful, for I would not have wished to lie to you.” She reads the list to the end before she speaks again. “Their names will be kept, Captain. That much I can promise.”',
      standing:{faction:'minbari',amount:2},remember:{contactId:'canon_delenn',mark:'+'}},
  ],
  done:'You put the three reports from 2258 together and passed them on. Nobody has told you what happened to the ships.'}};

// Who's who: the world explained by somebody with an opinion about it. Facts and their sources:
//   Babylon 5 is the fifth station, three were sabotaged and the fourth vanished (The Gathering; Babylon Squared, S1).
//   Earth–Minbari War, 2245 to 2248: an Earth ship fired at first contact and killed the Minbari leader; the Minbari surrendered at the
//   Battle of the Line and the reason is secret until 2259 (And the Sky Full of Stars, S1; Points of Departure, S2).
//   Narn occupation: Midnight on the Firing Line and The Parliament of Dreams (S1). How long it lasted varies by source, so nobody gives a figure.
//   The Vorlons: nobody has seen Kosh outside the encounter suit until Comes the Inquisitor and The Fall of Night (S2, late 2259).
//   Psi Corps law and the suppressant drugs: Ivanova's mother (Midnight on the Firing Line, S1); Mind War and Legacies (S1).
//   Raiders: Midnight on the Firing Line; Signs and Portents (S1). League of Non-Aligned Worlds: Deathwalker (S1).
export const primers=[
  {id:'babylon-5',from:'Sera Imani',title:'Babylon 5',years:[2258,2259],ask:'What’s this station actually for?',
    text:'“Talking. Well, shouting. Earth built it after the Minbari war so that ambassadors could have it out across a table and nobody’d have to shoot. Earth runs it, but it’s neutral ground, so us and the Minbari and the Centauri and the Narn and the Vorlons all keep an ambassador here. And it’s the fifth one they built, did you know that? Saboteurs got three of them and the fourth just vanished, and I try not to think about that one.”'},
  {id:'earth-minbari-war',from:'Sera Imani',title:'The Earth–Minbari War',years:[2258,2259],ask:'What happened in the war with the Minbari?',
    text:'“First time we met them, somebody got frightened and somebody fired, and their leader died of it, so they set out to kill every last one of us. Three years, and we hardly won a fight. And then they’d got as far as Earth, with one last line of pilots in the way, and they surrendered, and they were winning! Ten years I’ve been asking Minbari why, and they get up and leave.”'},
  {id:'narn-and-centauri',from:'Sera Imani',title:'The Narn and the Centauri',years:[2258,2259],ask:'Why do the Narn and the Centauri hate each other?',
    text:'“It’s an old one, and it’s a sad one. The Centauri had an empire, and they took the Narn homeworld for it and worked the people as slaves, and the Narn fought until holding them cost more than it paid, and the Centauri went home. I’ve got customers old enough to remember it, from both ends, and nobody’s forgiven anybody. And now the Centauri are going broke and the Narn are buying warships, and it frightens me, if you want to know.”'},
  {id:'vorlons',from:'Sera Imani',title:'The Vorlons',years:[2258,2259],ask:'Who are the Vorlons?',
    text:'“Well, you tell me, because nobody who sits here knows. They’re older than the rest of us and a long way ahead of us, and that’s all anybody’ll swear to. Their ambassador’s called Kosh, and he goes about in a great big suit, and nobody’s ever seen what’s inside it. He hardly speaks, and when he does, people argue for a week about what he meant. He went past here once and I forgot what I was saying. Me!”'},
  {id:'centauri-on-narn',from:'Pava Astini',title:'The occupation, told by a Centauri',ask:'What did the Centauri want with Narn?',
    text:'“We ruled Narn once, and my schoolbook says it was to improve them. We gave them roads, ships and machinery, and they never thanked us. The book leaves out the mines, and who had to work in them. Then holding Narn cost more than it paid, so the Court brought everybody home. If you’re putting that on a form, please write ‘withdrew’. I’ve had forms sent back for ‘left’. A Narn will tell you they threw us out.”'},
  {id:'narn-on-centauri',from:'Kel’Rosh',title:'The occupation, told by a Narn',ask:'What was it like under the Centauri?',
    text:'“I was born after. My grandmother dug for them. They weighed what she brought up, and if it was light they took it out of her food. They stripped Narn down to the rock and shipped it home. We killed them until they left, and they call that a decision. So when I weigh a crew’s load, I do it where the crew can see.”'},
  {id:'psi-corps',from:'Oren Pike',title:'Telepaths and the Psi Corps',ask:'What happens to a telepath under Earth law?',
    text:'“I have read the act. If you’re born hearing what other people think, there are three choices. You join the Psi Corps, and they decide where you live and what you do. You go to prison. Or you take the drugs for life, and those shut it off, along with most of you. If you run, the Corps has its own police, called Psi Cops. So if a customer has a letter that she won’t open, I don’t ask. I’m not obliged to.”'},
  {id:'raiders',from:'Kessa Dorn',title:'Raiders',years:[2258,2259],ask:'Who are the raiders?',
    text:'“Thieves with ships. No flag, so there’s no government to complain to. They wait by a jump gate, because a freighter comes out slow and usually alone. They want the cargo. Some of them leave the crew air, and then I get a call. Some don’t, and I find out when the ship’s late. Lately they’ve got better guns than the people I send.”'},
  {id:'league-worlds',from:'Bridie Cobb',title:'The League worlds',ask:'Who are all the others, the Drazi and the Brakiri?',
    text:'“Oh, there’s ever so many. Small worlds with big neighbours. There’s the Drazi, who’ll fight you and then buy you lunch, and the Brakiri, who’ll lend you money, and the Markab and the Vree and a good few I always forget, and then I feel bad. They sit together on Babylon 5, the League of Non-Aligned Worlds, because one at a time nobody listens. And when the big powers start shoving it’s League freight gets stepped on, and it’s their crews I’ve got eating here.”'},
];

// Reactions: a greeting that answers something the pilot did. Terms are mutually exclusive where one event has several answers.
// Old news stops being news: nobody greets a pilot with 2258 after 2259.
const recent=recentUntil(2260);
// Garibaldi on his feet, and the Ragesh argument: both are over when 1.3 ends.
const before13=(...tests)=>recent(...tests,{not:{resolved:'ch1-chrysalis'}});
export const reactions=[
  // 1.1, the accident report and the governor that never came
  {id:'report-truth',from:'Oren Pike',when:recent(flag('ch1.report'),{not:flag('ch1.reportCasting')}),
    text:'“The company has paid Gwen’s claim. I had never seen one go through, so I checked the signature, twice, and it’s genuine. She says it was your report that did it.”'},
  {id:'report-casting',from:'Oren Pike',when:recent(flag('ch1.reportCasting')),
    text:'“The foundry has had the bill and Gwen has had her claim. The shift supervisor says that it was his idea. For the record, it was yours. I’ve put your name on our copy, with the date.”'},
  {id:'report-company',from:'Oren Pike',when:recent(flag('ch1.report','company')),
    text:'“Gwen’s appeal came over my counter. I’m authorised to stamp it ‘received’, and I did. She says the machine was at fault. Your report says that she was.”'},
  {id:'governor-lost',from:'Oren Pike',when:recent(lost('ch1-firing-line'),{not:{any:[flag('ch1.report'),flag('ch1.report','company')]}}),
    text:'“That governor never arrived, so they’re shifting the loads by hand. Gwen is out there too, with one good hand. I don’t believe that’s allowed. I’ve asked, in writing.”'},
  {id:'casting-on-paper',from:'Dina Holt',when:recent(flag('ch1.reportCasting')),
    text:'“You put my batch number on a form? A proper one? I only told you so I’d have somebody to shout at! And you went and did it! Sit down, have a cup. Have two.”'},
  // 1.1, the weapons log and the escort
  {id:'log-garibaldi',from:'Sera Imani',when:before13(flag('ch1.raiderLog','garibaldi'),{not:flag('ch1.bondReceipt')}),
    text:'“Garibaldi was in, eating standing up the way he does, and he says a pilot gave him evidence and didn’t ask for money. That was you, wasn’t it? Sit down, what’ll you have?”'},
  {id:'log-receipt',from:'Sera Imani',when:before13(flag('ch1.bondReceipt')),
    text:'“Garibaldi’s been through every bonded shed on the station with that receipt of yours, and the porters are all in here complaining about it. What’s he looking for, do you know?”'},
  {id:'log-londo',from:'Sera Imani',when:recent(flag('ch1.raiderLog','londo')),
    text:'“They say Ambassador Mollari’s got hold of a Narn weapons log, and they’re saying who sold it to him, too. Those two at the near end are Narn. Take the far stool, would you?”'},
  {id:'kettle-lamp-lost',from:'Sera Imani',when:recent(lost('ch1-firing-line'),{any:[flag('ch1.report'),flag('ch1.report','company')]}),
    text:'“Kettle Lamp’s cook buys her peppers off me, and I’d put some by for her, and I can’t bring myself to sell them.” She moves a bag off the stool. “Sit down, do.”'},
  // 1.2, Iona Vale
  {id:'iona-registered',from:'Kessa Dorn',when:recent(flag('ch1.ionaFate','registered')),
    text:'“Iona Vale signed with the Corps, then sat in here for an hour. They’d issued her gloves. They all have to wear them. She kept taking one off. I didn’t go over. I should have.”'},
  {id:'iona-free',from:'Kessa Dorn',when:recent(flag('ch1.ionaFate','free')),
    text:'“Iona Vale’s taken a room up the corridor. I helped carry the table in. That Corps packet’s still sealed. If they call here, I’ve got no record of her.”'},
  {id:'iona-lost',from:'Oren Pike',when:recent(flag('ch1.ionaFate','ferry-failed')),
    text:'“The Psi Corps has sent Iona Vale a second packet. I have no address to forward it to, and I’m supposed to report that. I haven’t yet.”'},
  // 1.3, the man in the dark suit
  {id:'morden-want',from:'Sera Imani',when:recent(flag('ch1.mordenAnswer','want'),{not:{any:[flag('ch1.mordenWant','money'),flag('ch1.mordenWant','ship'),flag('ch1.mordenWant','name')]}}),
    text:'“You had a long talk with that man in the dark suit. He’s got lovely manners and he tips very well and he’s never once touched his drink, and I don’t like him, and I couldn’t tell you why.”'},
  // `ch1.mordenWant` says which want it was; a save from before those answers has only `ch1.mordenAnswer`.
  {id:'morden-want-money',from:'Sera Imani',when:recent(flag('ch1.mordenWant','money')),
    text:'“You told that man in the dark suit you wanted money. I wasn’t listening, I was wiping the next table. He asked me if your ship was paid off, and I said I sell lunch. What does he want to know that for?”'},
  {id:'morden-want-ship',from:'Sera Imani',when:recent(flag('ch1.mordenWant','ship')),
    text:'“You told that man in the dark suit you wanted a ship nobody would shoot at. Well, so would I, if I flew. Only he didn’t laugh, he nodded, like I do when somebody orders the soup, and I didn’t care for that.”'},
  {id:'morden-want-name',from:'Sera Imani',when:recent(flag('ch1.mordenWant','name')),
    text:'“I heard you tell that man in the dark suit you’re tired of carrying other people’s boxes. We all say that, don’t we, all of us in here. But he pulled his stool in closer to hear it, and I’ve never seen him do that for anybody.”'},
  {id:'morden-duty',from:'Sera Imani',when:recent(flag('ch1.mordenAnswer','duty'),{not:flag('ch1.mordenAsked')}),
    text:'“That man in the suit bought your drink and left! Most people give him half an hour, and I never like to see it. I’m glad you had work to get to.”'},
  {id:'morden-asked',from:'Sera Imani',when:recent(flag('ch1.mordenAsked')),
    text:'“What did you say to that man in the suit? You’d gone, and he just kept on smiling, and there was nobody there. It’s given me the shivers all day. Who is he?”'},
  // 1.3, the customs record. Garibaldi is in a coma until Revelations (S2, 2259), so the news of him ends with the first mission of 2259.
  {id:'chrysalis-won',from:'Sera Imani',when:recent(won('ch1-chrysalis'),{not:{resolved:'ch2-geometry'}}),
    text:'“They say Garibaldi’s going to live! I had a little cry. And they say you got his paper in past customs, too, so go and tell him, won’t you?”'},
  {id:'chrysalis-lost',from:'Sera Imani',when:recent(lost('ch1-chrysalis')),
    text:'“Ivanova’s people came round about a customs record that never got here, and I said, I sell lunch, what would I know? They’ll be round to you next. What did happen to it?”'},
  {id:'rusk-hidden',from:'Kessa Dorn',when:recent({resolved:'ch1-chrysalis'},flag('ch1.ruskHidden',true)),
    text:'“Two men came in asking where Tomas Rusk went. They’ve been back twice since. If you know where he is, tell him to stay there.”'},
  {id:'rusk-turned-over',from:'Kessa Dorn',when:recent({resolved:'ch1-chrysalis'},flag('ch1.ruskHidden',false)),
    text:'“Tomas Rusk went down to the Earthforce post to answer some questions. His wife was in this morning, asking how long it usually takes. I’ve called them three times. No answer.”'},
  {id:'record-named',from:'Kessa Dorn',when:recent(flag('ch1.ruskRecord','copy'),{not:flag('ch1.ruskShift')}),
    text:'“Somebody called this desk for Tomas Rusk. He had the name, and he had which crates Tomas stamped. That’s on one sheet of paper, and you flew it out of here. Who have you shown it to, Captain?”'},
  {id:'record-shift',from:'Kessa Dorn',when:recent(flag('ch1.ruskShift')),
    text:'“Somebody called, asking who was on shift nineteen. Number, no name. I said that was thirty people, and to put it in writing. All thirty are still at work.”'},
  {id:'saw-it-too',from:'Mikel Saint',when:recent(flag('ch1.shadowGlimpse')),
    text:'“They say you passed something off Epsilon, the night of the jamming.” He has turned to a clean page. “Time and bearing, please. Don’t tell me what you think it was.”'},
  // Side stories
  {id:'foundry-posted',from:'Nessa Boyd',when:recent(flag('side.foundry','posted')),
    text:'“Hear that thumping, dear? That’s Pell’s crew, casting again. It comes up through the mast, and I can’t get a clean signal till they stop. I don’t mind a bit.”'},
  {id:'foundry-broker',from:'Nessa Boyd',when:recent(flag('side.foundry','shortage')),
    text:'“Pell bought your ore back off that broker, dear, with the crew’s glove money. So nobody gets new gloves, and they work with hot metal. You might have thought of that.”'},
  {id:'foundry-lapsed',from:'Nessa Boyd',when:recent(lost('side-foundry')),
    text:'“Pell found his ore. It took him two days, and he had to ask a man he can’t stand. He says he isn’t cross with you. I was, a little, but I’ve got over it.”'},
  {id:'elder-custom',from:'Kessa Dorn',when:recent(won('side-elder'),flag('side.elder','custom')),
    text:'“Message from Ta’Ren. The plant arrived alive. He says the hold was clean, and he checks. Those three workers got the next ship home.”'},
  {id:'elder-passage',from:'Kessa Dorn',when:recent(won('side-elder'),flag('side.elder','passage')),
    text:'“Those three kitchen workers got home. All three, I checked. They sent a jar of something Narn, and a message I can’t follow. Your name’s in it twice.”'},
  {id:'elder-lost',from:'Kessa Dorn',when:recent(lost('side-elder')),
    text:'“Ta’Ren held his observance without the plant. He called to say it wasn’t my fault. He didn’t mention you. I’m telling you because I’d want to be told.”'},
  // Who was told
  {id:'told-pell',from:'Nessa Boyd',when:recent(told('casting-fault','Oren Pell')),
    text:'“Pell pulled that governor off the freight lift and it came apart in his hands. Six people ride that lift, dear. He went quite white. He wants to thank you.”'},
  {id:'told-mova',from:'Dina Holt',when:recent(told('casting-fault','Mova Kur')),
    text:'“Brakir sent us a warning about that governor. Paying customers only, it says! So who’s got one over their head and hasn’t paid? Did you ask? I gave you that for free!”'},
  {id:'told-pava',from:'Oren Pike',when:recent(told('sealed-crates','Pava Astini')),
    text:'“Beta Hydri is opening every Narn crate that lands. They called to thank me, and they quoted my receipt number. Anybody could look that up, Captain. I haven’t been sleeping.”'},
  {id:'told-kelrosh',from:'Oren Pike',when:recent(told('sealed-crates','Kel’Rosh')),
    text:'“Two Narn came in and asked to see where those crates signed out. They read the one line and thanked me, very courteously. Then they asked if I was always on this shift. I said that it varied, which it doesn’t.”'},
  {id:'told-mirello',from:'Kel’Rosh',when:before13(told('ragesh-seized','Mirello Rast')),
    text:'“They read it out at an auction. Your name, then a laugh, then the silks. You could have told me first. It would still have been true.”'},
  {id:'told-weighmaster',from:'Kel’Rosh',when:before13(told('ragesh-seized','Kel’Rosh')),
    text:'“I told the crews about Ragesh. Two of them have moved to the other table. Sit, there’s room at this one.”'},
  {id:'told-garibaldi',from:'Sera Imani',when:before13(told('ragesh-seized','Michael Garibaldi')),
    text:'“You should have seen it! Garibaldi got up on a crate and read that gate record to the Narn and the Centauri at once, and they both booed him, and nobody threw a thing. I was sure they would. I was shaking.”'},
  {id:'told-pike',from:'Bridie Cobb',when:recent(told('down-below-clinic','Oren Pike')),
    text:'“That girl from New Harbor got to the clinic, the one with the fever, and she’s back at work. I’d been so worried, after I told you about it. Thank you, love.”'},
  {id:'told-morden',from:'Bridie Cobb',when:recent(told('down-below-clinic','Morden')),
    text:'“They had to move the clinic, all in one night, beds and all, and by morning there were two men at the old door that nobody knew. I only told four people. I’ve asked the other three, and I did so want it to be one of them.”'},
  // The three missing-ships reports
  {id:'ships-garibaldi',from:'Kessa Dorn',when:before13(told('missing-ships:1','Michael Garibaldi')),
    text:'“Garibaldi called about Wren Addy. Hull number, last filing, who she owed. Then he asked me what she was like. Nobody’s asked that before. I talked for ten minutes.”'},
  {id:'ships-morden-kessa',from:'Kessa Dorn',when:recent(told('missing-ships:1','Morden')),
    text:'“Somebody’s paid Wren Addy’s berth for the year. No name. He called to say I could stop waiting up for her. He was lovely about it. That was Wren’s word, Captain. Lovely.”'},
  {id:'ships-morden-nessa',from:'Nessa Boyd',when:recent(told('missing-ships:1','Morden')),
    text:'“A young man came for my tapes, dear. He had the right form, and he took all four. He asked if I worked nights on my own.”'},
  {id:'ships-morden-mikel',from:'Mikel Saint',when:recent(told('missing-ships:1','Morden')),
    text:'“My log says ‘equipment fault’ now. It is very like my handwriting. I have also been offered a better post, a long way from here.”'},
  // The Folding Chair (the case raider-yard)
  {id:'yard-mina-patrol',from:'Bridie Cobb',when:recent(won('side-raider-yard'),flag('side.yardBook','patrol')),
    text:'“Two men from the patrol sat where you’re sitting, a whole afternoon, about six cans of fuel. They were quite nice about it. I told them about the soup, and one of them wrote it down, and I thought, oh, now what have I done to that boy.”'},
  {id:'yard-mina-sold',from:'Bridie Cobb',when:recent(won('side-raider-yard'),flag('side.yardBook','sold')),
    text:'“My name was in a raider’s book, did you know that? A Brakiri lady called me up to say it isn’t any more. I don’t know what I’m supposed to feel, love. I only ever sold them fuel.”'},
  {id:'yard-kessa-won',from:'Kessa Dorn',when:recent(won('side-raider-yard')),
    text:'“Hanne Roth has gone back to work. Different ship. She messaged me from her first port. She didn’t have to. I’ve kept it.”'},
  {id:'yard-kessa-lost',from:'Kessa Dorn',when:recent(lost('side-raider-yard')),
    text:'“I’ve taken Tamarind off the late list. She’s on the other one now.”'},
  {id:'yard-vesk',from:'Vesk Nor',when:recent(won('side-raider-yard')),
    text:'“So the ceiling was Coriana! I would have towed him there. Fair price.”'},
];
