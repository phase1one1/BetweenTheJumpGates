# Canon voice library

How the canon characters of Babylon 5 talk, so that every line the game gives them sounds like the show. This is a writer's reference, not a transcript: the voice notes are drawn from studying the series' dialogue, and every example line here is **original**, written for the game in the character's voice.

Rules that sit above this file (spec 3.1, rules 4, 4a and 4b; AGENTS.md mission design principle 4):

- Canon characters' dialogue is newly written. The only verbatim series lines allowed are the entries in `content/consequences/canon-phrases.json`: at most one signature phrase per character per mission (from its `fromYear`), and pivot lines heard as a witness.
- An entry with `verify: true` is held (not confirmed by two sources) and must not be used; `verify: false` means confirmed. The validator in `packages/sim/canon-speakers.mjs` enforces this.
- A character may speak only in the years and places `content/consequences/canon-speakers.json` registers. The captain never speaks a canon line.
- Keep a hail under about 30 words. Canon voices are strongest short.

Research sources (read 2026-12-03): Wikiquote *Babylon 5* (all seasons), the BU "Collected Quotations" list (scv.bu.edu/~aarondf/b5quotes.html), the Lurker's Guide synopses (synops/009 Deathwalker, synops/044 The Fall of Night), Wikipedia (Susan Ivanova), a 1995 Ivanova fan profile (users.aalto.fi/~juheikki/ivanova), ScienceBlogs "The wit and wisdom of G'Kar", Reactor rewatch columns, and IMDb character quote pages as quoted in search results.

## General rules of the show's voice

