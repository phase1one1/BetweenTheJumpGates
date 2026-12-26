// Test helper: made-up gossip cases of the real shape (docs/plans/gossip-puzzles.md), one answered in the Journal and two said to
// somebody. venue-case.test.mjs and tools/validation/casebook-edge.mjs use them. The game never loads this file.
import {caseUses,defaultWordCatalogue} from './venue-word-core.mjs';

const story='From the fixture yard';
export const fixtureCases=[
  {id:'fixture-yard',chapter:1,years:[2258,2258],
    title:'The yard with no name',question:'Three haulers were stolen this month. Where are they being taken apart?',
    clues:[
      {id:'yard-fuel',from:'Kessa Dorn',title:'The fuel they buy',ask:'Who’s been buying fuel in the dark?',
        words:'“Small tanks. They fill up here and they’re back in two days, dry as a bone. You can’t get past three jumps and home again on that.”',
        note:'The thieves fill small tanks at Tau Ceti and are back in two days, empty. That is three jumps at most.',about:'who buys fuel in small tanks',
        rethink:'“I said two days. I never said they came straight back. Count the jumps again.”'},
      {id:'yard-heading',from:'Sera Imani',title:'The way they leave',ask:'Which way did those haulers go?',
        words:'“Not toward Earth, and not toward the Narn. The dock crews all say the same thing: they went where nobody files a flight plan.”',
        note:'The stolen haulers left Babylon 5 toward space where nobody files flight plans.',about:'which way the stolen haulers left',
        rethink:'“People hear ‘nobody files’ and think of the empty places. Plenty of ports don’t ask, too.”'},
      {id:'yard-signal',from:'Mikel Saint',title:'The signal that fades',ask:'What do you hear on the night watch?',
        words:'“A carrier wave. It drops out for nine minutes, every hour. Something big goes round between them and us. I timed it.”',
        note:'Their radio signal is cut off for nine minutes of every hour, as if by a planet or a moon.',about:'a signal that keeps cutting out',
        rethink:'“Nine minutes is a small world. I’d leave out the big ones.”'},
    ],
    needs:2,
    answer:{where:'journal',warning:'You will wait there for a day. If nobody comes, they will hear that somebody asked, and hide better.',
      picks:[{ask:'Where is the yard?',from:'systems'}],right:['zagros']},
    outcomes:{
      right:{text:'You cut the engines and wait. After four hours a hauler with no name slides past, and another one behind it. The yard is here.',note:'You found the yard before anybody knew you were looking.',
        credits:400,standing:{faction:'civilian',amount:2},prize:['escortScreen','coilgun','courierDrive'].map(outfit=>({outfit,grade:'Unique',story}))},
      late:{text:'It is the right place this time. They have guards out, and half the haulers are gone.',note:'You found the yard, but they were ready for you.',credits:150},
      wrong:{text:'You wait a day in the dark. Nobody comes.',note:'You waited in the wrong system, and they heard that somebody asked.',standing:{faction:'civilian',amount:-1}},
      near:[{picks:['markab'],text:'You wait a day. There is a cutting torch adrift, still warm. They were here last week.',note:'They had been here, and had moved on.'}],
    }},
  {id:'fixture-word',chapter:1,years:[2258,2260],
    title:'The dockers’ word',question:'The dockers let some people through a locked gate. What do those people say, and who has to hear it?',
    clues:[
      {id:'word-first',from:'Nessa Boyd',title:'What the first one said',ask:'How did he get through that gate?',
        words:'“He talked about rain. On a station! I was sweeping, so I only heard the start.”',note:'One of them began by talking about rain.',about:'a man who talked about rain',
        rethink:'“It was the start of my shift. Was it the start of what he said?”'},
      {id:'word-second',from:'Oren Pell',title:'What came after',ask:'Did you hear the rest of it?',
        words:'“Bread, he said. And then the gate was open. I was hungry, or I’d never have noticed.”',note:'The last thing said before the gate opened was about bread.',about:'the last thing said at the gate',
        rethink:'“The gate was open when he said it. Or did it open because he said it?”'},
      {id:'word-third',from:'Oren Pike',title:'Who was at the gate',ask:'Who keeps that gate?',
        words:'“A Narn had the late watch, and a woman from the bar had the early one. I have both names in the book.”',note:'Two people had the watch at the gate that night: a Narn, late, and a woman from the bar, early.',about:'who had the watch at the gate',
        rethink:'“You asked who keeps the gate. You did not ask me at what hour.”'},
    ],
    needs:2,
    answer:{where:'person',to:'Daro Sek',listeners:['Sera Imani'],warning:'They will laugh, and change the words.',
      picks:[{ask:'You say first:',from:[{id:'rain',label:'It rained at home.'},{id:'bread',label:'My mother baked bread.'},{id:'boots',label:'These boots are too small.'}]},
        {ask:'And then:',from:[{id:'rain',label:'It rained at home.'},{id:'bread',label:'My mother baked bread.'},{id:'boots',label:'These boots are too small.'}]}],
      right:['rain','bread']},
    outcomes:{
      right:{text:'“Then you’re late for supper. Second door. Mind your head.”',note:'Daro Sek let you through the locked gate.',access:{stationId:'epsilon',zone:'downBelow'},remember:{contactId:'harbor_broker',mark:'+'}},
      late:{text:'“You again. All right. Second door, and don’t touch anything.”',note:'Daro Sek let you through in the end.',credits:60},
      wrong:{text:'“Is that a riddle? Go and drink something.”',note:'The words were wrong.'},
      near:[{picks:[null,null],to:'Sera Imani',text:'“That’s lovely, but why are you telling me?”',note:'Sera Imani did not know what you were talking about.'}],
    }},
  // A phrase in two parts, each a clue of this case; the man to tell says one of the clues when he greets you.
  {id:'fixture-order',chapter:1,years:[2258,2258],
    title:'What came first',question:'Two things went missing at the pier. Which came first, and which came after?',
    clues:[
      {id:'order-crate',from:'Nessa Boyd',title:'A crate',ask:'What went missing first?',words:'“A crate. I’d just finished the floor.”',note:'A crate went missing.',about:'a missing crate',rethink:'“The floor takes me an hour.”'},
      {id:'order-lamp',from:'Oren Pell',title:'A lamp',ask:'What about the lamp?',words:'“It was dark when I ate. It’s never dark when I eat.”',note:'A lamp went missing before supper.',about:'a missing lamp',rethink:'“I eat early.”'},
      {id:'order-rope',from:'Oren Pike',title:'A rope',ask:'Is that all that’s gone?',words:'“A rope too, but that was last week.”',note:'A rope went missing a week before.',about:'a missing rope',rethink:'“Last week isn’t this week.”'},
    ],
    needs:2,
    answer:{where:'person',to:'Daro Sek',listeners:['Sera Imani'],greeting:['Daro Sek'],warning:'They will move the rest.',
      picks:[{ask:'First:',from:'clues'},{ask:'Then:',from:'clues'}],right:['order-lamp','order-crate']},
    outcomes:{right:{text:'“That’s it.”',note:'Daro Sek agreed.',credits:50},late:{text:'“At last.”',note:'Daro Sek agreed in the end.'},wrong:{text:'“No.”',note:'That was not the order.'}}},
];
/** The real news and reactions, without those that read a real case, and with the made-up cases instead of the real ones. */
export const fixtureCatalogue=()=>({...Object.fromEntries(Object.entries(defaultWordCatalogue).map(([key,value])=>[key,Array.isArray(value)?value.filter(row=>!caseUses(row).length):value])),cases:structuredClone(fixtureCases)});
/** Everything real with the made-up cases in front: what the content rules are run on, because real missions and reactions read real cases. */
export const checkedCatalogue=()=>({...defaultWordCatalogue,cases:[...structuredClone(fixtureCases),...defaultWordCatalogue.cases]});
