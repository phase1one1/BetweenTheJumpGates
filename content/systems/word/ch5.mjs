// Word of mouth, chapter 5 (2262). Rules, data shape and writing standard: content/systems/venue-word.mjs, docs/plans/word-of-mouth.md and
// docs/plans/word-of-mouth-seasons.md.
// Someone is using Centauri warships, with nobody aboard, to set the Alliance on Centauri Prime. No regular ever learns or names who it is.
// Ordinary Centauri know only that their Regent has shut himself away and that their ships are being blamed.
import {flag,told,won,lost,recentUntil} from './when.mjs';

const tragedyOver={resolved:'ch5-tragedy'},warOver={resolved:'ch5-fall'},raidsKnown={resolved:'ch5-ragged-edge'};
// A wrong answer to the case It isn’t them that was said to somebody who can’t keep it quiet.
const rumour={any:['Gresh Takk','Keth’Var','Jora Bellan'].map(to=>({case:{id:'it-isnt-them',is:'missed',to}}))};
// The last choice of 5.6: by then Delenn, Sheridan and Franklin have left the station.
const farewells={any:[flag('ch5.forward','who'),flag('ch5.forward','want')]};

const passRecord='D’Grn pass beacon. Drazi freighter, hailing: “Centauri ship, state your business.” Sent nine times. Attacking vessel: Centauri-built warship, running lights on. No answer on any band. No voice traffic of any kind. Weapons fire.';

