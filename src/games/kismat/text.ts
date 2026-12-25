/** Kismat — every word the hero can write. In the lines: %m monster, %i thing, %t town, %n number, %p pet,
 *  %w weapon, %q quest, %s skill, %v what was whispered, %k someone met on the road, %r rival. */
const L = (s: string) => s.trim().split('\n').map((q) => q.trim()).filter(Boolean);

export const NAMES = L(`Bholu the Punctual
Champa of Platform Nine
Ravi Almost-Brave
Munni Thunderfoot
Gopal the Unasked
Tara Two-Umbrellas
Bunty the Well-Meaning
Noor of the Long Lunch
Chhotu the Considerable
Meera Mapless
Pappu the Alphabetical
Farida Firefinger
Lallan the Late
Zoya of the Loud Shoes
Tenzin Half-a-Plan
Savitri the Unbothered
Joseph of the Third Attempt
Gudiya Goatfriend
Kabir the Provisional
Imli the Sour`);
export const MOTTOS = L(`I was told there would be snacks.
Fortune favours the well rested.
Forward, but not too fast.
Somebody has to.
It looked closer on the map.
Ask me tomorrow.
Never late, only suspenseful.
Technically undefeated.`);
/** towns by distance from the start of the road */
export const TOWNS: [number, string][] = [[0, 'Chaipur'], [7, 'Aaramgarh'], [13, 'Dhakkapur'], [19, 'Bhoolgaon'], [26, 'Pakodabad'], [33, 'Wrong Turn'], [40, 'Jaldibad'], [48, 'Lower Upper Colony'], [56, 'Kal-Aana'], [65, 'Sannata'], [74, 'Platform Zero'], [84, 'Thanda Matka'], [95, 'Behind-the-Hill'], [107, 'Last But One'], [120, 'Last Stop']];

/** name | body: blob bat snake beast ghost bug bird golem plant paper | hue */
export const MONSTERS = L(`Overconfident Pigeon|bird|210
Damp Umbrella|bat|230
Left Sock Thief|blob|300
Goat with an Agenda|beast|40
Midnight Mosquito|bug|350
Mildly Haunted Bucket|ghost|190
Potted Plant, Escaped|plant|110
Unpaid Bill|paper|50
Three-Legged Table|golem|28
Puddle of Unknown Depth|blob|205
Queue Jumper|beast|10
Buffering Serpent|snake|160
Squeaky Hinge|bug|45
Lukewarm Ghost|ghost|20
Form 27-B|paper|55
Pothole Crocodile|snake|95
Monday Morning|ghost|225
Twice-Boiled Potato Golem|golem|42
Banyan Bandit|plant|80
Cousin of a Dragon|snake|5
Thorny Compliment|plant|330
Moth of Bad Reviews|bat|35
Rickshaw Rhino|beast|180
Hiccuping Owl|bird|30
Sticky Label|paper|12
Wi-Fi Ghost|ghost|170
Lost Property Beast|beast|265
Kite String Spider|bug|285
Leftover Curry|blob|25
Clock That Runs Backwards|golem|60
Nervous Vulture|bird|0
Knotted Garden Hose|snake|125
Terms and Conditions|paper|215
Humming Hornet|bug|48
Tax on Umbrellas|bat|200
Very Small Print|bug|0
Sleepwalking Elephant|beast|240
Cactus, Personally Offended|plant|140
Borrowed Lawnmower|golem|120
Echo Without an Owner|ghost|280
Jelly of Principle|blob|330
Unreturned Library Book|paper|290
Fog with Teeth|ghost|205
Weekend Werewolf|beast|25
Staircase Snake|snake|40
Rooster of Four a.m.|bird|15
Boulder on Holiday|golem|210
Bat out of Business Hours|bat|265
Swamp Accountant|plant|70
Slightly Larger Pigeon|bird|205`);
export const BOSSES = L(`Landlord Himself|golem|0
Grand Queue|snake|280
Last Word|paper|0
King of the Weevils|bug|90
Lady Monsoon's Umbrella|bat|195
Original Pothole|blob|25
General Delay|ghost|350
Banyan That Says No|plant|100`);