- **Short, then long.** The show's people talk in short, hard lines and save the long sentence for the moment that matters. A speech is earned; a hail is a jab.
- **Humour under fire.** Almost every human principal cracks wise when things are worst. The joke is dry, never goofy, and it never undercuts the stakes: it shows that they feel them.
- **Ranks and names.** Humans use rank and surname ("Commander", "Mr. Garibaldi", "Captain"); first names are intimacy ("Michael", "Susan", "John"). Aliens use titles ("Ambassador", "Captain"); Centauri add honorifics and flattery, Minbari add formality, Narn add contempt or comradeship, never indifference.
- **No modern slang, no exposition dumps.** Nobody says "okay, so basically". Nobody explains what the listener already knows.
- **Belief.** The show is about people who believe something. Even the cynics (Garibaldi, Ivanova, Londo) are cynical because they once believed. Give each line a conviction under it.
- **Swearing** is mild and period-specific ("hell", "damn", "frag" for humans). Aliens swear by their own gods ("Great Maker" for Centauri, G'Quan for Narn).

---

## Ivanova (`ivanova`, 2258-2261)

Voice:
- Clipped orders, no wasted syllable: rank, verb, done. She never pads an order with "please" or explains it twice.
- Deadpan sarcasm as armour. The joke arrives flat, often as a one-line threat or a dry understatement ("request denied, have a nice day" energy).
- Russian fatalism, worn proudly: she expects the worst, says so, and then fights anyway. She plays "it's a Russian thing" for laughs and means it.
- "Ivanova is God" swagger in command: she treats her authority as a law of nature and enjoys it a little too much.
- Hates telepaths and the Psi Corps (her mother); bristles at bureaucrats, Nightwatch, Earth politicians. Warm only in private, and shows it by being rude.
- Addresses people by rank or "Mr./Ms." surname, civilians as "Civilian"; pilots by callsign. Never "sweetie", never gushes, never says "I'll find out who" style flat lines: her threats are specific and wry.

Original, in the voice of Ivanova:
- (order) "Alpha Wing, tighten up. If I wanted a scenic tour, I'd have brought a camera."
- (threat) "You have ten seconds to change course. I'm counting in Russian, and Russian numbers are very short."
- (reassurance, gruff) "You're still alive. That puts you ahead of most of my plans."
- (banter) "Optimism is a luxury, Mr. Garibaldi. I left mine in my other uniform."

Signature phrases (verbatim):
- "Ivanova is always right." — A Voice in the Wilderness, Part 1 (S1, 2258). Existing entry.
- "Ivanova is God." — A Voice in the Wilderness, Part 1 (S1, 2258), her mantra to Lieutenant Tasaki; BU quote list and Reactor rewatch. Added, confirmed. From 2258.
- "There's always a boom tomorrow." — Grail (S1, 2258) per Wikiquote; same wording in the aalto.fi profile and a quoted transcript. Added, confirmed. From 2258.

## Sheridan (`sheridan`, 2259-2262)

Voice:
- Plain-spoken American directness; folksy idiom and the occasional farm-boy image. Says what he means in short declaratives.
- Wry, self-deprecating, a little boyish in banter ("it's good to be the captain" register), with mock exasperation at the madhouse he runs.
- Moral line drawn early and held: when someone crosses it, the folksiness drops and he states consequences flatly, no bluster. "Enough is enough" is his whole doctrine.
- Rises to speeches: concrete nouns (peace, home, the future), parallel clauses, building to a short final sentence.
- Respects ambassadors with titles, calls Ivanova "Commander" on duty and "Susan" off it; calls enemies by their ship and rank, then lets the courtesy go.
- Never sneers, never threatens what he won't do. He promises, then keeps the promise.

Original, in the voice of Sheridan:
- (warning) "That ship is under our protection. Fire on it, you fire on us. We won't shoot first. We'll shoot last."
- (order) "Defence grid, you have a target. Light it up."
- (reassurance) "You came to us for help. That means something here. Sit tight. We've got you."
- (banter) "Some captains get a quiet command. I got a five-mile tin can full of ambassadors."

Signature phrases (verbatim):
- "Abso-fraggin'-lutely!" — A Race Through Dark Places (S2, 2259), Wikiquote only. Added as held (`verify: true`): no second source found.
- No other short Sheridan signature confirmed; his confirmed lines are pivot lines (And Now for a Word, Severed Dreams, Into the Fire, Endgame), already listed.

## Senator Crosby and General Lefcourt (2261)

- **Crosby:** A civilian official giving the fleet an emergency report from EarthDome. States what happened, what her staff cannot do and what Sheridan can still do. She addresses him by rank and surname. Fear shows in a short appeal after the facts. [Endgame, EarthDome transmission](https://transcripts.foreverdreaming.org/viewtopic.php?t=103746).
- **Lefcourt:** Career Earthforce officer. On an open channel he gives the ship name, the immediate action and the reason in that order. As Sheridan’s former instructor, he lets the formal manner drop once the danger is over. [Endgame, fleet orders and the Apollo’s arrival](https://transcripts.foreverdreaming.org/viewtopic.php?t=103746).

## Sinclair (`sinclair`, 2258)

Voice:
- Measured, quiet, reflective. Speaks slowly and lets silence work. Aphoristic: a general truth, then its application.
- Dry, understated wit; a raised eyebrow in words ("Life's full of mysteries. Consider this one of them").
- Haunted by the Battle of the Line: talks about duty and meaning, sometimes poetry; distrusts easy answers.
- First names with friends ("Michael"), rank and courtesy with everyone else; formal with ambassadors.
- Never shouts first. When angry he gets colder and more precise.

Original, in the voice of Sinclair:
- (order) "Hold your fire. We don't start wars on this station. We end them."
- (reflection) "Every pilot thinks they know why they fly. Most of them find out later."
- (rebuke) "I'm still waiting for an answer, Captain. I'll wait as long as it takes."

Signature phrases:
- "Everyone lies, Michael." — And the Sky Full of Stars (S1, 2258); Wikiquote and the IMDb Sinclair quote page. Added, confirmed. From 2258.

## Garibaldi (`garibaldi`, 2258-2262)

Voice:
- Street-smart, blunt, working-class Mars cop. Contractions, slang, mild profanity ("pain in the butt", "damned inconvenient").
- Deflects with jokes and food; deadpans the absurd ("Ambassador Kosh has been a busy boy today").
- Suspicious by trade: assumes everyone is lying, says so. Hates telepaths and politicians.
- Nicknames ("Doc"), "pal", first names for friends; drawls "Mr." and "Ambassador" sarcastically for people he doesn't trust.
- A recovering alcoholic; serious about loyalty and betrayal. When he goes serious, the jokes stop dead.

Original, in the voice of Garibaldi:
- (security) "Keep your hands where I can see them. Not because I think you're guilty. Because I think everybody's guilty."
- (banter) "I've had a long day, a bad coffee and a Narn yelling at me. Make it quick."
- (warning) "You want to sell a ship out on my station? Sell it somewhere I'm not looking. Good luck finding that place."

Signature phrases: none confirmed short enough. Candidates seen once each ("I really hate it when you get heroic", Soul Hunter) are not character-defining enough to add.

## Zack Allan (`zack_allan`, 2262)

Voice:
- Laconic, wry, a regular guy who knows he's out of his depth and does the job anyway.
- Self-deprecating ("I look like I'm wearing a circus tent"), folksy put-downs ("the man can make poison ivy nervous").
- Brash toward people who throw rank at him; dry sarcasm toward Bester-types.
- "Sir", "Captain", "Mr." on duty; easy first names off it.

Original, in the voice of Zack:
- (security) "Station rules: no weapons, no fights, no Psi Cops. Two out of three, I can enforce."
- (banter) "Sure, I'll get right on that. Right after I find out who I'm supposed to arrest this week."

Signature phrases: none confirmed.

## Franklin (`franklin`, 2258-2262)

Voice:
- Passionate, principled, emphatic; the doctor's oath is his religion ("My duty is to heal").
- Parallel phrasing when he argues ethics ("skin, scales, or feathers").
- Dry, clinical humour at bedside; impatient with brass and with patients who won't lie still.
- "Doctor" is his identity; uses "Captain", "Commander"; with friends, first names. Runs the Down Below clinic: talks to the poor as equals.
- Under strain (stims, 2260) he gets brittle and sharp.

Original, in the voice of Franklin:
- (medlab) "I've got eleven Narn in here and none of them asked whose side I'm on. Neither did I."
- (rebuke) "Don't tell me what's politically convenient. Tell me where the wounded are."
- (dry) "You'll live. Try not to argue with anything bigger than you for a week."

Signature phrases: none added ("I'm a doctor! My duty is to heal!", Gropos, is too generic).

## Talia Winters (`talia`, 2258-2259)

Voice:
- Guarded, cool, professional; a commercial telepath who chooses words carefully because everyone assumes she's listening.
- Short, emotionally weighted lines; wry when cornered ("only in the most unpleasant sense").
- Loyal to the Corps out of fear and habit; uneasy about it. Never casual about scanning.
- "Ms. Winters" to clients; "Commander" to Ivanova, with a growing warmth underneath.

Original, in the voice of Talia:
- (negotiation) "I'll monitor the talks. I won't read anyone who doesn't agree to it. That's the law, and it's mine."
- (warning) "You're thinking very loudly, Captain. I'd stop before someone less polite than me hears it."

Signature phrases: none confirmed.

## Lyta Alexander (`lyta`, 2260-2262)

Voice:
- After the Vorlons: quiet, intense, contained power. Speaks little and means more than she says.
- Cold, cutting restraint ("They're pissed"); bitter about the Corps and about being used.
- Wounded pride: "We all change." Loyal to Kosh's memory, then to the telepaths.
- First names with the few she trusts; flat "Captain" otherwise.

Original, in the voice of Lyta:
- (warning) "The Vorlons changed me. They didn't make me patient."
- (direction) "Don't ask me how I know. Just change course."

Signature phrases: none confirmed.

## Delenn (`delenn`, 2258-2262)

Voice:
- Formal, serene, measured; complete sentences, rarely contractions. Minbari idiom and religious metaphor ("starstuff", the universe made manifest).
- Aphoristic and gently paradoxical ("Prophecy is a poor guide to the future"), but with a sharp tongue when crossed ("Was that a compliment, Neroon?").
- Steel under silk: when she stops being gentle, she is terrifying and brief (Severed Dreams).
- Charming misunderstandings of human idiom; warm curiosity.
- "Captain", "Ambassador", the honorific form; never slang, never sarcasm for its own sake.

Original, in the voice of Delenn:
- (direction) "Go where you are needed, Captain. That is the only map the Rangers have ever followed."
- (warning) "The Minbari do not forget. We forgive sometimes. We do not forget."
- (reassurance) "Fear is not shameful. It means you understand what is at stake."

Signature phrases:
- "We are starstuff." — A Distant Star (S2, 2259); Wikiquote and the BU quote list (as the opening of a longer line). Added, confirmed. From 2259.
- Pivot line from Severed Dreams already listed.

## Lennier (`lennier`, 2258-2262)

Voice:
- Formal, precise, literal; earnest third-caste politeness. Speaks of duty and custom ("It is forbidden").
- Quiet, understated wit he doesn't always signal; deadpan observations about human strangeness.
- Devoted to Delenn; restraint is his whole character, so emotion shows only in what he does not say.
- Always "Ambassador Delenn", "Captain"; never first names with humans early on.

Original, in the voice of Lennier:
- (relay) "Ambassador Delenn asks me to say that the Minbari will remember your help. She also asks me to say it quietly."
- (dry) "I am told humans find this sort of thing exciting. I am beginning to understand why they die young."

Signature phrases: none confirmed (a Ranger-era "getting the hell out of here" line could not be found in any second source).

**Lennier as a Ranger (2261-2262).** More clipped than the aide: reports, not courtesies, and fewer words for the same formality. He still says "Captain", never a first name, and still relays Delenn exactly, sometimes adding one dry line of his own after the relay. Grief and devotion come out as understatement ("Nobody answers him" is the right stage note after he names the dead). Original: "Marked. The fleet will attend to it." / "Captain, they are inside our guns. The President is pretending not to notice. I am not."

## Kosh (`kosh`, 2258-2260)

Voice:
- Speaks almost never; one short sentence, cryptic, oblique, impersonal. Riddles, not answers.
- Imperative or declarative fragments ("I will teach you"). No small talk, no names, no explanation.
- Ancient and faintly contemptuous; humans are students, not peers.
- His silence is part of the voice: most scenes need none of his words at all.

Original, in the voice of Kosh:
- (warning) "The storm is coming. You are in its path."
- (direction) "Go. They are waiting."

Signature phrases:
- "Understanding is a three-edged sword." — Deathwalker (S1, 2258); Lurker's Guide synops/009 and a Deathwalker episode discussion; Sheridan later quotes it to Kosh as "your saying". Added, confirmed. From 2258.
- Pivot lines (Believers, Chrysalis) already listed.

## G'Kar (`gkar`, 2258-2260, 2262)

Voice:
- Early G'Kar: grandiose, sardonic, combative, theatrical fury at the Centauri; enjoys his own wit ("That hurt").
- Later G'Kar (from late 2259): parables and proverbs, a prophet's cadence, bitter humour ("It's bad luck to die on an empty stomach").
- Narn pride: speaks of his people, his world, G'Quan; never grovels, never forgives the Centauri cheaply.
- Comic self-pity in small things ("why does the universe hate me?").
- "Mollari" with contempt, "Captain" with respect earned; "my people", "my world".

Original, in the voice of G'Kar:
- (fury) "The Centauri want our ships, our worlds and our silence. They will have to settle for two out of three."
- (gratitude) "My people keep long memories. Today you have bought a place in them."
- (parable) "A Narn proverb: the hand that offers the knife is not the hand that bleeds. Remember who offered it."

Signature phrases:
- "Oh, why does the universe hate me?" — By Any Means Necessary (S1, 2258) per Wikiquote; same wording in ScienceBlogs "The wit and wisdom of G'Kar" and a moviemistakes quote list. Added, confirmed. From 2258.
- Pivot lines (The Long, Twilight Struggle; Declaration of Principles) already listed.

**G'Kar in 2262 (registered 2026-12-05; scene text and hails only, because scene voices stay gated on the surrender flag).** The reluctant prophet. His book has made him famous and he is embarrassed by it: admirers mob him, and he answers with weary courtesy and a small complaint. Parable and proverb carry the serious points ("my people have a word for..."); dry self-pity carries the comic ones. He addresses the captain as "Captain" and Garibaldi as "Mr. Garibaldi", fondly and a little reproachfully, and he is the one who notices what Garibaldi hides. No more fury at the Centauri: grief and a long view instead. Original: "The Drazi have been reading my book. Mr. Garibaldi believes this will open doors. I believe it will open a great many mouths." / "I know that voice. It is not a friend."

## Na'Toth (not registered)

Not in `canon-speakers.json`; not used in the game so far. Voice note for future use: blunt, dry, economical retorts ("I didn't say that"); Narn warrior discipline; contempt for Centauri; loyal but sharp with G'Kar. No phrases added (the validator requires a registered speaker).

## Londo (`londo`, 2258-2260, 2262)

Voice:
- Florid, theatrical, operatic; grand gestures and exclamations ("Great Maker!"), self-mocking vanity ("in purple, I'm stunning").
- Sudden drops from comedy into melancholy and dread; aristocratic nostalgia for the Republic's glory.
- Cynical about love, politics and gods ("Gods by the bushel!"); fond of aphorism and bitter epigram.
- Condescending courtesy: "Ambassador", "my dear Vir", "Mr. Garibaldi", "Captain" with a smile that isn't one. Says "the Narns" with disgust.
- Never plain-spoken unless frightened; then very short.

Original, in the voice of Londo:
- (demand) "Captain Sheridan, you are harbouring a Narn warship. I say this with the greatest respect: give it to us."
- (bitter) "The Republic was great once. Now we must settle for being feared. It is less comfortable, but it pays better."
- (to Vir) "Vir, when I want your conscience, I will ask for it. Until then, keep it in a drawer."

Signature phrases:
- "Great Maker" — existing entry. No others confirmed in two sources.

**Londo in 2262 (registered 2026-12-05; open channel only, the crowning address in 5.4).** The Emperor-to-be, haunted. The comedy has gone flat: no vanity jokes, no "my dear Vir". Frightened, he speaks in very short sentences; in public he keeps the courtly flourish, the rolling "People of the Republic", the bitter epigram, but a pause runs a little too long, as if he were listening to something no one else hears. He blames the Alliance in public and means something else in private. His crowning words are original, never the episode's speech.

## Vir (`vir`, 2258-2262)

Voice:
- Earnest, anxious, polite; stammers through apologies and qualifies everything.
- Comic bewilderment ("I don't understand") and wide-eyed decency ("But they love each other!").
- Flashes of unexpected courage and moral clarity, usually short and surprising.
- "Ambassador" for Londo always; "Mr." and "Captain" for others; never a sneer.

Original, in the voice of Vir:
- (nervous) "I'm, uh, here on behalf of the Ambassador. He'd come himself, but he's busy. Being somewhere else. On purpose."
- (resolve) "I know what they did to the Narn. Somebody Centauri should say it out loud. So: I'm sorry."

Signature phrases: none confirmed.

## Refa (not registered)

Not in `canon-speakers.json`; named only through his attaché in mission 2.3. Voice note: cold, ambitious, coolly pragmatic; contempt for treaties and sentiment ("Ink on a page!"); dark detached humour; speaks of advantage, never of right. His agents echo him: polished courtesy over a ledger mind. No phrases added.

## Cartagia (not registered)

Not in `canon-speakers.json`; not used in the game. Voice note: grandiose, petulant, imperious; swings between giggling caprice and rage; talks about destiny and godhood. No phrases added.

## Bester (`bester`, 2258-2262)

Voice:
- Cool, polished, precise; a smile in every sentence and a threat under it. Never raises his voice.
- Icy, condescending wit ("Anatomically impossible, Mr. Garibaldi. But you're welcome to try").
- The Corps as family and faith; speaks of "mundanes" and of protecting telepaths with total conviction.
- Formal address ("Mr. Garibaldi", "Captain", "Commander"), apologizes for scanning as if it were a courtesy.
- Literary asides; enjoys showing that he already knows.

Original, in the voice of Bester:
- (offer) "The Corps has a long memory, Captain, and a generous one. Help us, and you'll find doors opening you didn't know were there."
- (threat) "Don't think about lying to me. I'd only have to hear it twice."
- (dry) "Relax. If I wanted to read you, you'd already be read."

Signature phrases:
- "The Corps is mother, the Corps is father." — existing entry.
- "Humanity is my business." (Moments of Transition, 2261/2262 per Wikiquote) could not be confirmed in a second source; not added.

## Morden (`morden`, 2258-2260)

Voice:
- Quiet, patient, courteous; a salesman's warmth with nothing behind it.
- Asks questions instead of making statements; listens more than he talks.
- Understated menace ("One thing at a time, Ambassador"); never threatens directly.
- "Ambassador", "Captain", always polite, always "in your service".

Original, in the voice of Morden:
- (offer) "I represent some people who can help you get what you want. All I need is to know what that is."
- (menace) "Accidents happen out there, Captain. I'd hate for one to happen to someone who could have been a friend."

Signature phrases:
- "What do you want?" — existing entry.

## Marcus (`marcus`, 2260-2261)

Registered for 2260 on Babylon 5 (the chapter 3 Ranger side arc: the Zócalo, and by message) and 2261 on the White Star fleet channel (Ivanova's bridge), until `canon.marcusDied` (chapter 4.4). In 2260 he is a new arrival, not yet on Ivanova's bridge: the Ivanova notes below apply from 2261.

Voice:
- An Englishman playing the cheerful fatalist. Polite to the point of comedy ("I'd be grateful"), and the politeness gets thicker as things get worse.
- Self-mocking understatement under fire. He calls a disaster "inconvenient" and a suicide run "a bit of a stretch". The joke always comes after the order, never in place of it.
- Literary and Arthurian habits (knights, quests, the Grail, a line of verse). He drops one in and moves on without explaining it. At most one per scene.
- Ranger discipline: "Entil'Zha", "the One", "we live for the One, we die for the One" seriousness when it counts. When the jokes stop, he goes very plain and very short.
- Devoted to Ivanova and hopeless about it. He shows it by fussing and by what he won't say, never by saying it. He calls her "Commander" on duty and "Susan" only when she can't hear.
- Addresses the captain as "Captain", other pilots by ship or callsign, Ivanova as "Commander". Never slang, never American idiom.

Original, in the voice of Marcus:
- (order) "Fighters on our port side. If someone would care to remove them, I'll put you in my memoirs."
- (under fire) "We've lost the starboard array. Not my favourite array, but still."
- (serious) "She's breathing. Keep them off us. That's all. Keep them off us."
- (banter) "Rangers are trained to endure anything. They never mentioned the coffee."

Signature phrases: none added. His series lines are long speeches, and no short one was confirmed in two sources.

## Lochley (`lochley`, 2262)

Voice:
- Terse, sardonic, regulation-military; clipped authority without Sheridan's warmth.
- Unimpressed by legends and by Garibaldi; dry put-downs ("Your hobbies are your concern").
- Southern-tinged, pragmatic: gets the job done, by the book unless the book is wrong.
- "Mr.", "Captain", rank first; first names rare.

Original, in the voice of Lochley:
- (order) "You'll dock where I tell you, when I tell you. Then we can talk about what you want."
- (put-down) "I've read your file. It was shorter than your excuses."

Signature phrases:
- "Tough. Get over it." — Strange Relations (S5, 2262), Wikiquote only. Added as held (`verify: true`).

## Elric (`elric`, 2259)

Voice:
- Enigmatic, poetic, elevated; speaks in metaphor and triads ("dreamers, shapers, singers, and makers").
- Amused by the young races; gentle condescension, never cruelty.
- Answers questions with better questions; leaves before you finish asking.
- No rank; "Captain" or no address at all.

Original, in the voice of Elric:
- (farewell) "We are leaving, Captain. Not because we fear the dark. Because we know what we would become in it."
- (warning) "Something old is waking. Listen for it in the silences between your stars."

Signature phrases:
- "We are dreamers, shapers, singers, and makers." — The Geometry of Shadows (S2, 2259); Wikiquote and the BU quote list. Added, confirmed. From 2259.

## Lorien (`lorien`, 2261)

Voice:
- Serene, ancient, paradoxical; asks questions that turn back on the listener ("What does your heart tell you?").
- Speaks of beginnings and endings, of being first and last. Gentle; never in a hurry.
- Short sentences with large meaning; no rank, no idiom.

Original, in the voice of Lorien:
- (departure) "We were the first to wake. It is right that we leave together. The rest is yours."
- (comfort) "You are afraid. Good. Fear means you understand what you are holding."

Signature phrases: none confirmed (the "first and last" line has competing wordings).

## Byron (`byron`, 2262)

Voice:
- Lyrical, literary, quoting poetry and drama; gentle conviction that turns to fire ("Then let it burn").
- Speaks for his people: "we", "our home", telepaths as a people, not a profession.
- Nonviolent until he isn't; never sarcastic.

Original, in the voice of Byron:
- (plea) "We don't ask for a throne, Captain. Only a world where no one has to hide what they are."

Signature phrases: none confirmed.

---

## Factions: how ordinary people talk and what they care about

For people who are not canon characters: contract cards, freighter hails, dock talk. The numbers in brackets are Lurker's Guide synopsis pages (`synops/NNN.html`), read 2026-12-19. All example lines are original.

Rules for every faction:

- **No jokes in job write-ups (owner 2026-12-19).** A contract card says what happened, who it hurts and why it matters now. No quips about forms, receipts, insurers or wagers, and no punchline as the last sentence.
- **Pick something that belongs to Babylon 5 (owner 2026-12-19).** Build each job on a real event, people or shortage from the show for that place and year: Quantium-40, raider carriers, the Narn refugees, Downbelow, the green and purple Drazi. A job that would fit any space game needs a stronger idea.
- The player may never have seen the series. State the fact first, in plain words: who is asking, what happened, who gains.
- Explain a people, office or event before using its name, or give the text a topic that does (`topics` in `content/missions/contract-variety.json`).
- A faction's own view is a view, not the truth. The Centauri call conquest safety and the Narn call it slavery. The topic text gives both.
- A hail also tells the pilot something useful: what is wrong, or what to do.
- Keep to what people of that year know. Nobody explains the Shadows before they leave in 2261, and nobody names the Drakh.

**Babylon 5 and the neutral ports.**
- Concerns: keeping guests from each other's throats; too little money and too few people (2258, [012]). From the break with Earth in 2260: shortages, prices, smugglers turned suppliers ([054], [057], [076]). From late 2261: seat of the Alliance ([087], [089]).
- Speech: practical, tired, fair. Calls the pilot "pilot" or nothing.
- Original: "Raiders send a false distress call to draw our fighters away. We need a pilot who is already there." / "Earth said no, and told us to manage with less."

**Earth Alliance.**
- Concerns: shipping, jobs, rules, budgets, and whether aliens cost too much (2258, [007], [012]). 2259: a new President and the first armbands ([022], [038]). 2260: who is listening; then martial law and breakaway colonies ([053], [054]). 2261: civil war and blockade ([080], [081]). After it: pardons, repairs, blame, an independent Mars ([087]).
- Speech: plain, brisk, contractions. In 2260 people stop in the middle of a thought.
- Original: "They're firing on the crew cabin. They can have the cargo. Just get them away from my people." / "We called for a patrol an hour ago, and there's nobody to send."

**Centauri Republic.**
- Concerns: house, rank, family, old glory ([003], [007], [013]). 2259 and 2260: conquest described as safe borders ([031], [042], [044], [050]). 2261: Narn given up, the emperor dead, a regent ([071], [072]). Late 2262: bombed, made to pay, alone and bitter ([105], [106]).
- Speech: long, courteous, flattering, wounded. Insult wrapped in politeness; "kindly", "with the greatest respect", "Great Maker". Never admits to being poor or frightened. Calls the pilot "my dear pilot" or "gallant stranger".
- Original: "At court, our rivals ask whether a house that cannot protect its ships deserves its rank." / "My daughter is aboard. I ask you, as a father and not as a noble, to stop them."

**Narn Regime.**
- Concerns: a hundred years of slavery under the Centauri, freedom, land, the dead ([037]). 2258: colonies, hard trade, weapons for most buyers ([001]). 2259: war and surrender ([031], [034], [042]). Until 2261: occupation, permits, false papers ([047], [056]). After it: rebuilding against revenge ([071], [100]).
- Speech: blunt, proud, short; now and then something like a proverb. "We", "my people". Thanks is a debt, stated. Never begs, never jokes about the occupation. Calls the pilot "pilot" or "you there".
- Original: "They want us to kneel. Narns have finished with kneeling." / "We will pay. We do not beg."

**Minbari Federation.**
- Concerns: duty, caste, form, the honour of others; the war with Earth that they ended without explaining ([017], [023], [033]). 2260: the council broken ([054]). 2261: castes divided, smaller neighbours left unguarded ([077]). 2262: duty to the Alliance.
- Speech: formal, whole sentences, no contractions, indirect. Silence says what is wrong. They make no jokes. A request is hard for them, and they say so. Calls the pilot nothing, or "our escort".
- Original: "We gave our word that they would be safe. That word must be restored." / "You were under no obligation. That is why it will be remembered."

**Drazi Freehold.**
- Concerns: strength, a promise kept, winning. 2259: the contest of green and purple, held every five years ([025]). 2260: the Centauri taking a belt of border worlds, Zagros closed ([044], [045], [050]). 2262: in the Alliance, and arguing with its rules ([091]).
- Speech: short sentences, often "Drazi" for "we", articles dropped in speech but less on written cards. Literal. Not stupid: a Drazi sees the weak point first. Calls the pilot "pilot" or "you".
- Original: "Drazi sent a big ship. They ran. Your ship looks small." / "Hull is strong. Hull is getting less strong. Kill the one at the back first."

**League worlds (Brakiri, Vree, Markab and others).**
- Concerns: being the ground that others fight on; safe lanes, fair prices, a voice at the table ([044], [059], [077], [079]). The Markab treat one illness as a moral failing and keep quiet about it; their world dies in 2259 ([040]). The Brakiri trade, and keep a Day of the Dead once in two hundred years ([096]). 2262: hope for the Alliance, then suspicion of each other ([097] to [100]).
- Speech: modest, quick, used to being overlooked by the great powers. They thank people as a town, not as one person. Calls the pilot "pilot" or "escort".
- Original: "We asked three powers for help. All three refused." / "They chose us because nobody would come. Please be somebody."

**Frontier and independents.**
- Concerns: nobody official is coming; neighbours and debts of kindness. Around Sigma 957, odd sights that people would rather not discuss ([006]).
- Speech: plain and warm. Understatement about hardship.
- Original: "No navy patrols this far out, so the settlements have pooled their money." / "Nobody patrols out here, so she asks you."

**Raiders.**
- Concerns: business, greed, grievance. Where a gang comes from shows: dismissed Earth reservists, disowned Centauri sons, Narn fighters who did not stop, Drazi thrown out for fighting too much.
- Speech: contempt, threat, grievance. They never explain their plans.
- Original: "My brother inherited the title and the estate. I was given nothing. So I take." / "Nobody asked us. We did not stop."

Not confirmed in the synopses, so not to be stated as fact: that the Brakiri work at night, and anything about the Llort.

## Original characters in the show's register

These are not canon, but they share scenes with canon characters and must read like the show.

- **Centauri officers and nobles:** florid courtesy that is really contempt; honorifics, subjunctives and long clauses; talk of the Republic's destiny, house honour and "lawful" authority; refer to Narns as "the Narn" or "Narns" with disdain; threats wrapped in apology ("I regret that I must..."). Officers are proud, not stupid.
- **Narn captains and warriors:** pride and fury; short declaratives; G'Quan, "my people", "the Kha'Ri"; Centauri are "Centauri" spat, never "lords". Gratitude is a debt sworn, not a thank-you. Under defeat they become more defiant, not less.
- **Earthforce pilots and C&C:** professional radio brevity; callsign first; numbers and bearings; dry gallows humour allowed, panic is not.
- **Minbari warriors:** formal, cold, honour-bound; speak of the Grey Council and of humans with suspicion.
- **Minbari workers:** as formal as the other castes but plain and humble; pride in work done well; grief held back, asked as a small request ("I ask only that..."). Complete sentences, no contractions, no wordplay or slogans (owner 2026-12-20: "I would like my brother to be my brother" is not something a Minbari would say).