export const venueWord=[
  {
    // Strange Relations (S5): Earth's own regulation says telepaths who have travelled in alien space must wait out sixty days' quarantine before
    // they go back to Earth. Captain Lochley used it to send Bester away without Byron's people. That some joined later, unsigned, is ours.
    id:'sixty-days',title:'The sixty-day rule',from:'Bridie Cobb',years:[2262,2262],until:tragedyOver,
    ask:'You pack the food for Brown Sector. How are they holding up?',
    text:'“Thin, my grandson says, he carries the boxes as far as the seal. Did you hear how they got to stay at all? The Psi Corps sent that man Bester to fetch them, and Captain Lochley found a rule, and it’s Earth’s own rule, that a telepath who’s been living among aliens has to sit sixty days in quarantine before Earth can have them back. So she signed the lot of them in, and he had to go home without them. I was so glad I told everyone who came in.”',
    why:'“Well, the sixty days start when she signs you in, and that was weeks back, so Byron’s people have had most of theirs. But there’s a few came to him after that, my grandson says, and nobody’s ever put them on a list. And if she signed one of those in today, they’d get the whole sixty, wouldn’t they, starting today? He’ll be back, that Bester. Somebody ought to remind her. I’d do it myself, only I’d get in a muddle.”',
    note:'Under Earth’s own law, a telepath who is put into quarantine can’t be taken by the Psi Corps for sixty days. Captain Lochley, who commands Babylon 5, has used this once to protect Byron’s people. Anyone who joined them later has never been signed in, so she could do it again for them.',
  },
  {
    // The Face of the Enemy (S4): Bester tells Garibaldi that the Psi Corps took him, changed his mind and used him. Between the Darkness and the Light
    // (S4): Lyta Alexander reads his memory and proves it, and he helps to free Sheridan. That he asks Franklin to tell people, that the counter goes
    // quiet, and both takers' plans are original.
    id:'what-bester-did',title:'What Bester did to Garibaldi',from:'Dr. Stephen Franklin',years:[2262,2262],until:tragedyOver,
    ask:'Why do people stop talking when Garibaldi sits down?',
    text:'“Because he handed Sheridan over to Clark last year, and that’s the part that made the news. Do they know what was done to him first? No. The Shadows took Michael, and then a man called Bester got hold of him. Bester’s a telepath, an officer of the Psi Corps. He went into Michael’s mind and changed it, and he sent him home, and Michael had no idea.”',
    askWhy:'How did Bester do it?',
    why:'“He took the part of Michael that was already suspicious and made it stronger, until Michael didn’t trust any of us. Then there were messages, made of lights. I think that’s what set it off. After that he did what Bester wanted, and he thought it was his own idea. Lyta Alexander is a telepath too, and she read his memory on Mars and found it there. I’d tested him when he came home, and I told everybody that he was fine. I got that wrong. He can’t talk about it, so he’s left it to me who hears it, and when. I want people to know that it wasn’t his choice.”',
    careful:'A telepath did this to Garibaldi. Byron’s telepaths live on this station and had no part in it, but people who hear the story may blame them.',
    note:'Garibaldi did not choose to betray Sheridan in 2261. Bester, a telepath and an officer of the Psi Corps, had changed his mind while he was missing. Lyta Alexander, another telepath, proved it by reading his memory.',
    tell:[
      {to:'Sera Imani',label:'Tell Sera Imani what was done to Garibaldi',
        wants:'Runs the lunch counter in the Zócalo. She will tell everyone who eats there, so that people stop treating Garibaldi as a traitor. They will also hear that a telepath did it, and some of them will take it out on Byron’s telepaths.',
        reply:'“Somebody went into his head? Oh, and I threw his mug out! I stood here and told people that he did it for the money. Well, I’ll be telling them something different today, every one of them, and I’m buying him a new mug. They’ll ask me who did it, won’t they, and I’ll have to say it was a telepath. And there’s all those poor people down in Brown Sector who never touched him.”',
        standing:{faction:'civilian',amount:2}},
      {to:'Leth Oran',label:'Tell Leth Oran what was done to Garibaldi',
        wants:'Repairs the pipes in Brown Sector, where Byron’s telepaths live. She wants it kept quiet until she has warned them to stay out of the market. Until then people will go on calling Garibaldi a traitor.',
        reply:'“A telepath did it. Then people will blame the telepaths I work for, and they had no part in it. I will warn them tonight, and they can stay out of the market. Please tell nobody else until I have done that. People will go on calling Mr. Garibaldi a traitor until then, and I am sorry for it. Tell the doctor so.”',
        remember:{contactId:'leth_oran',mark:'+'}},
    ],
  },
  {
    // The Brakiri and their trade are canon; this rule of their market is original. It serves the pod in Movements of Fire and Shadow (S5).
    id:'first-to-declare',title:'The first to sign',from:'Mova Kur',years:[2262,2262],until:{resolved:'ch5-movements'},
    ask:'What happens to a firm that’s insured something it shouldn’t have?',
    text:'“That depends on the hour. If my inspector names the firm, it is finished. The seal is broken and the name is struck from the wall. If the firm signs a declaration before anyone has named it, it is a witness. It pays a fine, and it opens for business in the morning. I have seen a man run up those stairs.”',
    why:'“People think this is mercy. The market wants to know what was in the crate. A frightened house burns its papers, so we sell frightened houses a reason not to. The Alliance took the same clause from us when it wrote its trade rules, and I am still waiting for the fee. There is one condition. He must sign it himself.”',
    note:'Under Brakiri trade rules, now used by the Alliance, a merchant house that declares its own wrongdoing before it is accused pays a fine and keeps its name.',
  },
  {
    // In the Kingdom of the Blind and And All My Dreams, Torn Asunder (S5): League ships are attacked, the Centauri are blamed, and their
    // government denies it. Movements of Fire and Shadow (S5): the attackers have no crew. The Centauri officers did not know.
    id:'yard-book',title:'The D’Grn attack: the yard’s account',from:'Jora Bellan',years:[2262,2262],when:raidsKnown,until:warOver,conflict:'no-answer',
    ask:'They’re saying Centauri warships hit a freighter at D’Grn.',
    text:'“Then let them tell me which one. My family has cast the frames for that class for three generations. Every rib of them carries the yard-mark my grandfather cut, and no ship leaves dock until our house has signed for her. I keep the book. They are all laid up. So some pirate has painted his boat purple, and my nephews are spat at in foreign ports for it.”',
    why:'“My wife’s brother is in the fleet, and he has not flown since winter. He sits at our table and finds fault with the wine. If we were at war, do you suppose he would keep it to himself? I grant you, the palace used to answer our house’s letters, and about then it stopped. One puts that down to the Regent. They say he is not well.”',
    note:'A Centauri shipyard worker says no Centauri warship could have attacked the Drazi freighter at D’Grn, because his yard’s records show them all in dock.',
    settle:{systemId:'thorn_pass',hail:passRecord,
      note:'Settled, and this account is false: the attacker was a Centauri-built warship. The yard’s book is wrong, and Jora Bellan doesn’t know why.'},
  },
  {
    id:'no-answer',title:'The D’Grn attack: the escort’s account',from:'Rath Geln',years:[2262,2262],when:raidsKnown,until:warOver,conflict:'yard-book',
    ask:'You were flying escort when that freighter was hit?',
    text:'“I was tail. My partner was front. It came out of the sun side, Centauri, big, all its lights on. Who raids with his lights on? We called it nine times. You call a Centauri anything, he calls you something back! That is how you know he is there. This one said nothing. It shot the freighter and it shot my partner, and it went home.”',
    why:'“I have fought Centauri. They shout. They tell you about their grandfathers. I listened on every band for one breath, and there was not one. I told my captain there was nobody in it, and he told me to say Centauri and stop there. So it was Centauri. I am saying the other part to you.”',
    note:'A Drazi escort pilot says a Centauri warship attacked the freighter at D’Grn and never once answered. He thinks nobody was aboard, and he has been told not to say so.',
    settle:{systemId:'thorn_pass',truth:true,hail:passRecord,
      note:'Settled, and this account is true: a Centauri-built warship attacked and never answered. The beacon could not tell who, if anyone, was aboard.'},
    tell:[
      {to:'Jora Bellan',label:'Show Jora Bellan the beacon record',
        wants:'Casting worker at the Centauri yard in Capella. He swore the warships were all in dock. He will go and look, and he may be punished for what he finds there.',
        reply:'“That is our frame. You see how the third rib leans? My grandfather drew it so by mistake, and then he was too proud to change it. No other yard would copy that.” He wipes his hands for a long time. “So I have been signing for empty cradles, with his seal. I shall go down tonight with a lamp, and count. If you do not hear from me, ask for me. Use the family name. Loudly.”',
        standing:{faction:'centauri',amount:2}},
      {to:'Gresh Takk',label:'Sell Gresh Takk the beacon record',
        wants:'Press operator at Fendamir, whose shop has lost two freighter crews. He will put the Centauri ship on every Drazi screen, and leave out that nobody answered. Centauri crews in Drazi ports will pay for it.',
        reply:'“Centauri ship! In the record! You hear this?” The whole shop hears it. Somebody starts banging a pipe. “The quiet part, no. The quiet part makes people think, and tonight they want to throw something. Here. From the crew fund. Go out by the back, they are all at the front.”',
        credits:120,standing:{faction:'drazi',amount:1},leak:{standing:{faction:'centauri',amount:-2},text:'Centauri crews in Drazi ports will be beaten, and they will hear where the recording came from.'}},
    ],
  },
  {
    // Phoenix Rising (S5): as Byron's surviving telepaths leave the station, Lyta Alexander gives each of them safe houses to go to.
    id:'seventeen-letters',title:'Seventeen messages, one sender',from:'Colm Ridley',years:[2262,2262],when:tragedyOver,
    ask:'What’s wrong with those messages?',
    text:'“There’s seventeen of them. Seventeen names and seventeen ports, but they were all sent from the one machine. And nobody’s answered in their own name. It’s a child, or a man who can’t tell me the surname, so I started to wonder.” He has turned the screen so that nobody else can see it. “I think it’s Byron’s people, the ones who walked out after the fire. I think somebody’s calling round to see if they’re alive.”',
    why:'“They’re telepaths, and they ran from the Psi Corps, and anyone with a list could pick them up in a week. And I’ve got a list. I didn’t ask for it, it came through the relay. So at shift change I file them under ‘clock faults’, because the day man never opens that. He’s begun to ask me why the clock has so many faults, and I’m no good at being asked things.”',
    careful:'These messages show where seventeen runaway telepaths are hiding. The Psi Corps hunts runaways and takes them back by force.',
    note:'A relay technician at Procyon is holding messages that show where seventeen of Byron’s telepaths are hiding from the Psi Corps.',
    tell:[
      {to:'Dr. Stephen Franklin',years:[2262,2262],until:farewells,label:'Take the addresses to Dr. Franklin',
        wants:'Chief of medicine on Babylon 5. Some of the seventeen were hurt in the fire that killed Byron, and none of them dares see a doctor who writes things down. He will send doctors who don’t. Each visit is a chance for someone to be followed.',
        reply:'“Seventeen. And every one of them thinks a doctor is somebody who straps you down.” He is already writing. “No names, no charts. I know people who’ll go. They’ll knock, and then they’ll stand back from the door and wait. If nobody opens it, they’ll go again tomorrow. I don’t care whose list these people are on.”',
        remember:{contactId:'canon_franklin',mark:'+'},leak:{psiHeat:2,text:'The Corps watches Dr. Franklin’s clinic, and it will notice that you carried something there.'}},
      {to:'Mirello Rast',label:'Sell Mirello Rast the addresses',
        wants:'Centauri auctioneer at Delta Pavonis. He has a buyer who wears black gloves indoors, as Psi Corps officers do. The seventeen will be taken back to the Corps.',
        reply:'“Seventeen lots, and no reserve.” For once he does not describe the goods. “My client pays on the hour. He wished me to say you have been a friend to the Corps. I said I would pass it on, and now I have, and I should like to talk about silk.”',
        credits:200,standing:{faction:'centauri',amount:1},leak:{standing:{faction:'civilian',amount:-2},text:'Colm Ridley will know that the list went through you. So will everyone who sends their messages through him.'}},
    ],
  },
  {
    // In the Kingdom of the Blind (S5): League worlds turn on one another, and then on Centauri shipping. The seed lighter is original.
    id:'seed-lighter',title:'The lighter full of onions',from:'Lenti Corva',years:[2262,2262],when:raidsKnown,until:warOver,
    ask:'Why are half your seed trays empty?',
    text:'“They’re full. They’re on a lighter that can’t come home. She’s a Centauri hull, so the Drazi won’t pass her, and the pilots’ guild won’t fly beside her. Onions, Captain. Onions and winter barley. My captain has painted ‘SEEDS’ down the side in letters as tall as he is. They said a raider would say that.”',
    why:'“Nobody here has seen these raids we’re meant to be making. We ask the capital and it tells us the Regent is resting. I plant in nine days. If the trays aren’t here, Ragesh buys its supper next winter from the people who won’t let our ships past. I’d rather not find out what they’d charge.”',
    note:'An unarmed Centauri seed ship can’t get home to the Ragesh III colony, because Alliance worlds blame all Centauri ships for the freighter attacks. The colony must plant in nine days or go short of food.',
    tell:[
      {to:'Therin',label:'Tell Therin about the seed ship',
        wants:'Minbari clerk of the public border record at Teshar. He will enter the ship’s flight plan so that anyone who stops it must give a reason in writing. Raiders can read the record too.',
        reply:'“A vessel of seeds. I shall enter it as I enter everyone, between a Drazi ore barge and a Minbari choir. Whoever halts her must come and sit on that bench and give me his reason, and I will write it down. It is a small protection. It is the one I have to offer.”',
        standing:{faction:'minbari',amount:2}},
      {to:'Dren Vekk',label:'Sell Dren Vekk the flight plan',
        wants:'Drazi race timekeeper at Zhabar, with three cousins in the customs fleet. They will seize the ship as a prize and sell the cargo. The colony won’t get its seed.',
        reply:'“Centauri hull, no escort, and it tells you the time it will pass? My cousins will weep! Two are green and one is purple, and it is the first thing they have agreed on in a year.” He chalks the hour on the lower board, very large. “Nobody is hurt. The crew walks home. And it is only onions!”',
        credits:150,standing:{faction:'drazi',amount:1},leak:{standing:{faction:'centauri',amount:-2},text:'Ragesh will lose its planting season, and Lenti Corva will learn who sold the flight plan.'}},
    ],
  },
  // The missing ships, closing. And All My Dreams, Torn Asunder and Movements of Fire and Shadow (S5): the raiders are Centauri hulls steered by
  // leftover Shadow devices, and the Drazi hide what they find. The old powers left in Into the Fire (S4). Nobody here knows who is doing it.
  {
    id:'same-recording',title:'The click on the tape',from:'Nessa Boyd',years:[2262,2263],when:raidsKnown,thread:'missing-ships',chapter:5,
    ask:'Is that noise back, under the controller’s voice?',
    text:'“Everyone rang me about it. ‘They’re back, Nessa.’ So I put the new tape next to the one from ’58. I went and made tea, dear, and I came back and did it again. They’re the same. There’s a click nine seconds in, and I know that click. It’s a bad switch in a cockpit. That cockpit’s been missing for four years. So what’s it doing on this week’s tape?”',
    why:'“A live thing never makes the same noise twice, not to the second. That’s a recording. Somebody’s kept it all this time, and they’re playing it good and loud so that I’ll hear. And there’s always a Centauri ship on the scope straight afterwards. I’m to be frightened, I think, and then I’m to look up and see who to blame.”',
    note:'The strange signal heard when ships vanished in 2258 has returned, but it is an old recording being played back. Each time, a Centauri ship appears just afterwards.',
  },
  {
    id:'crooked-rivets',title:'The skin with rivets in it',from:'Gresh Takk',years:[2262,2263],when:raidsKnown,thread:'missing-ships',chapter:5,
    ask:'What are you hiding under that sheet?',
    text:'“Piece of raider. My cousin towed it in. Outside, Centauri steel, good steel. Inside, black stuff, like skin. Warm! Whole shop ran out shouting Shadows. I ran also. Then I came back, because I had seen something.” He lifts a corner with a long hook. “Rivets. Somebody has riveted it on. Crooked!”',
    why:'“Everyone says the Shadows grew their ships, like you grow a tooth. You grow a tooth, you don’t need a rivet! So this is somebody who found a piece and can’t make one. He has a hammer and he is in a hurry. I told the foreman. The foreman told the government. Now there is a sheet on it, and I never saw it.”',
    note:'A piece of one raider is a Centauri hull with living Shadow material riveted on by hand. The Shadows grew their ships whole. The Drazi government is keeping it quiet.',
  },
  {
    // Mind War (S1): something vast passes by Sigma 957.
    id:'still-needle',title:'The needle that stopped',from:'Ivo Marr',years:[2262,2263],when:raidsKnown,thread:'missing-ships',chapter:5,
    ask:'People say the Shadows are back. What does your dish say?',
    text:'“It used to flinch. When one of the old powers went by, any of them, the needle leaned over before there was anything to see. Two seconds before. You’d get so you watched it and not the window.” He still hasn’t looked round. “The last time was the week they all left. It hasn’t moved since. Over a year.”',
    why:'“Every crew through here tells me they’ve come back. I show them the needle. A lane not far off lost four freighters in a month, and it never so much as shivered. So it’s not them. It’s somebody our size.” He looks at it again. “I keep checking, though. In case I’m wrong.”',
    note:'An instrument at Sigma 957 always moved when one of the ancient powers passed. It has not moved since they left in 2261, though freighters have vanished close by. Ivo Marr is sure that it isn’t the Shadows.',
  },
];