export const THINGS = L(`a ticket to yesterday's show
one optimistic sock
half a map (the wrong half)
a spare moustache
an empty jar marked FULL
a button with authority
a kite with trust issues
two left slippers
a whistle only cats can hear
a slightly used wish
the lid of something
a jar of fresh air, expired
a mango stone with ambitions
a key to nothing in particular
a very short ladder
a recipe for toast
the second half of a proverb
a compass that points at lunch
a medal for taking part
a bell without the ding
a spoon of destiny
an invitation, unsigned
a bag of assorted corners
a flute full of sand
three grains of famous rice
a brass elephant, cross-eyed
a receipt for a cloud
a candle that is afraid of the dark
an alarm clock that whispers
a hat for a much larger head
a postcard from here
a box of loose ends
a tamed doorknob
a monocle for the third eye
an umbrella skeleton
some string, historic
a tooth, not mine
a map of the moon's back garden
a paperweight in love with a paper
a portrait of a potato
a clean handkerchief (rare)
a stamp worth almost something
a cork from a bottled ship
a mirror that is running late
a coupon for more coupons
a stone that looks like a stone
a pickle older than me
a letter that begins with "Finally"`);
/** things that do something when Fate uses them: name | effect */
export const WONDERS = L(`a glass of cutting chai|heal
a firecracker in a gift box|bang
a lucky brick, unlaid|brick
a self-folding map|town
a book: How to Win by Accident|xp
a piggy bank that oinks back|coins
a tiffin packed by someone's grandmother|feast
a whistle that calls trouble|boss
a letter of recommendation|quest
a tuning fork for friendship|pet`);

/** gear by slot; the further down the list, the better */
export const SLOTS = ['weapon', 'shield', 'head', 'body', 'hands', 'feet', 'charm'] as const;
export const GEAR: Record<(typeof SLOTS)[number], string[]> = {
  weapon: L(`rolled-up newspaper
ladle
badminton racket
bicycle pump
umbrella of mild justice
rolling pin
cricket bat, unsigned
broom of sweeping gestures
hockey stick
sword (mostly handle)
sharpened wit
oar without a boat
sword with instructions
lightning rod, pointed
sword of the third shelf
the sharp end of an argument`),
  shield: L(`tray
pot lid
schoolbag
carrom board
ironing board
half a door
no-parking sign
shield, one owner
the whole door
wall, portable`),
  head: L(`paper hat
woollen cap, itchy
saucepan
cycle helmet
helmet with a view
turban of good intentions
crown, plastic
helmet, haunted by a hairdresser`),
  body: L(`raincoat
two sweaters
quilted waistcoat
armour made of tins
chain mail (unopened)
coat of several arms
breastplate with pockets
armour, dry clean only`),
  hands: L(`oven gloves
bandages
wicketkeeping gloves
gloves of firm handshakes
gauntlets, matching
gloves that know karate`),
  feet: L(`slippers
gumboots
borrowed shoes
running shoes, walking pace
boots of sensible striding
boots that remember the way`),
  charm: L(`lucky thread
lemon and seven chillies
bus pass
four-leaf paan
medallion of maybe
ring of truth (engaged)
eye of the needle`),
};
export const SKILLS = L(`Dramatic Pause
Triple Sneeze
Elbow of the Ancients
Unblinking Stare
Running in Circles
Loud Counting
The Slow Clap
Tactical Nap
Umbrella Fan Dance
Yesterday's Kick
Whirling Tiffin
Polite Headbutt
The Wrong Foot
Thunder Yawn`);
/** animals that may come along: name | body colour */
export const PETS = L(`street dog of noble birth|#c98a4b
mongoose|#a07a4a
retired racing camel (small)|#d8b06a
one-eyed cat|#4d4d5a
goose|#f3f0e6
baby yak|#5b4636
hedgehog|#8a6a4e
suspicious duck|#e9c94f`);
export const PETNAMES = L(`Laddu\nMishti\nSheru\nBiscuit\nJugnu\nMotu\nRaja\nPhulka\nToffee\nGolu`);
export const RIVALS = L(`Dhanno the Disputed
Sir Rahul of the Return Ticket
Bijli Backhand
Old Man Speedy
Kamala the Second Opinion
Vikram Without Whom
Chanda Moonlighter
Raju the Refundable
Begum Battery
Tashi Tumbledown
The Masked Librarian
Leela Last-Word`);
export const PEOPLE = L(`a retired ferryman
a woman selling one very good carrot
two tax inspectors on a tandem
a boy with eleven kites
a philosopher up a tree
a wedding band with no wedding
a postman walking backwards
a potter who only makes lids
an astrologer who asked me the time
a poet between rhymes
a tired tightrope walker
a surveyor who had lost his line`);

