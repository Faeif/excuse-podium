# Story bible

Every story of the catalogue is a play: `packages/scenarios/catalog/plays/<id>.json`. This page says how we write them and what makes each one unlike the others.
Check one with `node packages/scenarios/scripts/play.ts check <id>`, read one with `… play.ts all <id>` or `… play.ts read <id> th 7` (one way through; the number is the luck).

## What every play has

1. **Somebody we do not want to hurt.** Being caught is only a rule. The reason to lie well, or to stop lying, is a person.
2. **Every lie has a price, and comes back.** What is said in scene 2 is quoted, misquoted or held up in scene 7.
3. **One object travels.** Seen early as a joke or a detail, understood at the end.
4. **The player finds out.** At least three clues to the heart of it, of different kinds. No button, narrator or character announces the surprise before it is found.
5. **Routine before the blow.** One warm, slow, ordinary scene (cooking, waiting, mending) in which we grow fond of the person. The tears are earned there.
6. **Good, bad, good.** The mood turns at least three times. A joke goes just before the blow, never just after it.
7. **The last line ends.** A picture or a plain sentence. No "…to be continued", no moral.

Branch and come back: the ways part for a scene or two and meet again at the big moments, and what was chosen is remembered (`when`, `needs`, meters) and spoken about. Take the build of a famous story if it helps; never its names, lines, characters or a scene somebody would recognise.

## Answers worth pressing

- Each option is a whole little excuse that makes the player grin, in their own voice, different in kind: a sweet one, a cheeky one, a dangerous one, the plain truth. Never three strengths of the same idea, never "tell the truth / lie / keep quiet".
- Show attitude, not outcome. The player should want to know what happens if they say it.
- The reply answers the very words that were said. The best joke of the scene is often the reply.
- `say` (speaking freely) belongs where there is something to win from somebody: the prompt shows what they are waiting for.
- Every scene ends on a question somebody would stay up for.

## The stories

`shape` is how it is built; no two neighbours share one. `heart` is what it is about. `object` is what travels.

### Stories in parts

Part two opens only after part one, with an opening for each of its endings. The people carry over, so a later part may only follow a story whose characters it shares.

| Part one | Part two | Part three |
|---|---|---|
| `dorm-night` | `s10-food-court-tissue-claim` | `s10-condo-secret-cat` |
| `office-meeting` | `s04-rooftop-headhunter-whistleblower` | |
| `s02-rainy-cafe-anonymous-notes` | `s09-rainy-bus-stop-no-show` | |
| `s02-airport-forgotten-birthday` | `s09-last-call-gate-c9` | |
| `s06-river-spirit-foam-krathong` | `s09-loy-krathong-wish-paper` | |
| `s04-interview-receptionist-ceo` | `s04-exit-interview-fake-offer` | `s09-flood-wfh-hero`, then part four `s07-island-ration-sabotage` |
| `s02-wedding-crash-emergency-best-man` | `s10-wedding-envelope-hundred` | |
| `s08-fake-dentist-son-in-law` | `s10-dentist-floss-lie` | `s07-cinema-spoiler-tribunal` |
| `s06-temple-monk-fake-medium` | `s10-temple-fair-dart-rig` | `s09-road-trip-ghost-booking` |
| `s08-khaosan-sister-sighting` | `s04-sick-day-football-referee` | `s10-fake-sick-leave-ward`, then part four `s04-wfh-beach-boss-same-flight`, then part five `s04-year-end-raffle-rigged` |
| `s01-alien-transfer-student` | `s03-freshy-night-code-senior` | |
| `s02-rooftop-mookata-overtime-lie` | `s07-hidden-camera-food-critic` | |
| `s08-werewolf-cafe-betrayal` | `s07-alliance-mic-betrayal` | |

