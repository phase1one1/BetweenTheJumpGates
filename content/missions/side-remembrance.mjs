// Side story: a place at the remembrance.
import {landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {smallFavour,wronged} from './standing.mjs';
import {cargo,flag,remember,credits,at,continueTo,is} from './ch5-shared.mjs';

export const remembrance={
  id:'side-remembrance',version:11,kind:'arc',chapter:5,
  canon:{event:'The Brakiri Day of the Dead on Babylon 5',episode:'Day of the Dead',year:2262},
  title:'A place at the remembrance',
  contact:{name:'Leth Oran',role:'Brakiri mourner',systemId:'epsilon',portId:'station'},
  offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Leth Oran',approach:'person'},
  premise:'The Brakiri have bought a piece of the station for one night, and on that night the dead come back to visit. Leth Oran wants her father’s tool case on the table when he does.',
  brief:{job:'Bring Leth Oran’s late father’s tool case from Mokafa for the remembrance.',
    success:'The case arrives before the night begins.',failure:'The case is lost.',risks:['armed-opposition','lasting-choices']},
  stakes:'One jump to Mokafa and back. 260 cr on success, a Drazi hull licence, and one part from Leth Oran.',
  requirements:{minYear:2262,maxYear:2262},
  start:'case',
  rewards:{credits:260,failureCredits:0,poolFrom:'Leth Oran',
    pool:[{outfit:'gimbalJets',grade:'Unique',odds:40},{outfit:'listeningArray',grade:'Unique',odds:30},{outfit:'missileRack',grade:'Unique',odds:30}],
    licenses:[{vendor:'zhabar',level:2}]},
  nodes:{
    case:{
      title:'One night',at:at('epsilon','station'),
      departLine:'Leth Oran folds the list back into her lap. “The night doesn’t wait, Captain. Neither did he.”',
      text:'Leth Oran is sitting on an upturned crate at the edge of the Zócalo with a list in her lap.\n\nLeth Oran: “The Brakiri have bought a piece of your station for one night. On that night, the dead come back to visit. My father’s case is at Mokafa. I want it on the table when he comes.”',
      objective:{type:'choice'},
      choices:[continueTo('fetch','fetch','Fetch the case','Fly to Mokafa for the tool case.')]
    },
    fetch:{
      title:'The tool case',
      instruction:'Fly to Mokafa, one jump away, and dock at Mokafa Station to pick up the tool case.',
      text:'Fly to Mokafa, one jump, and dock. The workshop is holding the case at the receiving berth.',
      objective:{type:'dock',systemId:'copper_exchange',portId:'copper_exchange-port'},
      onSuccess:'thieves'
    },
    thieves:{
      title:'Grave-goods thieves',
      instruction:'Destroy the two thieves waiting outside the berth.',
      text:'The case is aboard. It is heavier than it looks. Two thieves were waiting outside the berth for it. Drive them off.',
      alert:'If the case is lost, the remembrance goes ahead without it.',
      enter:[cargo('tool-case','Old Oran’s tool case'),
        {type:'spawn',group:'thieves',systemId:'copper_exchange',position:landmarkPoint('copper_exchange','gate',{across:1650,up:28,along:-1107.6}),ships:[{hullId:'salt-jackal',name:'Grave-goods thief',role:'attacker',count:2,tier:'green'}],hostile:true,formation:'loose'}],
      hails:[{id:'thieves',speaker:'Grave-goods thief',text:'Nice case. Old Brakiri tools fetch good money this week. Drop it and go.',systemId:'copper_exchange',trigger:{kind:'proximity',group:'thieves',distance:3000}}],
      objective:{type:'destroy',group:'thieves'},
      timeout:240,onSuccess:'return',onFailure:'lost'
    },
    return:{
      title:'Bring it home',
      instruction:'Fly the tool case back to Babylon 5 and dock.',
      text:'Fly the case back to Babylon 5 and dock.',
      alert:'If the case is lost, the remembrance goes ahead without it.',
      objective:{type:'deliver',cargo:'tool-case',systemId:'epsilon',portId:'station'},
      onSuccess:'list',onFailure:'lost'
    },
    list:{
      title:'The list',at:at('epsilon','station'),
      departLine:'Leth Oran keeps the pen held out. “Before the lights go down, Captain. That’s the rite.”',
      text:'The case is on the table. The remembrance list is short and full. A mourner in a good coat offers money for a place on it, for someone who isn’t dead yet and wants to be remembered early.\n\nLeth Oran: “The rite says the list is for the dead you knew. Your dead too, if you want.”',
      voices:[{speaker:'Your names',text:'Last Light, and everyone aboard.',when:is('ch3.lastLightLost',true)},
        {speaker:'Your names',text:'Third Mercy’s crew, the ones who didn’t get off.',when:is('ch3.patronRoute','formation')},
        {speaker:'Your names',text:'Ventari. All of it.',when:is('canon.karDeshDestroyed',true)}],
      objective:{type:'choice'},
      choices:[
        {id:'rite',label:'Keep the list as the rite asks',pull:'order',consequence:'Your dead go on the list, by name.',
          next:'night',effects:[flag('side.remembrance','rite'),remember('leth_oran'),...smallFavour('civilian')]},
        {id:'sold',label:'Sell a name’s place to the mourner',pull:'ambition',consequence:'+180 cr. One of your names comes off. The mourner’s goes on. Leth Oran will see which name is missing.',
          next:'night',effects:[flag('side.remembrance','sold'),credits(180),remember('leth_oran','-'),...wronged('civilian','Leth Oran saw a name missing from the list.')]}
      ]
    },
    // The night itself. What Leth says of it afterwards in the bar (word/ch5.mjs) follows this scene.
    night:{
      title:'He opens the case',at:at('epsilon','station'),
      departLine:'Neither of them looks up. The old man is asking for a cloth.',
      text:'The lights go down in the part of the station that the Brakiri have bought. Leth Oran sits at her table with the case in front of her and an empty chair on the other side.\n\nSome time after midnight there is an old man in the chair. Nobody saw him come in. He doesn’t say anything. He pulls the case towards him, undoes both catches and lays the tools out on the table, one at a time, in the order he wants them.\n\nOld Oran: “This one’s rusty, Leth?”\n\nLeth Oran: “I didn’t know you were meant to oil them.”\n\nOld Oran: “And this one? This is for clocks. Did I never show you?”\n\nLeth Oran: “You were always working.”\n\nHe looks at her for a while. Then he moves his chair round to her side of the table and puts the small one in her hand. “Hold it like that,” he says. “No. Looser. We’ve got until it gets light.”',
      voices:[{speaker:'The list',text:'Leth has read it aloud, your dead with hers. There are more chairs in the room than there were, and not all of them are empty.',when:is('side.remembrance','rite')},
        {speaker:'The list',text:'Leth has read it aloud, and she stopped where one of your dead should have been. The mourner in the good coat has a chair in front of him. Nobody comes to sit in it.',when:is('side.remembrance','sold')}],
      objective:{type:'choice'},
      choices:[continueTo('leave','success','Leave them to it','He is showing her the next one.',{
        epilogue:'The case is on the table. The night is long, and some of it is kind.',
        epilogues:[{when:is('side.remembrance','sold'),text:'The case is on the table. The night is long, and some of it is kind. One name on the list is a stranger’s.'}]})]
    },
    lost:{
      title:'The case was taken',
      text:'The tool case never reached the station.',
      objective:{type:'choice'},
      choices:[continueTo('tell','failure','Tell Leth Oran','No fee.',{epilogue:'The case was taken. Leth set an empty space on the table where it should have been.'})]
    }
  }
};
