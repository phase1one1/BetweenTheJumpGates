// Word of mouth (owner 2026-12-19, docs/plans/word-of-mouth.md): what venue regulars tell a pilot, and who wants to hear it next.
// Authored text, never generated. Data shape and rules are in the plan; packages/sim/venue-word.mjs reads this file and
// content-validation.mjs checks it.
// Writing rules: `text`, `why` and `reply` are a person talking, with their own bias. `note` and `wants` are plain and neutral,
// because the player decides from them. Canon characters follow docs/canon/voice-library.md, in original words.
// Two people are called Oren and two Vale: player-visible lines say Pell, Pike, Iona or Mina.

// One file per chapter: content/systems/word/chN.mjs exports venueWord, threads {'missing-ships':row}, primers and reactions.
import * as ch1 from './word/ch1.mjs';
import * as ch2 from './word/ch2.mjs';
import * as ch3 from './word/ch3.mjs';
import * as ch4 from './word/ch4.mjs';
import * as ch5 from './word/ch5.mjs';
// Who a quiet regular sends you to, and what each piece is about in a few words.
export {leadLines,wordAbout,wordTruth} from './word/leads.mjs';

const chapters=[ch1,ch2,ch3,ch4,ch5];
export const venueWord=chapters.flatMap(chapter=>chapter.venueWord);
export const wordThreads=[
  {id:'missing-ships',title:'The missing ships',chapters:chapters.map(chapter=>chapter.threads?.['missing-ships']).filter(Boolean)},
];
export const primers=chapters.flatMap(chapter=>chapter.primers);
// Later chapters come last: the newest reaction that fits is the one a pilot hears.
export const reactions=chapters.flatMap(chapter=>chapter.reactions);

