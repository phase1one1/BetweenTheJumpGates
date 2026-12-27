// Nineteen Empty Cradles (chapter 5, 2262): the side mission of the case `it-isnt-them`
// (design card docs/missions/ch5/side-cradles.md; script docs/plans/scripts/case-5.md section 8).
//
// Canon (Movements of Fire and Shadow): Centauri warships with nobody aboard raid the Alliance, and what steers them was made by the Shadows.
// Where they were fitted out, the riveters and the yard's nineteen cradles are original. The thing in the wall stays behind its sheet: 5.3 finds it.
// Nobody here knows who gives the orders, and nobody names anyone.
//
// One job, no fork: read the yard-marks on the moored ships, then bring the riveters' boat home. The fighters go for the boat, so a pilot who
// never fires loses it. A pilot whose wrong answer in the case got about meets two Drazi hunters as well.
import {landmarkPoint,nightSidePoint} from '../../packages/sim/mission-routes.mjs';
import {primaryBody} from '../../packages/sim/system-bodies.mjs';
import {favour} from './standing.mjs';

const systemId='crestfall_estate',CASE='it-isnt-them';
const capella={systemId:'silaris_foundry',portId:'silaris_foundry-port'},crestfall={systemId,portId:'crestfall_estate-port'};
// Delenn and Lochley keep a wrong answer to themselves. The other three don't, or are overheard.
const rumour={any:['Gresh Takk','Keth’Var','Jora Bellan'].map(to=>({case:{id:CASE,is:'missed',to}}))};
const flag=(key,value)=>({type:'flag',key,value});
const continueTo=(id,next,label,consequence,extra={})=>({id,label,consequence,next,...extra});
const hail=(speaker,text)=>({speaker,text,systemId});
const event=(id,trigger,speaker,text,effects=[],extra={})=>({id,after:0,trigger,effects,hail:hail(speaker,text),...extra});
const timed=(id,after,speaker,text,effects,extra)=>({...event(id,{kind:'elapsed'},speaker,text,effects,extra),after});
const tavo='Tavo, on the lighter',sella='Sella Varn, Crestfall pier',scanner='Your scanner';

// The moorings lie 1,000 m above the night side of Gamma Pavonis II, 7.8 km in a straight line from the pier and clear of the planet both ways.
// `row` runs along the two rows of ships, away from the pier, `side` across them and `up` away from the ground.
const berthAt=landmarkPoint(systemId,crestfall.portId),middle=nightSidePoint(systemId,'crestfall_estate-primary',{from:berthAt,altitude:1000,angle:110});
const unit=v=>v.map(x=>x/Math.hypot(...v)),{x,y,z}=primaryBody(systemId),away=unit(middle.map((v,i)=>v-berthAt[i]));
const upward=unit(middle.map((v,i)=>v-[x,y,z][i])),level=away.reduce((sum,v,i)=>sum+v*upward[i],0),along=unit(away.map((v,i)=>v-level*upward[i]));
const across=[0,1,2].map(i=>upward[(i+1)%3]*along[(i+2)%3]-upward[(i+2)%3]*along[(i+1)%3]);
const place=(row,side,up=0)=>middle.map((v,i)=>Math.round(v+along[i]*row+across[i]*side+upward[i]*up));
const pier=berthAt.map((v,i)=>Math.round(v+away[i]*450));// 450 m short of Crestfall Tenant Pier, on the straight way in
export const moorings={systemId,points:{middle,pier,lighter:place(430,-60,-40),leaver:place(430,190),wing:place(-100,0,900),wingTwo:place(-700,300,2800),hunters:place(-1400,-2050,600),cutter:[-620,-60,760]}};
const {points}=moorings;
const warship=hullId=>({hullId,name:'Moored Centauri warship',role:'set-piece',faction:'centauri',invulnerable:true,unlit:true});
const moored=[['vorchan',-430,-190],['octurion',0,-190],['vorchan',430,-190],['octurion',-430,190],['vorchan',0,190]].map(([hullId,row,side],index)=>
  ({type:'spawn',group:'moored',systemId,position:place(row,side),hostile:false,hold:true,ships:[warship(hullId)],...(index&&{join:true})}));
const fighters=(group,position)=>({type:'spawn',group,systemId,position,hostile:true,hold:true,hostileOnRelease:'protected',attackGroup:'lighter',formation:'loose',
  ships:[{hullId:'sentri',name:'Centauri fighter',role:'attacker',faction:'centauri',tier:'green',unlit:true,noBoarding:true,count:2}]});