export const threads={'missing-ships':{chapter:5,
  intro:'Freighters are vanishing the way ships did in 2258, and people say the Shadows are back. Three people have each noticed something that doesn’t fit.',
  tell:[
    {to:'Delenn',years:[2262,2262],until:farewells,label:'Give Delenn all three',
      wants:'Minbari ambassador and wife of the Alliance’s president. She will put all of it to the Alliance council in private. The council may argue for weeks before freighter crews are warned.',
      reply:'“They are gone, Captain. I stood there when they went. Someone has come into an empty house and put on the clothes he found there. He wishes us to be afraid of the dead, and to strike at the living.” Then, very quietly: “I should like to meet him.”',
      standing:{faction:'minbari',amount:2},remember:{contactId:'canon_delenn',mark:'+'}},
    {to:'Captain Elizabeth Lochley',years:[2262,2262],label:'Give Captain Lochley all three',
      wants:'Commander of Babylon 5. She will warn every crew that docks, tonight, without asking the Alliance first. Whoever is behind the raids will hear the warning too, and will know that the trick has been spotted.',
      reply:'“A tape, a rivet and a needle that doesn’t move. I’ve court-martialled people on less. It goes in tonight’s notice to pilots, between the docking fees and the plumbing. If the ambassadors want to be consulted, they can read it there with everybody else.”',
      standing:{faction:'earth',amount:2},remember:{contactId:'canon_lochley',mark:'+'}},
    {to:'Keth’Var',label:'Sell Keth’Var the part he wants',
      wants:'Liaison for the Narn relief fleet. The Centauri enslaved his world, and he wants the Alliance to make war on them. He will use the Centauri ships on Nessa Boyd’s tape, and bury the proof that somebody else is behind it.',
      reply:'“A Centauri ship, each time. That will do.” He slides the other two pages back across the table. “You think I have not understood these. I have. Somebody is handing me a war with the Centauri, and I did not have to ask for it. Where my city was, Captain, there is a hole with rain in it. I will take what I am handed.”',
      credits:220,standing:{faction:'narn',amount:1},leak:{standing:{faction:'centauri',amount:-2},text:'The proof that the Centauri are being framed will be buried, and Centauri crews will hear that you sold it.'}},
  ],
  done:'The ships lost in 2262 weren’t taken by the Shadows. Somebody kept an old recording and some leftover pieces, and used them so that old enemies would blame each other. Nobody has told you who.'}};