// Tips: a regular names something real nearby. The engine fills {system}, {port}, {goods} and {ship}; {goods} can be singular or plural
// (“preserved food”, “pressure seals”), so no line makes a verb agree with it. `league` covers any smaller world without a set of its own.
export const tipLines={
  human:{
    shortage:['Got room for {goods}? {port} in {system} has run out, and they’re past arguing about the price.',
      'They’re on half shifts at {port}, over in {system}. Waiting on {goods}. Turn up with a load and somebody’ll carry your bags.'],
    prize:['{ship} is sitting out in {system} with a full hold and a short crew. If you’ve got people who can board, don’t hang about.',
      'You want real money? {ship}, out in {system}. Robbed a friend of mine. Take whatever you find and don’t tell me how.'],
    fighting:['There’s shooting in {system}. Crews are coming in with holes in them. If you’re going, go armed, and if you’re not armed, go round.',
      'Stay off the {system} run unless you mean to fight. Two pilots told me that this shift and one of them had his arm strapped.'],
    quiet:['Dull as ditchwater out there. Get some sleep while it lasts.',
      'Not a thing I’d burn fuel on. Ask me after the next ship’s in.'],
  },
  narn:{
    shortage:['{port}, in {system}, has no {goods}. I know what it is to wait on a ship that’s late. Bring some, and charge them fairly.',
      'They need {goods} at {port}, in {system}. They’ll pay. People who have gone without always pay, so don’t squeeze them.'],
    prize:['{ship} is in {system}, fat with other people’s goods. A thief owns nothing. Go and take it back.',
      'If I had a ship and six good crew, I’d be in {system} now, going through the hold of {ship}. I have a stool. You go.'],
    fighting:['They’re fighting in {system}. Find out who started it before you pick a side. Then pick one.',
      'There is blood on the lane at {system}. If you go, go with your guns warm. Nobody there will ask twice.'],
    quiet:['Nobody shot at us today and nobody is late. That is a good day.',
      'The lanes are quiet and everyone here has eaten. Sit. You can eat again.'],
  },
  centauri:{
    shortage:['I’m told {port} has run quite out of {goods}. In {system}, of all places. One would be thanked. One would also be paid, which lasts longer.',
      'There is embarrassment at {port}, in {system}. No {goods}, and guests expected. They will pay a great deal not to discuss it.'],
    prize:['A certain {ship} is loitering in {system} with a hold full of things it did not buy. No house will claim it. I merely mention it.',
      'In my grandfather’s day the fleet would have dealt with {ship} before breakfast. It is in {system}. It has rather a lot aboard. Well. You have guns, I see.'],
    fighting:['There is some unpleasantness in {system}. I should go around it. I am sure you are very brave, but the paint, Captain.',
      'People are shooting at one another in {system}, and nobody of any family among them, as far as I can learn. Do be careful.'],
    quiet:['It’s like the third act of a provincial opera out there.',
      'Not a thing. I have read the arrivals list twice, for the company.'],
  },
  minbari:{
    shortage:['It is being said that {port} has enough {goods}. That is not accurate. The stores in {system} are low, and a delivery would be fairly paid.',
      'The stewards at {port}, in {system}, have asked for {goods} twice. They will not ask a third time. I thought that you should know.'],
    prize:['The vessel {ship} is in {system}, and what it carries was not given to it. I do not advise you. I tell you where it is.',
      'You asked whether there is anything of worth. {ship} is in {system}. It is armed. It is also, I am told, poorly crewed.'],
    fighting:['There is fighting in {system}. Some will call it a misunderstanding. The wounded are real, so I would not call it that.',
      'A pilot told us that {system} is safe. He was mistaken. Ships are firing on one another there. Please plan for it.'],
    quiet:['There is nothing to report. I have checked.',
      'The lanes are calm today. I would not add to that. People often do.'],
  },
  drazi:{
    shortage:['{port}! In {system}! No {goods}! First crew there wins. Why are you still sitting?',
      '{port} in {system} has no {goods}. Bad planning. Their bad planning, your good money.'],
    prize:['{ship}. In {system}. Big hold, weak crew. You board, you win. Simple!',
      'Strong crew would go to {system} and take {ship}. Is your crew strong? Then good. Go.'],
    fighting:['Good fight in {system}! Still going! Pick a side fast, or both sides shoot you.',
      'They fight in {system}. Nobody is winning. Maybe they need you. Ha!'],
    quiet:['Terrible day! All quiet! Nobody has even cheated.',
      'No fights. No races. I counted rivets. You want to know how many?'],
  },
  brakiri:{
    shortage:['{port}, in {system}, has no stock of {goods}, and the price is still rising. I tell you this at no charge. Once.',
      'I would buy {goods} before you leave and sell at {port}, in {system}. They are short. You carry the risk, so you keep the margin.'],
    prize:['{ship}, in {system}. The cargo is stolen and no insurer will contest it. Deduct your repairs before you call it profit.',
      'There is a vessel nobody holds paper on. {ship}, in {system}. Boarding it is your risk. What you find is your fee.'],
    fighting:['Cover for {system} went up by half this morning. They are shooting there. If you go, read your policy first.',
      'We are writing no new business in {system} until the shooting stops. You may draw your own conclusion. That part is free.'],
    quiet:['The market is flat. I find it restful, and I am losing money.',
      'Not one claim filed all day. If you hear of something before my colleagues do, I pay for it.'],
  },
  markab:{
    shortage:['One does not like to discuss another port’s troubles. But {port}, in {system}, is without {goods}, and they will be too ashamed to say so.',
      'If you are going to {system}, {port} has need of {goods}. Please be discreet about it. They would rather pay you than be pitied.'],
    prize:['{ship} is in {system}, full of stolen things. A decent crew would look away. I mention it because you did ask.',
      'I should not care to board {ship} myself. One does not know where it has been. It is in {system}, and I am told its hold is full.'],
    fighting:['They are shooting at one another in {system}. Please go around it. If you cannot, kindly wash before you come back to us.',
      'Decent people are keeping away from {system} until the shooting stops. I would think better of you if you did the same.'],
    quiet:['All is quiet, and everyone here is well. One should not boast of it.',
      'A calm day. The filters are clean and the prayers are said. I am sorry to have no news for you.'],
  },
  vree:{
    shortage:['Stock of {goods} at {port}, in {system}: zero. We measured again. Zero. Humans become loud at zero, so they will pay.',
      'Take {goods} to {port}, in {system}. We asked how much they need. They said “lots”. We have no figure for lots. Fill the hold.'],
    prize:['{ship} is in {system}. It sits too heavy for an empty hold, and we count few warm bodies. Humans enjoy this kind of sum.',
      'We have weighed {ship}, in {system}, from a distance. Most of that weight was not paid for. Boarding is your custom, we believe.'],
    fighting:['Weapons fire in {system}. The safe distance is one whole system. We notice that humans hear this number and go closer.',
      'There is fighting in {system}. We logged four hundred flashes and then we lost interest. Please go around. You are mostly water.'],
    quiet:['No events. Measuring this took all day, and we enjoyed it.',
      'You have blinked eleven times since you sat down. That is all the news there is.'],
  },
  league:{
    shortage:['{port} has asked every neighbour it has for {goods}. It is in {system}. We had none to spare. Perhaps you do.',
      'They are short of {goods} at {port}, in {system}. The big powers have been told. So now I am telling you.'],
    prize:['{ship} is in {system}. It robs the small carriers, since we have no fleet to send. You have a ship.',
      'If you board {ship}, in {system}, look for League cargo tags. You may keep what you find. We would like to know whose it was.'],
    fighting:['There is fighting in {system}. It is not our quarrel. Our freight is in the middle of it, as usual.',
      'Please be careful in {system}. They are firing on the lane, and they do not always look at who is passing.'],
    quiet:['No trouble today. We are not used to it.',
      'All quiet. Every ship we expected has come in. We are still waiting for the bad news.'],
  },
};