| Story | Shape | Heart | Object | Leads to |
|---|---|---|---|---|
| `s01-summoned-rider-hero` | Delivery run: every scene is a stop on one route through the castle, each with something to hand over | The king never eats with anyone; the order really was his: somebody finally sends him dinner | the heat bag with one box still warm | `s08-foodcourt-crush-squad` |
| `s01-chopstick-wand-exam` | Exam with three rooms, any order; the same spell works differently on each examiner | Grandpa at the noodle stall failed this school fifty years ago with the same chopsticks | a pair of chopsticks, one shorter | `s10-floating-market-boat-bargain` |
| `s01-mecha-pilot-snack-run` | Real-time phone call between cockpit, shop and headquarters | The monster is lost, queues politely, and has nobody who knows what it likes | two sausages on sticks | `s09-asok-rush-hour-tote` |
| `s01-tournament-fake-power-up` | Tournament ladder upside down: every opponent begs you to win | The champion wants to lose once and go home | the champion's untied belt | `s08-werewolf-cafe-betrayal` |
| `s01-magical-idol-zipper` | Backstage farce: doors, costumes, 7 minutes to the encore | The quiet member has mended everybody's costume for years and never once stood in the light | a safety pin | `s10-reunion-karaoke-star` |
| `s01-friendship-power-mookata` | Rashomon round a hot pan: four versions of the same battle | Everybody else ran away too; all of them are ashamed alone | the group photo with somebody cut off at the edge | `s03-warden-raid-mookata` |
| `s01-retired-demon-lord-tavern` | You are the one in hiding; the heroes are guests, and one has known all along | The hero comes every year on the day he "killed" you, to drink alone to an enemy he misses | the chipped mug nobody else may use | `s09-khaosan-fake-champion` |
| `s01-alien-transfer-student` | Reports home: each scene closes with a report to the mother ship, and the player picks what to tell | You were sent to judge whether humans are worth it; the class covers for you before knowing why | a hair band that hides the antenna | `s03-freshy-night-code-senior` |
| `s01-villainess-engagement-break` | Time loop of one tea party; each round you know more | The prince and the heroine are as trapped in the script as you are | a handkerchief with a tea stain that changes each round | `s05-condo-elevator-alibi` |
| `s01-skipped-training-arc` | Teacher and pupil, the wrong lesson turns out to be the right one | The master is afraid too: he never beat the demon either, and only wants a last coffee | a cup of latte with a crooked heart | `s02-rainy-cafe-anonymous-notes` |
| `s02-rooftop-mookata-overtime-lie` | Two people hiding the same surprise from each other | Each lied about work to buy the other's present, and both sold what the present was for (gift crossing, made new) | a receipt folded very small | `s07-hidden-camera-food-critic` |
| `s02-rainy-cafe-anonymous-notes` | Forty-seven notes: the story jumps between rainy days, told by the notes | The barista has answered every note, on the bottom of the cups you threw away | a jar of notes, and one paper cup | `s09-rainy-bus-stop-no-show` |
| `s02-wedding-crash-emergency-best-man` | A toast in pieces: you collect true things about strangers and build the speech from them | The groom has no friends in the room; that is why nobody noticed | the speech card with one line on it | `s10-wedding-envelope-hundred` |
| `s02-loy-krathong-secret-date` | Chase along the river, always one bridge behind | Mum floated one with the same boy's father's name long ago | the krathong with two names | `s06-river-spirit-foam-krathong` |
| `s02-beach-sunset-surf-jealousy` | You must keep the good secret while losing the person it is for; the player may break it at any time | He (she) learned to swim in secret for the same evening | a ring tied to a surf leash | `s09-road-trip-ghost-booking` |
| `s02-misty-mountain-fake-couple` | Three days, three rules of the contract, broken one after another | The friend answered every question right because none of it was invented | the contract with three clauses | `s08-wedding-imaginary-fiance` |
| `s02-rooftop-bar-fake-durian-heir` | Two tables: upstairs you are rich, downstairs mum sells durian; the player runs between | Mum heard, plays the stranger, and calls you "sir" | the durian knife in mum's apron | `s05-golden-durian-trial` |
| `s02-board-game-cafe-catfish` | A date as a board game: squares, forfeits, a card is drawn each scene | Her profile is a lie as well, a sadder one | a die that always shows six | `s10-gym-bubble-tea-bust` |
| `s02-airport-forgotten-birthday` | Improvised present: five hours, a night shop, whatever can be found | He forgot it himself once: the year his mother died, and has not celebrated since | a cake from a 24-hour shop with a match for a candle | `s09-last-call-gate-c9` |
| `s02-concert-kiss-cam-wrong-couple` | Live stream in reverse: starts with the kiss on the screen, then how it came to it | Granny is the one who wanted to go; you lied to protect her secret | the blinking hair band | `s06-sleeper-train-berth-13` |
| `s03-r301-robot-demo-crash` | The robot replays recorded sentences at the wrong moment; you use them to answer | The professor did read the code, all of it, at night: his comments are in there | the robot's voice memory | `s04-shark-pitch-ai-intern` |
| `s03-warden-raid-mookata` | Hide it: a closed-room farce, one more person under the bed every scene | Auntie smells pork and remembers the girl who cooked in this room and did not come back after the holidays | the fifth pair of chopsticks | `s03-dorm-kitchen-smart-kettle` |
| `s03-exam-hall-palm-notes` | Whispered interrogation with a clock; nobody may speak aloud | The list is mum's, she is beginning to forget, and one item is your own name | the palm list, sweating away line by line | `s08-grandma-dentures-canal` |
| `s03-dorm-kitchen-smart-kettle` | Disaster report: a fire officer reconstructs it backwards, from ceiling to egg | The friend built the kettle so you would eat something hot during exams | an egg timer that keeps ringing | `s03-r301-robot-demo-crash` |
| `s03-canteen-confession-admin` | You are the keeper of everyone's secrets and are asked to give up one | The admin has never posted the one message that was for him/her: it came from the person hunting the admin | the unsent draft on the phone | `s04-reply-all-haircut-roast` |
| `s03-library-whisper-ghost` | Fake ghost meets real one; the whole play in whispers | The old librarian's voice asks for one book to be returned so that she can close | an overdue slip from 1987 | `s06-haunted-school-night-dare` |
| `s03-graduation-gown-mixup` | A speech you are not entitled to; you write it from what people in the queue tell you | The gold medallist stayed away on purpose: nobody came for her | the gown with a name tag sewn by hand | `s02-wedding-crash-emergency-best-man` |
| `s03-sports-day-mascot-head` | Heist: two faculties, two heads, a plan that goes wrong in order | Inside the squid head somebody has been crying | the squid head | `s05-principal-toupee-case` |
| `s03-scholarship-volunteer-hours` | Road trip with the examiner: the truth gets nearer with every kilometre | You were at the temple for 200 hours, not sweeping: you slept there when you had no home | a broom with initials burnt in | `s08-temple-fair-parent-summit` |
| `s03-freshy-night-code-senior` | Detective story in which you look for whoever was kind in your name | The gifts came from the junior's late brother's friend / the shy one who sat beside the junior all year | gift number 52, not yet opened | `s08-fake-guardian-parent-night` |
| `s04-ceo-massage-chair-nap` | Two people who cannot sleep; a night in one office | The chairman bought the chair for his wife; nobody has slept in it since | the chair's remote with one worn button | `s05-hotel-lobby-pink-diamond` |
| `s04-shark-pitch-ai-intern` | Live TV: the player chooses what the "AI" types while being asked if it is a person | People wrote to it at night because someone answered; the intern knows them by name | the intern's list of names | `s07-live-news-hot-mic` |
| `s04-interview-receptionist-ceo` | Three interviews; each interviewer is somebody you met this morning without noticing | The job has been empty since she lost the one who used to argue with her | the visitor's badge with a wrong name | `s04-exit-interview-fake-offer` |
| `s04-reply-all-haircut-roast` | Group chat as the stage: read receipts climb, 1 to 300 | The boss cut it for a daughter in hospital who lost hers | a sticker | `s10-dentist-floss-lie` |
| `s04-q4-deck-cat-memes` | You must present real bad news through cat pictures | The client's cat; the numbers are bad on both sides and nobody dares to say so | slide 14 | `s10-condo-secret-cat` |
| `s04-rooftop-headhunter-whistleblower` | Paranoid thriller with nothing in your hands: everybody thinks you know | The guilty man is relieved: he has waited three years for someone to ask | an empty envelope | `s05-noir-tape-betrayal` |
| `s04-exit-interview-fake-offer` | Poker: three rounds of raising a bluff | HR has a resignation letter of her own in the drawer | two letters, same date | `s09-flood-wfh-hero` |
| `s04-sick-day-football-referee` | A match in two halves with a real injury in between | The boss refereed alone every Saturday because no one ever invited him | the yellow card with something written on it | `s10-fake-sick-leave-ward` |
| `s04-year-end-raffle-rigged` | Whodunit: who wants you to win so badly? | The cleaner who fills the box pays you back for something you do not remember | a ticket in unknown handwriting | `s08-karaoke-bill-escape` |
| `s04-wfh-beach-boss-same-flight` | Two spies on one plane, each knows that the other knows | She has not taken a day off in nine years and does not know how | two pairs of sandals with the same sand | `s02-beach-sunset-surf-jealousy` |
| `s05-golden-durian-trial` | Courtroom comedy: cross-examine squirrels, monks, mothers; objections by voice | The grower cut it himself: the last fruit from his late wife's tree should not be sold | a durian thorn | `s08-sleeper-train-trip-fund` |
| `s05-condo-elevator-alibi` | One night seen by a camera; you walk the building again and compare what each floor heard | The old lady of 17 orders parcels so that somebody will ring | a box the size of a fryer | `s06-2am-store-ghost-customer` |
| `s05-hotel-lobby-pink-diamond` | Classic gathering of suspects with a map: lobby, lift, bar | Ama took it: she wants to see which grandchild looks for her instead of the stone | the stone under the icing | `s01-skipped-training-arc` |
| `s05-noir-tape-betrayal` | Noir, told by a narrator you can contradict | The voice under the folk song is the boss himself | the cassette, side B | `s06-karaoke-ghost-fake-footage` |
| `s05-forensic-glitter-prank` | Glitter spreads: whoever touched whom becomes visible, so everybody's small secrets shine | The head of the lab wears the same glitter: a child's drawing on her desk | glitter | `s07-weather-forecast-prop` |
| `s05-photobomb-small-claims` | Trial of one second of video, frame by frame | In the background of frame 212 someone is saying goodbye | a paused clip | `s07-night-market-spy-mission` |
| `s05-sleeper-train-sticky-rice` | Closed carriage: six passengers, all ate one spoonful each (everyone did it, made new) | The teacher retires tomorrow; the "case" is the farewell she would not ask for | a spoon | `s09-sleeper-train-bunk-swap` |
| `s05-principal-toupee-case` | School detective in short coats: child logic, deadly serious; you are the suspect who becomes the assistant | The principal hid the wig himself and does not know how to appear without it | a black feather | `s03-sports-day-mascot-head` |
| `s05-forty-onigiri-interrogation` | One interrogation room, one officer who plays both; you swap chairs halfway | The rice balls feed cats and somebody who sleeps behind the shop | a rice ball with one bite | `s03-exam-hall-palm-notes` |
| `s05-supreme-excuse-tribunal` | The court reads your real excuses from other stories; the clerk finds the first one you ever told | The judge is your mother and has kept every one of them | the scroll that ends at the kitchen table | `s01-summoned-rider-hero` |
| `s06-condo-floor-13-elevator` | The lift stops at floors that show one evening each of the house's past | The thirteenth floor is where the building keeps what tenants left behind | a food bowl with your name | `s09-moto-taxi-wedding-shortcut` |
| `s06-haunted-school-night-dare` | Tour of seven school legends, crossed off one by one; six are people | The principal plays the saxophone for the pupil who taught it him | a reed in a matchbox | `s01-alien-transfer-student` |
| `s06-dorm-ghost-roll-call` | Roll call: names are read, and each absent one is a small story you must answer for | She was marked absent on the last night, and has been "absent" ever since | the roll book | `s03-library-whisper-ghost` |
| `s06-temple-monk-fake-medium` | Con story that turns: the voices begin to answer rightly | A mother at the front asks only one question and the player has to answer for her son | the lottery slip | `s10-temple-fair-dart-rig` |
| `s06-2am-store-ghost-customer` | Thirty nights on one till roll; same customer, small changes | She buys what her child liked; the child is the district manager | the till roll | `s05-forty-onigiri-interrogation` |
| `s06-hospital-night-escape` | Walking therapy: each stall is an exercise the ghost nurse sets | She lost one patient because he would not walk; you are her last one | the meatball skewer with three left | `s10-pharmacy-awkward-cart` |
| `s06-sleeper-train-berth-13` | Night walk through a train, clue by clue; the model for the others | The bed is booked by the dead girl so that he may sleep | half a photograph | `s06-dorm-ghost-roll-call` |
| `s06-red-envelope-ghost-wedding` | Wedding under protest: you negotiate for a bride who does not want you | Grandfather must accept whom she loves (another girl), across the border of death | the red envelope | `s02-misty-mountain-fake-couple` |
| `s06-river-spirit-foam-krathong` | Bureaucracy of the river: forms, stamps, counters underwater | The spirit counts wishes that sank with the foam; one is yours from childhood | a fine with 1,204 wishes on the back | `s09-loy-krathong-wish-paper` |
| `s06-karaoke-ghost-fake-footage` | Live broadcast in which the ghost can be heard by the player only | She never finished the last verse; nobody asked her name | a request slip for song number 7 | `s01-magical-idol-zipper` |
| `s07-island-ration-sabotage` | Reality show with confessionals: you say one thing on camera and another in camp | The one who ate it gave it to the youngest, who hides being ill | a ladle | `s07-survival-fire-lighter` |
| `s07-live-news-hot-mic` | Broadcast in real time: ad breaks are the only moments to speak freely | The sponsor's drink is her mother's recipe and she has waited for one honest word | the red ON AIR lamp | `s02-concert-kiss-cam-wrong-couple` |
| `s07-buzzer-bluff-million` | Quiz: every question asks about your own life | The quizmaster knows the answers because he was your neighbour / wrote the question for you | the buzzer | `s04-interview-receptionist-ceo` |
| `s07-night-market-spy-mission` | Spy film with meatballs; codewords, tails, a double agent | The rival let you hide it: he wants out of the show to be home for a birthday | a flag that smells of dip | `s08-khaosan-sister-sighting` |
| `s07-cinema-spoiler-tribunal` | You know the ending and must describe a wrong one that is better | The director sits in the audience and has no ending he likes | the last page of a script | `s05-photobomb-small-claims` |
| `s07-green-light-sneeze` | Stillness: choices while nobody may move; everything is in the eyes | The giant doll's operator is lonely inside | a tissue | `s09-songkran-silom-alibi` |
| `s07-weather-forecast-prop` | You forecast people instead of weather | The editor's own mother lives where the flood is going and does not watch TV | the som tam order | `s09-flood-wfh-hero` |
| `s07-survival-fire-lighter` | The more you prove it the worse it gets; seven failed fires | The tough host cannot light one either | a pink lighter | `s01-friendship-power-mookata` |
| `s07-hidden-camera-food-critic` | Blind tasting of memories: each dish is somebody's | The 39-baht rice was made by the cook who was dismissed for its recipe | a plastic spoon | `s01-chopstick-wand-exam` |
| `s07-alliance-mic-betrayal` | Everybody has read the plan; now six people bluff with open cards | The tribe leader wants to be voted out and cannot say so | the message nobody deletes | `s01-retired-demon-lord-tavern` |
| `s08-fake-dentist-son-in-law` | Operation: four steps, each needs a tool, a lie and a steady hand | "Does it hurt?" Nobody has asked the old soldier that; in the end he asks you | a roll of floss | `s10-dentist-floss-lie` |
| `s08-karaoke-bill-escape` | One friend returns per song; each brings back a reason for having gone | They could not pay and were ashamed; the landlady's own birthday is tonight | the bill, with things crossed out | `s06-karaoke-ghost-fake-footage` |
| `s08-werewolf-cafe-betrayal` | The game inside the game: night and day phases, accusations by voice | They knew, and played with others as well: nobody dared to say the group was dying | the wolf card | `s07-alliance-mic-betrayal` |
| `s08-khaosan-sister-sighting` | Two liars become partners; buddy chase | The perfect sister has left medical school | an elephant hat | `s04-sick-day-football-referee` |
| `s08-foodcourt-crush-squad` | Two earpieces, two teams of prompters, one date | Both read lines written by friends; the first unprompted sentence wins | a false moustache | `s02-board-game-cafe-catfish` |
| `s08-grandma-dentures-canal` | Fetch quest among boats: trade one thing for the next, up to the teeth | Granny can no longer remember the prayer and is glad of the excuse | the teeth that are not hers | `s07-buzzer-bluff-million` |
| `s08-wedding-imaginary-fiance` | An invented person becomes real piece by piece, as people claim to have met him | Auntie invented one too, forty years ago | a pilot's cap | `s01-mecha-pilot-snack-run` |
| `s08-sleeper-train-trip-fund` | Accounts: every stop somebody asks for one line of the book | You bought the doll for the friend who is leaving the group | the cash book | `s04-year-end-raffle-rigged` |
| `s08-fake-guardian-parent-night` | Role within a role, on school chairs that are too small | The brother wrote an essay, "My parents", about you | the essay | `s03-graduation-gown-mixup` |
| `s08-temple-fair-parent-summit` | Quiz show for families: three years of excuses compared | The parents used each other as an excuse just as long | a ferris-wheel ticket for eight | `s02-loy-krathong-secret-date` |
| `s09-last-call-gate-c9` | Announcements tell the story; thirty people wait, one after the other comes to talk | The boss did not want to fly: he fears landing at home | a boarding pass with a dribble | `s04-ceo-massage-chair-nap` |
| `s09-sleeper-train-bunk-swap` | Trading comedy: a whole carriage swaps places until everyone lies right | Auntie always books the lower berth for a husband whose knees were bad | a box of fried rice for two | `s05-sleeper-train-sticky-rice` |
| `s09-asok-rush-hour-tote` | Two bags, two phones: you live thirty minutes of each other's lives | Both of you are late for the thing that matters, and only the other can do it | a tote with a cat | `s04-q4-deck-cat-memes` |
| `s09-moto-taxi-wedding-shortcut` | Ride with stops; the driver's shortcuts lead through his own life | He was to be at this wedding: it is his daughter's | the second helmet | `s02-rooftop-bar-fake-durian-heir` |
| `s09-flood-wfh-hero` | News heroism that grows with each retelling, then must be made true | One window on the third floor has had its light on for two days | a noodle bag held above the water | `s07-island-ration-sabotage` |
| `s09-songkran-silom-alibi` | A family in your living room and you soaked at the door: comedy of drying | Granny came because she will not travel again | a silver bowl | `s08-fake-dentist-son-in-law` |
| `s09-rainy-bus-stop-no-show` | The same two hours, first from your side of the street, then from the other | She had seen you after four minutes and stayed | an umbrella nobody opens | `s03-canteen-confession-admin` |
| `s09-khaosan-fake-champion` | Training montage in one evening; the child champion coaches you | The pen friend is ill and flew here to see you win once | a pair of small gloves | `s01-tournament-fake-power-up` |
| `s09-loy-krathong-wish-paper` | A sheet of paper changes hands; each reader reads it differently aloud | The threat everybody reads into it was a kind wish for a stranger: you | the wish paper, half washed out | `s06-red-envelope-ghost-wedding` |
| `s09-road-trip-ghost-booking` | Ghost story whose ghost is a hotel: it takes guests for one night | The friends knew since the petrol station; nobody wanted the trip to end | a key with number 0 | `s06-hospital-night-escape` |
| `s10-dentist-floss-lie` | Absurd escalation in a dead serious tone: the gum as crime scene | The dentist has never flossed either | thirty untouched boxes | `s07-cinema-spoiler-tribunal` |
| `s10-fake-sick-leave-ward` | Bed curtain theatre: ill on the left, healthy on the right | The boss's mother takes you for her visitor and he lets her | a wristband with somebody else's name | `s04-wfh-beach-boss-same-flight` |
| `s10-pharmacy-awkward-cart` | Everything is said about medicine and meant about something else | She has remembered every purchase for three years: she knows when you were ill | a tube of cream | `s03-scholarship-volunteer-hours` |
| `s10-gym-bubble-tea-bust` | Interrogation by a trainer who counts chews | He used to be the heavy child nobody picked | one tapioca pearl | `s07-green-light-sneeze` |
| `s10-temple-fair-dart-rig` | You are the cheat of a stall you do not own; customers come one by one | The deputy wants the bear for a daughter he sees once a year | a blunt dart | `s06-temple-monk-fake-medium` |
| `s10-floating-market-boat-bargain` | Interpreter: you translate wrongly in both directions, until they understand each other | He came to ask her forgiveness in a language he does not speak | a paper with one Thai sentence | `s08-sleeper-train-trip-fund` |
| `s10-wedding-envelope-hundred` | The life of one banknote, handed from person to person | The bride once lent you a hundred, your last supper that month: she knows the note | the hundred-baht note | `s05-supreme-excuse-tribunal` |
| `s10-food-court-tissue-claim` | Siege warfare over a table, with maps and envoys | The eight aunties meet for the ninth, whose seat it is | a packet of tissues | `s02-rooftop-mookata-overtime-lie` |
| `s10-reunion-karaoke-star` | Ten years of posts against ten years of truth; the class compares | The teacher has printed all of them; she sings the song you wrote at 16 | a cassette from class 6/2 | `s05-noir-tape-betrayal` |
| `s10-condo-secret-cat` | Animal politics: a meeting in which everybody has something hidden at home | The manager fell silent when his wife died; the talking cat learned to speak in his flat | a bell | `s06-condo-floor-13-elevator` |
| `classroom-r301` | Countdown with a culprit: ten minutes, a deleted folder, three who could have | The captain deleted it because his part was bad and he would rather be hated than laughed at | the file "do it later" | `s05-forensic-glitter-prank` |
| `dorm-night` | Kitchen trial by a talking cat who saw everything and wants a bribe | Ton failed today and the last piece was the good thing about the day; Jay ate the first ones | the chicken bone | `s10-food-court-tissue-claim` |
| `fantasy-throne` | Quest through a city in which everyone has pawned something for love | The king pawned the crown's jewel first: he understands you better than he says | a pawn ticket | `s01-villainess-engagement-break` |
| `office-meeting` | Closed office: the power, the server, a microwave, and people who all have a reason | The head of HR has an interview at three and cannot leave them like this | a CV that is not yours | `s04-rooftop-headhunter-whistleblower` |
| `rooftop-mookata` | Confession interrupted seven times, each time you learn why | Mind has known since the first day; what she waits for is that you say it badly, yourself | a key ring | `s02-airport-forgotten-birthday` |
