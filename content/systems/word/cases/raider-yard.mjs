// Case 1 (chapter 1): Where do raiders sleep? (docs/plans/scripts/case-1.md). Its mission is side-raider-yard.
// The answer is Coriana: three jumps from Mokafa, three from Krindar, and a way home that does not pass the Tau Ceti gate
// (raider-yard.test.mjs runs the three rules on the real chart).
const wrongEffects={standing:{faction:'civilian',amount:-2}};
const note='Nobody was there. The raiders have heard that somebody is looking for them.';
const near=(system,text)=>({picks:[system],text,note,...wrongEffects});

export default {
  id:'raider-yard',chapter:1,years:[2258,2258],opens:{resolved:'ch1-mind-war'},
  title:'Where do raiders sleep?',
  question:'One gang of raiders flies small boats patched with red plate. In which system do they hide between raids?',
  clues:[
    {id:'red-boats-fuel',from:'Bridie Cobb',title:'Six cans of fuel',ask:'Who buys fuel by the can?',
      words:'“There’s a little boat comes in every other week, patched all over with red, and the lad buys six cans, always six, and he brings me back the six empties from last time. A boat that size burns a can a jump, any child here could tell you. He comes straight here and he goes straight home, he told me so, he wanted to know was there soup. He can’t be twenty. I know what he is, love. I still gave him the soup.”',
      note:'One of the raiders’ red-patched boats buys six cans of fuel at Mokafa each time, and brings back six empty ones. A boat that size burns one can for each jump, and it flies straight there and straight home.',
      about:'a boy who buys fuel by the can',
      rethink:'“Six cans, love, and all six come back empty. But that’s for the whole trip, isn’t it, there and home again. I’d forget my own head.”'},
    {id:'red-boats-tow',from:'Vesk Nor',title:'The price of a tow',ask:'Do raiders ever need a tow?',
      words:'“One did. Red patches, engine dead. Wants a tow home. Good! Price is by the jump, so I ask, how many jumps? Three, he says. I ask, three jumps to where? He looks at my ceiling. I say, cable does not go to ‘ceiling’. So he sits here two days and fixes the engine himself. Badly.”',
      note:'A raider with a red-patched boat asked at Krindar for a tow home. He said it was three jumps, and wouldn’t say where.',
      about:'a customer who would not say where he lived',
      rethink:'“He was paying by the jump. A man who pays by the jump does not add one. Three is the short way.”'},
    {id:'red-boats-gate',from:'Kessa Dorn',title:'The gate they never use',ask:'Do you know those boats with the red patches?',
      words:'“I know the red. It’s hull plate off the Tamarind, a freighter, five crew. She’s been overdue since spring. So I watch for it. Every ship that uses the Tau Ceti gate goes in my log, day and night. Those boats have never been through it. Not once. They’ve lost the big ship that carried them, so they need the gates now, the same as you and me. Whatever road they take home, it isn’t through here.”',
      note:'The red plate comes from the freighter Tamarind, missing with five crew. The raiders lost their big ship, so their boats must use the jumpgates, and they have never once come through Tau Ceti.',
      about:'a colour that Kessa Dorn keeps watching for',
      rethink:'“Look at the chart and put your thumb over Tau Ceti. Now count again.”'},
  ],
  needs:2,
  answer:{where:'journal',
    warning:'The rescue cutter that Kessa Dorn sends there will be away for two days when somebody needs it. The raiders will hear that you asked, and they will put guards on their yard.',
    picks:[{ask:'Where do they hide?',from:'systems'}],right:['coriana']},
  outcomes:{
    right:{text:'You send Kessa Dorn one word, the name of a system. Her answer comes within the hour. “Cutter’s back. He went in with his lights off and sat for six hours. Two boats, red patches. And there’s a freighter’s drive running, very low, a long way out from the planet. I know that drive. Come and see me. Don’t talk about it on the way.”',
      note:'You named Coriana, and Kessa Dorn’s cutter found the raiders there. She wants to see you at Tau Ceti.',credits:120,standing:{faction:'civilian',amount:2}},
    late:{text:'You send Kessa Dorn a name. Her answer takes a day. “It’s Coriana. My cutter saw red patches, and he heard a freighter’s drive, running low. I’d have liked to know it sooner. So would they. Come and see me.”',
      note:'You named Coriana, and Kessa Dorn’s cutter found the raiders there. She wants to see you at Tau Ceti.',credits:40},
    wrong:{text:'Kessa Dorn’s cutter waits two days where you said. “Nothing. No boats, no drive, no red. A yacht called for help off Ross 128 while he was out, and I had nobody to send. A freighter got to them. And people on the docks are saying that somebody is asking about red boats. I didn’t say it. Think again, please.”',
      note,...wrongEffects},
    near:[
      near('riftwatch','“Everybody says Sector 14. Ships vanish there, so people think that somebody must be hiding there. My cutter waited two days. No red boats. And he had to go out through my gate to get there. So would they.”'),
      near('selari_crossing','“He waited two days at Delta Pavonis. The distances are good, I counted them too. But somebody going home there from Krindar comes past my desk, and nobody has. Think again, please.”'),
      near('carthage_reach','“I see why. It’s a breakers’ yard, and red plate would look like nothing there. He went round every wreck at Orion. Aya Shiro made him sign for a torch. No boats. It’s a good deal too far from Krindar, as well.”'),
      near('farpoint_relay','“One gate in and the same gate out. I wouldn’t hide there, and neither would they. He waited two days. It’s too far from Krindar for a man who said three.”'),
    ],
  },
};