// Who's who. Sources:
//   The Alliance, its president and its captain: Rising Star (S4), No Compromises (S5).
//   Byron and his people: No Compromises, Secrets of the Soul, A Tragedy of Telepaths (S5). The Psi Corps, as Earth law has it: Mind War (S1).
//   The raids and who is blamed: In the Kingdom of the Blind, And All My Dreams, Torn Asunder (S5).
//   The Regent: Epiphanies (S4), In the Kingdom of the Blind (S5). Only Londo learns what is wrong with him (The Fall of Centauri Prime, S5).
export const primers=[
  {id:'new-alliance',from:'Sera Imani',title:'What the Interstellar Alliance is',years:[2262,2262],until:farewells,ask:'So who’s in charge round here now?',
    text:'“Well, that’s two answers. Sheridan took the fleet home, and Clark’s dead, and Earth’s got a decent president again, and they made Sheridan resign, so everybody he’d fought beside made him president of something bigger. That’s the Interstellar Alliance, so that’s the Minbari and the Narn and the Centauri and the Drazi, the lot, and the idea is that if you attack one you’ve got the rest to deal with. He’s upstairs. But it’s Captain Lochley runs the station, and she asked to see my food licence her first week here, and I haven’t made up my mind about her.”'},
  {id:'byrons-people',from:'Leth Oran',title:'Byron and the telepaths',years:[2262,2262],until:tragedyOver,ask:'Who are the telepaths in Brown Sector?',
    text:'“People who broke a bad contract. On Earth, if you can hear thoughts, you join the Psi Corps, or you take a drug that makes you wish you were dead, or you go to prison. These ones ran. A man called Byron leads them. He asked the ambassadors for a world of their own, and he had nothing to pay with. So he told them he had read their secrets, and what would they give him to keep quiet? That is when they stopped listening. I fix the pipes down there, at double rate. Nobody else will take the risk.”'},
  {id:'blame-centauri',from:'Pesh Drom',title:'Why everyone blames the Centauri',years:[2262,2262],when:raidsKnown,until:warOver,ask:'Why’s everybody so sure it’s the Centauri?',
    text:'“Because it was always the Centauri! They had Narn for a slave world, twice. They took from us, they took from the Pak’ma’ra. So a freighter is lost and somebody says ‘Centauri ship’, and nobody asks for a second opinion. First we blamed the Brakiri, for one week. It did not feel right. Now I have Centauri families sleeping behind my desk. They are late for a ferry also. They did not shoot anybody.”'},
  {id:'the-regent',from:'Voria Pellano',title:'Who rules Centauri Prime',years:[2262,2262],until:warOver,ask:'Who’s actually ruling Centauri Prime?',
    text:'“The Regent, dear Captain, until a new emperor is crowned. He was a minister of the court. Colour schemes, chiefly. He adored pastels. Now he is shut in his rooms all day and sees nobody. At night the guards hear him walking about the palace, talking, and there is never anyone with him. Orders come down with his seal on them that the admirals don’t understand. One tells visitors that he is resting. I have said it so often that I’ve begun to whisper it.”'},
];

