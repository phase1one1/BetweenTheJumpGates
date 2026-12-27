// Side story: a place at the remembrance.
import {gateStop,landmarkPoint} from '../../packages/sim/mission-routes.mjs';
import {smallFavour,wronged} from './standing.mjs';
import {flag,remember,credits,at,continueTo,is} from './ch5-shared.mjs';

const mokafa='copper_exchange',mokafaDock='copper_exchange-port';

export const remembrance={
  id:'side-remembrance',version:14,kind:'arc',chapter:5,
  canon:{event:'The Brakiri Day of the Dead on Babylon 5',episode:'Day of the Dead',year:2262},
  title:'A place at the remembrance',
  contact:{name:'Leth Oran',role:'Brakiri mourner',systemId:'epsilon',portId:'station'},
  offer:{systemId:'epsilon',portId:'station',zone:'red',by:'Leth Oran',approach:'person'},
  premise:'The Brakiri, one of the Alliance’s peoples, believe that their dead come back for one night every two hundred years. They have bought a piece of the station to keep that night on. Leth Oran wants her late father’s tool case on the table when he comes.',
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
      text:'Leth Oran is sitting on an upturned crate at the edge of the Zócalo with a list in her lap.\n\nLeth Oran: “It’s the Day of the Dead, Captain. Ours, the Brakiri’s. One night in two hundred years, the people we’ve lost come back and sit with us until it gets light. It has to be on Brakiri ground, so we’ve bought a piece of your station for the night. My father’s tool case is still at Mokafa. I want it on the table when he comes.”',
      objective:{type:'choice'},
      choices:[continueTo('fetch','fetch','Fetch the case','Fly to Mokafa for the tool case.')]
    },
    fetch:{
      title:'The tool case',
      instruction:'Fly to Mokafa, one jump away, and dock at Mokafa Station to pick up the tool case.',
      text:'Fly to Mokafa, one jump, and dock. The workshop is holding the case at the receiving berth.',
      objective:{type:'dock',systemId:mokafa,portId:mokafaDock},
      onSuccess:'handover'
    },
    handover:{
      title:'The left catch',at:at(mokafa,mokafaDock),speaker:{name:'Shift engineer',role:'Mokafa Station',channel:'local'},
      departLine:'You sign. When you look up, the hand truck is gone, and the ship in the next berth is closing its lock.',
      text:'The tool case is on a hand truck at the foot of your ramp. The engineer on shift has a hand on it, and a form for you to sign.\n\nShift engineer: “That’s old Oran’s. He kept every clock on this station running. Mind the left catch, it sticks.”',
      objective:{type:'choice'},
      choices:[continueTo('sign','thieves','Sign for the case','Then home, to Babylon 5.')]
    },
    thieves:{
      title:'Grave-goods thieves',
      instruction:'Stop the thief who has the case before his ship reaches the jumpgate.',
      text:'Two thieves took the case off the dock while you signed for it. One has it aboard and is running for the jumpgate. The other will try to keep you off him. Stop the one with the case.',
      alert:'If the case goes through the gate, the remembrance goes ahead without it.',
      // The one with the case waits for lift-off, then needs over a minute to the gate. Only pilots can hurt him, and the hit that stops him never destroys his ship.
      enter:[{type:'spawn',group:'runner',systemId:mokafa,position:landmarkPoint(mokafa,mokafaDock,{across:250,up:230,along:-580}),ships:[{hullId:'salt-jackal',name:'Thief with the tool case',role:'attacker',tier:'green',sectorGuard:true,takeAlive:true}],
          route:{destination:gateStop(mokafa),speed:30,independent:true,gateDeparture:true,pace:true},hostile:true,hold:true,formation:'loose'},
        {type:'spawn',group:'thieves',systemId:mokafa,position:landmarkPoint(mokafa,'gate',{across:1650,up:28,along:-1107.6}),ships:[{hullId:'salt-jackal',name:'Grave-goods thief',role:'attacker',tier:'green'}],hostile:true,formation:'loose'}],
      hails:[{id:'thieves',speaker:'Grave-goods thief',text:'It’s a nice old case, and it’s ours now. Brakiri tools fetch good money this week. Turn round and go home.',systemId:mokafa,trigger:{kind:'proximity',group:'thieves',distance:3000}}],
      events:[{id:'runs',after:4,trigger:{kind:'elapsed',since:'flight'},effects:[{type:'release',groups:['runner']}]},
        {id:'away',after:0,trigger:{kind:'range',group:'runner',of:'gate',distance:300},effects:[]}],
      objective:{type:'down',group:'runner'},
      failWhen:{eventFired:'away'},onSuccess:'return',onFailure:'lost'
    },
    return:{
      title:'Bring it home',
      instruction:'Fly the tool case back to Babylon 5 and dock.',
      text:'The case is aboard. It is heavier than it looks. Fly it back to Babylon 5 and dock.',
      hails:[{id:'given-back',speaker:'Grave-goods thief',text:'All right, all right! It’s in your hold. Keep it. That left catch is broken anyway.',systemId:mokafa,when:{not:{groupDestroyed:'runner'}},trigger:{kind:'presence'}}],
      objective:{type:'dock',systemId:'epsilon',portId:'station'},// not `deliver`: the engine hands out mission cargo only at a berth
      onSuccess:'list'
    },
    list:{
      title:'The list',at:at('epsilon','station'),
      departLine:'Leth Oran keeps the pen held out. “Before the lights go down, Captain. That’s the rite.”',
      text:'The case is on the table. The remembrance list is short and full. A mourner in a good coat offers money for a place on it, for someone who isn’t dead yet and wants to be remembered early.\n\nLeth Oran: “The rite says the list is for the dead you knew. Your dead too, if you want.”',
      voices:[{speaker:'Your names',text:'The families on the ferry Last Light, who never got out of Gorash.',when:is('ch3.lastLightLost',true)},
        {speaker:'Your names',text:'The crew of the hospital ship Third Mercy, the ones who didn’t get off before she burned.',when:is('ch3.patronRoute','formation')},
        {speaker:'Your names',text:'Veshal, of the Neshara, who sent the boats away first.',when:is('ch3.patronRoute','rescue')},
        {speaker:'Your names',text:'The people who were still on Ventari when the Vorlons destroyed it.',when:{all:[is('canon.karDeshDestroyed',true),{not:is('ch4.coopSurvivors','full')}]}}],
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
