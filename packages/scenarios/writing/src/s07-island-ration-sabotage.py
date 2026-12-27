from dsl import *

# TRUTH: Day 9 on Million-Baht Island. The last pot of emergency instant noodles vanished at 3 AM, and the night drone caught YOU holding the ladle.
# WHO ATE IT: Nobody selfishly stole it. Youngest scout Kaopun (19) has a raging stomach ache and low fever but refuses to call the medic because medical evacuation forfeits his chance to win money for his family's fishing boat. Kanok (who knows fever from the flood!) brewed him warm soup from the last pot; you stayed up holding the ladle to keep watch and hide the steam from the drone.
# SHAPE: Reality show with confessionals—you say one smooth story to the solo confessional camera, and the real thing back in camp.
K, P, L_, J, M = (
    "host-kritsada",
    "ally-kaopun",
    "gossip-linda",
    "hr-jinda",
    "ally-mint",
)

play(
    "s07-island-ration-sabotage",
    "ทัพพีตอนตีสาม | The 3 AM Ladle",
    "มาม่าหม้อสุดท้ายบนเกาะหายเกลี้ยงตอนตีสาม โดรนจับเงาคุณถือทัพพีเต็มตา | The last noodle pot vanished at 3 AM. The drone caught you holding the ladle",
    "วันที่เก้าบนเกาะร้อยล้าน มาม่าเสบียงหม้อสุดท้ายหายเกลี้ยงตอนตีสาม ภาพโดรนจับเงาคุณยืนถือทัพพีกลางแคมป์เต็มๆ ตา หน้าห้องสารภาพบาปคุณต้องเล่าอย่างหนึ่ง แต่ในค่ายความจริงอีกอย่างหนึ่ง | Day 9 on Million-Baht Island: the last emergency noodle pot vanished at 3 AM and the night drone caught you holding the ladle. Say one thing to the confessional lens, another in camp.",
    "heat",
    "s07-survival-gameshow",
    cast=[
        cast(
            K,
            "พิธีกรกริช ไฟแรง | Host Krit",
            "character.shark-founder",
            "พิธีกรเรียลลิตี้เสียงดัง ถือแท็บเล็ตภาพโดรน รักดราม่ามากกว่าข้าวเช้า | Loud reality host gripping a drone-footage tablet. Loves drama more than breakfast",
            "จริงๆ แอบเป็นห่วงสุขภาพผู้เข้าแข่งขันแต่ต้องทำหน้าขึงขังให้ได้เรตติ้ง | Secretly worries about contestants’ health but plays ruthless for ratings",
        ),
        cast(
            P,
            "ข้าวปั้น สายลุย | Kaopun the Scout",
            "avatar.m3-sporty",
            "น้องเล็กอายุสิบเก้า ขยันหาฟืนและตักน้ำที่สุดในค่าย แต่เช้านี้หน้าซีดผิดปกติ | Nineteen-year-old camp scout. Works hardest hauling firewood, unusually pale today",
            "ปวดท้องและมีไข้อ่อนๆ แต่ไม่กล้ากดปุ่มหมอเพราะกลัวโดนคัดออกก่อนหาเงินซ่อมเรือให้พ่อ | Hiding fever and cramps so he won’t be medically pulled before fixing his dad’s boat",
        ),
        cast(
            L_,
            "ลินดา ข่าวไว | Linda the Scooper",
            "avatar.f1-creator",
            "ผู้เข้าแข่งขันสายวางแผน จ้องจับผิดทุกคนเพื่อเก็บซีนในห้องสารภาพบาป | Scheming contestant hunting every slip for confessional airtime",
            "แอบซ่อนลูกอมขิงไว้ในเป้เพราะตัวเองก็เวียนหัวเหมือนกัน | Keeps ginger candy hidden in her pack for her own motion sickness",
        ),
        cast(
            J,
            "พี่กนก ก๋วยเตี๋ยวเรือ | Kanok’s Boat Noodles",
            "cast.case.janitor.neutral",
            "อดีตฝ่ายบุคคลเจ้าของร้านก๋วยเตี๋ยวเรือ ถูกชวนมาร่วมเกาะเพราะคลิปฮีโร่น้ำท่วม รู้ทันทุกคนจากการดูรองเท้า | Ex-HR turned noodle-shop owner, invited after the flood clip. Still reads everyone by their shoes",
            "เป็นคนต้มซุปร้อนให้ข้าวปั้นตอนตีสามแล้วส่งทัพพีให้คุณช่วยบังกล้อง | Simmered the 3 AM broth for Kaopun and handed you the ladle to block the drone",
        ),
        cast(
            M,
            "มิ้นท์ | Mint",
            "avatar.f2-cafe",
            "เพื่อนร่วมงานเก่าจากบริษัทลิฟต์ พกหมวกกันแดดและสมุดจดแผนเอาตัวรอดมาเกาะด้วย | Your old colleague from the lift firm, armed with a sunhat and survival checklist",
            "จดจำนวนซองมาม่าไว้ครบทุกซองตั้งแต่คืนแรก | Tallied every single noodle packet since night one",
        ),
    ],
    follows=after(
        "s09-flood-wfh-hero",
        "ฮีโร่น้ำท่วม ไข้สามสิบเก้า | The Flood Hero With a Temperature",
        4,
        (
            "eighteen-tubs",
            "กะละมังสิบแปดใบ | Eighteen Washtubs",
            [
                L(
                    None,
                    "คลิปขบวนกะละมังสิบแปดใบลอยเข้าออฟฟิศดังข้ามคืน รายการเกาะร้อยล้านรีบส่งตั๋วเชิญคุณ มิ้นท์ และพี่กนกลงเรือทันที คืนที่เก้า เสบียงก็หมดพอดี | The viral clip of eighteen washtubs floating to the office landed you, Mint, and Kanok straight onto Million-Baht Island. By night nine, rations are gone.",
                    "mood:clear music:festival shot:pan",
                ),
            ],
        ),
        (
            "same-here",
            "เราก็เหมือนกัน | Same Here",
            [
                L(
                    None,
                    "กระแส 'เราก็เหมือนกัน' ทำให้คุณ พี่กนก และมิ้นท์ถูกเชิญไปออกเรียลลิตี้เอาตัวรอดในฐานะทีมจริงใจที่สุดของปี คืนที่เก้า โดรนก็จับภาพทัพพีในมือคุณพอดี | The 'Same Here' wave got you, Kanok, and Mint cast as the year’s most honest team. On night nine, a drone spots a ladle in your hand.",
                    "mood:clear music:playful shot:pan",
                ),
            ],
        ),
        (
            "really-ill",
            "สามสิบเก้าจุดสอง | Thirty-Nine Point Two",
            [
                L(
                    None,
                    "พอหายไข้สามสิบเก้าจุดสอง คุณก็ถูกชวนลงเกาะร้อยล้านพร้อมพี่กนกกับมิ้นท์ คราวนี้คุณรู้ดีที่สุดว่าอาการแอบป่วยมันทรมานแค่ไหน | Once your 39.2 fever broke, Million-Baht Island invited you, Kanok, and Mint aboard. This time you know better than anyone what hiding a fever feels like.",
                    "mood:clear music:quiet shot:hand",
                ),
            ],
        ),
        (
            "statue",
            "อนุสาวรีย์ผู้แบกช้าง | The Hero Who Carried the Elephant",
            [
                L(
                    None,
                    "หลังจากอนุสาวรีย์ผู้แบกช้างกลายเป็นแลนด์มาร์ก รายการเกาะร้อยล้านก็เชิญตัวจริงอย่างคุณ พี่กนก และมิ้นท์มาพิสูจน์ฝีมือเอาตัวรอดกลางทะเล | After the elephant-hero statue went famous, Million-Baht Island summoned you, Kanok, and Mint to test real survival skills.",
                    "mood:clear music:action shot:pan",
                ),
            ],
        ),
        (
            "perfectly-fine",
            "สบายดีมาก | Perfectly Fine",
            [
                L(
                    None,
                    "คลิปเก้าล้านวิวจากวันน้ำท่วมพาคุณ มิ้นท์ และพี่กนกมาถึงเกาะร้างในฐานะแขกรับเชิญพิเศษ แต่คืนที่เก้าเสบียงหม้อสุดท้ายดันหายไปตอนตีสาม | Nine million views from the flood brought you, Mint, and Kanok to a desert island—where the last pot of noodles vanished at 3 AM.",
                    "mood:clear music:playful shot:pan",
                ),
            ],
        ),
        [
            L(
                None,
                "วันที่เก้าบนเกาะร้อยล้าน เช้านี้ค่ายเงียบผิดปกติ เพราะหม้อมาม่าเสบียงฉุกเฉินว่างเปล่า และโดรนบันทึกเงาคุณถือทัพพีไว้เต็มจอ | Day 9 on Million-Baht Island. Camp is eerily quiet: the emergency noodle pot is empty, and the drone caught you holding the ladle.",
                "mood:clear music:tense shot:pan",
            ),
        ],
    ),
    meters=[
        meter(
            "tv",
            "ซีนหน้ากล้อง | Camera spin",
            -1,
            6,
            "rumour",
            "ขึ้นเมื่อคุมเกมในห้องสารภาพบาปได้อยู่หมัด | Rises when you command the confessional camera",
        ),
        meter(
            "shield",
            "ปกป้องน้องเล็ก | Protecting Kaopun",
            -1,
            6,
            "heart",
            "ขึ้นเมื่อช่วยข้าวปั้นโดยไม่หักหลังเพื่อน | Rises when you look after Kaopun cleanly",
        ),
    ],
    scenes=[
        scene(
            "drone-morning",
            "ภาพโดรนตีสาม | The 3 AM drone clip",
            "campsite",
            [
                L(
                    None,
                    "แสงแดดเจ็ดโมงส่องหม้ออะลูมิเนียมที่คว่ำอยู่ข้างกองไฟ พิธีกรกริชชูแท็บเล็ตฉายภาพอินฟราเรดสีเขียว เงาคนถือทัพพีชัดเจนจนเห็นท่าจับ | Seven AM sun glints off an empty pot by the ashes. Host Krit thrusts up a tablet showing green night-vision: your silhouette gripping a ladle.",
                    "cut:curtain mood:clear music:tense shot:whip sfx:static+ fx:snap",
                    card="วันที่ 9 · 07:10 น. กลางค่าย | Day 9 · 7:10 AM, Camp",
                ),
                L(
                    K,
                    "ผู้ชมทางบ้านครับ! เสบียงฉุกเฉินมาม่าหกซองหายเกลี้ยงตีสาม และผู้ต้องสงสัยถือทัพพียืนอยู่ตรงนี้แล้ว! | Viewers at home! Six emergency noodle packs vanished at 3 AM, and our ladle suspect stands right here!",
                    "voice:excited stand:host-kritsada=centre",
                    "roast-laugh",
                    moves=[
                        move(
                            K,
                            (0, 80, 0, 100, 0, "neutral"),
                            (0.5, 50, 0, 108, 0, "roast-laugh"),
                        )
                    ],
                ),
                L(
                    L_,
                    "(ชี้หน้าพร้อมหันหาเลนส์กล้อง) เห็นไหมคะ! เมื่อคืนฉันได้ยินเสียงซดน้ำซุปดังถึงเต็นท์! โหวตออกคืนนี้เลยค่ะ! | (points at you while angling for the lens) Told you! I heard slurping from my tent! Vote them out tonight!",
                    "voice:dramatic stand:gossip-linda=right,host-kritsada=centre",
                    "shocked-rage",
                ),
                L(
                    P,
                    "(ยืนจับท้องอยู่หลังต้นมะพร้าว หน้าซีดมาก) ...เดี๋ยวครับพี่กริช อย่าเพิ่งโทษพี่เขา... | (clutches his stomach behind a palm, pale) ...Wait, Krit, don’t blame them...",
                    "voice:shaky stand:ally-kaopun=back-left,host-kritsada=centre",
                    "facepalm-done",
                ),
                L(
                    J,
                    "(รีบตบหลังข้าวปั้นเบาๆ แล้วเงยหน้ามองกล้องหน้าตาย) มาม่าหกซองนั่นยังอยู่ครบไหม เช็กหลังกองไฟหรือยังคะคุณพิธีกร | (steadies Kaopun quietly, deadpan to camera) Are you sure all six packs vanished? Did you check behind the fire, Host?",
                    "voice:deadpan stand:hr-jinda=left",
                    "neutral",
                ),
                L(
                    M,
                    "(พลิกสมุดจดเช็กสต็อกเสียงสั่น) เมื่อคืนก่อนนอนฉันยังนับได้หกซองครบเป๊ะอยู่เลยนะพี่! | (flips her inventory notebook nervously) I counted all six packs right before lights out!",
                    "voice:nervous stand:ally-mint=far-right,hr-jinda=left",
                    "shocked-rage",
                ),
                L(
                    "you",
                    "(เหล่ตามองทัพพีในมือตัวเองแล้วถอนหายใจ) ...สถานการณ์นี้พูดอะไรไปก็ดูมีพิรุธทั้งนั้นเลยสินะ | (glances at the ladle in your hand and sighs) ...Anything I say right now sounds guilty, doesn’t it.",
                    "voice:deadpan gap:quick",
                ),
            ],
            ask(
                "กล้องสามตัวซูมเข้ามาพร้อมกัน กริชยื่นไมค์รอคำแรกของคุณ | Three cameras zoom in together. Krit thrusts the mic at you.",
                [
                    opt(
                        "take-heat",
                        "ฉันกินเองคนเดียวทั้งหกซอง หิวจนนอนไม่หลับ ใครมีปัญหาไหม! | I ate all six packs myself. Starving at 3 AM. Problem?",
                        R(
                            K,
                            "โอ้โห!! ยอมรับกลางแจ้ง! เรตติ้งพุ่งแล้วครับคุณผู้ชม! เข้าห้องสารภาพบาปเดี๋ยวนี้! | Whoa!! Full confession on air! Ratings spike! Confessional booth, now!",
                            "roast-laugh",
                        ),
                        "cam-setup",
                        tone="bold",
                        shield=3,
                        tv=2,
                    ),
                    opt(
                        "wild-boar",
                        "ตีสามฉันถือทัพพีวิ่งไล่ตัวเงินตัวทองที่คาบมาม่าไปต่างหาก! | At 3 AM I grabbed that ladle to chase off a monitor lizard stealing noodles!",
                        R(
                            L_,
                            "ตัวเงินตัวทองต้มน้ำร้อนใส่ผงปรุงรสเองด้วยเหรอคะ?! | A monitor lizard boiled water and tore open the seasoning packs?!",
                            "shocked-rage",
                        ),
                        "cam-setup",
                        tone="bluff",
                        tv=3,
                    ),
                    opt(
                        "check-pot-first",
                        "อย่าเพิ่งเดา ดูทัพพีกับหม้อก่อน มันไม่ได้มีกลิ่นมาม่าทั้งหกซอง | Hold on—smell the pot first. That’s not six packs of instant noodles",
                        R(
                            M,
                            "(ดมฝาหม้อ) จริงด้วย! กลิ่นตะไคร้กับขิงอ่อนๆ เหมือนน้ำซุปคนป่วยเลย! | (sniffs the lid) Wait—lemongrass and ginger! Like sickroom soup!",
                            "shocked-rage",
                        ),
                        "cam-setup",
                        tone="honest",
                        shield=2,
                    ),
                ],
                to=K,
                believed=out(
                    "cam-setup",
                    R(
                        K,
                        "ปากคำนี้เด็ดมาก! เดี๋ยวเราไปขยายความต่อในห้องสารภาพบาปกันเลย! | Gold television! Let’s unpack this in the confessional booth!",
                        "roast-laugh",
                    ),
                    tv=3,
                ),
                doubted=out(
                    "cam-setup",
                    R(
                        K,
                        "ฟังดูมีพิรุธสุดๆ ครับคุณผู้ชม! เข้าห้องสารภาพบาปทีละคนเดี๋ยวนี้! | Pure suspicion, folks! Confessional booth, one by one!",
                        "shocked-rage",
                    ),
                    shield=1,
                ),
            ),
            things=[
                thing(
                    "ladle-pot",
                    "noodle-cup",
                    "หม้อและทัพพีตีสาม | The 3 AM pot and ladle",
                    "ก้นหม้อมีกลิ่นขิงกับตะไคร้ต้มอ่อนๆ ไม่มีน้ำมันพริกเผาสักหยด เหมือนต้มให้คนปวดท้องกิน | Bottom of the pot smells of mild ginger and lemongrass—zero chilli oil, brewed for a sore stomach",
                    80,
                    93,
                    10,
                    act="smell",
                ),
            ],
        ),
        scene(
            "confessional-1",
            "ห้องสารภาพบาป · กล้องเดี่ยว | Confessional · Solo cam",
            "game-show-stage",
            [
                L(
                    None,
                    "ไฟสีแดงบนกล้องสารภาพบาปติดสว่าง คุณนั่งคนเดียวในซุ้มไม้ไผ่ เสียงโปรดิวเซอร์ถามผ่านลำโพง | The red tally lamp clicks on. You sit alone in the bamboo confessional booth as the producer’s voice crackles over the speaker.",
                    "cut:static mood:neon music:mystery shot:closer sfx:shutter",
                    card="ห้องสารภาพบาป · บันทึกเทป 1 | Confessional · Tape 1",
                ),
                L(
                    K,
                    "(เสียงผ่านลำโพง) อยู่คนเดียวแล้วครับ พูดความจริงกับคนดูหน่อย เมื่อคืนตีสามคุณทำอะไรกับทัพพี | (via speaker) Just you and the audience now. What really happened with that ladle at 3 AM?",
                    "voice:curious via:phone gap:long",
                    "neutral",
                ),
                L(
                    "you",
                    "(มองเลนส์กล้องที่สะท้อนเงาตัวเอง) ตรงนี้ไม่มีใครได้ยินใช่ไหม นอกจากคนดูทั้งประเทศ | (stares into the lens) Totally private, right? Just the entire nation watching.",
                    "voice:deadpan gap:quick",
                ),
                L(
                    K,
                    "ใช่ครับ! แต่ถ้าคุณมีพันธมิตรลับ หรือใครแอบกินของกลาง บอกตอนนี้ได้ซีนพระเอกเลยนะ | Exactly! If someone else ate it, name them now and get the hero edit!",
                    "voice:excited via:phone",
                    "roast-laugh",
                ),
            ],
            ask(
                "ไฟแดงกล้องกระพริบ คุณจะป้อนเรื่องแบบไหนให้ตัดต่อไปออกอากาศ | The red lens waits. What story do you feed the edit?",
                [
                    opt(
                        "feed-villain-edit",
                        "บอกกล้องหน้าตาย: ฉันเป็นจอมโจรทัพพีเอง คืนนี้จะซดน้ำซุปให้เกลี้ยงเกาะ! | Deadpan to camera: I’m the Phantom Ladle. Tonight I finish every soup on the island!",
                        R(
                            K,
                            "(หัวเราะชอบใจผ่านลำโพง) ทีมตัดต่อรักคุณตายเลย! ใส่ซาวด์ตัวร้ายรอไว้แล้ว! | (cheers over speaker) Editors adore you! Queuing villain violins!",
                            "roast-laugh",
                        ),
                        "camp-whisper",
                        tone="playful",
                        tv=3,
                        shield=2,
                    ),
                    opt(
                        "hint-herb-soup",
                        "บอกกล้องแค่ว่า: บางคืนบนเกาะมีคนต้องการน้ำอุ่นมากกว่าเรตติ้ง | Tell the lens: some nights on this island, someone needs warm broth more than ratings",
                        R(
                            K,
                            "(เสียงผ่านลำโพงเงียบไปหนึ่งจังหวะ) ...ประโยคนี้ลึกดีครับ กลับเข้าค่ายได้แล้ว | (a beat of quiet over the speaker) ...Deep line. Head back to camp.",
                            "neutral",
                        ),
                        "camp-whisper",
                        tone="honest",
                        shield=3,
                    ),
                    opt(
                        "point-linda-bag",
                        "ลองซูมดูเป้ลินดาสิ เมื่อคืนมีกลิ่นขนมขิงลอยออกมาด้วยนะ | Try zooming in on Linda’s pack—smelled ginger candy over there last night",
                        R(
                            K,
                            "โอ้โห! โยนไฟใส่ลินดา! เดี๋ยวส่งตากล้องไปดักหน้าเต็นท์เธอเลย! | Ooh, tossing sparks at Linda! Sending a cam to her tent right now!",
                            "roast-laugh",
                        ),
                        "camp-whisper",
                        tone="blame",
                        tv=3,
                        shield=-1,
                    ),
                ],
            ),
            things=[
                thing(
                    "cue-note",
                    "clipboard",
                    "บอร์ดคำถามโปรดิวเซอร์ | Producer’s prompt card",
                    "เขียนปากกาแดงไว้ว่า: 'อย่าเพิ่งกดคัดออกใครก่อนเที่ยง ถ้ามีคนป่วยจริงต้องให้หมอดูทันที' | Red marker reads: 'No eliminations before noon; if anyone is genuinely ill, medics step in immediately'",
                    18,
                    93,
                    10,
                    as_="paper",
                    act="read",
                ),
            ],
        ),
        scene(
            "camp-whisper",
            "หลังเต็นท์ฟืน | Behind the firewood",
            "campsite",
            [
                L(
                    None,
                    "กลับมาในค่าย จุดอับกล้องหลังกองฟืน พี่กนกกำลังประคบผ้าเปียกบนหน้าผากข้าวปั้น ส่วนมิ้นท์คอยดูทิศโดรน | Back in camp’s camera blind spot behind the firewood, Kanok presses a wet cloth to Kaopun’s forehead while Mint tracks the drone.",
                    "cut:wipe mood:clear music:quiet shot:pan sfx:wind-",
                    card="08:00 น. · จุดอับกล้องหลังค่าย | 8:00 AM · Blind Spot",
                ),
                L(
                    J,
                    "ไข้ลดลงหน่อยแล้วค่ะ แต่ปวดท้องตั้งแต่เมื่อคืนเพราะน้องไปดำน้ำเก็บหอยให้ทีมแล้วกินข้าวไม่ตรงเวลา | Fever’s easing, though he’s been cramping since diving for shellfish for the team on an empty stomach.",
                    "voice:soft stand:hr-jinda=left,ally-kaopun=right",
                    "facepalm-done",
                ),
                L(
                    P,
                    "(เสียงแหบ) พี่อย่าให้ผมโดนโหวตออกเพราะป่วยเลยนะครับ... ค่าซ่อมเรือประมงพ่อเหลืออีกแค่สองหมื่น ถ้าผมอยู่ถึงวันศุกร์จะได้เบี้ยเลี้ยงครบพอดี | (hoarse) Don’t let them pull me for being sick... Dad’s boat needs twenty thousand more. If I make it to Friday the stipend covers it.",
                    "voice:shaky gap:long",
                    "facepalm-done",
                ),
                L(
                    M,
                    "(โผล่หน้ามาเตือน) ลินดากำลังเดินถือกล้องโกโปรมาทางนี้แล้ว! แยกย้ายเร็ว! | (peeks around the stack) Linda’s marching this way with a GoPro! Scatter!",
                    "voice:whisper stand:ally-mint=far-right",
                    "shocked-rage",
                ),
            ],
            ask(
                "ลินดากำลังเดินมาพร้อมตากล้อง คุณต้องเลือกทางรับมือก่อนถึงรอบโหวตเที่ยง | Linda approaches with a cameraman. Choose your move before the noon vote.",
                [
                    opt(
                        "decoy-beach",
                        "ล่อลินดาไปตรวจหาด บอกว่าเห็นมาม่าสี่ซองซ่อนไว้ใต้เรือคายัค | Lure Linda to the beach—claim four noodle packs are hidden under a kayak",
                        R(
                            M,
                            "เดี๋ยวฉันแอบเอามาม่าที่เหลือจริงสี่ซองไปวางรอไว้ใต้เรือให้! จะได้มีหลักฐาน! | I’ll sneak the four real leftover packs under the kayak so she finds them!",
                            "roast-laugh",
                        ),
                        "fork-kayak",
                        tone="sneaky",
                        tv=2,
                        shield=2,
                    ),
                    opt(
                        "talk-linda-real",
                        "ดักคุยกับลินดานอกไมค์ ขอลูกอมขิงในเป้เธอมาช่วยน้องเล็ก | Pull Linda off-mic and ask for the ginger candy in her pack for Kaopun",
                        R(
                            J,
                            "เสี่ยงหน่อยนะคะ แต่รองเท้าลินดาเก่ากว่าเพื่อนในเกาะ เธอไม่ได้ใจร้ายอย่างที่พูดหน้ากล้องหรอก | Risky, though Linda’s shoes are the most worn here—she isn’t as cold as she plays for TV.",
                            "neutral",
                        ),
                        "fork-linda",
                        tone="honest",
                        shield=3,
                    ),
                    opt(
                        "check-medic-rule",
                        "ไปแอบคุยกับกริชเรื่องกฎหมอ ถ้าน้องได้ยาโดยไม่โดนคัดออกจะเป็นไปได้ไหม | Quietly check the medic rule with Krit—can Kaopun get medicine without elimination?",
                        R(
                            P,
                            "อย่าบอกพี่กริชว่าผมป่วยหนักนะครับพี่ เดี๋ยวเขาจับผมขึ้นเรือกลับทันที! | Don’t tell Krit it’s bad—he’ll put me straight on the boat home!",
                            "shocked-rage",
                        ),
                        "fork-linda",
                        tone="kind",
                        shield=2,
                        tv=1,
                    ),
                ],
            ),
            things=[
                thing(
                    "kaopun-bag",
                    "backpack",
                    "เป้สนามของข้าวปั้น | Kaopun’s field pack",
                    "ข้างในมีรูปเรือประมงสีฟ้าลำเก่ากับใบเสนอราคาซ่อมเครื่องเรือ 20,000 บาทพับเก็บในถุงกันน้ำ | Inside sits a photo of an old blue fishing boat and a 20,000-baht engine repair quote in a dry bag",
                    18,
                    93,
                    11,
                    act="open",
                ),
            ],
        ),
        scene(
            "fork-kayak",
            "ใต้เรือคายัค | Under the kayak",
            "campsite",
            [
                L(
                    None,
                    "ริมหาดแดดเปรี้ยง ลินดากับตากล้องพลิกเรือคายัคขึ้นแล้วเจอซองมาม่าสี่ซองที่มิ้นท์เพิ่งวางไว้จริงๆ | Blazing sun on the sand. Linda flips the kayak and finds the four real noodle packs Mint just stashed.",
                    "cut:wipe music:playful shot:cuts sfx:splash-",
                ),
                L(
                    L_,
                    "(ตาโตใส่กล้อง) เจอแล้วค่ะ! ซ่อนไว้สี่ซอง! แปลว่าเมื่อคืนหายไปแค่สองซอง... ไม่ใช่หกซอง! | (eyes wide to camera) Found four! Only TWO packs went missing last night—not six!",
                    "voice:surprised stand:gossip-linda=centre",
                    "shocked-rage",
                ),
                L(
                    M,
                    "(แกล้งทำหน้าตื่นเต้นเก่งระดับออสการ์) ใช่! สงสัยฉันนับผิดตอนง่วงเมื่อเช้า! ขอโทษจอมโจรทัพพีด้วยนะ! | (Oscar-level gasp) Oh! I miscounted half-asleep this morning! Sorry, Phantom Ladle!",
                    "voice:playful stand:ally-mint=left,gossip-linda=centre",
                    "roast-laugh",
                ),
                L(
                    L_,
                    "(ลดเสียงลงตอนกล้องแพนไปถ่ายซองมาม่า) ...แต่สองซองที่หายไป มีกลิ่นขิงนะ เธอกับพี่กนกต้มให้ข้าวปั้นใช่ไหม | (lowers voice as camera pans to the packets) ...Those two missing packs smelled of ginger. You and Kanok cooked for Kaopun, didn’t you?",
                    "voice:whisper gap:long shot:closer",
                    "neutral",
                ),
            ],
            ask(
                "กล้องหันไปถ่ายคลื่นสามวินาที ลินดากระซิบถามคุณตรงๆ | The camera pans to the waves for three seconds. Linda whispers straight at you.",
                [
                    opt(
                        "trust-linda-here",
                        "ใช่ น้องไข้ขึ้นตั้งแต่เมื่อคืน แค่ต้มน้ำอุ่นให้กิน ถ้าเธอเก็บเงียบได้จะขอบคุณมาก | Yes, he’s had a fever since last night. Just warm soup. Please keep it quiet",
                        R(
                            L_,
                            "(โยนลูกอมขิงใส่กระเป๋ากางเกงคุณอย่างไว) ...เอาไปให้น้องอมซะ ฉันไม่ได้อยากชนะเพราะเด็กป่วย | (slips ginger candy into your pocket) ...Give him these. I’m not winning off a sick kid.",
                            "neutral",
                        ),
                        "palm-shade",
                        tone="honest",
                        shield=3,
                    ),
                    opt(
                        "bluff-diet",
                        "ฉันเองแหละที่ท้องอืด เลยให้พี่กนกต้มขิงให้กินสองซอง | My own upset stomach—asked Kanok for ginger broth",
                        R(
                            L_,
                            "(หรี่ตาแต่ไม่ซักต่อ) โอเค... ถ้างั้นเอาลูกอมขิงนี่ไปกินแก้ท้องอืดแล้วกันนะ | (narrows eyes, lets it go) Right... then take these ginger candies for your 'stomach'.",
                            "roast-laugh",
                        ),
                        "palm-shade",
                        tone="bluff",
                        tv=2,
                        shield=2,
                    ),
                    opt(
                        "challenge-vote",
                        "อยากได้ซีนเดือดไหม คืนนี้โหวตแข่งกันตัวต่อตัวเลย อย่าดึงคนอื่นมาเกี่ยว | Want fireworks? Face me one-on-one at vote tonight, leave everyone else out",
                        R(
                            L_,
                            "(ยิ้มมุมปาก) ชอบคนแบบนี้แหละ แต่เอาลูกอมนี่ไปวางข้างหม้อด้วยนะ เผื่อ 'ใครบางคน' เจ็บคอ | (smirks) Love the nerve. Leave these candies by the pot in case 'someone' has a sore throat.",
                            "roast-laugh",
                        ),
                        "palm-shade",
                        tone="bold",
                        tv=3,
                    ),
                ],
            ),
        ),
        scene(
            "fork-linda",
            "ลูกอมขิงในเป้ | Ginger candy in the pack",
            "campsite",
            [
                L(
                    None,
                    "ใต้ร่มมะพร้าวริมชายหาด ลินดากำลังเช็ดเลนส์มือถืออยู่คนเดียว ไม่มีตากล้องตามมา | Under a shady palm, Linda wipes her phone lens alone, cameras elsewhere.",
                    "cut:blinds music:quiet shot:pull",
                ),
                L(
                    L_,
                    "จะมาต่อรองเรื่องโหวตเที่ยงนี้เหรอคะ บอกก่อนเลยว่าฉันไม่รับดีลลมๆ แล้งๆ นะ | Here to trade noon votes? Warning you, I don’t take empty deals.",
                    "voice:stern stand:gossip-linda=centre",
                    "neutral",
                ),
                L(
                    "you",
                    "ไม่ได้มาขอคะแนนโหวต มาขอลูกอมขิงในเป้เธอให้ข้าวปั้น น้องปวดท้องตั้งแต่เมื่อคืนแต่ไม่กล้าบอกหมอ | Not here for votes. Asking for your ginger candy for Kaopun—stomach cramps all night, terrified of being pulled.",
                    "voice:soft gap:long",
                ),
                L(
                    L_,
                    "(ชะงักนิ่งไปนาน ก่อนรูดซิปเป้หยิบถุงลูกอมขิงยื่นให้ทั้งถุง) ...ที่บ้านฉันก็เป็นชาวประมง รู้ดีว่าค่าซ่อมเครื่องเรือมันแพงแค่ไหน | (freezes a long beat, then unzips her pack and hands over the whole bag) ...My family’s fishing folk too. I know what a boat engine costs.",
                    "voice:soft shot:closer gap:long",
                    "facepalm-done",
                ),
            ],
            ask(
                "ลินดายื่นถุงลูกอมขิงให้พร้อมยิ้มบางๆ แบบที่ไม่เคยเห็นหน้ากล้อง | Linda offers the ginger candies with a quiet smile she never shows on TV.",
                [
                    opt(
                        "ally-protect",
                        "งั้นเที่ยงนี้เราร่วมมือกันดึงซีนมาที่ทัพพีแทน ข้าวปั้นจะได้นอนพักให้หาย | Help me keep the noon spotlight on the ladle so Kaopun can rest",
                        R(
                            L_,
                            "ตกลงค่ะ เดี๋ยวหน้ากล้องฉันจะแกล้งด่าเธอแรงๆ ให้ตากล้องตามถ่ายเราสองคนแทน! | Deal! On camera I’ll roast you extra loud so every lens stays on us!",
                            "roast-laugh",
                        ),
                        "confessional-2",
                        tone="sweet",
                        shield=4,
                        tv=1,
                    ),
                    opt(
                        "ask-krit-medic",
                        "เธอว่าถ้าเราไปขอยาธาตุจากพี่กริชแบบเงียบๆ เขาจะจับน้องออกไหม | Think Krit would slip us stomach medicine off-camera without cutting him?",
                        R(
                            L_,
                            "พี่กริชเสียงดังแค่ตอนไฟแดงติดค่ะ ตอนปิดกล้องแกใจอ่อนกว่าที่คิด ลองดูก็ได้ | Krit’s only ruthless when the red light’s on. Off camera he’s a softie.",
                            "neutral",
                        ),
                        "confessional-2",
                        tone="honest",
                        shield=3,
                    ),
                    opt(
                        "keep-distance",
                        "ขอบใจมาก เรื่องเกมเรายังแข่งกันเหมือนเดิมนะ | Thanks a lot. Game-wise, we’re still rivals",
                        R(
                            L_,
                            "แฟร์ดีค่ะ ถ้างั้นเจอกันหน้ากล้องตอนเที่ยง! | Fair enough. See you on camera at noon!",
                            "roast-laugh",
                        ),
                        "confessional-2",
                        tone="bold",
                        tv=2,
                        shield=1,
                    ),
                ],
            ),
            things=[
                thing(
                    "linda-shoes",
                    "flip-flop",
                    "รองเท้าแตะข้างเต็นท์ลินดา | Linda’s sandals",
                    "พื้นรองเท้าสึกจนเกือบทะลุ มีสายยางมัดซ่อมไว้ตรงหูหนีบ เหมือนคนที่ผ่านงานหนักมาก่อน | Soles worn paper-thin, strap mended with a rubber band—someone who knows hard work",
                    80,
                    93,
                    9,
                    act="look",
                ),
            ],
        ),
        scene(
            "confessional-2",
            "ห้องสารภาพบาป · รอบสอง | Confessional · Tape 2",
            "game-show-stage",
            [
                L(
                    None,
                    "ก่อนโหวตเที่ยง ทุกคนต้องเข้าห้องสารภาพบาปอีกรอบ คราวนี้กริชเดินถือแก้วน้ำอุ่นเข้ามาด้วยตัวเองโดยยังไม่เปิดไฟแดงกล้อง | Before the noon vote, Krit steps into the confessional himself with a cup of warm water—red tally lamp still off.",
                    "cut:black mood:evening music:quiet shot:closer sfx:door-",
                    card="11:30 น. · ปิดกล้องชั่วคราว | 11:30 AM · Camera Off",
                ),
                L(
                    K,
                    "(วางยาธาตุน้ำขาวขวดเล็กลงบนโต๊ะไม้ไผ่) ไฟแดงดับอยู่ครับ... ผมดูฟุตเทจโดรนแบบซูมแล้ว เมื่อคืนตีสามพี่กนกต้มน้ำขิงให้น้องข้าวปั้นใช่ไหมครับ | (sets a tiny bottle of stomach tonic on the bamboo table) Red light’s off... I zoomed the drone feed. Kanok brewed ginger broth for Kaopun at 3 AM, didn’t she?",
                    "voice:soft stand:host-kritsada=centre gap:long",
                    "neutral",
                ),
                L(
                    "you",
                    "(มองขวดยาแล้วเงยหน้ามองกริช) ...แล้วรายการจะตัดสิทธิ์น้องเขาไหม | (eyes the medicine, then Krit) ...Are you pulling him from the show?",
                    "voice:serious gap:quick",
                ),
                L(
                    K,
                    "ถ้าเป็นแค่ท้องอืดกับเพลียแดด หมอบอกกินยาแล้วนอนสามชั่วโมงก็หาย ไม่ต้องคัดออกครับ... แต่เรตติ้งตอนเที่ยงนี้ผมยังต้องการตอนจบเรื่องทัพพีอยู่นะ! | Just mild cramps and sun fatigue—medic says tonic and a three-hour nap fixes it, no pull needed... though my noon episode still needs a payoff for that ladle!",
                    "voice:warm gap:long",
                    "roast-laugh",
                ),
            ],
            ask(
                "กริชเลื่อนขวดยาธาตุมาตรงหน้าคุณ ไฟแดงกล้องกำลังจะเปิดในสิบวินาที | Krit slides the stomach tonic toward you. The red tally light rolls in ten seconds.",
                [
                    opt(
                        "take-tonic-honest",
                        "รับยาไปให้น้องก่อน แล้วหน้ากล้องค่อยเล่าความจริงเรื่องน้ำซุปตีสามแบบอบอุ่น | Take the medicine to Kaopun, then tell the warm truth of the 3 AM soup on air",
                        R(
                            K,
                            "(ยิ้มกว้าง) ซีนอบอุ่นก็เรียกน้ำตาคนดูได้เหมือนกันครับ เตรียมรับยาได้เลย! | (grins) Heartwarming sells tissues too. Take the bottle!",
                            "roast-laugh",
                        ),
                        "soup-nap",
                        tone="honest",
                        shield=4,
                    ),
                    opt(
                        "stage-cooking-show",
                        "รับยาไปให้น้อง แล้วหน้ากล้องเราจัดฉากให้พี่กนกเปิดคลาสสอนต้มน้ำซุปเอาตัวรอดกลางเกาะ! | Take the tonic, then turn noon into Kanok’s live island soup-cooking masterclass!",
                        R(
                            K,
                            "อัจฉริยะ!! สปอนเซอร์บะหมี่ต้องกรี๊ดแน่! | Genius!! The noodle sponsor will scream with joy!",
                            "roast-laugh",
                        ),
                        "soup-nap",
                        tone="playful",
                        tv=4,
                        shield=2,
                    ),
                    opt(
                        "take-vote-heat",
                        "ไม่ต้องพูดชื่อข้าวปั้นหน้ากล้องเลย ให้ฉันรับบทตัวร้ายถือทัพพีไปคนเดียวจนจบตอน | Keep Kaopun off the edit—let me play the lone ladle villain through the vote",
                        R(
                            K,
                            "ยอมสละซีนตัวเองเพื่อเด็กสิบเก้า... เอาเถอะ ผมจัดไฟตัวร้ายให้สุดอลังการเลย! | Taking the villain edit for a nineteen-year-old... fine, I’ll light you dramatically!",
                            "neutral",
                        ),
                        "noon-check",
                        tone="bold",
                        shield=3,
                        tv=2,
                    ),
                ],
                to=K,
                believed=out(
                    "soup-nap",
                    R(
                        K,
                        "ตกลงครับ เดี๋ยวผมให้ทีมหมอแวะดูน้องเงียบๆ หลังจบถ่ายด้วย | Deal. I’ll have the medic quietly check him right after wrap too.",
                        "roast-laugh",
                    ),
                    shield=3,
                ),
                doubted=out(
                    "noon-check",
                    R(
                        K,
                        "รับยาไปก่อนครับ แต่หน้ากล้องเที่ยงนี้ผมต้องได้คำตอบชัดๆ นะ | Take the medicine, and give me a clean answer onstage at noon.",
                        "neutral",
                    ),
                    tv=1,
                ),
            ),
            things=[
                thing(
                    "tonic-bottle",
                    "pill-bottle",
                    "ขวดยาธาตุน้ำขาว | Stomach tonic bottle",
                    "ข้างขวดติดสติกเกอร์พยาบาลเกาะ: 'กินหลังน้ำอุ่น พักในร่มสามชั่วโมง หายขาด' | Island medic label: 'Take with warm water, three hours shade rest, full recovery'",
                    81,
                    93,
                    9,
                    act="read",
                ),
            ],
        ),
        scene(
            "soup-nap",
            "ซุ้มเปลญวน | Shade hammock",
            "campsite",
            [
                L(
                    None,
                    "คุณเอายาธาตุกับลูกอมขิงมาให้ข้าวปั้น พี่กนกช่วยประคองให้น้องดื่มน้ำอุ่นแล้วเอนลงบนเปลญวนใต้ร่มไม้ | You bring Kaopun the tonic and ginger candy. Kanok helps him sip warm water and settle into a shaded hammock.",
                    "cut:wipe music:lullaby shot:hand",
                ),
                L(
                    P,
                    "(สีหน้าดีขึ้นทันตา) ขอบคุณทุกคนมากครับ... ผมนึกว่าเกมนี้มีแต่คนจ้องหักหลังกันซะอีก | (colour already returning) Thank you all... I thought this show was only about stabbing backs.",
                    "voice:warm stand:ally-kaopun=centre",
                    "roast-laugh",
                ),
                L(
                    J,
                    "เรตติ้งก็เรื่องหนึ่ง คนกินข้าวอุ่นก็เรื่องหนึ่งค่ะ นอนพักไปเลย เดี๋ยวพี่กับเพื่อนจัดการเวทีเที่ยงเอง | Ratings are one thing, hot soup is another. Sleep—we’ll handle the noon stage.",
                    "voice:warm stand:hr-jinda=left,ally-kaopun=centre",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(ห่มผ้าคลุมกันแดดให้ข้าวปั้น) หายดีแล้วค่อยมาแกะหอยให้พวกเรากินรอบเย็นนะน้อง | (tucks a light cloth over Kaopun) Rest up and you can grill shellfish for us tonight.",
                    "voice:soft gap:quick",
                ),
                L(
                    P,
                    "(ยิ้มตาปรือ) ตกลงครับพี่... ขอบคุณสำหรับซุปตีสามจริงๆ นะครับ | (sleepy grin) Deal... and thanks again for the 3 AM soup.",
                    "voice:warm",
                    "roast-laugh",
                ),
            ],
            go("fire-ring"),
        ),
        scene(
            "noon-check",
            "หม้อใบเดิมก่อนถ่ายสด | The pot before noon",
            "campsite",
            [
                L(
                    None,
                    "มิ้นท์ล้างทัพพีจนเงาวับวางไว้กลางลาน เสียงนกหวีดเรียกประชุมสภาเกาะดังขึ้น | Mint polishes the ladle gleaming bright as the camp whistle summons everyone to the council.",
                    "cut:wipe music:tense shot:pan sfx:whistle",
                ),
                L(
                    M,
                    "ข้าวปั้นได้กินยาแล้วหลับอยู่หลังเต็นท์ค่ะ ลินดาก็ส่งซิกมาแล้วว่าจะช่วยคุมจังหวะให้ | Kaopun took the tonic and is resting behind the tent. Linda signalled she’s backing our play.",
                    "voice:whisper stand:ally-mint=left",
                    "neutral",
                ),
                L(
                    "you",
                    "ฝากดูน้องตอนฉันขึ้นเวทีด้วยนะมิ้นท์ อย่าให้โดรนบินเข้าไปใกล้เต็นท์นั้นเด็ดขาด | Keep an eye on him while I’m onstage, Mint—no drones near that tent.",
                    "voice:serious gap:quick",
                ),
                L(
                    L_,
                    "(กระซิบผ่านไหล่) พร้อมแสดงบทตัวร้ายหรือยังคะ จอมโจรทัพพี | (whispers walking past) Ready for your villain close-up, Phantom Ladle?",
                    "voice:playful stand:gossip-linda=right,ally-mint=left",
                    "roast-laugh",
                ),
                L(
                    J,
                    "เดี๋ยวพี่ถือหม้อเปล่าเดินตามหลังไปเองค่ะ ให้กล้องเห็นเต็มตาเลย | I’ll march right behind you holding the empty pot for maximum drama.",
                    "voice:deadpan stand:hr-jinda=centre",
                    "roast-laugh",
                ),
            ],
            go("fire-ring"),
        ),
        scene(
            "tribal-vote",
            "สภาเกาะตอนเที่ยง | Noon island council",
            "game-show-stage",
            [
                L(
                    None,
                    "ไฟสตูดิโอกลางแจ้งเปิดจ้า กริชยกทัพพีสเตนเลสขึ้นชูเหมือนหลักฐานชิ้นเอก กล้องห้าตัวจับภาพทุกคนรอบกองไฟ | Outdoor stage lights flare. Krit holds the stainless ladle aloft like Exhibit A while five cameras ring the fire.",
                    "cut:doors mood:clear music:action shot:rise sfx:drumroll+",
                    card="12:00 น. · สภาเกาะร้อยล้าน | 12:00 PM · Island Council",
                ),
                L(
                    K,
                    "ถึงเวลาเปิดความจริงเรื่องทัพพีตีสามครับ! คุณจะบอกผู้ชมทั้งประเทศว่ายังไง! | Time for the truth of the 3 AM ladle! What do you tell the nation!",
                    "voice:excited stand:host-kritsada=centre",
                    "roast-laugh",
                ),
                L(
                    L_,
                    "(หันหาเลนส์แบบมืออาชีพ) ก่อนโหวต ขอดูสีหน้าเจ้าของทัพพีก่อนนะคะ! | (angles cleanly to camera) Before we vote, let’s hear from the owner of the ladle!",
                    "voice:dramatic stand:gossip-linda=right,host-kritsada=centre",
                    "roast-laugh",
                ),
                L(
                    J,
                    "(ยิ้มเย็นถือตะไคร้หนึ่งต้น) พูดเลยค่ะ เดี๋ยวพี่รับมุกต่อเอง | (calm smile, holding a stalk of lemongrass) Go ahead. I’ll catch your pass.",
                    "voice:warm stand:hr-jinda=left",
                    "roast-laugh",
                ),
            ],
            ask(
                "กล้องซูมเข้าใกล้หน้าคุณที่สุดของวัน ข้าวปั้นแอบชะโงกหน้าดูจากหลังต้นไม้ | The camera pushes into your tightest close-up yet. Kaopun peeks from behind a palm.",
                [
                    opt(
                        "raise-ladle-secret",
                        "(ยกทัพพีชูสูง) กองทัพเดินด้วยท้อง ซุปขิงพี่กนกช่วยคนป่วยทั้งเกาะได้! | (raises the ladle) An army marches on soup—Kanok’s ginger broth heals the island!",
                        R(
                            J,
                            "(ก้าวออกมากลางเฟรม) สูตรก๋วยเตี๋ยวเรือไม่ใส่พริกค่ะ ต้มให้คนปวดท้องตอนตีสาม อร่อยกว่ามาม่าดิบเยอะ! | (steps centre) Boat-noodle broth, zero chilli, simmered at 3 AM for a sore stomach!",
                            "roast-laugh",
                        ),
                        "boat-dock",
                        tone="sweet",
                        shield=4,
                        needs=when(shield=(4, None)),
                    ),
                    opt(
                        "cook-show-finale",
                        "นี่ไม่ใช่การขโมยเสบียง แต่คือรายการพิเศษ 'ครัวเกาะตีสามกับพี่กนก' ถ่ายฟรีเพื่อสปอนเซอร์! | Not ration theft—a bonus episode: '3 AM Island Kitchen with Kanok' for the sponsor!",
                        R(
                            K,
                            "สปอนเซอร์โทรเข้ามาห้องคอนโทรลแล้วครับ! เขาขอซื้อโฆษณาเพิ่มสามเบรก! | The sponsor just called control! Buying three extra ad breaks!",
                            "roast-laugh",
                        ),
                        "boat-dock",
                        tone="playful",
                        tv=4,
                    ),
                    opt(
                        "honest-camp-bond",
                        "เมื่อคืนมีคนไม่สบาย พวกเราแค่ต้มน้ำอุ่นให้กิน ถ้าการดูแลเพื่อนผิดกติกา โหวตฉันออกได้เลย | Someone was ill last night so we cooked warm soup. If caring breaks the rules, vote me out",
                        R(
                            L_,
                            "(โยนป้ายโหวตทิ้ง) ใครโหวตคนต้มซุปให้เพื่อนออกก็บ้าแล้วค่ะ! งดโหวตรอบนี้! | (tosses her ballot) Who votes out the soup crew? Skip this vote!",
                            "roast-laugh",
                        ),
                        "boat-dock",
                        tone="honest",
                        shield=4,
                    ),
                    opt(
                        "villain-exit",
                        "ใช่ ฉันกินเองหมดหม้อ โหวตฉันออกได้เลย จะได้กลับไปนอนแอร์! | Yep, ate the whole pot myself. Vote me off so I get air-con!",
                        R(
                            K,
                            "(อึ้งไปสองวิ) โห ยอมรับแบบไม่แคร์ใครเลย! งั้นนับคะแนนโหวตเลยครับ! | (stunned two beats) Unapologetic! Count the ballots!",
                            "shocked-rage",
                        ),
                        "boat-dock",
                        tone="dodge",
                        shield=-3,
                        tv=-3,
                    ),
                ],
                to=K,
                believed=out(
                    "boat-dock",
                    R(
                        K,
                        "นี่แหละครับตอนที่ดีที่สุดของซีซัน! ปรบมือให้เกาะร้อยล้านครับ! | Best episode of the season! Applause for Million-Baht Island!",
                        "roast-laugh",
                    ),
                    shield=2,
                    tv=2,
                ),
                doubted=out(
                    "boat-dock",
                    R(
                        K,
                        "ผู้ชมตัดสินเองทางบ้านได้เลยครับ ส่วนคืนนี้ค่ายเราสงบศึกชั่วคราว! | Viewers decide at home—truce in camp tonight!",
                        "neutral",
                    ),
                    tv=1,
                ),
            ),
            things=[
                thing(
                    "vote-urn",
                    "ballot-box",
                    "กล่องโหวตกลางกองไฟ | Campfire ballot box",
                    "ข้างกล่องมีรอยเขียนปากกาเมจิกจากข้าวปั้น: 'ขอบคุณสำหรับน้ำซุปร้อนๆ นะครับ' | Kaopun wrote on the side in marker: 'Thank you for the hot soup'",
                    81,
                    93,
                    10,
                    act="read",
                ),
            ],
        ),
        scene(
            "cam-setup",
            "ทางเดินเข้าห้องสารภาพบาป | Walk to the booth",
            "campsite",
            [
                L(
                    None,
                    "ระหว่างเดินไปซุ้มไม้ไผ่ ตากล้องเดินถอยหลังซูมหม้อเปล่าในมือคุณ พี่กนกส่งสายตานิ่งๆ ให้จากหลังเตาไฟ | On the walk to the bamboo booth, a cameraman backs up zooming on the empty pot. Kanok gives you one steady nod from the fire.",
                    "cut:none music:quiet shot:hand",
                ),
                L(
                    M,
                    "(กระซิบตอนเดินสวน) อย่าลืมนะว่าไฟแดงติดเมื่อไหร่คือพูดให้คนดูทั้งประเทศฟัง! | (whispers passing you) Remember—once that red lamp lights, the whole country listens!",
                    "voice:whisper stand:ally-mint=left",
                    "neutral",
                ),
                L(
                    "you",
                    "(สูดหายใจลึก) เข้าใจแล้ว หน้ากล้องเรื่องหนึ่ง หลังค่ายอีกเรื่องหนึ่ง | (deep breath) Got it. One story for TV, another for camp.",
                    "voice:calm gap:quick",
                ),
                L(
                    J,
                    "พี่จดยอดมาม่าไว้ครบแล้วค่ะ ข้างในพูดอะไรก็ได้แต่อย่าหลุดชื่อข้าวปั้นนะ | I’ve tallied every packet. Say what you must inside, just keep Kaopun out of it.",
                    "voice:soft stand:hr-jinda=right,ally-mint=left",
                    "neutral",
                ),
            ],
            go("confessional-1"),
        ),
        scene(
            "palm-shade",
            "ร่มมะพร้าวริมหาด | Palm-shaded sand",
            "campsite",
            [
                L(
                    None,
                    "ลมทะเลพัดผ่านแนวต้นมะพร้าว ลินดาเดินนำหน้าไปล้างมือเงียบๆ โดยไม่หันมามองกล้อง | Sea breeze rustles the palms. Linda walks ahead to rinse her hands, ignoring the trailing lens.",
                    "cut:none music:chill shot:pull",
                ),
                L(
                    M,
                    "(เดินมาสมทบ) ลูกอมขิงนี่ช่วยน้องได้เยอะแน่ เตรียมเข้าห้องสารภาพบาปรอบสองได้เลย! | (catches up) That ginger candy will help heaps—ready for confessional round two!",
                    "voice:warm stand:ally-mint=left",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "ลินดาดูแข็งๆ หน้ากล้อง แต่พอนอกไมค์เธอก็ห่วงน้องเหมือนกันนะ | Linda acts ice-cold on camera, yet off-mic she’s rooting for him too.",
                    "voice:warm gap:quick",
                ),
                L(
                    M,
                    "บนเกาะร้างแบบนี้ ไม่มีใครอยากชนะบนความลำบากของเด็กสิบเก้าหรอกค่ะ | Out here nobody wants to win off a sick nineteen-year-old.",
                    "voice:soft",
                    "neutral",
                ),
            ],
            go("confessional-2"),
        ),
        scene(
            "fire-ring",
            "ลานกองไฟก่อนโหวต | Gathering at the fire ring",
            "campsite",
            [
                L(
                    None,
                    "เสียงกลองเรียกทุกคนเดินมารวมตัวรอบลานกองไฟ ข้าวปั้นโบกมือเล็กๆ จากหลังต้นมะพร้าวแล้วค่อยๆ กลับไปนอนพัก | Drums summon everyone to the fire ring. Kaopun offers a tiny wave from behind a palm before resting.",
                    "cut:none music:tense shot:pan sfx:drumroll-",
                ),
                L(
                    J,
                    "พร้อมแล้วค่ะ เดี๋ยวพี่ถือต้นตะไคร้ไปยืนข้างๆ เป็นกองหนุน | Ready. I’ll stand beside you with a stalk of lemongrass as backup.",
                    "voice:warm stand:hr-jinda=left",
                    "roast-laugh",
                ),
                L(
                    K,
                    "(เช็กไมค์กลางลาน) กล้องหนึ่ง สอง สาม พร้อมนะครับ เดี๋ยวเริ่มถ่ายสภาเกาะในสิบวินาที! | (checks mic centre stage) Cameras one, two, three set—island council rolling in ten!",
                    "voice:excited stand:host-kritsada=centre",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(กำด้ามทัพพีแน่น) เอาล่ะ มาปิดคดีมาม่าตีสามกันให้จบสวยๆ | (grips the ladle handle) Time to wrap the 3 AM noodle case cleanly.",
                    "voice:calm gap:quick",
                ),
            ],
            go("tribal-vote"),
        ),
        scene(
            "boat-dock",
            "ท่าเรือข้างค่าย | Camp jetty",
            "campsite",
            [
                L(
                    None,
                    "หลังการโหวตเสร็จสิ้น ลมบ่ายพัดเอากลิ่นน้ำเค็มและเสียงคลื่นมาถึงลานกองไฟ ข้าวปั้นเดินยิ้มกว้างออกมาจากร่มไม้ | After the final call, the afternoon tide rolls past the jetty as Kaopun steps smiling out of the shade.",
                    "cut:none music:chill shot:pull sfx:splash-",
                ),
                L(
                    M,
                    "สีหน้าน้องกลับมาแดงมีเลือดฝาดแล้วค่ะ ยาธาตุกับซุปขิงได้ผลเกินคาด! | Colour’s right back in his cheeks—tonic and ginger soup worked magic!",
                    "voice:happy stand:ally-mint=left",
                    "roast-laugh",
                ),
                L(
                    K,
                    "กล้องหลักเก็บภาพครบแล้วครับ มาดูผลสรุปของคืนทัพพีตีสามกัน! | Main cameras got it all—let’s see how the night of the 3 AM ladle lands!",
                    "voice:warm stand:host-kritsada=centre",
                    "roast-laugh",
                ),
            ],
            go("finish"),
        ),
    ],
    endings=[
        ending(
            "boat-repaired",
            "secret",
            "น้ำซุปตีสามกับเรือสีฟ้า | 3 AM Soup and the Blue Boat",
            "ตอน 'ทัพพีตีสาม' ทำเรตติ้งสูงสุดของซีซัน ข้าวปั้นหายดีภายในบ่ายวันนั้นและอยู่ครบจนวันศุกร์ได้เบี้ยเลี้ยงซ่อมเรือให้พ่อครบทุกบาท แถมผู้ชมทางบ้านแห่ไปอุดหนุนร้านก๋วยเตี๋ยวเรือพี่กนกจนคิวยาวออกถนน เดือนต่อมาข้าวปั้นส่งรูปเรือสีฟ้าลำใหม่ที่ข้างกราบเรือเขียนชื่อว่า 'เรือทัพพี' | 'The 3 AM Ladle' breaks season ratings. Kaopun recovers by afternoon, makes Friday, and repairs his father’s fishing boat in full. Fans queue down the block at Kanok’s noodle shop. Next month Kaopun sends a photo of the freshly painted blue boat, named 'The Ladle' along the bow.",
            "รับยาจากกริชแบบตรงไปตรงมา แล้วชูทัพพีเล่าเรื่องน้ำซุปพี่กนกกลางสภาเกาะ | Take the tonic honestly from Krit and raise Kanok’s broth story at council",
            [
                L(
                    P,
                    "(ชูรูปเรือสีฟ้า) พ่อผมตั้งชื่อเรือให้เลยครับ พี่กนกกับพี่มาลงเรือฟรีตลอดชีวิต! | (holds up the blue-boat photo) Dad named the boat himself! Free rides for life!",
                    "mood:clear music:romantic voice:happy shot:closer stand:ally-kaopun=centre fx:stars-",
                    "roast-laugh",
                ),
                L(
                    J,
                    "เดี๋ยวพี่เอาหม้อก๋วยเตี๋ยวเรือลงไปขายบนเรือด้วยเลยค่ะ ท่าจะขายดี | I’ll bring my noodle pot right onto that boat. Guaranteed hit.",
                    "voice:warm stand:hr-jinda=left",
                    "roast-laugh",
                ),
            ],
            when(picked=["raise-ladle-secret"]),
            "campsite",
        ),
        ending(
            "no-vote-night",
            "good",
            "คืนที่ไม่มีใครโดนโหวตออก | The Night Nobody Went Home",
            "เป็นครั้งแรกในประวัติศาสตร์เกาะร้อยล้านที่ทั้งค่ายพร้อมใจกันโยนป้ายโหวตทิ้ง ข้าวปั้นได้พักจนหายสนิท ลินดาแบ่งลูกอมขิงให้ทั้งค่าย และกริชประกาศเพิ่มเสบียงน้ำซุปอุ่นให้ทุกคนทุกคืนจนจบซีซัน | For the first time in Million-Baht Island history, the whole camp tosses its ballots. Kaopun recovers completely, Linda shares ginger candy around the fire, and Krit adds nightly warm soup to camp rations.",
            "ปกป้องข้าวปั้นด้วยความจริงใจจนทั้งค่ายยอมวางแผนหักหลังลง | Protect Kaopun honestly until the whole camp drops the backstabbing",
            [
                L(
                    L_,
                    "อย่าเอาไปบอกใครนะว่าฉันร้องไห้ตอนถ่ายตอนนี้น่ะ เสียลุคตัวร้ายหมด | Tell nobody I cried during this episode. Ruins my villain brand.",
                    "mood:evening music:triumph voice:warm shot:pan stand:gossip-linda=right,ally-mint=left",
                    "roast-laugh",
                ),
                L(
                    M,
                    "ช้าไปแล้วลินดา ตากล้องซูมหน้าเธอเต็มจอเลยเมื่อกี้ | Too late, Linda—camera had you in full close-up.",
                    "voice:playful",
                    "roast-laugh",
                ),
            ],
            when(picked=["honest-camp-bond"]),
            "campsite",
        ),
        ending(
            "island-kitchen",
            "funny",
            "ครัวเกาะตีสาม | 3 AM Island Kitchen",
            "สปอนเซอร์บะหมี่ถูกใจมุก 'ครัวเกาะตีสาม' จนขอเปิดช่วงพิเศษให้พี่กนกสอนต้มมาม่าสมุนไพรทุกวันศุกร์ ส่วนคุณได้ตำแหน่งผู้ช่วยถือทัพพีประจำรายการ เรตติ้งดีจนกริชแทบไม่ต้องหาดราม่าปลอมอีกเลย | The noodle sponsor loves '3 AM Island Kitchen' so much they spin off a weekly cooking slot for Kanok with you as official ladle assistant. Ratings soar so high Krit stops manufacturing drama altogether.",
            "พลิกคดีขโมยเสบียงให้เป็นรายการทำอาหารกลางเกาะ | Spin the ration mystery into a live island cooking special",
            [
                L(
                    K,
                    "ต้อนรับสู่ครัวเกาะตีสามครับ! วันนี้เชฟกนกมีสูตรซุปขิงไล่ไข้! | Welcome to 3 AM Island Kitchen! Today Chef Kanok brews fever-beating ginger broth!",
                    "mood:clear music:festival voice:excited shot:rise stand:host-kritsada=centre fx:confetti",
                    "roast-laugh",
                ),
                L(
                    J,
                    "ขอดับไฟสปอตไลต์ลงหน่อยได้ไหมคะ น้ำซุปเดือดเร็วเกินไป | Could we dim one spotlight? The broth is boiling too fast.",
                    "voice:deadpan stand:hr-jinda=left",
                    "neutral",
                ),
            ],
            when(picked=["cook-show-finale"]),
            "game-show-stage",
        ),
        ending(
            "phantom-ladle",
            "funny",
            "ตำนานจอมโจรทัพพี | Legend of the Phantom Ladle",
            "คุณคุมซีนหน้ากล้องได้มันส์จนแฟนคลับตั้งฉายา 'จอมโจรทัพพี' ให้ติดเทรนด์อันดับหนึ่งทั้งสัปดาห์ ข้าวปั้นรอดอยู่ต่อสบายๆ ส่วนคุณได้ขายทัพพีลายเซ็นออนไลน์หมดเกลี้ยงห้าร้อยอันในสิบนาที | Your confessional performance trends number one all week as the 'Phantom Ladle.' Kaopun stays safely in camp, and signed ladles sell out five hundred units online in ten minutes.",
            "คุมเกมห้องสารภาพบาปให้สุดทางจนกลายเป็นตำนานหน้าจอ | Own the confessional camera all the way into reality-TV legend",
            [
                L(
                    M,
                    "คนสั่งซื้อทัพพีลายเซ็นคุณเพิ่มอีกสองร้อยอันแล้วค่ะพี่ จะให้เซ็นถึงเช้าไหม | Two hundred more orders for signed ladles! Planning to sign till dawn?",
                    "mood:clear music:playful voice:playful shot:pan stand:ally-mint=left,host-kritsada=right",
                    "roast-laugh",
                ),
                L(
                    K,
                    "ซีซันหน้ากลับมาเป็นกรรมการทัพพีด้วยนะครับ! | Come back next season as guest Ladle Judge!",
                    "voice:excited",
                    "roast-laugh",
                ),
            ],
            when(tv=(5, None)),
            "game-show-stage",
        ),
        ending(
            "boat-home",
            "bad",
            "เรือกลับฝั่งบ่ายสอง | The 2 PM Ferry Home",
            "คุณยอมรับบทตัวร้ายแล้วถูกโหวตออกตามแผน เรือสปีดโบ๊ตพาคุณกลับฝั่งตอนบ่ายสองอย่างเงียบๆ ข้าวปั้นรอดอยู่ต่อถึงวันศุกร์ได้เงินซ่อมเรือครบ แต่ทั้งประเทศจำคุณในฐานะคนที่แอบกินมาม่าหกซองตอนตีสามคนเดียว | You take the villain vote and ride the 2 PM speedboat back to shore. Kaopun survives to Friday and fixes his dad’s boat—while the entire country remembers you as the person who secretly ate six packs of noodles at 3 AM.",
            "ยอมรับผิดแทนแบบไม่แก้ต่างจนถูกโหวตออก | Take the full villain blame alone and sail off the island",
            [
                L(
                    "you",
                    "(มองเกาะที่เล็กลงเรื่อยๆ จากท้ายเรือ) อย่างน้อยเรือสีฟ้าลำนั้นก็ได้ซ่อมล่ะนะ | (watches the island shrink off the stern) At least that blue boat gets fixed.",
                    "mood:evening music:sad voice:soft shot:pull gap:long",
                ),
                L(
                    P,
                    "(ส่งข้อความเข้ามือถือตอนเรือถึงฝั่ง) ขอบคุณมากครับพี่ ผมจะเลี้ยงก๋วยเตี๋ยวพี่ทั้งปีเลย! | (texts as you dock) Thank you so much—noodles on me all year!",
                    "voice:warm via:phone",
                    "roast-laugh",
                ),
            ],
            None,
            "campsite",
        ),
    ],
    words=words(
        "ทัพพี,มาม่า,น้ำซุป,โดรน,เกาะ,ห้องสารภาพบาป",
        "ladle,noodles,broth,drone,island,confessional",
        "ขโมย,โกง,วางยา,ฆ่า",
        "steal,cheat,poison,kill",
    ),
    leads_to=(
        "s07-survival-fire-lighter",
        "กลับจากเกาะร้างไม่ทันไร ทีมสารคดีก็ชวนไปค่ายเอาตัวรอดกลางป่าอีกงาน คราวนี้จุดไฟด้วยไม้ไผ่ แต่ไฟแช็กสีชมพูดันร่วงต่อหน้ากล้อง | Barely back from the island, a wilderness crew casts you to spark fire from bamboo—until a neon pink lighter drops on camera",
    ),
    cover={"who": K, "backdrop": "backdrop.campsite"},
)