export const QUESTS = L(`return a borrowed ladder to a giant
find out who rings the school bell at night
persuade a river to use the bridge
deliver a sealed letter marked NOT URGENT
teach a ghost to knock
win an argument with an echo
buy a left-handed kite
find the other end of a very long queue
count the steps of the old stepwell again
measure the shadow of a cloud
collect a debt from a scarecrow
learn the true name of the village dog
bring back the monsoon's umbrella
guard an empty cupboard until Tuesday
find a needle, then hide it better
wake the sleeping sentry without waking the sentry
carry a cake across a battlefield
catch the four a.m. rooster
ask the mountain to move a little
fix the squeak in the northern gate
find the owner of a very large shoe
taste a famous soup and look surprised
borrow sugar from the enemy
paint the milestones, both sides
retrieve a cricket ball from a witch's garden
judge a contest between two onions
stand in for a statue on its day off
deliver a mango before it is ripe
find out what the frogs are planning
translate a sneeze
carry a candle to the lighthouse
apologise to a bee
escort a wheelbarrow of feathers against the wind
find the missing page of the missing book
return a smile to its owner
bury a hatchet, then remember where
get three wise men to agree on lunch
polish the moon's reflection
sell a comb to a coconut
find a quiet place for a brass band
prove that the bridge exists
bring news of nothing to the capital
rescue a goat that does not want to be rescued
untie a knot older than the rope
sit an examination for a friend's nephew
check whether the desert has an end
chase a rumour to its nest
light every lamp on Seven Lamp Street, there are nine
replace the 'the' in an ancient text
bring back the last train, or at least its whistle`);
export const EPIC = L(`save the kingdom from the wrong hero
find the road that goes to the sea and back
stop the clock that eats Sundays
bring the four winds to one table
learn why the mountain is laughing`);

