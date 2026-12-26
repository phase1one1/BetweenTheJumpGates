// Case 3 (chapter 3): The road that isn't there (docs/plans/scripts/case-3.md). Its mission is side-quiet-road.
// The answer is a lie: Krindar, told to Mova Kur. It is one of her five ferries, four jumps from Vega (two hours out and back), and
// neither Earth nor Centauri space (quiet-road.test.mjs runs the three rules on the real chart).
const mova='Mova Kur';
const watched='The Psi Corps will watch you a little more closely.';
const leak={psiHeat:2,text:watched};
const drawn='You told Mova Kur that nine people were on the ferry to Krindar. The Corps ships have left Vega. Colm Ridley is waiting for you at Procyon.';
const sold=(system,text,note)=>({to:mova,picks:[system],text,note,leak});
const unbelieved='The Corps didn’t believe it. Two more of its ships are at Procyon now.';
const tooSoon='The Corps ships came back too soon, and they know that they were tricked. Two more are at Procyon now.';

export default {
  id:'quiet-road',chapter:3,years:[2260,2260],opens:{resolved:'ch3-severed-dreams'},
  title:'The road that isn’t there',
  question:'Nine people have to leave Procyon without the Psi Corps seeing them. Whom do you lie to, and where do you say they are going?',
  clues:[
    {id:'nine-at-procyon',from:'Colm Ridley',title:'Nine people and two hours',ask:'Who are you hiding, Colm?',
      words:'“Nine telepaths. If the Psi Corps gets them back, it owns them, so they’ve run. I wasn’t sure I should say. But you’d need to know. There’s a ship coming for them, and it isn’t using the gate, so there’ll be no record. What stops us is two Corps ships at Vega. That’s the only road to here, so they just sit on it. A jump takes them a quarter of an hour. I need them gone two hours. That’s out to somewhere, a look round, and back to Vega. I can’t think of a way to ask them.”',
      note:'Nine telepaths are hiding at Procyon. Two Psi Corps ships wait at Vega, on the only road there. Each jump takes the Corps ships a quarter of an hour. Colm Ridley needs them away from Vega for two hours, out and back.',
      about:'nine extra cups at a relay station',
      rethink:'“Two hours is there and back. I did it wrong the first time as well. And it’s from Vega. It isn’t from here.”'},
    {id:'three-hours',from:'Oren Pike',title:'Three different hours',ask:'Has somebody been talking?',
      words:'“I am not permitted to have an opinion. I did, however, carry out a check. There are three people who hear a great deal and who might repeat it. I told each of them that the same passenger would be at Mokafa, and I gave each a different hour. Mova Kur, at Brakir: six in the morning. Pavel Nass, at Deneb: nine. Dren Vekk, at Zhabar: noon. There was no passenger. I would be obliged if you’d ask Bridie Cobb when she had visitors.”',
      note:'Oren Pike told three people about a passenger at Mokafa who didn’t exist, and gave each a different hour: Mova Kur six in the morning, Pavel Nass nine, Dren Vekk noon.',
      about:'a passenger who was never there',
      rethink:'“Each of them was given one hour, and one hour only. If you know the hour, you know the person. I have it in writing, if that helps.”'},
    {id:'before-the-kettle',from:'Bridie Cobb',title:'Two men before breakfast',ask:'Did you have visitors, Bridie?',
      words:'“Two of them, in gloves, and I hadn’t even got the kettle on, I start it at half past six, you could set your clock by me. They went through every cupboard for some passenger, and there was nobody, love, there never was. And the young one says to me, ever so pleased with himself, ‘We know how you people work. You never send them anywhere Earth has the law, and never to the Centauri, because the Centauri would sell them back to us.’ And it’s true, we don’t. I gave him a biscuit. I don’t know why I do these things.”',
      note:'Two Psi Corps men searched Bridie Cobb’s stores before half past six in the morning. They know that runaway telepaths are never sent into Earth space or Centauri space.',
      about:'two men who came before breakfast',
      rethink:'“He was that sure of himself, the young one. So if you told him we’d sent somebody to Earth, he’d only laugh, wouldn’t he?”'},
    {id:'five-ferries',from:mova,title:'Five ferries with room',ask:'What do you do with what you hear?',
      words:'“I sell it, once I have checked it. If I cannot check a thing, I do not sell it. Passenger ferries are easy to check, because I insure them. Five have room for nine more people, the same five every week. They go to Deneb, Zhabar, Ragesh, Krindar and Brakir. If you told me of nine people going anywhere else, I would know that it was not so. Did you have something for me, or were you only curious?”',
      note:'Mova Kur sells what she hears, but only if her own books bear it out. Five ferries have room for nine people: to Deneb, Zhabar, Ragesh, Krindar and Brakir.',
      about:'what an insurance clerk will pay for',
      rethink:'“I told you what I can check. I did not tell you what my clients will believe. That is their affair.”'},
  ],
  needs:3,
  answer:{where:'person',to:mova,listeners:['Pavel Nass','Dren Vekk'],
    warning:'The Corps sends two more ships, this time to Procyon. They will stay there, and you will have to fight them with nine people aboard.',
    picks:[{ask:'Where do you say the nine are going?',from:'systems'}],right:['split_crest']},
  outcomes:{
    right:{text:'“Nine berths, to Krindar.” Mova Kur turns a page and puts her finger on a line. “Yes. That ferry has them. It is a small thing, and it is sound. I have a client who will be glad of it.” She starts a clean sheet. “You do not ask what I am paid. People usually do.”\n\nBy the time you reach your ship, Colm Ridley has sent you one line: “They’ve both gone. I didn’t know I was holding my breath.”',
      note:drawn,standing:{faction:'civilian',amount:2}},
    late:{text:'“Krindar.” Mova Kur checks the line twice. “It is on my board. The client is careful now. He has asked me to be careful also. But he will look, because it can be checked.” She doesn’t thank you.\n\nColm Ridley sends you one line: “They’ve gone. Please come now.”',
      note:drawn},
    wrong:{text:'“I have no ferry going there with nine berths free. So it is not so. I do not sell what is not so.” She closes the book. “I do keep a note of who tells it to me.”',
      note:'Mova Kur’s books didn’t bear it out, so she didn’t sell it as the truth. Two more Corps ships are at Procyon now.',leak},
    near:[
      {to:'Pavel Nass',text:'“Nine of them? Then I hope that somebody has thought about breakfast.” Pavel Nass lowers his voice. “I shan’t repeat it, Captain. One doesn’t.” And he doesn’t. That is the trouble. The Corps hears nothing. Its ships stay at Vega, and it sends two more to Procyon to look around.',
        note:'Pavel Nass kept your secret, so the lie went nowhere. Two more Corps ships are at Procyon now.'},
      {to:'Dren Vekk',text:'“Nine! In one ferry! What time does it leave? What is the record?” Dren Vekk tells the whole hall, and the whole hall bets on it. Nobody there sells anything to the Corps. Its ships stay at Vega, and it sends two more to Procyon to look around.',
        note:'Dren Vekk told everybody except the Psi Corps. Two more Corps ships are at Procyon now.'},
      sold('farpoint_relay','“Procyon has one road and no ferry. I cannot check this.” She looks at you a little longer than usual. “I will mention only that you said it.” It was the one name you should never have spoken.',
        'You said the name of the place where they are hiding. Two more Corps ships are at Procyon now.'),
      sold('arcturus','“Deneb is Earth space. Runaways do not go to Earth space. The client laughed, and he does not laugh. Then he asked me who had wanted him to look the other way.”',unbelieved),
      sold('ragesh','“It is on my board. But the Centauri sell such people back, and everybody knows it. The client asked me why a clever pilot would tell me a stupid thing. I had no answer for him.”',unbelieved),
      sold('zhabar','“I checked it, I sold it, and the client went to look. It is three jumps. He was back at Vega in an hour and a half, and in a bad temper.” Colm Ridley had the nine at the air lock. He had to turn them round.',tooSoon),
      sold('brakir','“You tell me that nine people are coming here? Then the client has only to ask me to look out of the window. He was back at Vega in an hour and a half.”',tooSoon),
    ],
  },
};
