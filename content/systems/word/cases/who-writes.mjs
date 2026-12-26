// Case 2 (chapter 2): Who is writing it down? (docs/plans/scripts/case-2.md). No mission of its own: the pay is in side-pier and 3.1
// Severed Dreams (content/missions/chapter3.mjs), where Nightwatch does not have the name of a pilot who got it right.
// The report was typed by hand at ten past two. Len was on berth nine and Rufus at Procyon; Pia was never at Vega.
const accused=(id,text,note,extra)=>({picks:[id,null],text,note,...extra});

export default {
  id:'who-writes',chapter:2,years:[2259,2259],
  opens:{all:[{resolved:'ch2-coming-of-shadows'},{not:{wordTold:{id:'night-repairs',to:'Colm Ridley'}}}]},
  title:'Who is writing it down?',
  question:'Somebody at New Harbor sold five names to Nightwatch, and yours is one of them. Who was it, and what gives them away?',
  clues:[
    {id:'three-keys',from:'Joss Harrow',title:'Three keys and three stories',ask:'Why is everybody looking at each other?',
      words:'“Five names went to Nightwatch, the night of the twelfth. That’s Earth’s new lot, the black armbands. They pay folk to tell on folk. Four of ’em mend Narn ships after hours, and the fifth one’s yours, pilot. It went off the terminal in the crane office, and there’s three with a key. Len Tarrow, night cook: he says he was out with his soup. Rufus Hale, harbour office, wears the armband: says he was off at a meeting on Procyon. And Pia Costa, crane driver. Crane’s been dead since the first, so I’d sent her to Vega for the new part. She says it wasn’t ready, so she slept there and came home with nothing. I’ve known all three for years. I don’t like asking.”',
      note:'On the night of the twelfth, somebody sent five names to Nightwatch from the crane office at New Harbor. Yours is one. Three people have a key. Len Tarrow says he was carrying soup round. Rufus Hale, who wears the Nightwatch armband, says he was at a meeting at Procyon. Pia Costa says she was at Vega, where the new crane part wasn’t ready.',
      about:'three people with the same key',
      rethink:'“I wrote down what each of ’em told me, and every one of ’em told it well. So don’t go by how it sounds. Ask who else was there. Take ’em one at a time.”'},
    {id:'soup-at-two',from:'Edda Pell',title:'Soup at two o’clock',ask:'Were you on berth nine that night?',
      words:'“All four of us were. The twelfth, yeah. We had a Narn tug in with its cooling shot. And I remember it because of the soup. Len brought it down himself, all that way, and he came in just as the two o’clock bell went. I burned my tongue. He sat with us till the pot was empty, half an hour, easy. He’s the only one who was there and isn’t on that list. And I thought, well, that’s funny. And then I felt horrible. So, you know. I don’t know.”',
      note:'On the night of the twelfth Len Tarrow brought soup to berth nine as the two o’clock bell rang, and stayed for half an hour. He is the only one who was there and is not on the list.',
      about:'a burned tongue on berth nine',
      rethink:'“I keep thinking about that list and Len not being on it. But that’s not the same as where he was, is it? He was sat next to me.”'},
    {id:'ten-past-two',from:'Colm Ridley',title:'Ten past two',ask:'Do Nightwatch reports come through here?',
      words:'“I can’t tell you what’s in them. I can tell you how it works, because that’s public. They come through my relay. There was one from New Harbor on the twelfth, at ten past two in the morning. It was typed in by hand, so somebody was standing there. I remember, because it was our meeting night. I’d put out eleven chairs, and four people came. Mr. Hale had come all the way from New Harbor, and he was sitting beside me when it printed. He said, ‘That’s my own port. Who’s that?’ He was quite put out. We’re supposed to know each other.”',
      note:'The report from New Harbor was typed in by hand at ten past two in the morning on the twelfth. Rufus Hale was sitting beside Colm Ridley at Procyon when it arrived.',
      about:'a meeting with too many chairs',
      rethink:'“People think it’s always whoever has the armband. We sign ours. This one wasn’t signed. I did think that was a bit unfriendly.”'},
    {id:'part-on-the-bench',from:'Dina Holt',title:'A part nobody fetched',ask:'What’s that in the wrapping?',
      words:'“That’s a crane governor! New Harbor’s! They rang on the ninth, crying, their big crane’s been dead since the first, can I make one quick. So I made one quick! It was done on the tenth. They said somebody’d be on the evening boat on the twelfth. I waited up! I had the kettle on! Nobody. It’s still got the label on, look. And those crane crews are paid by the lift, so no crane, no lifts, no wages! Who leaves that sitting on a bench?”',
      note:'The new crane part for New Harbor was ready at Vega on the tenth. Dina Holt waited up on the twelfth for somebody to fetch it, and nobody came. The crane has been dead since the first, and crane crews are paid by the lift.',
      about:'a parcel that nobody has come for',
      rethink:'“I’m not cross about the money! It was ready! I sat here! You go back and ask whoever told you it wasn’t!”'},
  ],
  needs:3,
  answer:{where:'person',to:'Joss Harrow',
    warning:'Joss Harrow acts on what you say. Somebody who did nothing may be taken off the pier and questioned, whoever did it will know that you are looking, and Nightwatch keeps your name.',
    picks:[
      {ask:'Who sent the names?',from:[{id:'len-tarrow',label:'Len Tarrow, night cook'},{id:'pia-costa',label:'Pia Costa, crane driver'},{id:'rufus-hale',label:'Rufus Hale, harbour office'}]},
      {ask:'What gives them away?',from:'clues'}],
    right:['pia-costa','part-on-the-bench']},
  outcomes:{
    right:{text:'Joss Harrow goes up to the crane office by himself. It’s an hour before he comes back.\n\n“I put the part on the table. Dina’s label and all. She looked at it, and she said, ‘Eleven days with no lifts, Joss.’ That’s all. Eleven days, and they gave her thirty credits a name.” He turns his cap round. “Nobody’d told her what the names were for. She thought it was a survey. She’s on the tugs from tomorrow. They pay by the week. And she’s told Nightwatch the list was a mistake, so that’s you off it. Don’t tell the others who. I’ll do that when it’s quieter.”',
      note:'Pia Costa sold the names. She hadn’t been paid since the crane broke down. She has taken the list back, and Joss Harrow has found her other work.',
      standing:{faction:'civilian',amount:3},remember:{contactId:'pier_warden',mark:'+'}},
    late:{text:'“Aye. It’s her. I put the part on the table and she didn’t argue. She’s on the tugs from tomorrow, on a weekly wage, and there’ll be no more lists.” Joss Harrow doesn’t sit down. “I wish we’d got there by a shorter road, that’s all.”',
      note:'Pia Costa sold the names. She hadn’t been paid since the crane broke down. Joss Harrow has found her other work, and there will be no more lists.',
      standing:{faction:'civilian',amount:1}},
    // Never reached: the three rows below cover every first pick.
    wrong:{text:'“No. That doesn’t hold up, pilot. Go round again.”',note:'Joss Harrow wasn’t convinced.'},
    near:[
      accused('len-tarrow','“Len? … Right.” It takes Joss a day. “They had him in the harbour office till supper. He told ’em he’d been out with the soup, and he wouldn’t say who for. He’d not give ’em the names, see. The very names. So he’s off nights, and there’s no soup going down to berth nine. It wasn’t him, pilot. And whoever it was has had a good look at how we go about it.”',
        'Len Tarrow was questioned for a day, and he hadn’t done it.',{standing:{faction:'civilian',amount:-2},remember:{contactId:'len_tarrow',mark:'-'}}),
      accused('rufus-hale','“I thought so too. I wanted it to be him.” Joss rubs his eyes. “I had him up here in front of four people. He’d kept his ticket to Procyon. He’d kept the agenda. Then he thanked me for my concern and asked how you spell your name. That’s going in a report as well.”',
        'Rufus Hale could prove that he was at Procyon. He has reported you for asking.',{standing:{faction:'earth',amount:-2}}),
      accused('pia-costa','“Could be. But that doesn’t prove it, does it? I asked her straight, and she said no, and I’d nothing to put on the table. Now she knows we’re asking. Bring me something she can’t walk round.”',
        'You named somebody, and you had no proof. They know now that you are looking.',{standing:{faction:'civilian',amount:-1}}),
    ],
  },
};
