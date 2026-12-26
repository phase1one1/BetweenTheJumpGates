// Case 5, 2262 (script docs/plans/scripts/case-5.md): which of the reasons people give shows that it can't be the Shadows, and who can read it.
//
// Canon: Centauri warships with nobody aboard raid the Alliance's trade, and a Shadow-made thing steers them (Movements of Fire and Shadow);
// Clark's destroyers carried a skin made with the Shadows' help (Between the Darkness and the Light). The needle, the tape and the rivets are
// ours, from the missing-ships thread in ../ch5.mjs, and so is a piece of that skin on a breaker's bench. Nobody here knows or names who does it.
//
// The proof is a thread piece, `crooked-rivets`. The clues are the objections people make to each reason, and the answers to them:
//   a needle that slept, or an old voice, proves nothing: both happened while the Shadows were certainly about (`isnt-needle`, `isnt-voice`);
//   a rivet could be a beaten army's repair (`isnt-wire`), but the skin takes hold of steel by itself (`isnt-clamp`), so whoever used one
//   had never been told; and every Centauri frame comes from one house (`isnt-papers`).
const cost=2;
const quiet=(to,text,note,picks)=>({...(picks&&{picks}),to,text,note});
const loud=(to,text,note,picks)=>({...quiet(to,text,note,picks),standing:{faction:'centauri',amount:-cost}});