const recent=recentUntil(2263);
const quarantined=flag('ch5.quarantine');
export const reactions=[
  // What Bester did to Garibaldi. The news is open only until 5.1 ends, so everything below is newer.
  {id:'told-bester-sera',from:'Sera Imani',when:recent(told('what-bester-did','Sera Imani')),
    text:'“Garibaldi had his lunch here, sitting down, with his coffee in the new mug, and two of the dockers moved along to make room for him! And then one of Byron’s people came by for bread, just a girl, and a man shouted at her that they’re all the same. She hadn’t done anything. I gave her the bread and I sent him away, and I’ve been upset about it all day.”'},
  {id:'told-bester-leth',from:'Leth Oran',when:recent(told('what-bester-did','Leth Oran')),
    text:'“I warned them, and they stayed out of the market. Nobody has laid a hand on them. Nobody has told the market about Mr. Garibaldi yet, so he still eats alone, beside the lift, and people walk round him. I will tell them myself when it is safe for the people I work for. I say good evening to him when I go down to the pipes.”'},
  // A Tragedy of Telepaths
  {id:'telepaths-hungry',from:'Bridie Cobb',when:recent(lost('ch5-tragedy')),
    text:'“That crate never got to Brown Sector, did it, love? I’d put biscuits in, right at the bottom, for a surprise. With everything that’s happened, and it’s the biscuits I keep thinking of. I’m not blaming you.”'},
  {id:'telepaths-fed',from:'Bridie Cobb',when:recent(won('ch5-tragedy')),
    text:'“They ate, at least, I do hold on to that. And then there was that fire, and Byron, and all of it. My grandson still goes down as far as the seal. He’s only young, and I don’t know what to say to him.”'},
  {id:'telepaths-dossier',from:'Leth Oran',when:recent(flag('ch5.byron','dossier')),
    text:'“Two men in gloves came and asked which ships left the day the food went in. They offered me forty credits. Nobody opens at forty unless he can go to four thousand. I said I only do pipes. If you have something of Byron’s, Captain, then you are the one carrying the risk. I would not carry it for long.”'},
  {id:'telepaths-terms',from:'Leth Oran',when:recent(flag('ch5.byron','terms')),
    text:'“You’re the one who signed for Lochley. One of them told me Byron had offered you something first, and you looked at it as if it were hot. She didn’t hold it against you. She’d heard you thinking.”'},
  {id:'runaway-hidden',from:'Kessa Dorn',when:recent(flag('ch5.sera','hidden'),{not:quarantined}),
    text:'“Your passenger’s well. Slept two days, then mended my kettle. A man from the Corps called about it. I said we get a lot of people through. He called again this morning. Same answer.”'},
  {id:'runaway-quarantine',from:'Kessa Dorn',when:recent(quarantined),
    text:'“Your runaway’s on day nine of sixty. Eating, no fever. There’s a man from the Corps outside the ward every morning. I show him the date Captain Lochley signed, he writes it down, and he goes. Fifty-one days left.”'},
  {id:'runaway-corps',from:'Sera Imani',when:recent(flag('ch5.sera','corps')),
    text:'“Security told me about the one on your ramp. Bester walked them right past the counter with a hand on their shoulder, and they looked at me, and I just stood there. I should have said something, shouldn’t I?”'},
  // The Ragged Edge
  {id:'zagros-clean',from:'Pesh Drom',when:recent(won('ch5-ragged-edge'),flag('ch5.convoy','clean')),
    text:'“Green Ninth is here, with her grain! Not one hole. The master kissed the cradle and got grease on his face. You eat free at Zagros. It is grain. I hope you like grain.”'},
  {id:'zagros-close',from:'Pesh Drom',when:recent(won('ch5-ragged-edge'),{not:flag('ch5.convoy','clean')}),
    text:'“Green Ninth came in with a hole I could walk through. I did walk through it! Forty crew, all here. They are sweeping the hold with their hands, so as not to waste any.”'},
  {id:'zagros-lost',from:'Pesh Drom',when:recent(flag('ch5.convoy','lost')),
    text:'“I kept the bunks for Green Ninth. Forty bags under my desk. I have always said, late still comes in.” He moves one bag a little to the left. “I have stopped saying it this week.”'},
  {id:'zagros-turned',from:'Pesh Drom',when:recent(lost('ch5-ragged-edge'),{not:flag('ch5.convoy','lost')}),
    text:'“The convoy scattered. Green Ninth went home with the grain still in her, so here we eat dry biscuit. Forty crew alive! I tell people that part first.”'},
  {id:'gkar-book',from:'Pesh Drom',when:recent(won('ch5-ragged-edge')),
    text:'“You brought G’Kar to my waiting room! He wrote in my copy of his book. Nobody here reads Narn, so we have all decided what it says, and it is a different thing every night.”'},
  // Movements of Fire and Shadow
  {id:'pod-inquiry',from:'Mova Kur',when:recent(flag('ch5.pod','inquiry'),{not:flag('ch5.varoWitness')}),
    text:'“The Alliance inquiry has a piece of one of those raiders. My underwriters want to know if it counts as an act of war or a manufacturing fault. Until they decide, nobody is paid.”'},
  {id:'pod-witness',from:'Mova Kur',when:recent(flag('ch5.varoWitness')),
    text:'“A Centauri house signed its own declaration before the inquiry had finished setting out chairs. I have the copy here. The hand shakes, but it is his own hand. I charged him the lower fine.”'},
  {id:'pod-sold',from:'Mova Kur',when:recent(flag('ch5.pod','varo')),
    text:'“A claim has been settled that was never filed. The house of Senn paid, all parties are content, and there is a blank where the cause of loss should be. If I am asked, I shall have to say that it is blank.”'},
  {id:'courier-escaped',from:'Bridie Cobb',when:recent(lost('ch5-movements'),{not:flag('ch5.pod')}),
    text:'“Writ of Ash got through the gate, then. My deck crew heard it go by, and they say you can always tell when there’s somebody aboard, because they will chatter, and there wasn’t a word. They’ve all been sitting in here with me since, and I’m glad of them.”'},
  {id:'crew-paid-public',from:'Bridie Cobb',when:recent(flag('ch5.restitution','public')),
    text:'“They read it out, you know, the compensation for the crew of that Narn relief ship, name by name, in the open, and one of them came in after and bought a round for the whole bar. He had to ask me how. I was so pleased for him I gave him the wrong change.”'},
  {id:'crew-paid-quiet',from:'Bridie Cobb',when:recent(flag('ch5.restitution','family')),
    text:'“The relief crew’s money came, and it’s good money, I’m not saying it isn’t, only it came with no message. They keep checking again. I think they wanted somebody to say sorry, love, and to put a name to it.”'},
  // The case It isn’t them, and its side mission Nineteen Empty Cradles
  {id:'cradles-jora',from:'Jora Bellan',when:recent(won('side-cradles')),
    text:'“The palace has asked for the book. I sent it, with every signature in its place. I have kept a copy, in which I was more honest.”'},
  {id:'cradles-sella',from:'Sella Varn',when:recent(won('side-cradles')),
    text:'“They’re still sick, thank you for asking. Two of them have gone and got fat on it.”'},
  {id:'isnt-gresh',from:'Gresh Takk',when:recent(rumour,{not:told('no-answer','Gresh Takk')}),
    text:'“A Centauri cook was beaten here. For the ships! He makes soup! I said rivets, I said look at the rivets. Nobody looks at the rivets.”'},
  {id:'isnt-aya',from:'Aya Shiro',when:recent({case:{id:'it-isnt-them',is:'solved'}}),
    text:'“I got my clamp out. I had to ask it nicely. Heat, about forty degrees, and then you wait. I should have thought of waiting.”'},
  // The Fall of Centauri Prime
  {id:'fall-voria',from:'Voria Pellano',when:recent(flag('canon.londoEmperor')),
    text:'“We have an emperor. Londo Mollari, all in white. There were to be two thousand chairs, and there are four hundred, because of the ceiling. The settee survived. Both houses are sitting on it. Together.”'},
  {id:'fall-line-held',from:'Pesh Drom',when:recent(won('ch5-fall')),
    text:'“So the raiders were empty ships. Lights on, nobody home! And for that we burned their cities. My Centauri families asked me when the ferry runs, and I could not find my schedule.”'},
  {id:'fall-line-broken',from:'Pesh Drom',when:recent(flag('ch5.lineBroken')),
    text:'“They say the line broke over Centauri Prime and you were in it. You came back. That is in, so sit. Everyone in this room is waiting for somebody who was behind you.”'},
  {id:'fall-rangers',from:'Therin',when:recent(flag('ch5.conduct','rangers')),
    text:'“Your name stands in the fleet’s record, under Ranger colours. A Centauri widow came to read it. She asked me which of you was a good person. I could not answer her, and I have thought of it since.”'},
  {id:'fall-court',from:'Voria Pellano',when:recent(flag('ch5.conduct','court')),
    text:'“A clerk of the palace asked after your health, Captain. By name, with your hull number. I said you were very well. I have never known that palace ask after anyone’s health without a reason.”'},
  {id:'fall-pava',from:'Pava Astini',when:recent(warOver),
    text:'“Centauri Prime has left the Alliance, so I’ve had new stamps. The old ones said ‘Friend’. I’m to send them back. There’s a form for it, and the form needs the old stamp.”'},
  // After the war
  {id:'asked-who',from:'Sera Imani',when:recent(flag('ch5.forward','who')),
    text:'“Delenn’s gone to Minbar, then, and I miss her already. She came down before she left and ate at the counter with everybody else, and she said you’d told her who you were, and she looked so happy about it. What did you say?”'},
  {id:'asked-want',from:'Sera Imani',when:recent(flag('ch5.forward','want')),
    text:'“So there’s a warship coming to you, a proper big one, and it’ll suit you, it will. But the President’s gone and the Ambassador’s gone, and it’s so quiet, and everybody I like gets on a ship sooner or later. You’ll still come in, won’t you?”'},
  {id:'remembrance-kept',from:'Leth Oran',when:recent(flag('side.remembrance','rite')),
    text:'“He came. He picked up every tool in that case and told me which ones I’d let go rusty. All night. I’d forgotten his voice went up at the end like that. Thank you for carrying it.”'},
  {id:'remembrance-sold',from:'Leth Oran',when:recent(flag('side.remembrance','sold')),
    text:'“My father came, and that’s down to you. But there was a chair nobody sat in, all night, and a man in a good coat crying because no one had come for him. Whose chair was it?”'},
  {id:'remembrance-lost',from:'Leth Oran',when:recent(lost('side-remembrance')),
    text:'“I set the table without the case. He came anyway. He put his hand down where it should have been, and he asked me if I was eating. You did try. I told him that.”'},
  // Who was told
  {id:'told-letters-franklin',from:'Colm Ridley',when:recent(told('seventeen-letters','Dr. Stephen Franklin')),
    text:'“A message has come back the other way, the first one. It says, ‘He knocked, and then he stood back.’ So they opened the door to him. I was right to tell you, then, wasn’t I?”'},
  {id:'told-letters-mirello',from:'Colm Ridley',when:recent(told('seventeen-letters','Mirello Rast')),
    text:'“Seventeen messages, all sent back. ‘Gone away.’ It’s the same two words on every one, and the same afternoon.” He doesn’t offer tea. “People don’t all go away on one afternoon. I told you where they were, Captain. I thought you’d help them.”'},
  {id:'told-seeds-therin',from:'Lenti Corva',when:recent(told('seed-lighter','Therin')),
    text:'“She’s in! Nobody would go and sit on the Minbari’s bench, so nobody stopped her. We were planting by lamplight, the whole colony, even the governor. He’s hopeless at it. I’ve soil up to the elbows.”'},
  {id:'told-seeds-dren',from:'Lenti Corva',when:recent(told('seed-lighter','Dren Vekk')),
    text:'“The Drazi were waiting for her. They knew the hour. My captain walked the last part home, and he says they were eating the onions.” She has swept the trays quite clean. “I only wrote that hour down for you.”'},
  {id:'told-yard-jora',from:'Rath Geln',when:recent(told('no-answer','Jora Bellan')),
    text:'“A Centauri has written to me! A yard man. He went with a lamp and counted, and nineteen cradles had no ship in them. He asks what my partner’s name was. I have written back.”'},
  {id:'told-yard-gresh',from:'Rath Geln',when:recent(told('no-answer','Gresh Takk')),
    text:'“The beacon recording is on every screen. They have cut the end off, where nine times nobody answers. There is a Centauri cook in hospital. He makes the good bread. He was never in any ship.”'},
  {id:'ships-delenn',from:'Nessa Boyd',when:recent(told('missing-ships:5','Delenn')),
    text:'“Ambassador Delenn rang me. She had me play it to her, dear, and then she asked how I could be so sure. So I explained about the switch. Forty-four years I’ve done this, and nobody’s ever asked me that before. I was ever so pleased.”'},
  {id:'ships-lochley',from:'Nessa Boyd',when:recent(told('missing-ships:5','Captain Elizabeth Lochley')),
    text:'“It was in the notice to pilots. ‘If you hear this, it’s a recording. Run anyway.’ Two crews heard it and ran, and they’ve both rung me up to say so. Two whole crews, dear, safe home.”'},
  {id:'ships-kethvar',from:'Nessa Boyd',when:recent(told('missing-ships:5','Keth’Var')),
    text:'“They played my tape to the Narn council, dear, and nobody mentioned the click. I rang up to tell them about it. A nice young man said they had everything they needed.”'},
  // The last word on Wren Addy, for a pilot who passed on all five chapters. It comes last, so it is the newest thing Kessa has to say.
  {id:'wrens-berth',from:'Kessa Dorn',when:{all:[1,2,3,4,5].map(chapter=>told(`missing-ships:${chapter}`))},
    text:'“That’s Billie Quist. She flies parts. I’ve put her in Wren’s berth.” Kessa has the old name card in her hand, and she puts it in her top pocket. “I told her whose it was. I told her she calls me when she leaves and she calls me when she gets there, every trip.”'},
];