export const LINES = {
  road: L(`Walked. It was mostly uphill, in both directions.
Asked a milestone for advice. It said %n. I think that means yes.
Found a perfectly good stick. Named it. Lost it. The day is ruined.
A cloud followed me for an hour. I pretended to know the way.
I have been humming the same tune since morning and I do not know the ending.
Overtaken by a snail. In my defence, it had a head start.
The road forked. I took the middle.
Ate a guava. It had a tenant.
I practised my victory speech on a buffalo. It walked off before the thank-yous.
Met %k. We agreed about the weather and parted as friends.
Met %k, who gave me directions. They were very good directions, to somewhere else.
Shook my boots out. Found sand, a coin and a smaller boot.
A signboard said "Shortcut". Four hours later I met the same signboard.
Today I was brave twice before breakfast, both times about the breakfast.
Counted my steps up to %n, then a bird said something.
Someone has painted eyes on that rock. I hope someone has painted eyes on that rock.
Crossed a bridge. The troll was at lunch and had left an honesty box.
I waved at a scarecrow. It waved back. I am walking faster now.
There is a hole in my pocket. On the bright side, I have never had so much leg room.
Sang to keep the spirits away. It works. It also keeps the birds away.
I think %w is getting heavier, or I am getting tireder.
A child asked if I was a real hero. I said yes. She asked for a second opinion.
Took a nap under a banyan. Woke up under a different banyan.
Helped an ant carry a crumb. It insisted on paying.
Wrote "I was here" on a wall. Someone had already written "So what?"
My shadow keeps getting ahead of me. No discipline.
Bought chai from a man who said it was life-changing. It was chai.
The wind took my hat for a walk. We are no longer speaking, the wind and I.
I asked the well for a wish. It asked for the coin first. Fair.
Practised looking into the distance. The distance looked away first.`),
  night: L(`The stars are out. I counted them. There is one missing.
Something is snoring in that bush. Politely, I tiptoed.
Night. Everything that was a tree is now a person, watching.
An owl asked "Who?" I have been thinking about it ever since.
I walk better at night, because I cannot see how far it is.
The moon and I have an understanding. It lights the road and I do not mention the craters.`),
  rain: L(`Rain. The road has become a suggestion.
My umbrella turned inside out and is now a very good antenna.
Shared a tree with six goats and %k. Nobody spoke.
Rain again. My left boot has frogs. My right boot is jealous.
It is raining so hard that a fish overtook me.
Everything smells of wet earth and pakoras. I forgive the sky.`),
  kind: L(`I helped an old man cross the road. He had been trying to stay on that side. I helped him back.
Gave my lunch to a stray dog. It gave me a look that will last me all week.
Let a caterpillar go first.
Left a coin on a milestone for someone who needs it. I hope it was not me.`),
  grim: L(`I kicked a stone. The stone kicked back. We are even.
Told a flower to mind its own business.
Did not say thank you to a door today. It knows why.
A robin wished me a good morning. I asked for that in writing.`),
  quest: L(`On the way to %q. So far the hardest part is explaining it to people.
Making progress. I now know %n places where it is not.
Asked around about how to %q. Everyone laughed in the same direction. I am following it.
The trail is warm. That may be the chilli.
I have a plan. It has three steps, and two of them are "then".
Found an important clue. It was mine; I dropped it yesterday.
I am closer. I can tell because I am more tired.
Drew a map of what I know so far. It is mostly margins.
An expert told me it cannot be done. Another expert told me it was done last week.
Today I did %n percent of it. Tomorrow I will do the rest, or some of it.
It was easier than it sounded, but it sounded impossible.
%k knew a man who tried to %q. He is now a baker. I am taking notes.`),
  questNew: L(`New task: %q. The pay is "exposure".
A stranger pressed a note into my hand: "%q". And his laundry list. I am doing one of them.
The council has asked me to %q. Everyone else had a dentist's appointment.
I have promised to %q. I should stop promising things before lunch.
Fate has spoken, or it was the man behind me: I must %q.`),
  questDone: L(`Done! I managed to %q. There was applause, or possibly rain on a tin roof. %n coins!
It is finished. I did in fact %q, and nobody is more surprised than me. %n coins.
Task complete. They paid me %n coins and asked me not to do it again.
I did it. The reward was %n coins and a certificate with someone else's name.`),
  meet: L(`%m blocks the road. It has not paid any toll either.
Out of nowhere: %m! Out of nowhere is a dangerous neighbourhood.
%m and I looked at each other. Neither of us had anywhere to be.
A rustle, a shadow, a smell. %m. In that order.
I stepped on something. It was %m. It was not in a forgiving mood.
%m challenged me to a duel. I challenged it to a siesta. It won the toss.`),
  meetBoss: L(`The birds have stopped singing. %m is here, and it is much larger than the rumours.
%m! I have read about it. The book was very short and ended suddenly.`),
  hit: L(`I swung %w with great feeling. −%n for %m.
Surprise! I attacked from the front, where nobody expects it. −%n.
I hit %m where it hurts: in its schedule. −%n.
Two quick blows, and one slow one to show off. −%n.
I shouted "Behind you!" It looked. −%n.
%m paused to think. I did not. −%n.
%w did something I did not know it could do. −%n.
Missed, slipped, fell on %m. It counts. −%n.
A clean hit! I looked around to see who saw. −%n.
I hit it with %w and then with the truth. −%n.`),
  skill: L(`I used %s. Even I was impressed. −%n for %m.
Time for %s! %m asked me to do it again, slower. −%n.
%s! I have been saving that one. −%n.`),
  ow: L(`%m got me right in the plans for this evening. I lose %n.
I blocked with my face. Not a technique I recommend. −%n for me.
%m bit something. I will check later what. −%n.
%m hit me with a low blow and a high opinion of itself. −%n.
I dodged left. So did %m. −%n.
That was my favourite rib. −%n.
%m apologised first, then hit me. −%n.
I saw it coming, and I watched it arrive. −%n.
%m used an argument I could not answer. It was a branch. −%n.`),
  petHit: L(`%p bit %m in the pride. −%n.
%p barked the exact right thing. %m stepped back into a hole. −%n.
While I made a plan, %p made a hole in %m. −%n.`),
  won: L(`%m is defeated! It asked for a rematch in the next life. +%n coins.
Victory! %m left in a hurry and forgot %n coins.
I won. I checked twice. %m had %n coins on it and a photo of its mother.
Down goes %m. I bowed. Nobody clapped, but a leaf fell. +%n coins.
%m gave up and offered me %n coins to keep it between us. I am writing it down anyway.
That is the end of %m. I feel taller. +%n coins.`),
  wonThing: L(`It was carrying %i. It is mine now, by the law of whoever is still standing.
Among its belongings: %i. I have questions, but no one to ask.
I found %i where it fell. Finders are heroes.
It left behind %i. I will treasure it until the next shop.`),
  flee: L(`I retreated. Heroically, and at some speed.
I remembered an appointment in the opposite direction. %m seemed disappointed.
I ran. It is not cowardice if you call it cardio.
I pointed at the sky, said "Look!" and left. Classics are classics.`),
  escaped: L(`%m looked at the time, gasped, and ran off.
%m tripped over its own legend and rolled down the hill. I will count that as half a win.`),
  find: L(`Found %i by the roadside. The roadside did not object.
A crow dropped %i on my head. I kept it. The crow, not so much.
There was %i in a hollow tree. Also a squirrel, who has a lawyer.
Traded a joke for %i. It was a good joke. It was a better deal.`),
  coins: L(`Found %n coins in my other pocket. Rich, and a little ashamed.
Someone tipped me %n coins for standing still. I had fallen asleep.
Won a bet about the weather: %n coins. It was already raining.
%n coins on the road. I looked left, I looked right, I looked innocent.`),
  brick: L(`Found a golden brick! It winked, or the sun did. For the monument.
A golden brick, in the middle of the road. Stubbed my toe on destiny.
Dug up a golden brick. The worms want a commission.`),
  rest: L(`Sitting down. If anyone asks, I am ambushing.
Lit a small fire. It is the only one here who listens.
Bandaged the important parts and told the others a story.
Resting. My feet have filed a complaint and I agree with every point.
Soup. Mostly water, but the water had been near an onion.
Counted my bruises. There is a pattern. It might be a map.
Slept for ten minutes, or for a day. The fire is out and I have a beard, or it is a cat.
Stretched. Something went "click". I am choosing to believe it was a cricket.
Feeling better. Even my shadow is standing up straighter.`),
  tired: L(`I have more holes than shirt. Time to sit down for a while.
Everything hurts, including the parts I left at home. Looking for a place to rest.`),
  toTown: L(`My bag is full of treasures, so I will go and get rid of them. Off to %t.
Heading for %t. They have beds there, and people who have to be nice to you.
The bag is heavier than my principles. Next stop: %t.`),
  town: L(`Arrived in %t. The gate was open, the guard was asleep, the dog was in charge.
%t! The sign says "Welcome". Someone has added a question mark.
Reached %t. A crowd had gathered, but it was for the pakoras.
Walked into %t as if I owned it. Paid the entry fee.`),
  sell: L(`Sold %i for %n coins. The merchant winked. I counted the coins again.
Got %n coins for %i. The shopkeeper says it is just what he was not looking for.
%i: %n coins! I would have taken half. I hope my face did not say so.
Someone actually wanted %i. %n coins. Humanity is a mystery.
Sold %i. %n coins, and a free opinion about my hair.`),
  buy: L(`Bought new gear: %i. The old one asked to be remembered as it was.
%i! It fits as if made for somebody else my size.
Spent %n coins on something new: %i. The merchant wept. I think those were not sad tears.`),
  heal: L(`The town healer looked at me and whistled. %n coins later I can lift both arms.
%n coins for a doctor who said "Hmm" three times. I feel much better.`),
  tavern: L(`Told them at the chai stall about my last fight. In this version there were two of them.
Listened to local gossip. Apparently I am eight feet tall.
Lost at carrom to an old lady. She offered me a rematch and a loan.
Slept in a real bed. It has ruined me for the road.
Spent %n coins at the sweet shop. It was a matter of life and jalebi.
Had my fortune told: "You will meet someone who takes your money." Paid. Impressive.
A tailor offered to mend my cloak. He looked at it for a while and offered to bury it.
Danced at a stranger's wedding. I am now somebody's cousin.
Asked at the notice board for heroic work. They need someone to move a sofa.`),
  leave: L(`Left %t by the front gate, to waving. They were waving at a bus.
Back on the road. %t looks better from behind.
Goodbye, %t. I left a review.`),
  level: L(`Level %n! Something went "ding" inside me. I hope that was it.
I am now level %n. My knees are still level one.
Level %n! I could feel it coming. I thought it was the beans.
Level %n. I tried to look modest. There was no mirror, so I will never know.`),
  learn: L(`I have learned a new move: %s. Practised on a bush. The bush has resigned.
Invented %s by accident. The best techniques are accidents with a name.`),
  dead: L(`Everything went dark, and then very well lit. I think I am dead. The queue is moving.
I seem to have died. %m is taking a bow. It is a bit much.
Well, that was that. I am floating slightly above my own boots.`),
  ghost: L(`Being a ghost is mostly waiting. The magazines here are from another century.
I tried to haunt a tree. It was already taken.
The clerk at the gate asked for two passport photographs. Of whom?
Played cards with the other ghosts. Everyone can see through everyone.
If you are listening, Fate: I would like to speak to the manager. That is you, I believe.`),
  back: L(`I dug myself out. It took hours and nobody helped. I am keeping the shovel.
They sent me back. My papers were not in order.`),
  revived: L(`A warm light, a stern voice, a slap on the back: I live! Thank you, Fate. I take back the thing about the manager.
Alive again! Even my bruises are new. Whoever you are up there, well played.`),
  petFound: L(`After the fight something was sitting on my foot: a %i. It has decided. Its name is %p.
A %i has been following me since the river. I gave up and named it %p.`),
  pet: L(`%p found something dead and is very proud. I said well done. I am a good parent.
%p slept on my face. I dreamed of moustaches.
%p growled at a butterfly for twenty minutes. The butterfly has moved to another province.
Shared my lunch with %p. "Shared" is a word I am using generously.
%p stopped, looked at an empty corner and wagged its tail. Hello, Fate.
Taught %p to sit. It taught me to throw things. We are about even.`),
  petLevel: L(`%p has grown. It now takes up my whole side of the fire.
%p learned a new trick: stealing hats. I have never been so proud.`),
  petLost: L(`%p is hurt. I am carrying it. It weighs as much as a small conscience.`),
  build: L(`Laid %n golden bricks at the monument. It is beginning to look like something. Opinions differ about what.
Worked on the monument. A pigeon has already moved in. %n bricks today.`),
  built: L(`The monument is finished! A stone bench with a view, dedicated to Fate, open to everyone. I sat down first.`),
  bless: L(`A warm glow came over me. Either somebody up there likes me, or I am on fire. I checked. Somebody likes me.
A sunbeam found me in the shade and patted me on the head. I feel looked after.
My wounds closed while I was looking at them. Awkward, but thank you.
Out of a clear sky came a feeling like fresh bread. Thank you, Fate.
The pain stopped as if someone had turned it off. I said thank you to the sky. The sky said nothing, warmly.`),
  blessFight: L(`Light broke through the clouds, straight on to my bruises. %m asked where it could get one.
A kind breeze lifted my arms and %w with them. Fate is on my side, and it brought snacks. +%n.
%m hit me and it tickled. Somebody is looking after me. +%n.`),
  prank: L(`A small cloud came over, rained on exactly me, and left. I have written down its number.
I slipped on a banana skin. There are no bananas here for two hundred miles.
Lightning struck my hat. Only my hat. I hear you, Fate, I hear you.
Something pulled my chair away. I was not sitting on a chair. It still hurt.
A coconut fell on me in the desert. All right, all right.`),
  prankFight: L(`A bolt out of the blue hit %m! −%n. I bowed as if we had rehearsed it.
%m slipped on a banana skin and sat down on a cactus. −%n. Fate has a sense of humour.
A coconut came down from nowhere and rang %m like a bell. −%n.`),
  prankMiss: L(`A bolt out of the blue! It was meant for %m, I am told. My eyebrows disagree. −%n for me.
A banana skin appeared under my foot in the middle of the fight. Whose side are you on? −%n.`),
  hear: L(`A voice from above said "%v". I looked up. It had the decency not to repeat it.
"%v," said the wind. The wind has never been this specific.
I heard a voice: "%v". I asked %k whether they heard it too. They crossed the road.
"%v"? At this hour?
In the bottom of my cup the tea leaves spelled "%v". I ordered another cup to be sure.
"%v." I have written it on my arm in case it becomes important.
Somebody whispered "%v". I nodded wisely. I do that when I have not understood.
A crow said "%v". Clear as anything. Crows never explain.`),
  hearNot: L(`I thought I heard a voice, but it was my stomach.
Somebody up there mumbled. Speak up, please, I am an adventurer, not a bat.`),
  obeyHit: L(`"%v!" said the voice, and my arm agreed before I did. −%n for %m.`),
  obeyRun: L(`"%v," said the voice. It did not have to say it twice. I was already a dot on the horizon.`),
  obeyHeal: L(`"%v," said a voice. So I sat down, had something warm and felt like a new person. +%n.`),
  obeyDig: L(`"%v," said the voice. I dug. I found %i. I also found a worm, who was here first.
The voice said "%v", so I made a hole. In it: %n coins. I left the hole.`),
  obeyDigNothing: L(`"%v," it said. I dug for an hour and found a smaller hole.`),
  obeyDigBoss: L(`"%v," said the voice, so I dug, and something in there said "Do you mind?"`),
  obeyTown: L(`"%v," said the voice, and suddenly I could smell pakoras. Turning towards %t.`),
  obeyQuest: L(`"%v," said the voice, sounding exactly like my mother. I hurried. Good progress.`),
  obeyDrop: L(`"%v," said the voice. Gladly. I will not %q. Someone else can.`),
  obeyBrick: L(`The voice said "%v". I looked under a stone, and there it was: a golden brick!`),
  obeySing: L(`The voice said "%v", so I sang. Two people paid me to stop. +%n coins.`),
  wonder: { heal: 'I drank %i in one go. My ears whistled and my wounds closed.', bang: '%i went off in the right hands: not mine. Whatever was near me is not any more.', brick: '%i began to glow. It was a golden brick all along!', town: '%i folded itself, and me, and unfolded us both in %t.', xp: 'Read %i from the back. I know how it ends now. I feel wiser.', coins: '%i sneezed. %n coins!', feast: 'Opened %i. There were eleven compartments. I will not need to eat for a week.', boss: 'I blew %i. Nothing. Then the ground coughed.', quest: 'I showed %i to everyone. Suddenly doors opened that had been walls.', pet: 'I struck %i, and something small and hopeful came running.' } as Record<string, string>,
  duelStart: L(`Met %r at the crossroads. We both said "This road is mine" at the same moment. Now it is official.`),
  duelHit: L(`I showed %r the business end of %w. −%n.
%r blinked. −%n.
A feint, a sidestep, another feint. I hit %r while still counting. −%n.`),
  duelOw: L(`%r has a good right arm. I know it quite well by now. −%n.
%r did something with the feet. I am still working out what. −%n.
I was admiring the shoes of %r when the rest arrived. −%n.`),
  duelWon: L(`%r bows. I bow lower, mostly because of my back. I won! +%n coins.`),
  duelLost: L(`%r won, was very nice about it, and that is the worst part.`),
  hello: L(`Dear diary. Today I left home to become a hero. I forgot my lunch, went back, and left again.`),
};

