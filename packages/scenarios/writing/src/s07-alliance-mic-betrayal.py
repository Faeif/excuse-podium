from dsl import *

# TRUTH: Reality tribal-council elimination special! You meant to DM your ally Mint a secret plan ("โหวตกัปตันภัทรออกคืนนี้เลย!")—and accidentally posted it straight into the ALL-PLAYERS group chat! Now ALL six players have read the exact betrayal plan, read receipts sit at 6/6, and nobody deletes the message—so everybody has to bluff with open cards!
# HEART: Beloved Captain Phat (who carried the tribe all season) actually WANTS to be voted out tonight and CANNOT say so—his little board-game/coffee cafe opens this Saturday and he's terrified of quitting and letting fans and teammates down. That's why he refuses to delete the screenshot and subtly nudges the council to vote him out heroically!
P, M, B, L_, S = (
    "captain-phat",
    "ally-mint",
    "jury-bank",
    "gm-luktao",
    "gossip-somjeed",
)

play(
    "s07-alliance-mic-betrayal",
    "ข้อความที่ไม่มีใครกดลบ | The Message Nobody Deletes",
    "เผลอส่งแผนโหวตกัปตันออกลงกรุ๊ปใหญ่ ทุกคนอ่านครบแล้วแต่ไม่มีใครกดลบ ต้องบลัฟกันแบบหงายไพ่ | You accidentally sent the blindside plan to the main group chat—now everyone bluffs with open cards",
    "ก่อนเข้าสภาโหวตออก คุณส่งข้อความลับ 'โหวตกัปตันภัทรออกเลย' ผิดเข้ากรุ๊ปใหญ่ อ่านครบทุกคนแต่ไม่มีใครลบ ทุกคนต้องบลัฟแบบหงายไพ่—ก่อนจะรู้ว่าทำไมกัปตันถึงโล่งใจ | Before tribal council, your blindside text 'Vote Captain Phat out' hits the main chat. Read 6/6, undeleted. Everyone bluffs with open cards—till you spot why Phat looks relieved.",
    "heat",
    "s07-survival-gameshow",
    cast=[
        cast(
            P,
            "กัปตันภัทร ขวัญใจมหาชน | Captain Phat",
            "cast.rooftop-mookata.guy.neutral",
            "หัวหน้าเผ่าขวัญใจคนดูที่แบกทีมมาทุกด่าน ยิ้มสุภาพตลอดแม้เพิ่งอ่านแผนหักหลังตัวเองเต็มจอ | Fan-favourite tribe leader who carried every challenge—smiling calmly after reading his own blindside",
            "ร้านกาแฟเล็กๆ ที่เก็บเงินสร้างมาสามปีจะเปิดวันเสาร์นี้ แต่อายไม่กล้าถอนตัวเลยแอบหวังให้เพื่อนโหวตออกอย่างสมศักดิ์ศรี | His dream café opens Saturday; too loyal to quit, secretly hoping the tribe votes him out cleanly",
        ),
        cast(
            M,
            "มิ้นท์ คู่หูสายเนียน | Mint the Smooth Ally",
            "avatar.f4-chaotic",
            "พันธมิตรลับของคุณที่รับมือวิกฤตได้ไวเหมือนนักกฎหมาย พยายามช่วยแถว่าข้อความนั่นคือรหัสลับ | Your lightning-fast secret ally trying to spin the leaked message as a clever decoy",
            "จริงๆ แอบสงสัยตั้งแต่เมื่อเช้าว่าทำไมภัทรเก็บกระเป๋าเสื้อผ้าพับเรียบร้อยแล้ว | Noticed Phat had already neatly packed his suitcase this morning",
        ),
        cast(
            B,
            "แบงก์ ประธานลูกขุน | Jury Chair Bank",
            "avatar.m4-biz",
            "ประธานคณะลูกขุนสุดเป๊ะที่ถือแท็บเล็ตแคปหน้าจอข้อความหลุดไว้เป็นหลักฐานชิ้นเอก | Buttoned-up jury chair clutching a tablet screenshot of your leaked message",
            "อยากเห็นเกมชิงไหวพริบที่จริงใจมากกว่าดราม่าหักหลังลับหลัง | Respects bold open-card strategy far more than cowardly backstabbing",
        ),
        cast(
            L_,
            "อาจารย์ลูกเต๋า | Game Master Luktao",
            "character.shark-vc",
            "ผู้ดำเนินรายการสภาโหวตออกที่รู้จักแก๊งคุณตั้งแต่คืนหมาป่าคาเฟ่ ชอบเกมบลัฟหงายไพ่เป็นชีวิตจิตใจ | Tribal-council host from Werewolf Café nights, thrilled by open-hand bluffing",
            "รู้วันเปิดร้านกาแฟของภัทรแต่คุมกติกาให้เป็นกลางร้อยเปอร์เซ็นต์ | Knows Phat’s café opening date yet keeps the council strictly impartial",
        ),
        cast(
            S,
            "ส้มจี๊ด | Somjeed",
            "cast.dorm-night.somjeed.neutral",
            "เพื่อนสายเก็บข้อมูลจากแก๊งหมาป่าที่แคปทุกประโยคในกรุ๊ปแชตพร้อมจับพิรุธทุกคน | Sharp observer from Werewolf nights logging every chat slip and raised eyebrow",
            "เห็นตั๋วรถกลับบ้านวันเสาร์โผล่จากกระเป๋าเสื้อกัปตันภัทรตั้งแต่ตอนเที่ยง | Spotted Saturday’s return bus ticket sticking out of Phat’s jacket at noon",
        ),
    ],
    follows=after(
        "s08-werewolf-cafe-betrayal",
        "หมาป่าในกรุ๊ปไลน์ | Werewolf in the Group Chat",
        2,
        (
            "never-bit",
            "หมาป่าที่ไม่เคยกัดใคร | The Wolf Who Never Bit",
            [
                L(
                    None,
                    "หลังจากค่ำคืนหมาป่าที่ไม่มีใครยอมกัดกัน อาจารย์ลูกเต๋าก็ชวนคุณกับส้มจี๊ดมาลงสนามเรียลลิตี้สภาโหวตออกของจริง—และข้อความในกรุ๊ปใหญ่ก็เพิ่งลั่นออกไปเต็มตา | After the Werewolf night where nobody had the heart to bite, GM Luktao brought you and Somjeed onto a real tribal-council show—where your secret DM just landed in the main chat.",
                    "mood:neon music:tense shot:pan",
                ),
            ],
        ),
        (
            "last-friday",
            "ศุกร์สุดท้าย ที่ดีที่สุด | The Best Last Friday",
            [
                L(
                    None,
                    "หลังจากคืนวันศุกร์ที่หัวเราะกันสี่สิบเอ็ดครั้ง อาจารย์ลูกเต๋าก็ดึงคุณกับส้มจี๊ดมาร่วมรายการสภาโหวตออกระดับประเทศ จนกระทั่งนิ้วคุณดันกดส่งแผนลับผิดห้องแชต | After that Friday of forty-one laughs, GM Luktao drafted you and Somjeed onto primetime Tribal Council—where your thumb just sent a blindside plan to the main group.",
                    "mood:neon music:playful shot:pan",
                ),
            ],
        ),
        (
            "seven-nights",
            "หมาป่าเจ็ดวัน | Seven Nights of Werewolf",
            [
                L(
                    None,
                    "การเล่นหมาป่าเจ็ดวันติดทำให้คุณกับส้มจี๊ดกลายเป็นเซียนบลัฟที่อาจารย์ลูกเต๋าชวนมาแข่งสภาโหวตออก—แต่เซียนแค่ไหนก็ยังเผลอส่งแผนลับลงกรุ๊ปใหญ่จนได้ | Seven nights straight of Werewolf turned you and Somjeed into master bluffers for Luktao’s TV tribal council—yet even masters mis-send a DM into the main chat.",
                    "mood:neon music:action shot:pan",
                ),
            ],
        ),
        (
            "friday-photo",
            "รูปวันศุกร์ | The Friday Photo",
            [
                L(
                    None,
                    "รูปวันศุกร์ข้างเตาหมูกระทะทำให้รายการเกมโชว์ของอาจารย์ลูกเต๋าเชิญคุณกับส้มจี๊ดมาร่วมเผ่าเดียวกัน—ก่อนที่ข้อความโหวตกัปตันภัทรจะเด้งขึ้นจอมือถือทุกคนพร้อมกัน | That grinning Friday photo landed you and Somjeed on Luktao’s strategy show—right until your message to vote out Captain Phat pings every phone at once.",
                    "mood:neon music:playful shot:pan",
                ),
            ],
        ),
        (
            "new-master",
            "อาจารย์คนใหม่ | The New Master",
            [
                L(
                    None,
                    "หลังรับผ้าคลุมบอร์ดจากอาจารย์ลูกเต๋า คุณกับส้มจี๊ดก็ถูกดึงเข้าสู่เวทีสภาโหวตออกของจริง ที่แผนหักหลังเพิ่งเด้งเข้ากรุ๊ปใหญ่แบบหงายไพ่ครบหกคน | Fresh off taking Luktao’s tabletop crown, you and Somjeed enter a real TV tribal council—where your secret plan just hit the main chat for all six players.",
                    "mood:neon music:mystery shot:pan",
                ),
            ],
        ),
        (
            "busy-friday",
            "ศุกร์นี้ติดธุระ | Busy This Friday",
            [
                L(
                    None,
                    "หลังศุกร์ที่ทุกคนส่งข้อความ 'ติดธุระ' พร้อมกัน อาจารย์ลูกเต๋าเลยจับคุณกับส้มจี๊ดมาเข้าสภาโหวตออกที่ห้ามหนี—แล้วข้อความลับของคุณก็เด้งเข้ากรุ๊ปใหญ่เข้าจนได้ | After everyone texted 'busy Friday' in sync, Luktao pulled you and Somjeed into a televised tribal council—where your secret plan just fired into the group chat.",
                    "mood:neon music:tense shot:pan",
                ),
            ],
        ),
        [
            L(
                None,
                "สิบห้านาทีก่อนสภาโหวตออก เสียงแจ้งเตือนมือถือหกเครื่องดังติ๊งพร้อมกัน ข้อความ 'คืนนี้โหวตกัปตันภัทรออกเลย' ขึ้นอ่านครบทั้งกรุ๊ปใหญ่แล้ว! | Fifteen minutes before tribal council, six phones chime in unison. 'Vote Captain Phat out tonight' sits Read 6/6 in the main group chat.",
                "mood:neon music:tense shot:pan",
            ),
        ],
    ),
    meters=[
        meter(
            "bluff",
            "บลัฟหงายไพ่ | Open-card bluff",
            -1,
            6,
            "rumour",
            "ขึ้นเมื่อพลิกข้อความหลุดให้กลายเป็นเกมจิตวิทยาขั้นเทพ | Rises when you spin the leaked DM into high-level mind games",
        ),
        meter(
            "phat",
            "อ่านใจกัปตันภัทร | Reading Captain Phat",
            -1,
            6,
            "heart",
            "ขึ้นเมื่อสังเกตเห็นเหตุผลที่แท้จริงว่าทำไมภัทรอยากออกอย่างสง่างาม | Rises when you catch why Phat quietly hopes to exit with grace",
        ),
    ],
    scenes=[
        scene(
            "group-ping",
            "ติ๊ง! อ่านแล้ว 6 คน | Ping! Read by 6",
            "game-show-stage",
            [
                L(
                    None,
                    "ติ๊ง! เสียงแจ้งเตือนกรุ๊ป 'เผ่าไฟแรง (รวมทุกคน)' ดังพร้อมกันหกเครื่อง ข้อความคุณค้างหราว่า 'มิ้นท์ คืนนี้โหวตกัปตันภัทรออกเลยนะ!' และหมดเวลายกเลิกแล้ว! | Ping! Six phones buzz in 'Tribe Fire (ALL)'. Your text gleams onscreen: 'Mint—blindside Captain Phat tonight!'—and unsend just expired!",
                    "cut:curtain mood:alarm music:tense shot:whip sfx:message+ fx:snap",
                    card="20:45 น. · อ่านแล้ว 6/6 · เหลือ 15 นาทีก่อนโหวต | 8:45 PM · Read 6/6 · 15m to Vote",
                ),
                L(
                    M,
                    "(เบิกตากว้างเอามือปิดปากก่อนรีบทำหน้านิ่งขั้นสุด) ...เยี่ยมมากเพื่อน ส่งผิดห้องได้แม่นยำกว่าลูกธนูอีก | (claps a hand over her mouth, then snaps into a poker face) ...Flawless aim, partner. Dead centre of the main group.",
                    "voice:deadpan stand:ally-mint=left",
                    "facepalm-done",
                ),
                L(
                    B,
                    "(กดแคปหน้าจอเสียงดังแชะแล้วยกแท็บเล็ตขึ้น) ชัดเจนครบหกเครื่องครับ! ข้อความนี้ไม่มีใครลบได้แล้ว สภาโหวตออกคืนนี้เดือดแน่นอน! | (loud screenshot click, hoisting his tablet) Captured on all six screens! Undeletable—tribal council is going nuclear!",
                    "voice:excited stand:jury-bank=right,ally-mint=left",
                    "roast-laugh",
                    moves=[
                        move(
                            B,
                            (0, 82, 0, 100, 0, "neutral"),
                            (0.5, 62, 0, 108, -3, "roast-laugh"),
                        )
                    ],
                ),
                L(
                    L_,
                    "(อาจารย์ลูกเต๋ายิ้มกริ่มเหมือนได้เจอเกมหมาป่ารอบที่ดีที่สุดในชีวิต) หงายไพ่หมดหน้าตักก่อนเข้าสภาแบบนี้... น่าสนุกกว่าเดิมสิบเท่าเลยนะครับ! | (GM Luktao grins like it’s his dream Werewolf round) All cards face-up before tribal? Ten times more thrilling!",
                    "voice:playful stand:gm-luktao=centre",
                    "roast-laugh",
                ),
                L(
                    P,
                    "(กัปตันภัทรจ้องจอมือถือเงียบๆ แล้วยิ้มมุมปากแบบโล่งใจแปลกๆ ก่อนรีบเก๊กหน้าขรึม) ...อ้อ คิดจะโหวตผมออกคืนนี้เหรอครับ ไหนลองอธิบายแผนให้ฟังหน่อยสิ | (Captain Phat reads his phone with an oddly relieved flicker before composing himself) ...Voting me out tonight? Let’s hear your pitch.",
                    "voice:calm stand:captain-phat=far-left",
                    "neutral",
                ),
            ],
            ask(
                "ทุกคนอ่านครบ 6/6 แล้วไม่มีใครลบ! คุณจะพลิกไพ่หงายบนโต๊ะนี้ยังไง | Read 6/6 and undeleted. How do you play an open hand?",
                [
                    opt(
                        "reverse-bluff-play",
                        "ตั้งใจส่งเข้ากรุ๊ปใหญ่! แผนหงายไพ่เช็กอาการ ใครรีบเข้าข้างกัปตันคนนั้นมีพิรุธ! | Sent it to main chat on purpose! Open-hand test—whoever panics first is guilty!",
                        R(
                            B,
                            "(หรี่ตามองแท็บเล็ตอย่างทึ่ง) ...จิตวิทยาซ้อนสามชั้นเลยเหรอครับเนี่ย ชักเริ่มสนุกแล้วสิ! | (squints at his tablet, impressed) ...Triple-layer reverse psychology? Now I’m hooked!",
                            "roast-laugh",
                        ),
                        "fork-open-cards",
                        tone="bluff",
                        bluff=3,
                    ),
                    opt(
                        "watch-phat-smile",
                        "ก็ใช่ ฉันคิดจะโหวตภัทรจริง—แต่เดี๋ยวนะ ทำไมกัปตันถึงดูไม่โกรธแถมแอบยิ้มโล่งใจล่ะ?! | Yeah, I meant it—wait, why do YOU look relieved instead of angry, Captain?!",
                        R(
                            P,
                            "(สะดุ้งนิดเดียวแล้วรีบหัวเราะกลบเกลื่อน) ปะ...เปล่านะครับ ผมแค่ชอบเกมที่มีสีสัน! | (startles a fraction, laughing it off) N-not at all! Just admire bold gameplay!",
                            "shocked-rage",
                        ),
                        "fork-phat-bag",
                        tone="bold",
                        phat=3,
                        bluff=1,
                    ),
                    opt(
                        "blame-autocorrect",
                        "พิมพ์ผิด! จะพิมพ์ว่า 'คืนนี้โหวตกัปตันภัทรออก... ไปกินหมูกระทะหลังจบเกมกัน' ต่างหาก! | Typo! Meant 'Vote Captain Phat out... to pick our post-show barbecue spot!'",
                        R(
                            S,
                            "(ยิ้มขำจดลงสมุด) มุกนี้เคยใช้ตอนคืนหมาป่าแล้วนะแก แต่ฉันยอมให้คะแนนความไว! | (giggles jotting notes) You pulled that on Werewolf night—points for speed though!",
                            "roast-laugh",
                        ),
                        "fork-open-cards",
                        tone="playful",
                        bluff=2,
                    ),
                ],
                to=B,
                believed=out(
                    "fork-open-cards",
                    R(
                        B,
                        "ลูกขุนชอบคนไม่ยอมแพ้ง่ายๆ ครับ! เหลือสิบนาทีก่อนเข้าคบเพลิง ไปเดินเกมกันให้เต็มที่เลย! | The jury loves nerve! Ten minutes till torches—work the room!",
                        "roast-laugh",
                    ),
                    bluff=2,
                ),
                doubted=out(
                    "fork-phat-bag",
                    R(
                        B,
                        "ฟังดูแถอยู่ดีนะครับ แต่ผมจะรอดูหน้าคบเพลิงว่าใครจะกล้าเขียนชื่อใคร! | Sounds like pure spin—let’s see whose name hits the urn!",
                        "neutral",
                    ),
                    phat=1,
                ),
            ),
            things=[
                thing(
                    "leaked-screen",
                    "phone-ringing",
                    "หน้าจอแชต 'อ่านแล้ว 6 คน' | The 'Read 6/6' group chat",
                    "ข้อความของคุณยังค้างเด่นอยู่บนสุด และมีเพียงกัปตันภัทรคนเดียวที่กดอิโมจิยกนิ้วโป้งให้ข้อความนั้น! | Your blindside plan sits undeleted—and Captain Phat is the ONLY person who gave it a thumbs-up reaction!",
                    80,
                    93,
                    10,
                    act="read",
                ),
            ],
        ),
        scene(
            "fork-open-cards",
            "วงซุบซิบหงายไพ่ | Open-card whispers",
            "game-show-stage",
            [
                L(
                    None,
                    "หลังฉากห้องพักเผ่า ทุกคนนั่งถือมือถือเปิดหน้าจอแชตเดียวกันหมด ไม่มีใครซ่อนแผนอีกต่อไป มิ้นท์รีบดึงคุณกับส้มจี๊ดเข้ามุมข้างลังอุปกรณ์ | In the tribe lounge, every player stares at the exact same chat thread—zero secrets left. Mint pulls you and Somjeed beside the prop crates.",
                    "cut:wipe music:mystery shot:pan",
                ),
                L(
                    M,
                    "(กระซิบไวปานสายฟ้า) เฮ้ย... แต่เรื่องแปลกคือเมื่อเช้าฉันเห็นภัทรพับเสื้อผ้าทุกตัวใส่กระเป๋าเดินทางรูดซิปเรียบร้อยแล้วนะ! | (rapid whisper) Weirdest thing—this morning I saw Phat already fold every shirt and zip his suitcase shut!",
                    "voice:whisper stand:ally-mint=left",
                    "shocked-rage",
                ),
                L(
                    S,
                    "(หยิบรูปถ่ายจากมือถือให้ดู) และตอนเที่ยงฉันเห็นใบปลิวเปิดร้านกาแฟวันเสาร์นี้กับตั๋วรถกลับบ้านโผล่จากกระเป๋าเสื้อพี่ภัทรด้วย! | (flashes a photo on her phone) And at noon I saw a Saturday café-opening flyer and a bus ticket sticking out of Phat’s jacket!",
                    "voice:whisper stand:gossip-somjeed=right,ally-mint=left",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(ตาโตทันที) เดี๋ยวนะ... แปลว่ากัปตันภัทรกดไลก์ข้อความหลุดของเรา เพราะเขาอยากโดนโหวตออกคืนนี้เหรอ?! | (eyes widening) Wait... Captain Phat thumbs-upped my leak because he WANTS to be voted out tonight?!",
                    "voice:surprised gap:quick",
                ),
            ],
            go("lounge-clue"),
        ),
        scene(
            "fork-phat-bag",
            "กระเป๋าเดินทางที่รูดซิปแล้ว | The zipped suitcase",
            "game-show-stage",
            [
                L(
                    None,
                    "คุณเดินผ่านมุมเก็บสัมภาระหลังเวทีแล้วสะดุดตากับกระเป๋าเดินทางของกัปตันภัทร—ของทุกชิ้นถูกพับเก็บเรียงเป๊ะพร้อมป้ายชื่อผู้โดยสารวันเสาร์ ส้มจี๊ดยืนกอดอกดูอยู่ข้างๆ | Passing the backstage luggage rack, you spot Captain Phat’s suitcase zipped neat with a Saturday travel tag. Somjeed stands arms-crossed beside it.",
                    "cut:wipe music:mystery shot:closer",
                ),
                L(
                    S,
                    "เห็นเหมือนกันใช่ไหมแก... คนที่อยากอยู่ต่อถึงสัปดาห์หน้าไม่เก็บแปรงสีฟันลงกระเป๋าล่วงหน้าหรอก | Spotted it too, huh... Nobody planning to stay next week packs their toothbrush before council.",
                    "voice:playful stand:gossip-somjeed=right",
                    "roast-laugh",
                ),
                L(
                    M,
                    "(เดินตามมาสมทบ) แถมเมื่อกี้ภัทรยังแอบมากระซิบชมฉันว่า 'แผนโหวตผมออกของพวกคุณมีน้ำหนักมากเลยนะ'! | (joins in amazed) He even whispered to me that our plan to vote him out 'makes strong strategic sense'!",
                    "voice:surprised stand:ally-mint=left,gossip-somjeed=right",
                    "shocked-rage",
                ),
                L(
                    "you",
                    "(มองป้ายเปิดร้านกาแฟที่เหน็บอยู่ข้างซิปกระเป๋า) วันเสาร์นี้ร้านกาแฟของภัทรเปิดวันแรก... แต่เขาไม่กล้าขอถอนตัวกลัวทีมเสียกำลังใจ | (spots a café flyer tucked by the zipper) His café opens Saturday... and he’s too loyal to quit on his tribe.",
                    "voice:soft gap:quick",
                ),
            ],
            go("lounge-clue"),
        ),
        scene(
            "lounge-clue",
            "เหลือแปดนาทีก่อนคบเพลิง | Eight minutes to torches",
            "game-show-stage",
            [
                L(
                    None,
                    "เสียงกลองเริ่มซาวด์เช็กจากลานสภาโหวตออก อาจารย์ลูกเต๋าเดินถือคบเพลิงผ่านมาแล้วหยุดส่งยิ้มมีนัยให้คุณ | Tribal drums sound-check beyond the curtain. GM Luktao strolls past with a torch, flashing you a knowing smile.",
                    "cut:none music:tense shot:pan sfx:drumroll-",
                ),
                L(
                    L_,
                    "เหมือนตอนเล่นหมาป่าที่คาเฟ่เลยนะครับ—บางทีคนที่อยากโดนโหวตออกมากที่สุด ก็คือคนที่ยิ้มสงบที่สุดบนโต๊ะ | Just like Werewolf Café... sometimes the calmest smile at the table wants the vote most.",
                    "voice:playful stand:gm-luktao=centre",
                    "roast-laugh",
                ),
                L(
                    S,
                    "อาจารย์ลูกเต๋าก็รู้เรื่องร้านกาแฟพี่ภัทรใช่ไหมคะ แต่พูดตรงๆ ไม่ได้เพราะติดกติกา | You know about Phat’s café too, right Luktao—just bound by host neutrality?",
                    "voice:curious stand:gossip-somjeed=right,gm-luktao=centre",
                    "neutral",
                ),
                L(
                    L_,
                    "(แตะนิ้วจุ๊ปากยิ้มๆ) ผมพูดได้แค่ว่า อีกห้านาทีเจอกันที่ลานคบเพลิงครับ! | (places a finger to his lips smiling) All I can say is: five minutes to torchlight!",
                    "voice:warm",
                    "roast-laugh",
                ),
            ],
            go("chat-silence"),
        ),
        scene(
            "chat-silence",
            "ห้องแชตที่ไม่มีใครกล้าพิมพ์ | The silent group chat",
            "game-show-stage",
            [
                L(
                    None,
                    "ในห้องพักเผ่า ไม่มีใครกดพิมพ์อะไรต่อในกรุ๊ปใหญ่สักตัวอักษรเดียว แต่ทุกคนคอยแอบชำเลืองสีหน้ากัปตันภัทรที่กำลังชงกาแฟดริปอย่างสบายใจ | In the tribe lounge, nobody dares type another word in the group chat—every eye tracks Captain Phat calmly pouring drip coffee.",
                    "cut:none music:mystery shot:closer",
                ),
                L(
                    M,
                    "(กระซิบข้างหูคุณ) ดูเขาชงกาแฟสิแก... คนกำลังจะโดนโหวตออกไม่น่าจะดริปกาแฟใจเย็นขนาดนี้นะ | (whispers) Look at his steady pour... nobody dreading elimination drips coffee that peacefully.",
                    "voice:whisper stand:ally-mint=left",
                    "neutral",
                ),
                L(
                    B,
                    "(เดินถือแท็บเล็ตผ่านหน้าห้องพักไปที่ลานโหวต) อีกห้านาทีเจอกันรอบกองไฟนะครับทุกคน เตรียมเหตุผลเด็ดๆ ไว้ด้วย! | (strolls past holding his tablet) Five minutes to the fire ring, folks—bring sharp arguments!",
                    "voice:serious stand:jury-bank=right,ally-mint=left",
                    "neutral",
                ),
                L(
                    "you",
                    "(สูดหายใจเดินตามภัทรออกไปข้างนอก) เดี๋ยวฉันขอไปคุยกับกัปตันสองต่อสองแป๊บหนึ่งก่อนเข้าลาน | (follows Phat outside) Going to talk to the Captain one-on-one before torches light.",
                    "voice:calm gap:quick",
                ),
            ],
            go("phat-corner"),
        ),
        scene(
            "phat-corner",
            "มุมเงียบข้างคบเพลิง | Quiet corner by the torches",
            "campsite",
            [
                L(
                    None,
                    "ก่อนเข้าสู่ลานโหวต คุณพบกัปตันภัทรยืนคนเดียวใต้เงาซุ้มไม้ มือลูบใบปลิวเปิดร้านกาแฟแผ่นเล็กๆ อยู่เงียบๆ | Outside the torch ring, you find Captain Phat standing alone under a timber arch, thumbing a tiny café grand-opening flyer.",
                    "cut:black mood:night music:quiet shot:closer",
                    card="20:54 น. · หลังลานคบเพลิง | 8:54 PM · Behind the Torches",
                ),
                L(
                    P,
                    "(สะดุ้งเล็กน้อยก่อนพับใบปลิวเก็บแล้วยิ้มเก้อ) ...เห็นแล้วสินะครับ ร้านกาแฟเล็กๆ ที่ผมกับน้องสาวเก็บเงินสร้างมาสามปี ดันได้ฤกษ์เปิดวันเสาร์นี้พอดี | (startles slightly, folding the flyer with a sheepish grin) ...Caught me. The little café my sister and I saved three years for opens this Saturday.",
                    "voice:soft stand:captain-phat=centre gap:long",
                    "facepalm-done",
                ),
                L(
                    "you",
                    "แล้วทำไมไม่บอกทีมตรงๆ ล่ะภัทร พวกเราเข้าใจอยู่แล้ว | Why not just tell the tribe, Phat? Everyone would understand.",
                    "voice:soft gap:quick",
                ),
                L(
                    P,
                    "ถ้าผมขอถอนตัวกลางซีซัน แฟนรายการจะว่าผมทิ้งทีมกลางคัน แถมสัญญาถ่ายทำก็ยุ่งยาก... พอเห็นข้อความหลุดของคุณในกรุ๊ปใหญ่ ผมดีใจแทบกรี๊ดเลยครับ | Quitting mid-season lets fans and teammates down, plus contract headaches... Honestly, when your message popped up in the main group, I nearly cheered.",
                    "voice:warm gap:long",
                    "roast-laugh",
                ),
            ],
            ask(
                "ภัทรยิ้มเก้ออยู่ตรงหน้า เหลือสามนาทีก่อนอาจารย์ลูกเต๋าเรียกทุกคนนั่งรอบกองไฟ | Phat smiles sheepishly—three minutes before Luktao summons the council.",
                [
                    opt(
                        "stage-honour-vote",
                        "จับมือวางแผนตรงนี้! ฉันจะยกย่องนายเป็นคนที่เก่งสุดจนต้องโหวตออก นายจะได้ออกอย่างตำนาน! | Deal! I’ll praise you as our biggest threat so you exit a legend—and open Saturday!",
                        R(
                            P,
                            "(ยิ้มกว้างจนตาหยี จับมือคุณแน่น) สุดยอดพันธมิตร!! วันเสาร์เชิญทั้งเผ่าไปกินกาแฟฟรีตลอดวันเลยนะครับ! | (shakes your hand grinning ear to ear) Ultimate ally!! Free coffee for the whole tribe Saturday!",
                            "roast-laugh",
                        ),
                        "fork-legend-exit",
                        tone="sweet",
                        phat=4,
                    ),
                    opt(
                        "keep-open-chaos",
                        "งั้นในสภาฉันจะบลัฟหงายไพ่ให้แบงก์ทึ่งสุดชีวิต แล้วปล่อยให้เสียงโหวตพานายกลับร้านเอง! | I’ll run a wild open-card bluff for Bank and let the ballots carry you home!",
                        R(
                            P,
                            "(หัวเราะชอบใจ) ได้เลยครับ เดี๋ยวผมแกล้งทำหน้าช็อกสุดฝีมือตอนอาจารย์ลูกเต๋าอ่านชื่อผม! | (laughs delighted) Deal—I’ll give an Oscar-worthy gasp when Luktao reads my name!",
                            "roast-laugh",
                        ),
                        "fork-jury-pitch",
                        tone="playful",
                        bluff=4,
                        phat=2,
                    ),
                    opt(
                        "tell-bank-truth",
                        "ลองแอบกระซิบบอกแบงก์กับมิ้นท์เรื่องร้านกาแฟไหม จะได้ไม่มีใครโกรธกันตอนจบเกม | Should we quietly let Bank and Mint know about your café so zero hard feelings linger?",
                        R(
                            P,
                            "บอกแค่มิ้นท์กับส้มจี๊ดก็พอครับ อย่าให้แบงก์รู้เดี๋ยวเขานึกว่าเรานัดกันล็อกผลโหวต! | Tell Mint and Somjeed only—keep Bank in the dark so it stays pure strategy!",
                            "neutral",
                        ),
                        "fork-jury-pitch",
                        tone="honest",
                        phat=3,
                        bluff=1,
                    ),
                ],
                to=P,
                believed=out(
                    "fork-legend-exit",
                    R(
                        P,
                        "ขอบใจมากจริงๆ นะครับ ข้อความส่งผิดห้องของคุณกลายเป็นของขวัญที่ดีที่สุดในชีวิตผมเลย | Seriously, thank you—your mis-sent text just became the best gift of my life.",
                        "roast-laugh",
                    ),
                    phat=2,
                ),
                doubted=out(
                    "fork-jury-pitch",
                    R(
                        P,
                        "เอาตามเกมเต็มที่เลยครับ เจอกันรอบคบเพลิงในสองนาที! | Play it full throttle—see you by the torches in two minutes!",
                        "roast-laugh",
                    ),
                    bluff=2,
                ),
            ),
            things=[
                thing(
                    "cafe-flyer",
                    "love-letter",
                    "ใบปลิวเปิดร้านกาแฟกัปตันภัทร | Captain Phat’s café opening flyer",
                    "เขียนว่า 'คาเฟ่คบเพลิง · เปิดวันเสาร์ 09:00 น. กัปตันภัทรชงเองทุกแก้ว' | Reads: 'Torch Café · Opening Saturday 9 AM — Every cup brewed by Phat himself'",
                    18,
                    93,
                    10,
                    as_="paper",
                    act="read",
                ),
            ],
        ),
        scene(
            "fork-legend-exit",
            "ซักซ้อมบทตำนาน | Rehearsing a legendary exit",
            "campsite",
            [
                L(
                    None,
                    "คุณรีบกระซิบแผน 'ส่งกัปตันออกอย่างสมศักดิ์ศรี' ให้มิ้นท์กับส้มจี๊ดฟัง ทั้งสองคนพยักหน้ายิ้มกว้างทันที | You huddle quickly with Mint and Somjeed on the 'honourable legend exit' plan—both nod grinning immediately.",
                    "cut:wipe music:playful shot:pan",
                ),
                L(
                    M,
                    "เก็ตเลย! ในสภาเราจะยกยอพี่ภัทรว่าเป็นราชาเกมนี้จนปล่อยไว้รอบชิงไม่ได้ ลูกขุนจะชมว่าเราเดินเกมโคตรคม! | Got it! We hail Phat as the unstoppable king we HAVE to take out now—jury will applaud!",
                    "voice:excited stand:ally-mint=left",
                    "roast-laugh",
                ),
                L(
                    S,
                    "และพี่ภัทรก็ได้ออกอย่างหล่อที่สุดในซีซันแถมเปิดร้านกาแฟทันวันเสาร์พอดี ฉลาดระดับหมาป่าตัวพ่อ! | Phat exits a hero AND opens his café Saturday—peak Werewolf mastermind!",
                    "voice:happy stand:gossip-somjeed=right,ally-mint=left",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(แตะมือรวมพลังกับเพื่อนทั้งสอง) เอาล่ะ เข้าสภาโหวตออกแบบหงายไพ่กันเลย! | (high-fives both allies) Let’s walk into tribal council cards face-up!",
                    "voice:happy gap:quick",
                ),
            ],
            ask(
                "อีกหนึ่งนาทีจะเดินเข้าลานคบเพลิง คุณจะให้ใครเปิดประเด็นเรื่องข้อความในกรุ๊ปใหญ่ | One minute to torchlight. Who opens the floor on the group-chat message?",
                [
                    opt(
                        "own-message-first",
                        "ฉันเปิดเองเลย! ยืดอกรับว่าส่งข้อความนั้นเองเพราะเคารพฝีมือภัทรมากที่สุดในเผ่า! | I open myself—own the text outright because Phat is the strongest player here!",
                        R(
                            M,
                            "โคตรเท่! พูดแบบนี้แบงก์กับลูกขุนปรบมือให้ตั้งแต่ยังไม่นับคะแนนแน่! | Pure class! Bank and the jury will applaud before ballots drop!",
                            "roast-laugh",
                        ),
                        "torch-walk",
                        tone="bold",
                        phat=4,
                    ),
                    opt(
                        "let-mint-pass-ball",
                        "ให้มิ้นท์แกล้งทักเรื่องข้อความในกรุ๊ปก่อน แล้วฉันค่อยปิดประโยคยกย่องภัทรอย่างนุ่มนวล! | Let Mint bring up the leaked text so I can smoothly deliver the tribute to Phat!",
                        R(
                            M,
                            "รับบทมือชงให้เต็มที่เลยเพื่อนรัก! | Happy to set up the alley-oop!",
                            "roast-laugh",
                        ),
                        "torch-walk",
                        tone="playful",
                        bluff=3,
                        phat=2,
                    ),
                    opt(
                        "save-screenshot-joke",
                        "ขอเก็บข้อความนั้นไว้เป็นมีมประจำกลุ่มห้ามใครลบตลอดไป—แล้วเข้าโหวตแบบยิ้มๆ! | Immortalize that undeleted text as our tribe meme—then vote smiling!",
                        R(
                            S,
                            "ฉันตั้งเป็นภาพปกกรุ๊ปแชตเรียบร้อยแล้วแก! | Already set it as our group-chat banner!",
                            "roast-laugh",
                        ),
                        "torch-walk",
                        tone="sweet",
                        phat=3,
                        bluff=1,
                    ),
                ],
            ),
            things=[
                thing(
                    "ballot-pen",
                    "ballot-box",
                    "ปากกาเมจิกและใบลงคะแนน | Council marker and parchment",
                    "วางเรียงบนแท่นไม้หลังม่าน พร้อมกระดาษหนาสำหรับเขียนชื่อผู้ถูกโหวตออก | Thick marker and parchment cards stacked behind the voting curtain",
                    80,
                    93,
                    10,
                    act="touch",
                ),
            ],
        ),
        scene(
            "fork-jury-pitch",
            "หน้าโต๊ะประธานลูกขุน | Before the Jury Chair",
            "campsite",
            [
                L(
                    None,
                    "ก่อนนั่งประจำที่ แบงก์ประธานลูกขุนเดินมาดักคุยกับคุณพร้อมแท็บเล็ตข้อความหลุดที่สว่างจ้าในความมืด | Before seats are taken, Jury Chair Bank intercepts you with the glowing screenshot of your leaked DM.",
                    "cut:wipe music:tense shot:closer",
                ),
                L(
                    B,
                    "พูดตรงๆ นะครับ ปกติคนส่งแผนผิดห้องจะหน้าเสียแล้วลนลาน แต่คุณกับภัทรดูนิ่งผิดปกติทั้งคู่ กำลังเล่นเกมอะไรกันอยู่ครับเนี่ย | Straight talk—normally a leaked blindside causes panic, yet you and Phat look eerily calm. What’s your real play?",
                    "voice:curious stand:jury-bank=right",
                    "neutral",
                ),
                L(
                    "you",
                    "(ยิ้มมุมปากแบบเซียนหมาป่า) ถ้าซ่อนไม่ได้ ก็ใช้ความจริงเป็นอาวุธสิแบงก์ ในเกมที่ทุกคนเห็นไพ่หมด คนที่อ่านจังหวะเก่งกว่าคือผู้ชนะ | (Werewolf-pro smirk) If you can’t hide the card, weaponize the truth. Open hands reward timing.",
                    "voice:calm gap:quick",
                ),
                L(
                    B,
                    "(พยักหน้าช้าๆ อย่างถูกใจ) ...ผมจะตั้งใจฟังการอภิปรายคืนนี้เป็นพิเศษเลยครับ | (nods slowly, genuinely hooked) ...I’ll be hanging on every word tonight.",
                    "voice:happy",
                    "roast-laugh",
                ),
            ],
            ask(
                "แบงก์เดินกลับไปนั่งแท่นลูกขุน คุณเตรียมเดินเข้าสู่วงคบเพลิง | Bank returns to the jury bench as you step toward the fire ring.",
                [
                    opt(
                        "signal-mint-honour",
                        "ขยิบตาให้มิ้นท์กับส้มจี๊ดว่าเราจะโหวตภัทรออกอย่างให้เกียรติสูงสุด! | Wink to Mint and Somjeed: we vote Phat out with maximum respect!",
                        R(
                            S,
                            "รับทราบค่ะหัวหน้าเผ่าคนใหม่! คืนนี้เนียนกริบแน่นอน! | Copy that, new tribe boss—cleanest vote of the season!",
                            "roast-laugh",
                        ),
                        "torch-walk",
                        tone="sweet",
                        phat=4,
                    ),
                    opt(
                        "double-down-mindgame",
                        "เตรียมปล่อยวาทะบลัฟหงายไพ่ให้ลูกขุนจำไปอีกสิบซีซัน! | Unleash an open-card strategy speech the jury remembers for ten seasons!",
                        R(
                            M,
                            "สายบลัฟจากคาเฟ่หมาป่าออกโรงแล้ว! | Werewolf Café bluffer entering prime form!",
                            "roast-laugh",
                        ),
                        "torch-walk",
                        tone="bold",
                        bluff=4,
                    ),
                    opt(
                        "check-phat-wink",
                        "หันไปสบตากัปตันภัทรหนึ่งทีเพื่อเช็กว่าพร้อมแสดงฉากจบสุดหล่อหรือยัง | Catch Captain Phat’s eye to confirm he’s ready for his hero send-off",
                        R(
                            P,
                            "(พยักหน้ายิ้มเล็กๆ พร้อมชูกระเป๋าเดินทางลับๆ หลังพุ่มไม้) พร้อมร้อยเปอร์เซ็นต์ครับ! | (gives a tiny grin toward his packed bag) Ready one hundred percent!",
                            "roast-laugh",
                        ),
                        "torch-walk",
                        tone="honest",
                        phat=4,
                    ),
                ],
            ),
            things=[
                thing(
                    "bank-tablet",
                    "clipboard",
                    "แท็บเล็ตจดคะแนนของแบงก์ | Jury Chair Bank’s tablet",
                    "หน้าจอจดคะแนนความเฉียบคมในการบลัฟของคุณไว้สูงลิ่วพร้อมโน้ตว่า 'น่าจับตามอง' | Scores your open-hand composure sky-high with a margin note: 'One to watch'",
                    18,
                    93,
                    10,
                    act="read",
                ),
            ],
        ),
        scene(
            "torch-walk",
            "เดินเข้าสู่วงคบเพลิง | Stepping into the torch ring",
            "campsite",
            [
                L(
                    None,
                    "เปลวไฟคบเพลิงสว่างไสวทั่วลานกลางคืน ทุกคนเดินถือคบไฟประจำตัวมานั่งเรียงบนท่อนซุง อาจารย์ลูกเต๋าจุดไฟกลางลานพร้อมเสียงกลองรัว | Torches flare across the night clearing. Players take their logs as GM Luktao ignites the central fire to rolling drums.",
                    "cut:none mood:night music:tense shot:rise sfx:drumroll+",
                ),
                L(
                    L_,
                    "ยินดีต้อนรับสู่สภาโหวตออกที่ทุกคนอ่านแผนกันหมดแล้ว! ข้อความที่ไม่มีใครกดลบยังอยู่บนจอใหญ่ด้านหลังเราครับ! | Welcome to the first tribal council where everyone read the blindside! The undeleted message gleams behind us!",
                    "voice:dramatic stand:gm-luktao=centre",
                    "roast-laugh",
                ),
                L(
                    S,
                    "(กระซิบข้างคุณพลางกลั้นยิ้ม) ขึ้นจอใหญ่ขนาดสามเมตรเลยแก โคตรประวัติศาสตร์! | (whispers suppressing a grin) Three metres tall on the LED screen—pure history!",
                    "voice:playful stand:gossip-somjeed=left,gm-luktao=centre",
                    "roast-laugh",
                ),
                L(
                    P,
                    "(นั่งหลังตรงยิ้มสง่างามเหมือนพระเอกหนัง) พร้อมแล้วครับอาจารย์ลูกเต๋า เริ่มอภิปรายได้เลย! | (sits tall smiling like a movie lead) Ready, Luktao—open the floor!",
                    "voice:warm stand:captain-phat=right",
                    "roast-laugh",
                ),
            ],
            go("urn-check"),
        ),
        scene(
            "urn-check",
            "โถลงคะแนนข้างกองไฟ | The voting urn",
            "campsite",
            [
                L(
                    None,
                    "โถไม้ลงคะแนนตั้งตระหง่านอยู่หลังม่านสีดำ ลมค่ำพัดเปลวคบเพลิงไหววูบ มิ้นท์กับแบงก์สบตากันอย่างตื่นเต้นก่อนเริ่มยกอภิปราย | The wooden ballot urn waits behind a black curtain as night breezes stir the torches. Mint and Bank trade sharp glances before the floor opens.",
                    "cut:none music:tense shot:closer",
                ),
                L(
                    M,
                    "(กระซิบเสียงเบา) ไม่เคยเห็นสภาไหนที่ทุกคนนั่งยิ้มรู้กันหมดแบบนี้มาก่อนเลยแก | (whispers) Never seen a tribal council where every single face knows the whole hand.",
                    "voice:playful stand:ally-mint=left",
                    "roast-laugh",
                ),
                L(
                    B,
                    "กล้องทั้งหกตัวจับหน้าครบทุกคนแล้วครับ เชิญเปิดการอภิปรายหงายไพ่ได้เลย! | All six cameras rolling—open this face-up council!",
                    "voice:serious stand:jury-bank=right,ally-mint=left",
                    "neutral",
                ),
                L(
                    "you",
                    "(สูดลมหายใจนิ่งมองจอแชตยักษ์หลังกองไฟ) เอาล่ะ มาเปลี่ยนข้อความส่งผิดห้องให้เป็นตำนานกัน | (steady breath facing the giant screen) Time to turn a mis-sent text into TV history.",
                    "voice:calm gap:quick",
                ),
            ],
            go("tribal-floor"),
        ),
        scene(
            "tribal-floor",
            "สภาโหวตออก · หงายไพ่กลางกองไฟ | Tribal Council · Open Cards",
            "game-show-stage",
            [
                L(
                    None,
                    "บนจอยักษ์หลังกองไฟ ข้อความ 'มิ้นท์ คืนนี้รวมเสียงโหวตกัปตันภัทรออกเลยนะ! (อ่านแล้ว 6)' สว่างชัดเจนเต็มตา แบงก์เอนตัวมาข้างหน้าฟังอย่างตั้งใจ | Behind the fire, 'Mint—vote Captain Phat out tonight! (Read 6/6)' blazes across the jumbo screen. Bank leans forward intently.",
                    "cut:doors mood:neon music:action shot:closer sfx:gong",
                    card="21:00 น. · สภาโหวตออกสด | 9:00 PM · Live Tribal Council",
                ),
                L(
                    L_,
                    "ก่อนทุกคนเดินไปหย่อนบัตรหลังม่าน ขอฟังคำแถลงสุดท้ายจากเจ้าของข้อความประวัติศาสตร์นี้ครับ! | Before ballots hit the urn, let’s hear closing remarks from the author of tonight’s historic text!",
                    "voice:excited stand:gm-luktao=centre",
                    "roast-laugh",
                ),
                L(
                    B,
                    "ลูกขุนทุกคนกำลังจับตาดูอยู่ครับ คุณจะพูดอะไรกับกัปตันภัทรและคนทั้งเผ่า! | Every juror is watching—what do you say to Captain Phat and the tribe?!",
                    "voice:serious stand:jury-bank=right,gm-luktao=centre",
                    "neutral",
                ),
                L(
                    P,
                    "(สบตาคุณอย่างเข้าใจและขอบคุณเงียบๆ) พูดตรงๆ ได้เลยครับ ผมรับได้ทุกคำ | (meets your eyes with quiet gratitude) Give it to me straight—I can take it.",
                    "voice:warm stand:captain-phat=left",
                    "roast-laugh",
                ),
            ],
            ask(
                "ไฟกองกลางลุกโชน ทั้งเผ่าและลูกขุนรอฟังคำพูดปิดท้ายก่อนเดินไปเขียนชื่อในบัตรโหวต | Flames crackle high. Tribe and jury wait for your closing words before ballots drop.",
                [
                    opt(
                        "crown-phat-exit",
                        "ใช่ ฉันโหวตภัทร—เพราะเขาเก่งที่สุดและแบกเผ่ามามากพอแล้ว ถึงเวลาส่งราชาไปเริ่มบทใหม่! | Yes, I vote Phat—our strongest player carried us long enough. Time for his next chapter!",
                        R(
                            P,
                            "(แสร้งทำสีหน้าซึ้งปนช็อกระดับออสการ์ก่อนลุกโค้งขอบคุณทั้งเผ่า) ...เป็นคำอำลาที่ผมภูมิใจที่สุดในชีวิตครับ ฝากเผ่าไว้กับพวกคุณด้วย! | (nails an Oscar-level gasp before bowing warmly) ...Proudest send-off of my life. The tribe is in good hands!",
                            "roast-laugh",
                        ),
                        "torch-snuff",
                        tone="sweet",
                        phat=4,
                        needs=when(phat=(4, None)),
                    ),
                    opt(
                        "open-card-manifesto",
                        "เบื่อแอบนินทาลับหลังแล้ว! ขอประกาศโหวตภัทรโต้งๆ ใครจะโหวตฉันคืนก็เขียนชื่อมาตรงๆ! | Tired of whispers! Voting Phat in daylight—anyone gunning for me, write my name openly!",
                        R(
                            B,
                            "(ลุกขึ้นปรบมือเสียงดัง) นี่แหละจิตวิญญาณเกมกลยุทธ์ที่ลูกขุนรอคอย! เฉียบขาดมาก! | (stands applauding) THIS is the bold strategy the jury waited all season for!",
                            "roast-laugh",
                        ),
                        "torch-snuff",
                        tone="bold",
                        bluff=4,
                    ),
                    opt(
                        "toast-group-chat",
                        "ข้อความนั้นห้ามใครลบ เก็บไว้เตือนใจว่าแข่งกันแค่บนเวที หลังปิดกล้องเรายังเป็นแก๊งเดิม! | Never delete that text—ballots stay onstage, and friendships last offscreen!",
                        R(
                            M,
                            "ซึ้งจนแทบไม่อยากเขียนชื่อใครเลยแก แต่กติกาคือกติกา! | Almost too sweet to write a name—rules are rules though!",
                            "roast-laugh",
                        ),
                        "torch-snuff",
                        tone="honest",
                        phat=3,
                        bluff=2,
                    ),
                    opt(
                        "write-own-name",
                        "ขอโทษทุกคนที่ส่งผิดห้องจนป่วนทั้งเผ่า คืนนี้ฉันขอเขียนชื่อตัวเองไถ่โทษเลยแล้วกัน! | Sorry for wrecking camp with a mis-sent text—writing my own name as penance!",
                        R(
                            L_,
                            "(เบิกตากว้าง) โอ้โห!! กติกาไม่ให้โหวตตัวเองครับ—แต่คำพูดนี้ทำให้ทุกคนเปลี่ยนเป้าหมายทันที! | (eyes wide) Rules forbid self-votes—yet that speech just flipped every ballot!",
                            "shocked-rage",
                        ),
                        "torch-snuff",
                        tone="dodge",
                        phat=-3,
                        bluff=-3,
                    ),
                ],
                to=L_,
                believed=out(
                    "torch-snuff",
                    R(
                        L_,
                        "ทุกเสียงหย่อนลงกล่องครบแล้วครับ! มาฟังผลโหวตที่ทุกคนหงายไพ่เล่นกันคืนนี้! | All ballots are in! Time to read tonight’s open-hand verdict!",
                        "roast-laugh",
                    ),
                    phat=2,
                    bluff=2,
                ),
                doubted=out(
                    "torch-snuff",
                    R(
                        L_,
                        "ผลโหวตออกมาแล้วครับ ไฟคบเพลิงกำลังจะบอกคำตอบ! | The votes are counted—let the torches speak!",
                        "neutral",
                    ),
                    bluff=1,
                ),
            ),
            things=[
                thing(
                    "snuffer-bell",
                    "lantern",
                    "ที่ดับคบเพลิงทองเหลือง | Brass torch snuffer",
                    "เงาวับสะท้อนแสงไฟกลางลาน ข้างด้ามสลักคำว่า 'จบเกมแต่ไม่จบมิตรภาพ' | Gleaming brass bell engraved along the handle: 'The game ends, friendship stays'",
                    81,
                    93,
                    10,
                    act="watch",
                ),
            ],
        ),
        scene(
            "torch-snuff",
            "เสียงดับคบเพลิง | The snuffed torch",
            "campsite",
            [
                L(
                    None,
                    "อาจารย์ลูกเต๋าคลี่ใบลงคะแนนทีละแผ่นจนครบเสียงข้างมาก เสียงปรบมือดังสนั่นรอบกองไฟเมื่อทุกคนเดินเข้ามากอดกัปตันภัทรอย่างอบอุ่น | GM Luktao reads each parchment until the majority lands. Roaring applause rings round the fire as the entire tribe hugs Captain Phat goodbye.",
                    "cut:wipe mood:night music:chill shot:pan sfx:applause+",
                ),
                L(
                    P,
                    "(ยิ้มกว้างสะพายเป้เดินผ่านคุณ กระซิบเบาๆ) เจอกันวันเสาร์เก้าโมงเช้าที่ 'คาเฟ่คบเพลิง' นะครับ ลาเต้ฟรีไม่อั้น! | (slings his pack grinning past you, whispering) Saturday 9 AM at Torch Café—unlimited free lattes!",
                    "voice:happy stand:captain-phat=centre",
                    "roast-laugh",
                ),
                L(
                    S,
                    "ปิดจ๊อบหงายไพ่ได้สวยกว่าคืนหมาป่าอีกแก! | Pulled off an even cleaner bluff than Werewolf night!",
                    "voice:excited stand:gossip-somjeed=left,captain-phat=centre",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(ยิ้มมองคบเพลิงที่ค่อยๆ มอดลง) ข้อความที่ไม่มีใครกดลบ... สุดท้ายก็กลายเป็นฉากจบที่ดีที่สุดของซีซัน | (watches the dying embers smiling) The message nobody deleted... became the finest exit of the season.",
                    "voice:warm gap:quick",
                ),
            ],
            go("camp-after"),
        ),
        scene(
            "camp-after",
            "รถตู้หน้าลานคบเพลิง | Van outside the council",
            "campsite",
            [
                L(
                    None,
                    "ไฟสปอตไลต์ดับลงเหลือเพียงแสงดาว ทีมงานช่วยยกกระเป๋าเดินทางที่รูดซิปไว้ตั้งแต่มะรืนของกัปตันภัทรขึ้นรถตู้สีขาว | Spotlights click off under clear stars. Crew load Captain Phat’s pre-packed suitcase into the waiting white van.",
                    "cut:none mood:night music:lullaby shot:pull",
                ),
                L(
                    M,
                    "(กอดอกหัวเราะเบาๆ) สาบานเลยนะว่าวันเสาร์นี้เราจะบุกไปนั่งร้านพี่ภัทรตั้งแต่แปดโมงครึ่ง! | (chuckles arms folded) Swearing right now we raid Phat’s café at 8:30 AM Saturday!",
                    "voice:happy stand:ally-mint=left",
                    "roast-laugh",
                ),
                L(
                    B,
                    "(เดินถือแท็บเล็ตมาตบไหล่คุณ) คืนนี้เป็นการเล่นเกมที่ซื่อสัตย์และฉลาดที่สุดตั้งแต่ผมเป็นประธานลูกขุนมาเลยครับ | (pats your shoulder with his tablet) Smartest, cleanest play since I took the jury chair.",
                    "voice:warm stand:jury-bank=right,ally-mint=left",
                    "roast-laugh",
                ),
                L(
                    L_,
                    "(เก็บที่ดับคบเพลิงลงกล่องอย่างอารมณ์ดี) ปิดสภาครับทุกคน เจอกันวันเสาร์ที่ร้านกาแฟนะ! | (packs the brass snuffer smiling) Council adjourned—see everyone Saturday for coffee!",
                    "voice:warm stand:gm-luktao=centre",
                    "roast-laugh",
                ),
            ],
            go("finish"),
        ),
    ],
    endings=[
        ending(
            "torch-cafe-opening",
            "secret",
            "วันเสาร์ที่คาเฟ่คบเพลิง | Saturday at Torch Café",
            "กัปตันภัทรออกจากรายการอย่างราชาที่ทุกคนเคารพรักไม่มีใครสงสัย และกลับไปตัดริบบิ้นเปิด 'คาเฟ่คบเพลิง' ทันเก้าโมงเช้าวันเสาร์พอดี วันเปิดตัวคุณ มิ้นท์ ส้มจี๊ด อาจารย์ลูกเต๋า และแบงก์ไปนั่งเต็มร้าน ผนังหลังเคาน์เตอร์ติดกรอบรูปแคปหน้าจอข้อความหลุดในกรุ๊ปใหญ่คู่กับถ้วยกาแฟใบแรกของร้าน | Captain Phat exits as the season’s beloved king—and cuts the ribbon at Torch Café right on time Saturday at 9 AM. You, Mint, Somjeed, Luktao, and Bank pack the counter, where a framed screenshot of your leaked group chat hangs beside the café’s first espresso cup.",
            "เข้าใจเหตุผลของกัปตันภัทรและส่งเขาออกจากสภาอย่างสมเกียรติ | Understand Captain Phat’s dream and give him a royal send-off at tribal council",
            [
                L(
                    P,
                    "(ยื่นแก้วลาเต้อาร์ตรูปคบเพลิงให้คุณ) แก้วแรกของร้านนี้ต้องเป็นของคุณครับ ขอบคุณที่ส่งข้อความผิดห้องนะ! | (slides over a torch-shaped latte art) First cup is yours—thank goodness for that mis-sent DM!",
                    "mood:clear music:romantic voice:happy shot:closer stand:captain-phat=centre fx:stars-",
                    "roast-laugh",
                ),
                L(
                    M,
                    "เมนูซิกเนเจอร์ของร้านชื่อ 'ลาเต้อ่านแล้วหกคน' อร่อยจริงจังมากค่ะ! | Their signature 'Read 6/6 Latte' actually slaps!",
                    "voice:playful stand:ally-mint=left",
                    "roast-laugh",
                ),
            ],
            when(picked=["crown-phat-exit"]),
            "campsite",
        ),
        ending(
            "open-card-champion",
            "good",
            "แชมป์บลัฟหงายไพ่ | Open-Card Strategy Legend",
            "วาทะ 'โหวตกันกลางแจ้งไม่ต้องแอบนินทา' ของคุณชนะใจแบงก์และคณะลูกขุนแบบเอกฉันท์ คุณผ่านเข้าสู่รอบชิงชนะเลิศในฐานะผู้เล่นที่กล้าหาญที่สุดของซีซัน ส่วนกัปตันภัทรเปิดร้านกาแฟสำเร็จและส่งขนมเค้กมาเชียร์คุณถึงกองถ่ายในวันชิงแชมป์ | Your 'vote in daylight' manifesto wins Bank and the entire jury unanimously. You march into the finals as the boldest strategist of the season while Captain Phat celebrates his thriving café by sending pastries to cheer your finale.",
            "พลิกข้อความหลุดให้เป็นกลยุทธ์หงายไพ่ที่คว้าใจคณะลูกขุนทั้งแผง | Turn the leaked message into a fearless open-hand play that sweeps the jury",
            [
                L(
                    B,
                    "คณะลูกขุนลงมติเอกฉันท์ครับ! การหงายไพ่กลางสภาคืนนั้นคือจุดเปลี่ยนของซีซัน! | Unanimous jury vote! Playing cards face-up that night defined the whole season!",
                    "mood:clear music:triumph voice:excited shot:pan stand:jury-bank=right,ally-mint=left fx:confetti",
                    "roast-laugh",
                ),
                L(
                    L_,
                    "สมกับที่จบจากสำนักหมาป่าคาเฟ่จริงๆ ครับ! | True graduate of Werewolf Café!",
                    "voice:happy stand:gm-luktao=centre",
                    "roast-laugh",
                ),
            ],
            when(picked=["open-card-manifesto"]),
            "game-show-stage",
        ),
        ending(
            "undeleted-meme",
            "funny",
            "ภาพปกกรุ๊ปแชตตลอดกาล | Forever the Group-Chat Banner",
            "คำพูดของคุณทำให้ข้อความ 'อ่านแล้ว 6 คน' กลายเป็นมีมรักเพื่อนแห่งปี แฟนรายการสั่งทำเสื้อยืดลายแชตหลุดใส่ไปอุดหนุนร้านกาแฟกัปตันภัทรจนแถวยาวออกหน้าร้าน มิ้นท์กับส้มจี๊ดเปิดพอดแคสต์เล่าเบื้องหลังคืนโหวตออกที่อบอุ่นที่สุดในประวัติศาสตร์ | Your 'ballots onstage, friends offscreen' line makes the Read 6/6 screenshot the wholesome meme of the year. Fans wear leaked-chat T-shirts straight to Phat’s café while Mint and Somjeed host a hit podcast recapping the warmest elimination ever.",
            "เปลี่ยนข้อความหลุดสุดอับอายให้เป็นสัญลักษณ์มิตรภาพของทั้งเผ่า | Turn the leaked DM into the tribe’s favourite badge of friendship",
            [
                L(
                    S,
                    "เสื้อยืดลาย 'อ่านแล้ว 6 คน' ล็อตแรกหมดในห้านาทีแล้วแก! | First batch of 'Read 6/6' tees sold out in five minutes!",
                    "mood:clear music:festival voice:excited shot:rise stand:gossip-somjeed=centre fx:confetti",
                    "roast-laugh",
                ),
                L(
                    P,
                    "ใส่เสื้อลายนี้มาที่ร้านผม ลดค่ากาแฟสิบเปอร์เซ็นต์ตลอดปีเลยครับ! | Wear that shirt to my café for ten percent off all year!",
                    "voice:happy stand:captain-phat=left",
                    "roast-laugh",
                ),
            ],
            when(picked=["toast-group-chat"]),
            "game-show-stage",
        ),
        ending(
            "werewolf-graduate",
            "funny",
            "เซียนหมาป่าครองสภา | Werewolf Master of Tribal",
            "การอ่านจังหวะหงายไพ่ระดับเซียนของคุณพาเผ่าผ่านสภาโหวตออกได้แบบไม่มีดราม่าบาดหมาง ภัทรกลับไปเปิดร้านกาแฟทันเวลาพอดี อาจารย์ลูกเต๋าปลื้มมากจนชวนทั้งแก๊งกลับไปเปิดโต๊ะหมาป่ารอบพิเศษที่คาเฟ่ของภัทรทุกคืนวันศุกร์ | Your sharp open-card instincts carry the tribe through tribal without a scratch of bitterness. Phat opens his café right on schedule, and GM Luktao launches a weekly Friday Werewolf table inside Torch Café.",
            "คุมเกมหงายไพ่ได้อย่างเหนือชั้นจนทั้งรายการและเพื่อนร่วมเผ่าประทับใจ | Command the open-hand council with cool composure",
            [
                L(
                    L_,
                    "ศุกร์นี้เจอกันที่คาเฟ่ภัทรนะครับ โต๊ะหมาป่าพร้อมแล้ว—คราวนี้ห้ามส่งผิดกรุ๊ปนะ! | Friday Werewolf table at Phat’s café—and check which chat you text this time!",
                    "mood:clear music:playful voice:playful shot:pan stand:gm-luktao=left,gossip-somjeed=right",
                    "roast-laugh",
                ),
                L(
                    M,
                    "ฉันปิดปุ่มส่งข้อความในกรุ๊ปใหญ่ให้เพื่อนรักเรียบร้อยแล้วค่ะ! | Muted your send button in main groups permanently!",
                    "voice:happy",
                    "roast-laugh",
                ),
            ],
            when(bluff=(5, None)),
            "campsite",
        ),
        ending(
            "accidental-martyr",
            "bad",
            "โหวตตัวเองจนโดนออกแทน | Voted Out by Own Guilt",
            "ความสำนึกผิดของคุณทำให้ทั้งเผ่า—รวมถึงกัปตันภัทรที่อุตส่าห์เก็บกระเป๋าไว้แล้ว—เผลอลงคะแนนโหวตคุณออกแทนแบบงงๆ คุณเดินถือคบเพลิงดับออกจากลานท่ามกลางเสียงหัวเราะเอ็นดู ส่วนภัทรต้องโทรฝากน้องสาวเปิดร้านกาแฟวันแรกไปก่อนพลางหัวเราะว่า 'แผนพังเพราะคุณใจดีเกินไป!' | Offering yourself up flips every ballot onto you—leaving a suitcase-packed Phat hilariously stranded in the game! You exit to affectionate laughter while Phat calls his sister to open the café without him, chuckling that your conscience wrecked both plans.",
            "ยอมสละตัวเองไถ่โทษข้อความหลุดจนถูกโหวตออกแทนกัปตัน | Fall on your sword over the leaked text and get voted out in Phat’s place",
            [
                L(
                    P,
                    "(วิ่งเอาถุงเมล็ดกาแฟมายัดใส่มือคุณก่อนขึ้นรถ) ผมอุตส่าห์รูดซิปกระเป๋าไว้แล้วแท้ๆ! ฝากไปชิมกาแฟวันเสาร์แทนผมด้วยนะ! | (presses coffee beans into your hands laughing) My bag was zipped and ready! Go cut my ribbon Saturday for me!",
                    "mood:night music:sad voice:playful shot:pull stand:captain-phat=centre gap:long",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(กอดถุงกาแฟยิ้มแห้ง) คราวหน้าจะเช็กชื่อห้องแชตสามรอบก่อนกดส่งเลย... | (hugs the coffee beans ruefully) Triple-checking every group chat name from now on...",
                    "voice:soft gap:long",
                ),
            ],
            None,
            "campsite",
        ),
    ],
    words=words(
        "โหวตออก,กรุ๊ปใหญ่,กัปตันภัทร,หงายไพ่,คบเพลิง,คาเฟ่",
        "vote out,group chat,Captain Phat,open cards,torch,cafe",
        "ทรยศ,โกง,ขี้โกหก,เกลียด",
        "traitor,cheat,liar,hate",
    ),
    leads_to=(
        "s01-retired-demon-lord-tavern",
        "จบเกมหงายไพ่จากคบเพลิง คืนถัดมาคุณก็มานั่งหลบเงียบๆ หลังเคาน์เตอร์โรงเตี๊ยมแฟนตาซี—จนกลุ่มผู้กล้าที่เคยเป็นคู่ปรับเดินผลักประตูเข้ามา | Leaving torchlight behind, you keep a low profile behind a fantasy tavern counter—until the hero squad walks right through the door",
    ),
    cover={"who": P, "backdrop": "backdrop.game-show-stage"},
)