export default {
  id:'it-isnt-them',chapter:5,years:[2262,2262],
  opens:{all:[{resolved:'ch5-ragged-edge'},{not:{resolved:'ch5-movements'}}]},
  title:'It isn’t them',
  question:'Ships are vanishing, and people say the Shadows are back. You have heard reasons why it can’t be them. Which one shows something the Shadows would never have had to do, even if they were back? And who could tell you where it was done?',
  clues:[
    {id:'isnt-needle',from:'Irell',title:'The night the needle slept',
      ask:'Did you ever ask anyone else about that dark ship?',
      words:'“I asked the man at Sigma 957. He has a needle that leans when one of the old powers goes by. In 2260 a dark ship passed this vane, and I heard it for four minutes. I sent him the date and the hour. He was kind, and he looked it up. His needle had not moved. It was not broken. The ship was here, and his needle is there. It can feel only what passes close to it.”',
      note:'In 2260 a dark ship passed Sector 83, and the needle at Sigma 957 didn’t move. Irell says that it feels only what passes close by.',
      about:'a night when a needle did nothing',
      rethink:'“You have told me what the needle did. It did nothing. I would ask what else does nothing, when something passes far away. I do, for one.”'},
    {id:'isnt-voice',from:'Colm Ridley',title:'Four minutes in the log',
      ask:'Do you still have the old logs, from the war?',
      words:'“All of them. I’m supposed to wipe them after a year. There’s one from 2260 I keep going back to. It’s a dark ship, and it’s sending a man’s voice, the same few words, over and over, for four minutes. He’d been missing since ’58. So when people tell me the Shadows wouldn’t play an old voice at you, I don’t know what to say. They did. I’ve got it here. I think his family should have it, and I don’t know who they are.”',
      note:'Colm Ridley’s relay logged a Shadow ship in 2260 that kept sending the voice of a man missing since 2258. The Shadows used old voices too.',
      about:'a man’s voice in an old log',
      rethink:'“I’d leave the sounds out of it, if I were you. I’ve listened to sounds for eleven years, and I couldn’t swear to one of them. Isn’t there anything you could put on a table?”'},
    {id:'isnt-wire',from:'Keth’Var',title:'Rifles tied with wire',
      ask:'You don’t think much of the rivets, then?',
      words:'“The Drazi at Fendamir have a piece of a raider under a sheet. It is held together with rivets, so they say it cannot be the Shadows. I was two years in the hills under the Centauri. We tied our rifles together with wire. Were we not Narns? An army that has lost mends what it has with what it can find. Let them show me why the Shadows would be any different, and I will listen.”',
      note:'Keth’Var of Narn doesn’t accept the rivets as proof. He says that a beaten army mends its weapons with whatever it can find.',
      about:'what a beaten army ties its rifles with',
      rethink:'“I asked a question, and you have brought me an opinion. Would the Shadows have needed a rivet? Somebody has had that stuff on a bench. Go and find out what it does there.”'},
    {id:'isnt-clamp',from:'Aya Shiro',title:'The clamp that was swallowed',
      ask:'Where’s your good clamp gone?',
      words:'“In there. See the bump? Earthforce says there weren’t any black destroyers, so this isn’t a piece of one. I cut a strip out of the skin, and I went for my dinner, and when I came back it had closed up. So I clamped a bit of plain steel against it, just to see. By the morning it had taken hold. No join, look, you can’t get a nail in. And it had my clamp as well. Clark’s people never welded this on. They held it there and waited.”',
      note:'Aya Shiro has a piece of one of Clark’s black destroyers, made with the Shadows’ help. The skin closes its own cuts and takes hold of steel by itself, overnight, without a join.',
      about:'a clamp she can’t get back',
      rethink:'“Take it apart. You’ve got the stuff in one hand and the steel in the other. What do you have to do, if somebody’s told you how? All right. Now what would you do if nobody had?”'},
    {id:'isnt-papers',from:'Pava Astini',title:'One name on every paper',
      ask:'Do you get warships through here?',
      words:'“I get their papers, Captain, and there’s a shuttle behind you, so if you wouldn’t mind. Every warship of the Republic carries a certificate for her frame. I have translated some two hundred. The ship’s name changes, and the captain’s. In the corner it’s always the same house. Bellan, of Capella. Bellan, Bellan, Bellan. I dream about it. If a frame has been so much as drilled since, they’re the people who could tell you.”',
      note:'Pava Astini has translated the papers of some two hundred Centauri warships. Every frame was cast and signed for by one house, Bellan of Capella.',
      about:'the name in the corner of two hundred certificates',
      rethink:'“You’re asking everyone what it means, Captain. In my work one asks who issued it. It saves such a lot of time.”'},
  ],
  needs:3,
  answer:{
    where:'person',to:'Jora Bellan',listeners:['Gresh Takk','Keth’Var','Delenn','Captain Elizabeth Lochley'],
    warning:'By tonight the story will be that the Shadows fly Centauri ships, and Centauri crews will be hurt for it. Centauri standing −2, and hunters out later. The same goes for the right thing, shown to somebody who can’t keep it quiet. You can try again after you next dock.',
    picks:[{ask:'What do you show them?',from:'clues',threads:true}],
    right:['crooked-rivets'],
  },
  outcomes:{
    right:{
      text:'Jora Bellan says nothing until you have finished. Then he fetches a tray from the stores, forty kinds of rivet in forty little boxes, and turns it to face you. “Show me.”\n\nYou find it in the third row. It is soft and grey, with a head as wide as your thumb.\n\n“That has never been near a ship,” he says. “One man can set it by himself, cold, with a hand hammer. We sell them for grain bins.” He looks at it for some time. “There isn’t a grain bin in Capella, Captain. At Gamma Pavonis there is very little else. And every hull we launch goes out that way, because there is no other way to go.”\n\nHe puts the rivet in your palm and closes your fingers over it. “Keep that. Somebody is going to tell you that he has seen nothing. Then come back to me, before you fly. I have something to ask you.”',
      note:'The black skin in the raiders was fixed with grain-bin rivets, by somebody who had never been told that it takes hold by itself. It isn’t the Shadows. The bins are at Gamma Pavonis, one jump from the yard. Jora Bellan has work for you.',
      standing:{faction:'centauri',amount:3},
      prize:[{outfit:'compactScreen',grade:'Unique',story:'A shield generator that Jora Bellan’s house fitted out for a ship that was never sent for.'},
        {outfit:'surveyLance',grade:'Unique',story:'A particle lance that Jora Bellan’s brother-in-law brought home from the fleet, and was told to get rid of.'}]},
    late:{
      text:'“I have heard three stories about you this week,” says Jora Bellan, “and my nephew has a broken tooth from one of them. What is the fourth?”\n\nYou tell him about the rivets. He fetches a tray, forty kinds in forty little boxes, and you find the one you saw. He sits down.\n\n“That is for grain bins. One man, one hammer. There are bins at Gamma Pavonis, and every hull we launch goes out that way.” He gives you the rivet. “Keep it. Somebody will tell you that he has seen nothing. And come and see me before you fly. There may be people hunting out there now who weren’t before.”',
      note:'The black skin in the raiders was fixed with grain-bin rivets, by somebody who had never been told that it takes hold by itself. It isn’t the Shadows. The bins are at Gamma Pavonis, one jump from the yard. Jora Bellan has work for you. There may be Drazi hunters out because of the talk.',
      standing:{faction:'centauri',amount:1}},
    wrong:{
      text:'You are heard out, and you are thanked. By the time you have paid for your drink, the next table has it, and there it is shorter: the Shadows are back, and they are flying Centauri ships.\n\nSomebody goes out to look at who is berthed on the Centauri side.',
      note:'That proved nothing, and it has got about. Centauri crews will pay for it.',
      standing:{faction:'centauri',amount:-cost}},
    near:[
      quiet('Delenn','“Then it is not they.” She closes her eyes for a moment. “I had not let myself hope for that. But you ask me whose hand it was, and I cannot read it. I have never made anything out of iron. Someone has. I will say nothing until you have found them.”',
        'Delenn believes it, and will keep it to herself. She can’t tell you whose work the rivets are.',['crooked-rivets']),
      quiet('Captain Elizabeth Lochley','“All right. That I believe. Now tell me who did it, and I’ll wake the President. You can’t? Neither can I. I know which end of a rivet goes in, Captain, and that’s all I know. Find somebody who knows that ship.”',
        'Captain Lochley believes it, and will keep it to herself. She wants somebody who knows that ship.',['crooked-rivets']),
      quiet('Delenn','“I have wished to believe that, too. But they did such things themselves. I was there for some of it.” She is gentle about it. “Bring me something they could not have done.”',
        'Delenn says that the Shadows did such things themselves.'),
      quiet('Captain Elizabeth Lochley','“And if I put that in front of the Alliance, the first question I get is, ‘Didn’t they use to do that?’ And I’d have to say yes. What else have you got?”',
        'Captain Lochley says that the Shadows used to do that too.'),
      loud('Gresh Takk','“My rivets! You bring me my own rivets!” He says it loudly enough for the whole shop. “Yes! Centauri ship, Shadow skin! I said so! Now two of us say so!” Nobody at the back has heard the part about the hammer.',
        'Gresh Takk’s whole shop has heard “Centauri ship, Shadow skin”, and nothing else. Centauri crews will pay for it.',['crooked-rivets']),
      loud('Keth’Var','“In a Centauri hull.” He writes that down, and he stops writing. “You say they are not the Shadows. Very well. My people will ask me only whose ship it was.”',
        'Keth’Var’s people will hear only that it was a Centauri hull. Centauri crews will pay for it.',['crooked-rivets']),
      loud('Jora Bellan','“This is what it does when it is done properly,” says Jora Bellan. “I follow you. And ours, was that done properly? You have seen one. I have not.” The foundry has gone quiet, and people are listening.',
        'Jora Bellan wants to know how it was done in his ships. The whole foundry heard you, and Centauri crews will pay for it.',['isnt-clamp']),
      loud('Jora Bellan','“I am a foundry man, Captain. I can’t weigh a noise, or a needle.” He is polite about it. The two benches behind him aren’t, and they have heard the word Shadows.',
        'Jora Bellan can’t tell anything from that. The benches behind him heard the word Shadows, and Centauri crews will pay for it.'),
    ],
  },
};