export const emptyCradlesMission={
  id:'side-cradles',version:7,kind:'arc',chapter:5,
  canon:{event:'Centauri warships with nobody aboard raid the Alliance’s trade, steered by something the Shadows made',episode:'Movements of Fire and Shadow',year:2262},
  title:'Nineteen Empty Cradles',
  contact:{name:'Jora Bellan',role:'Casting rigger, House Bellan',...capella},
  offer:{...capella,by:'Jora Bellan',approach:'bar'},
  premise:'Nineteen Centauri warships are missing from the yard that built them. Somebody has been paying farm workers at Gamma Pavonis to work on ships at night, and Jora Bellan thinks they are his.',
  brief:{job:'Fly to Gamma Pavonis, read the yard-marks on the ships moored there, and bring the riveters’ boat home.',
    success:'The boat reaches Crestfall Tenant Pier.',failure:'The boat is stopped.',risks:['armed-opposition','escort-at-risk'],recommend:'Combat-capable ship recommended'},
  stakes:'One jump and about four minutes. 500 cr for each eligible pilot, one part from the tenants of Crestfall, and standing with the Centauri.',
  requirements:{resolved:['ch5-ragged-edge'],when:{all:[{case:{id:CASE,is:'solved'}},{not:{resolved:'ch5-movements'}}]},minYear:2262,maxYear:2262},
  start:'lamp',
  rewards:{credits:500,failureCredits:0,poolFrom:'the tenants of Crestfall',
    pool:[{outfit:'precisionEmitter',grade:'Unique',odds:30},{outfit:'gimbalJets',grade:'Unique',odds:35},{outfit:'escortScreen',grade:'Unique',odds:35}]},
  nodes:{
    lamp:{
      title:'With a lamp',at:capella,
      departLine:'“The third rib leans,” says Jora Bellan. “That’s how you’ll know them.”',
      text:'Jora Bellan has his coat on. There is a miner’s lamp on the bench beside him, still warm.\n\nJora: “I have been down to the docks. Nineteen cradles, Captain, with a cloth over each, and under the cloth there is no ship. My seal is on the book for every one of them.” He folds his hands. “If I tell the palace, they will ask why I was counting. If I tell your Alliance, they will hear two words, ‘Centauri hands’, and stop listening. And they would be right. They were Centauri hands. That is what I can’t get past.\n\n“They’ll be tenants from Crestfall. Twelve or so. They mend the bins. Somebody has paid them to line a ship, and I don’t believe they know what with. I want them away from there before anybody else finds them. And read me the marks on the ribs, if you can get close. I should like to know which of mine they are.”',
      voices:[{speaker:'Jora Bellan',text:'Nobody came for me, after the last time I counted. I sat up in this coat until it was light. My wife has asked me not to do it again.',when:{wordTold:{id:'no-answer',to:'Jora Bellan'}}},
        {speaker:'Jora Bellan',text:'There are Drazi in Gamma Pavonis since that story went round. They are looking for a Centauri ship with something black in it. They will settle for a Centauri ship.',when:rumour}],
      objective:{type:'choice'},
      choices:[continueTo('go','marks','Launch for Gamma Pavonis','It’s one jump, and the ships are over the dark side of the planet.')]
    },
    marks:{
      title:'The dark side',instruction:'Find the warships moored over the planet’s dark side. Hold still within 320 m to scan.',music:'tension',
      enterOnArrival:systemId,
      text:'Find the moored warships over the dark side of Gamma Pavonis II, and hold still beside them until your scanner has read the marks.',
      alert:'The ships show no lights.',
      enter:[...moored,
        {type:'spawn',group:'leaver',systemId,position:points.leaver,hostile:false,hold:true,ships:[warship('vorchan')]},
        {type:'spawn',group:'lighter',systemId,position:points.lighter,hostile:false,hold:true,formation:'loose',route:{destination:pier,speed:53},
          ships:[{hullId:'cargo',name:'Crestfall lighter Evening Count',role:'freighter',faction:'civilian',toughness:2}]},
        fighters('wing',points.wing),fighters('wing-two',points.wingTwo),
        {type:'spawn',group:'pier-cutter',systemId,position:points.cutter,hostile:false,hold:true,ships:[{hullId:'salt-jackal',name:'Crestfall pier cutter',role:'set-piece',faction:'civilian',invulnerable:true}]}],
      hails:[{id:'plates-back',...hail(sella,'Is that Jora Bellan’s friend? Twelve plates came back from supper, and no men with them. They’re out over the dark side again. I count them out and I count them in.'),trigger:{kind:'presence'}},
        {id:'ladder',...hail(tavo,'Good evening. Are you the crates? Only, we were told no more crates, and we’ve put the ladder away.'),trigger:{kind:'proximity',group:'lighter',distance:1500}}],
      events:[event('rib',{kind:'scanHeld',group:'moored',seconds:2},scanner,'Builder’s marks on the hulls: the Bellan yard, at Capella. The yard’s dock book says that these warships are still being built, in cradles four, seven, eight, eleven and sixteen.'),
        event('lining',{kind:'scanHeld',group:'moored',seconds:7},tavo,'We only do the lining. It’s warm, you get used to it. We’re not to go up the front. There’s a sheet hung over the wall there, and we’re not to lift it.')],
      objective:{type:'scan',systemId,group:'moored',radius:320,duration:12,maxSpeed:25},
      timeout:300,timeoutImpact:'The boat leaves without the marks.',
      branches:[{when:{eventFired:'lining'},next:'home',effects:[flag('side.cradles','read')]}],
      onSuccess:'home',onFailure:'home'
    },
    home:{
      title:'Twelve out, twelve in',instruction:'Protect the lighter Evening Count until it reaches Crestfall Tenant Pier.',music:'battle',noRetry:true,
      text:'Stay with the lighter until it reaches Crestfall Tenant Pier.',
      alert:'The fighters want the boat, and they don’t answer.',alertWhen:{eventFired:'engines'},
      stays:['moored','pier-cutter'],
      enter:[{type:'release',groups:['lighter']}],
      events:[timed('hammers',3,tavo,'Mr. Bellan sent you? To fetch us home? … Into the boat, all of you. Now, the captain says. Leave the hammers.'),
        // She goes before the fighters wake, so the pilot can watch her: dark first, then her lights, then her engines.
        timed('lights',12,tavo,'She’s going. The end one, look, she’s put her lights on. We finished her on Tuesday. There’s no one on her! I was the last one down the ladder!',[],{beat:{camera:'frame',focus:'leaver',from:'front',seconds:4,line:null}}),
        {id:'leaves',after:13,trigger:{kind:'elapsed'},effects:[{type:'release',groups:['leaver'],depart:true}]},
        timed('engines',17,scanner,'Two of the fighters have started their engines. No voice traffic.',[{type:'release',groups:['wing']}]),
        timed('walls',29,tavo,'I did tell them who we were! I said, we’re from Crestfall, we did your walls. They won’t say anything!'),
        timed('black-ships',48,'Drazi hunter','Centauri boat, coming out from black ships! It is true, what they say at Fendamir! Shoot the boat!',
          [{type:'spawn',group:'hunters',systemId,position:points.hunters,hostile:true,awake:true,attackGroup:'lighter',formation:'loose',ships:[{hullId:'frazi',name:'Drazi hunter',role:'attacker',faction:'drazi',tier:'green',count:2}]}],{when:rumour}),
        timed('two-more',73,scanner,'Two more fighters are under way. Still no voice traffic.',[{type:'release',groups:['wing-two']}]),
        event('say-twelve',{kind:'range',group:'lighter',of:'pier-cutter',distance:2500},sella,'I can see your lamp, Tavo. Twelve of you? Say it to me. Say twelve.'),
        timed('twelve',4,tavo,'Twelve, Sella.',[],{following:'say-twelve'})],
      objective:{type:'escort',group:'lighter',systemId,destination:pier,radius:700,minSurvivors:1},
      timeout:240,onSuccess:'berth',onFailure:'taken'
    },
    berth:{
      title:'Crestfall Tenant Pier',
      instruction:'Dock at Crestfall Tenant Pier.',
      text:'The lighter is in. Dock at Crestfall Tenant Pier.',
      stays:['moored','pier-cutter','leaver','lighter'],
      objective:{type:'dock',...crestfall},
      onSuccess:'plates'
    },
    plates:{
      title:'Twelve plates',at:crestfall,
      text:'Twelve men are eating as if somebody might stop them. Most of them have burns on their fingers, small round ones, all the same size. Sella Varn walks round behind the chairs and touches each one on the shoulder. When she gets to the end she goes round again.\n\nTavo: “It came with the estate’s stamp on it, and no name. It’s always the stamp. They paid us before we’d started, in ship’s parts, the good sort. Nobody pays a tenant first. We should have thought about that.” He looks at his hands. “We hung it like you’d line a bin. It kept moving. So we put more rivets in.”\n\nSella: “In thirty years I have not written down a wrong number.” She opens the tally book and shows you today’s page. Beside each of twelve names she has put “sick”. “They will be sick until I say so. Take something from that crate, Captain. I don’t want it in the house.”',
      voices:[{speaker:'Jora Bellan, by message',text:'Cradles four, seven, eight, eleven and sixteen. Thank you. I launched eleven myself. My daughter broke the bottle.',when:{flag:'side.cradles',equals:'read'}},
        {speaker:'Tavo',text:'The Drazi had a picture of us. Of a boat, I mean. Any boat. They’d drawn a black thing in it.',when:rumour}],
      objective:{type:'choice'},
      choices:[continueTo('done','success','Leave them to their supper','Jora Bellan will hear that they’re home.',{effects:favour('centauri'),
        epilogue:'The twelve riveters of Crestfall were sick until the end of the war. The ships went on flying, and somebody else lined them. In the book at Capella, nineteen cradles are still signed for.'})]
    },
    taken:{
      title:'No such men',
      text:'Sella, by radio: “They got into their suits. The estate’s cutter picked them up before mine could, and it didn’t bring them here.” You can hear her turning pages. “I asked where to send their supper. The office told me there were no such men.”',
      stays:['moored','pier-cutter'],
      objective:{type:'choice'},
      choices:[continueTo('back','failure','Head back','No fee.',{epilogue:'Twelve men from Crestfall are lining ships somewhere else now. Sella Varn still sets out their plates, so that the count is right.'})]
    }
  }
};