/** the newspaper: a page a day, the same for everyone on that day */
export const NEWS = L(`Bridge declared "probably fine" by a man standing well away from it
Lost: one horizon. Last seen in the distance
Annual silence contest ends in uproar
Mayor opens new road; road opens under mayor
Local ghost denies existence
Astrologer surprised by own party
Fog to clear up misunderstandings by noon
Man finds needle, reports missing haystack
Committee on delays postponed
Goat elected, promises to eat red tape
Two moons seen over Bhoolgaon; one was an egg
River asks for directions, is told to follow itself
Oldest tree in the province admits to being two trees
Kite festival cancelled for lack of ground
Librarian wins shouting match in writing
Town clock of Kal-Aana strikes; demands shorter hours
Thief returns stolen umbrella, borrows raincoat
Potato found to resemble another potato
Echo valley closed for repeats
Champion sleeper loses title, does not notice`);
export const OMENS = L(`Avoid anything beginning with the letter you are thinking of.
A tall stranger will ask you to pass something down.
Today is good for beginnings and terrible for soup.
Someone is telling the truth about you. Deny it.
Your lucky number is on the back of something you have thrown away.
Do not trust a bridge that says "trust me".
What you lost is in the pocket you have already checked.
Speak softly today; the furniture is listening.
A journey awaits. It will wait a bit longer.
Good fortune will knock while you are looking for your slippers.`);
/** medals: name | what it counts | three steps */
export const MEDALS: [string, string, [number, number, number], string][] = [['Hunter', 'kills', [25, 250, 2000], 'monsters beaten'], ['Errand Runner', 'quests', [5, 50, 400], 'tasks done'], ['Walker', 'kos', [100, 1500, 12000], 'kos walked'], ['Merchant', 'sold', [40, 500, 5000], 'things sold'], ['Builder', 'bricks', [10, 60, 100], 'golden bricks laid'], ['Regular Ghost', 'deaths', [1, 10, 50], 'times dead'], ['Dreamer', 'naps', [20, 200, 2000], 'rests taken'], ['Good Ear', 'heard', [10, 100, 500], 'whispers followed'], ['Duellist', 'duels', [3, 25, 150], 'duels won'], ['Giant Tamer', 'bosses', [1, 12, 80], 'giants beaten']];
/** words the hero may act on, in English and Hindi */
export const WORDS: [string, string[]][] = [['hit', ['hit', 'fight', 'strike', 'attack', 'beat', 'punch', 'kick', 'lado', 'maro', 'maaro']], ['run', ['run', 'flee', 'escape', 'retreat', 'bhago', 'bhaag']], ['heal', ['heal', 'rest', 'sleep', 'eat', 'drink', 'chai', 'health', 'aram', 'aaram', 'khao', 'so jao']], ['dig', ['dig', 'treasure', 'khodo', 'khazana']], ['town', ['town', 'home', 'return', 'back', 'sell', 'shop', 'ghar', 'wapas', 'becho']], ['drop', ['cancel', 'forget', 'give up', 'chhodo', 'chodo']], ['quest', ['quest', 'task', 'hurry', 'work', 'go on', 'faster', 'kaam', 'jaldi', 'chalo']], ['brick', ['brick', 'build', 'monument', 'gold', 'eent', 'sona']], ['sing', ['sing', 'dance', 'song', 'music', 'gao', 'nacho', 'gaana']]];
/** names that go without "the" */
export const BARE = new Set(['Monday Morning', 'Terms and Conditions', 'Form 27-B', 'Very Small Print', 'Leftover Curry', 'Fog with Teeth', "Lady Monsoon's Umbrella", 'General Delay']);
/** put in front of gear once the list has run out */
export const FINER = L(`sturdy
well-travelled
famous
twice-blessed
museum-grade
unreasonably fine
legendary (self-declared)`);
