from dsl import *

# TRUTH: this time you are really ill: appendix, on the right, operation tonight. After Saturday nobody believes a word of it.
# In the next bed lies Buaphan, 81, due for a new heart valve at half past eight. She is the mother of Wanwisa, the director, who has not taken a day off in ten years.
# Ten years ago Wanwisa used up her whole leave, thirty days, at her father's bedside. She went back to work on day thirty-one. He died at eleven that morning, while she was in a meeting. Since then "a day off" means that somebody is dying. She tells the office that she is "at a conference".
# Her visits last eleven minutes. Her mother counts them.
# At four in the morning Buaphan swapped the wristbands while you slept. She is not confused. She would like to be operated on on a day when her daughter is not in a meeting.
# So now the ward is about to give YOU a new heart valve, and you have to prove that you are ill, but not that ill.
# CLUES: the wristband; the calendar with an 11 on every visit; the band is taped with the sticker from a jelly cup; the laptop bag with a leave form ten years old.
W, T, G, B, A, K = (
    "boss-wanwisa",
    "ally-tong",
    "gossip-kong",
    "grandma-buaphan",
    "boss-anan",
    "sister-khing",
)

play(
    "s10-fake-sick-leave-ward",
    "ป่วยจริง ครั้งแรกในชีวิต | Really Ill, for Once",
    "คราวนี้ป่วยจริง แต่ไม่มีใครเชื่อ แม้แต่ป้ายข้อมือ | This time you really are ill, and nobody believes it, not even your wristband",
    'ไส้ติ่งคุณอักเสบจริง แต่หลังวันเสาร์ไม่มีใครเชื่ออีกแล้ว ผู้อำนวยการขอวิดีโอคอลดูอาการ แล้วบุรุษพยาบาลก็มาเข็นคุณไปเปลี่ยนลิ้นหัวใจ เพราะป้ายข้อมือเขียนว่า "บัวผัน อายุ 81" | Your appendix really hurts, but after Saturday nobody believes you. The director wants a video call. Then a porter comes to take you to heart surgery: your wristband says “Buaphan, aged 81”.',
    "heart",
    "s10-slice-of-absurd",
    cast=[
        cast(
            W,
            "คุณวันวิสา | Wanwisa, the director",
            "character.shark-legal",
            "ผู้อำนวยการ ไม่เคยลาแม้แต่วันเดียวมาสิบปี ประชุมได้แม้ในลิฟต์ที่ค้าง | The director. Has not had a day off in ten years. Once held a meeting in a lift that was stuck",
            "บอกทุกคนว่าอาทิตย์นี้ไปสัมมนา | Has told everybody that she is at a conference this week",
        ),
        cast(
            T,
            "ต๋อง พนักงานเปล | Tong the porter",
            "avatar.m2-street",
            "เข็นเปลเหมือนขับรถแข่ง เชื่อป้ายข้อมือมากกว่าเชื่อคน | Drives a hospital bed like a racing car. Trusts a wristband more than a person",
            "ให้ยายๆ เลือกเพลงระหว่างทางไปห้องผ่าตัดเสมอ | Always lets the old ladies choose the music on the way to the theatre",
        ),
        cast(
            G,
            "พี่ก้อง สายไฮป์ | Kong the hype guy",
            "cast.office-meeting.senior-hype.neutral",
            "รุ่นพี่ในทีม โพสต์ทุกอย่างลงสตอรี่ มาเยี่ยมพร้อมไฟวงแหวน | From your team. Posts everything. Has come to visit you with a ring light",
            "กลัวโรงพยาบาลมาก เลยพูดไม่หยุด | Is terrified of hospitals. That is why he never stops talking",
        ),
        cast(
            B,
            "ยายบัวผัน เตียงข้างๆ | Grandma Buaphan, the next bed",
            "cast.case.landlady.neutral",
            "อายุแปดสิบเอ็ด กินเยลลี่ของทุกคนในวอร์ด นับเวลาเก่งกว่านาฬิกา | Eighty-one. Eats everybody’s jelly. Keeps better time than the clock",
            "ตื่นตอนตีสี่ และทำอะไรบางอย่าง | Was up at four in the morning, and did something",
        ),
        cast(
            A,
            "หัวหน้าอนันต์ | Anan, the boss",
            "character.gen-4c5c4c",
            "หัวหน้าคุณ สุภาพมาก เดินกะเผลก ยังมีงวงช้างพันข้อเท้า | Your boss. Very polite. Limps, and still has an elephant’s trunk round his ankle",
            "เป็นคนเดียวที่จดไว้ว่าคราวนี้คุณกุมท้องข้างขวา | The only one who noted that this time you held your right side",
        ),
        cast(
            K,
            "พี่ขิง | Sister Khing",
            "cast.office-meeting.hr-head.neutral",
            "พี่สาวคุณ อดีตนักศึกษาแพทย์ เย็บหมวกช้างขาย อ่านแฟ้มคนไข้เร็วกว่าหมอ | Your sister. Once a medical student, now sews elephant hats. Reads a chart faster than the doctors",
            "กลับเข้าโรงพยาบาลครั้งแรกในรอบหลายเดือน เพื่อคุณ | Has not set foot in a hospital for months. She has come for you",
        ),
    ],
    follows=after(
        "s04-sick-day-football-referee",
        "ลาป่วยไส้ติ่ง กับกรรมการคนเดิม | Off Sick, and the Referee Knows You",
        3,
        (
            "over-the-bar",
            "ข้ามคาน | Over the Bar",
            [
                L(
                    None,
                    'คืนวันเสาร์ คุณหัวเราะจนเจ็บท้อง ตอนตีสองคุณเลิกหัวเราะแล้ว แต่ยังเจ็บอยู่ ข้างขวา คุณส่งข้อความในกลุ่มทีม ทุกคนตอบมาพร้อมกันว่า "555 เนียน" | On Saturday night you laughed until your stomach hurt. By two in the morning you had stopped laughing, and it still hurt. On the right. You told the team chat. They all wrote back at once: “Haha, good one.”',
                    "mood:night music:playful shot:drop sfx:message",
                ),
            ],
        ),
        (
            "extra-spoon",
            "ช้อนคันที่สอง | The Second Spoon",
            [
                L(
                    None,
                    "หลังหมูกระทะ ท้องคุณปวด ทุกคนบอกว่ากินเยอะไป ตีสองคุณรู้ว่าไม่ใช่ มันปวดข้างขวา ข้างที่ถูกต้อง คุณส่งใบลาป่วยไป หัวหน้าไม่อนุมัติใน 6:01 เป็นครั้งแรก เขาโทรมาแทน | After the barbecue your stomach hurt. You ate too much, they said. By two in the morning you knew better. It was on the right. You sent in a sick note. For the first time it did not come back at 6:01. He rang you instead.",
                    "mood:night music:quiet shot:drop sfx:ring-",
                ),
            ],
        ),
        (
            "seven-operations",
            "เจ็ดคนเจ็ดเตียง | Seven Patients, Seven Beds",
            [
                L(
                    None,
                    'อีกหกคนกลับบ้านไปแล้ว หมอเอาฟิล์มมาให้ดู "ไหนๆ ก็มาแล้ว" กลายเป็น "โชคดีที่มา" ไส้ติ่งคุณอักเสบจริง คุณส่งรูปฟิล์มเข้ากลุ่มบริษัท มีคนตอบว่า "ตัดต่อเก่งขึ้นนะ" | The other six have gone home. The doctor showed you a scan. “As you’re here” had become “Lucky that you came”. Your appendix really is inflamed. You sent it to the company chat. Somebody wrote: “Your editing’s getting better.”',
                    "mood:clear music:playful shot:hand sfx:message",
                ),
            ],
        ),
        (
            "your-card",
            "ใบเหลืองของคุณ | Your Yellow Card",
            [
                L(
                    None,
                    'คุณแปะใบเหลืองใบนั้นไว้ข้างเตียง "วิ่งได้ แปลว่าหายแล้ว" คืนวันอาทิตย์คุณวิ่งไม่ได้ เดินก็ไม่ได้ คนเดียวในบริษัทที่ไม่หัวเราะ คือคนที่จดใบนั้น | You stuck that yellow card up by your bed: “Can run, so must be better.” On Sunday night you could not run. You could not even walk. Only one person at work did not laugh: the one who had written it.',
                    "mood:night music:quiet shot:hand",
                ),
            ],
        ),
        (
            "approved-6-01",
            "อนุมัติ 6:01 น. | Approved, 6:01 AM",
            [
                L(
                    None,
                    'คุณโทรชวนหัวหน้า เขามา เขายิงประตูได้หนึ่งลูก แล้วคุณก็ล้มลง ไม่มีใครวิ่งมา ทุกคนปรบมือให้การแสดง มีแต่หัวหน้าที่นั่งลงข้างๆ แล้วถามว่า "ข้างไหนครับ" คุณตอบว่าขวา | You rang your boss, and he came, and scored. Then you fell down. Nobody ran. They all clapped your performance. Only he sat down next to you. “Which side?” he asked. You said: “The right.”',
                    "mood:clear music:quiet shot:drop",
                ),
            ],
        ),
        [
            L(
                None,
                "เสาร์ที่แล้วคุณลาป่วยปลอมไปเตะบอล และทั้งบริษัทเห็นถ่ายสด คืนวันอาทิตย์ไส้ติ่งคุณอักเสบขึ้นมาจริงๆ | Last Saturday you called in sick and went to play football, and the entire firm watched it live. On Sunday night your appendix really did begin to hurt.",
                "mood:night music:playful shot:drop",
            ),
        ],
    ),
    meters=[
        meter(
            "proof",
            "ความน่าเชื่อ | How believable you are",
            -2,
            5,
            "trust",
            "ขึ้นเมื่อพูดความจริง ลงเมื่อเติมสีสัน | Rises with the truth, falls when you add to it",
        ),
        meter(
            "minutes",
            "นาทีที่สิบสอง | The twelfth minute",
            -1,
            6,
            "time",
            "ขึ้นเมื่อสนใจยายเตียงข้างๆ | Rises when you care about the lady in the next bed",
        ),
    ],
    scenes=[
        scene(
            "call",
            "พิสูจน์สิ | Prove it",
            "hospital-ward",
            [
                L(
                    W,
                    "(ในจอ เปิดกล้องชัดมาก) หันกล้องไปที่ขวดน้ำเกลือค่ะ ...ช้าๆ ...หยดจริงไหม | (on the screen, very sharp) Turn the camera to the drip. ...Slowly. ...Is it really dripping?",
                    "cut:static music:tense via:phone voice:stern shot:closer stand:boss-wanwisa=centre gap:long",
                    "neutral",
                    card="วันจันทร์ 7:40 น. | Monday, 7:40 AM",
                ),
                L(
                    "you",
                    "หยดจริง ทุกอย่างจริงหมดเลยคราวนี้ | It is. It’s all real, this time.",
                    "voice:low,groan gap:quick",
                ),
                L(
                    W,
                    'เสาร์ที่แล้ว เจ็ดคนก็ "จริง" ค่ะ ฉันดูถ่ายสดสองรอบ คุณโหม่งสวยมาก | It was “real” last Saturday, too. Seven times. I’ve watched it twice. A lovely header.',
                    "via:phone voice:deadpan gap:long shot:pull",
                    "neutral",
                ),
                L(
                    None,
                    "ข้างหลังเธอเป็นผนังสีเขียวอ่อน กับราวม่านโค้งๆ คุณมองราวม่านเหนือเตียงตัวเอง มันโค้งเหมือนกัน | Behind her is a pale green wall, and a curved curtain rail. You look up at the rail over your own bed. It has the same curve.",
                    "music:mystery shot:drop fx:idea- gap:long",
                ),
            ],
            ask(
                "เธอรอหลักฐาน สายน้ำเกลือรออยู่ ท้องคุณก็รออยู่ | She is waiting for proof. So is the drip. So is your stomach.",
                [
                    opt(
                        "plain",
                        "ข้างขวา ตั้งแต่ตีสอง ผ่าคืนนี้ | On the right. Since two in the morning. They’re operating tonight",
                        R(
                            W,
                            "(เงียบไปนิด) ...สั้นดีค่ะ ปกติคนโกหกจะยาว | (a short pause) ...That was brief. Liars usually go on for longer.",
                            "neutral",
                        ),
                        "band",
                        tone="honest",
                        proof=3,
                    ),
                    opt(
                        "dramatic",
                        "(เสียงสั่น) ถ้าฉันไม่รอด ฝากรดน้ำต้นไม้ที่โต๊ะด้วย | (in a trembling voice) If I don’t make it, water the plant on my desk",
                        R(W, "ต้นไม้พลาสติกค่ะ | It’s plastic.", "neutral"),
                        "band",
                        tone="bluff",
                        proof=-2,
                    ),
                    opt(
                        "where-you",
                        "คุณวันวิสาอยู่ที่ไหน ผนังสวยจัง | Where are you? Nice wall",
                        R(
                            W,
                            "สัมมนาค่ะ (ภาพดับทันที) | At a conference. (the picture goes black at once)",
                            "shocked-rage",
                        ),
                        "band",
                        tone="sneaky",
                        minutes=2,
                    ),
                ],
            ),
        ),
        scene(
            "band",
            "บัวผัน อายุ 81 | Buaphan, aged 81",
            "hospital-ward",
            [
                L(
                    T,
                    "อรุณสวัสดิ์ครับคุณยายบัวผัน! วันนี้เปลี่ยนลิ้นหัวใจ อยากฟังเพลงอะไรครับ | Good morning, Mrs Buaphan! New heart valve today! What would you like to listen to?",
                    "cut:doors music:playful voice:excited shot:whip stand:ally-tong=right gap:quick",
                    "roast-laugh",
                    moves=[move(T, (0, 108, 6, 86), (0.5, 82, 6, 92), (1, 78, 6, 92))],
                ),
                L(
                    "you",
                    "...ฉันไม่ใช่ยาย | ...I’m not a grandma.",
                    "voice:deadpan gap:long",
                ),
                L(
                    T,
                    '(พลิกข้อมือคุณ อ่าน) "บัวผัน 81 ปี ลิ้นหัวใจ 8:30" ผิวดีมากเลยนะครับยาย | (turns your wrist over, and reads) “Buaphan, 81, heart valve, 8:30.” You’ve got wonderful skin.',
                    "voice:warm gap:long shot:hand",
                    "neutral",
                ),
                L(
                    None,
                    "ป้ายข้อมือเป็นของจริง ตราโรงพยาบาลจริง แต่ปลายข้างหนึ่งแปะไว้ด้วยสติกเกอร์รูปสตรอว์เบอร์รี | The wristband is real, with the hospital’s stamp. But one end has been stuck down with a small sticker of a strawberry.",
                    "fx:freeze shot:closer music:mystery gap:long",
                ),
            ],
            ask(
                "อีกสี่สิบห้านาทีจะแปดโมงครึ่ง ต๋องปลดล็อกล้อเตียงแล้ว | It is three quarters of an hour until half past eight. Tong has taken the brakes off your bed.",
                [
                    opt(
                        "not-me",
                        "ป้ายผิด! ฉันเจ็บไส้ติ่ง! ถามใครก็ได้! | It’s the wrong band! It’s my appendix! Ask anybody!",
                        R(
                            T,
                            'ถามแล้วครับ ที่บริษัทบอกว่า "มันโกหกเก่ง ระวัง" | I did. Your office said: “Careful. That one’s a good liar.”',
                            "neutral",
                        ),
                        "curtain",
                        tone="honest",
                        proof=1,
                    ),
                    opt(
                        "play-gran",
                        "(เสียงแก่) ขอเพลงลูกกรุงหน่อยลูก | (in an old voice) Something from before the war, dear",
                        R(
                            T,
                            "ได้เลยครับยาย! ...เสียงยายหนุ่มจัง | Coming up! ...You sound very young, Mrs Buaphan.",
                            "roast-laugh",
                        ),
                        "curtain",
                        tone="playful",
                        proof=-2,
                    ),
                    opt(
                        "sticker",
                        "สติกเกอร์สตรอว์เบอร์รีนี่มาจากไหน | Where does this strawberry come from?",
                        R(
                            T,
                            "ฝาถ้วยเยลลี่ครับ วอร์ดนี้แจกทุกเย็น ...แต่เยลลี่หายทุกวันเลย | The lid of a jelly cup. They hand them out in the evening. ...They keep disappearing, though.",
                            "neutral",
                        ),
                        "curtain",
                        tone="kind",
                        minutes=3,
                    ),
                ],
            ),
            things=[
                thing(
                    "wrist",
                    "id-card",
                    "ป้ายข้อมือ | The wristband",
                    'ใต้ชื่อเธอมีลายมือสั่นๆ เขียนเพิ่ม "ผ่าวันที่ลูกว่าง" | Under the name somebody has added in shaky writing: “Operate on a day when my girl is free”',
                    80,
                    93,
                    9,
                    flat=True,
                    act="read",
                ),
            ],
        ),
        scene(
            "curtain",
            "หลังม่าน | Behind the curtain",
            "hospital-ward",
            [
                L(
                    None,
                    "ม่านข้างเตียงขยับ มือเหี่ยวๆ มือหนึ่งยื่นออกมา หยิบเยลลี่บนถาดคุณ แล้วหดกลับ | The curtain beside your bed moves. A wrinkled hand comes out, takes the jelly from your tray, and goes back in.",
                    "cut:none music:playful shot:drop gap:long sfx:plop",
                ),
                L(
                    B,
                    "(จากหลังม่าน เคี้ยวอยู่) อย่าเพิ่งบอกเขานะหนู ขอยายเป็นไส้ติ่งอีกครึ่งชั่วโมง | (from behind it, with her mouth full) Don’t tell him yet, dear. Let me be the appendix for another half-hour.",
                    "voice:whisper gap:long shot:closer",
                    "neutral",
                ),
                L(
                    None,
                    "คุณเปิดม่าน หญิงชราตัวเล็กนั่งขัดสมาธิ ข้างตัวมีถ้วยเยลลี่เปล่าหกใบ บนข้อมือเธอ ป้ายเขียนชื่อคุณ | You pull the curtain aside. A tiny old woman is sitting there cross-legged, with six empty jelly cups. The band on her wrist has your name on it.",
                    "shot:whip fx:bang- gap:long",
                ),
                L(
                    B,
                    "ยายไม่ได้หลงนะ ยายแค่... ยังไม่พร้อม | I’m not confused, you know. I’m only... not ready yet.",
                    "voice:calm gap:long shot:pull music:quiet stand:grandma-buaphan=centre",
                    "neutral",
                ),
            ],
            ask(
                "เธอยื่นเยลลี่ถ้วยสุดท้ายให้คุณ เหมือนจ่ายค่าจ้าง | She offers you the last jelly, as if it were your wages.",
                [
                    opt(
                        "why-swap",
                        "ยายกลัวผ่าตัดเหรอ | Are you afraid of the operation?",
                        R(
                            B,
                            "แปดสิบเอ็ดแล้ว ไม่กลัวมีดหรอก กลัวหลับไปตอนที่ลูกประชุมอยู่ | At eighty-one you’re not afraid of knives. I’m afraid of falling asleep while my girl’s in a meeting.",
                            "facepalm-done",
                        ),
                        "heels",
                        tone="kind",
                        minutes=4,
                    ),
                    opt(
                        "swap-back",
                        "สลับคืนเดี๋ยวนี้เลย! | We’re swapping back this minute!",
                        R(
                            B,
                            "(ซ่อนมือใต้ผ้าห่ม) มือยายสั่น แกะไม่ออก (มือนิ่งสนิท) | (hides her hand under the blanket) My hands shake. I can’t undo it. (her hands are perfectly steady)",
                            "neutral",
                        ),
                        "heels",
                        tone="honest",
                        proof=1,
                    ),
                    opt(
                        "price",
                        "ครึ่งชั่วโมง สองถ้วย | Half an hour is two jellies",
                        R(
                            B,
                            "(ล้วงใต้หมอน) สามถ้วย ยายมีคลัง | (reaches under her pillow) Three. I’ve got stocks.",
                            "roast-laugh",
                        ),
                        "heels",
                        tone="playful",
                        minutes=2,
                    ),
                ],
                to=B,
                believed=out(
                    "heels",
                    R(
                        B,
                        "(ตบหลังมือคุณ) ...พูดจาเหมือนคนที่มีคนรออยู่ที่บ้าน ดีแล้วลูก | (pats your hand) ...You talk like somebody who has people waiting at home. That’s good, dear.",
                        "neutral",
                    ),
                    minutes=3,
                ),
                doubted=out(
                    "heels",
                    R(
                        B,
                        "อืม ลูกสาวยายก็พูดสวยแบบนี้ ทางโทรศัพท์ | Mm. My girl says nice things like that, too. On the telephone.",
                        "neutral",
                    ),
                    minutes=1,
                ),
            ),
            things=[
                thing(
                    "jellies",
                    "cardboard-boxes",
                    "คลังเยลลี่ใต้เตียง | The jelly store under the bed",
                    'สี่สิบเอ็ดถ้วย ทุกถ้วยเขียนวันที่ "เก็บไว้ให้วันวิ ชอบรสสตรอว์เบอร์รี" ไม่มีถ้วยไหนถูกหยิบไป | Forty-one cups, each with a date on it. “For Wan. She likes strawberry.” Not one has been collected',
                    20,
                    90,
                    17,
                    act="open",
                ),
            ],
        ),
        scene(
            "heels",
            "เสียงส้นสูง | High heels",
            "hospital-ward",
            [
                L(
                    B,
                    "(หูผึ่ง) เจ็ดโมงห้าสิบ ตรงเวลา ปิดม่าน! | (pricks up her ears) Ten to eight. On time. Close the curtain!",
                    "voice:whisper gap:quick shot:whip music:tense",
                    "shocked-rage",
                ),
                L(
                    None,
                    "ส้นสูงเดินเข้ามา หยุดที่เตียงข้างๆ ห่างจากคุณสี่สิบเซนติเมตร มีผ้าม่านกั้นอยู่ผืนเดียว | The heels come in, and stop at the next bed. She is forty centimetres away from you, with nothing but a curtain between.",
                    "sfx:steps shot:drop gap:long",
                ),
                L(
                    W,
                    "(เบามาก) แม่... หนูมาแล้ว มีเวลาสิบเอ็ดนาทีนะคะ | (very quietly) Mum... It’s me. I’ve got eleven minutes.",
                    "voice:soft gap:long shot:closer fx:freeze",
                    "neutral",
                ),
                L(
                    None,
                    'เสียงนั้น คุณเพิ่งคุยด้วยเมื่อสิบนาทีก่อน "สัมมนา" อยู่หลังม่านนี่เอง | You know that voice. You were talking to it ten minutes ago. The “conference” is behind your curtain.',
                    "fx:bang music:mystery shot:pull gap:long",
                ),
            ],
            ask(
                'มือถือคุณสั่น ข้อความจากเธอ ส่งมาจากหลังม่าน "ขอรูปใบรับรองแพทย์ด้วยค่ะ" | Your phone buzzes. It is a message from her, from the other side of the curtain: “Send me a photo of the medical certificate.”',
                [
                    opt(
                        "hold-breath",
                        '(กลั้นหายใจ พิมพ์ช้าๆ) "เดี๋ยวส่งให้" | (holds your breath, and types slowly) “In a minute”',
                        R(
                            None,
                            "หลังม่านมีเสียงติ๊งดังขึ้น เธอมองมือถือ แล้วมองผ้าม่าน นานไปนิด | Behind the curtain her phone goes ping. She looks at it. Then she looks at the curtain, a little too long.",
                        ),
                        "visitors",
                        tone="silent",
                        minutes=1,
                    ),
                    opt(
                        "cough-loud",
                        "(ไอเสียงแก่ๆ) แค่กๆ | (coughs like an old man)",
                        R(
                            W,
                            "ขอโทษค่ะคุณตา รบกวนหรือเปล่าคะ | I’m so sorry, sir. Did I wake you?",
                            "neutral",
                        ),
                        "visitors",
                        tone="playful",
                        proof=-1,
                    ),
                    opt(
                        "listen",
                        "(ฟัง) | (listens)",
                        R(
                            B,
                            "(หลังม่าน) กินข้าวหรือยังลูก | (behind the curtain) Have you eaten, dear?",
                            "neutral",
                        ),
                        "minutes",
                        tone="kind",
                        minutes=3,
                    ),
                ],
            ),
        ),
        scene(
            "visitors",
            "กระเช้าผลไม้กับไฟวงแหวน | A fruit basket and a ring light",
            "hospital-ward",
            [
                L(
                    G,
                    "ฮัลโหลลลล! อยู่ไหนครับ คนป่วยแห่งปีของเรา!! (ไฟวงแหวนสว่างวาบ) | Hellooo! Where’s our Patient of the Year? (a ring light flares up)",
                    "cut:wipe music:festival voice:loud shot:whip fx:flash stand:gossip-kong=right gap:quick",
                    "roast-laugh",
                ),
                L(
                    G,
                    'คอนเทนต์วันนี้ "แฉหรือจริง" คนดูโหวตว่าแฉเก้าสิบสี่เปอร์เซ็นต์! ขอดูแผลหน่อย! | Today’s show: “Fake or Real?” Ninety-four per cent say fake! Let’s see the scar!',
                    "voice:excited gap:quick shot:closer fx:comments",
                    "neutral",
                ),
                L(
                    "you",
                    "ยังไม่ได้ผ่าเลย! | They haven’t cut me open yet!",
                    "voice:angry,groan gap:quick",
                ),
                L(
                    None,
                    "เขาพูดเร็วขึ้นเรื่อยๆ มือที่ถือไฟสั่น เขาไม่ยอมมองสายน้ำเกลือเลย | He talks faster and faster. The hand that holds the light is trembling. He will not look at the drip.",
                    "shot:hand gap:long music:quiet fx:sweat-",
                ),
            ],
            ask(
                "หลังม่าน เสียงคุยเงียบไป มีคนเก็บเสียงหายใจ | Behind the curtain the talking has stopped. Somebody is trying not to breathe.",
                [
                    opt(
                        "you-ok",
                        "ก้อง... กลัวโรงพยาบาลเหรอ | Kong... Are you scared of hospitals?",
                        R(
                            G,
                            "(ปิดไฟ) ...นิดนึง เลยเอาคนดูมาเป็นเพื่อนสามพันคน | (switches off the light) ...A bit. So I brought three thousand people along.",
                            "facepalm-done",
                        ),
                        "anan",
                        tone="kind",
                        proof=2,
                        minutes=1,
                    ),
                    opt(
                        "band-show",
                        "(ชูข้อมือ) ดู! ป้ายจริง! | (holds up your wrist) Look! A real wristband!",
                        R(
                            G,
                            '(อ่าน) "อายุ 81" ...คอมเมนต์ลุกเป็นไฟเลยเพื่อน | (reads) “Aged 81.” ...The comments are on fire.',
                            "shocked-rage",
                        ),
                        "anan",
                        tone="bluff",
                        proof=-3,
                    ),
                    opt(
                        "off-camera",
                        "ปิดกล้องก่อน เตียงข้างๆ มีคนป่วยจริง | Turn it off. There’s somebody really ill in the next bed",
                        R(
                            G,
                            "(มองม่าน ลดเสียงลงทันที) ...ขอโทษครับคุณยาย | (looks at the curtain, and at once lowers his voice) ...I’m sorry, ma’am.",
                            "neutral",
                        ),
                        "anan",
                        tone="honest",
                        proof=1,
                        minutes=3,
                    ),
                ],
            ),
            things=[
                thing(
                    "basket",
                    "lunch-tray",
                    "กระเช้าของก้อง | Kong’s basket",
                    'กลิ่นทุเรียนทะลุพลาสติก การ์ดเขียนว่า "หายไวๆ (ถ้าป่วยจริง)" | You can smell the durian through the plastic. The card says: “Get well soon (if you’re really ill)”',
                    20,
                    93,
                    12,
                    act="smell",
                ),
            ],
        ),
        scene(
            "minutes",
            "สิบเอ็ดนาที | Eleven minutes",
            "hospital-ward",
            [
                L(
                    W,
                    "กินแล้วค่ะ (ท้องร้อง) หมอว่าไงบ้างคะ แม่นอนหลับไหม ยาเปลี่ยนหรือยัง (พิมพ์งานไปด้วย) | I have. (her stomach growls) What did the doctor say? Did you sleep? Have they changed the pills? (she is typing all the while)",
                    "cut:none music:quiet voice:fast sfx:typing shot:closer gap:long",
                    "neutral",
                ),
                L(
                    B,
                    "เสียงพิมพ์ดังดีนะ แม่ชอบ แปลว่าลูกยังอยู่ | It’s a nice sound, that typing. It means you’re still here.",
                    "voice:warm gap:long shot:hand",
                    "neutral",
                ),
                L(
                    None,
                    "เสียงพิมพ์หยุด เงียบไปสามวินาที แล้วก็เริ่มใหม่ ช้าลง | The typing stops. Three seconds of silence. Then it begins again, more slowly.",
                    "shot:pull gap:long music:sad",
                ),
                L(
                    B,
                    "สิบเอ็ดนาทีแล้วลูก ไปเถอะ | That’s eleven minutes, dear. Off you go.",
                    "voice:soft gap:long",
                    "facepalm-done",
                ),
            ],
            ask(
                "ส้นสูงยังไม่เดินไป เธอยืนอยู่ตรงนั้น คุณเห็นปลายรองเท้าใต้ม่าน | The heels do not move. She is still standing there. You can see the tips of her shoes under the curtain.",
                [
                    opt(
                        "shoe",
                        "(มองรองเท้า) มันหันมาทางเตียง ไม่ได้หันไปทางประตู | (looks at the shoes) They point to the bed, not to the door",
                        R(
                            None,
                            "ปลายรองเท้าขยับเข้าหาเตียงหนึ่งนิ้ว โทรศัพท์ดัง แล้วมันก็หันไป | They move an inch closer to the bed. The phone rings, and they turn away.",
                        ),
                        "anan",
                        tone="silent",
                        minutes=4,
                    ),
                    opt(
                        "tell-mum",
                        "(กระซิบผ่านม่าน) ยาย บอกเขาสิว่าวันนี้ผ่าตัด | (whispers through the curtain) Tell her that it’s today!",
                        R(
                            B,
                            '(กระซิบกลับ) เขารู้ เขาเขียนไว้ในปฏิทิน "8:30 แม่" ข้างบนเขียนว่า "8:30 ประชุมทั้งบริษัท" | (whispers back) She knows. It’s in her calendar: “8:30 Mum”. Just above it says: “8:30 Company meeting”.',
                            "neutral",
                        ),
                        "anan",
                        tone="bold",
                        minutes=4,
                    ),
                    opt(
                        "jelly-pass",
                        "(ส่งเยลลี่ลอดใต้ม่าน) | (pushes a jelly under the curtain)",
                        R(
                            W,
                            "...แม่ เยลลี่มันเดินได้ค่ะ | ...Mum? The jelly’s walking.",
                            "shocked-rage",
                        ),
                        "anan",
                        tone="playful",
                        minutes=2,
                    ),
                ],
            ),
            things=[
                thing(
                    "calendar",
                    "calendar-page",
                    "ปฏิทินข้างเตียงยาย | The calendar by her bed",
                    'ทุกวันมีเลข 11 เขียนด้วยดินสอ มีวันเดียวที่เขียนว่า 14 วงไว้สามวง ข้างๆ เขียนว่า "ฝนตก ลูกไม่มีร่ม" | Every day has an 11 in pencil. Only one says 14, with three circles round it. Next to it: “It rained. She had no umbrella”',
                    79,
                    93,
                    12,
                    flat=True,
                    act="look",
                ),
            ],
        ),
        scene(
            "anan",
            "คนเดียวที่จดไว้ | The one who wrote it down",
            "hospital-ward",
            [
                L(
                    A,
                    "(กะเผลกเข้ามา ถือน้ำขวดหนึ่ง มีป้ายชื่อคุณ) ขอโทษที่มาช้าครับ ผมเดินได้ข้างเดียว | (limps in, with a bottle of water that has your name on it) I’m sorry I’m late. Only one of my feet works.",
                    "cut:wipe music:chill voice:warm shot:pan stand:boss-anan=right gap:long",
                    "neutral",
                ),
                L(
                    A,
                    "วันเสาร์คุณกุมข้างซ้าย เมื่อคืนในรูปคุณกุมข้างขวาครับ (เปิดใบเหลือง) ผมเลยเชื่อ | On Saturday you held your left side. In last night’s picture it was the right. (shows you a yellow card) So I believed you.",
                    "voice:serious gap:long shot:hand",
                    "neutral",
                ),
                L(
                    "you",
                    "(น้ำตาซึม) คนเดียวในบริษัทเลยนะ | (with wet eyes) You’re the only one in the entire firm.",
                    "voice:shaky,sniffle gap:long",
                ),
                L(
                    A,
                    "ผมจะบอกคุณวันวิสาให้ครับ เธอไปสัมมนา (มองใต้ม่าน) ...รองเท้าคู่นั้นไปสัมมนาด้วยเหรอครับ | I’ll tell Wanwisa. She’s at a conference. (looks under the curtain) ...Are those shoes at it, too?",
                    "voice:curious gap:long shot:drop music:mystery",
                    "shocked-rage",
                ),
            ],
            ask(
                "คุณกับหัวหน้ามองรองเท้าส้นสูงใต้ม่าน พร้อมกัน เงียบๆ | You and your boss look at the high heels under the curtain, together, in silence.",
                [
                    opt(
                        "shh",
                        "(จุ๊ปาก) เธอมาหาแม่ ไม่มีใครรู้ | (a finger to your lips) It’s her mother. Nobody knows",
                        R(
                            A,
                            "(พยักหน้า เก็บใบเหลืองที่กำลังจะจด) ...เรื่องนี้ผมไม่จดครับ | (nods, and puts away the card he was about to write on) ...I shan’t write this one down.",
                            "facepalm-done",
                        ),
                        "meeting",
                        tone="kind",
                        minutes=3,
                    ),
                    opt(
                        "gotcha",
                        "เธอโกหก! เหมือนพวกเราเลย! | She lied! Just like us!",
                        R(
                            A,
                            "ไม่เหมือนครับ พวกเราโกหกไปเตะบอล | Not quite. We lied so that we could play football.",
                            "neutral",
                        ),
                        "meeting",
                        tone="blame",
                        proof=1,
                    ),
                    opt(
                        "leave-days",
                        "ทำไมเธอไม่ลาล่ะ ใช้สิทธิ์ก็ได้ | Why doesn’t she take leave? She’s entitled to it",
                        R(
                            A,
                            "สิบปีก่อนเธอลาครบสามสิบวันครับ ไปเฝ้าพ่อ วันที่สามสิบเอ็ดเธอกลับมาประชุม ...พ่อเสียตอนสิบเอ็ดโมง | Ten years ago she took all her thirty days, to sit with her father. On day thirty-one she was back at a meeting. ...He died at eleven.",
                            "facepalm-done",
                        ),
                        "meeting",
                        tone="honest",
                        minutes=5,
                    ),
                ],
                to=A,
                believed=out(
                    "meeting",
                    R(
                        A,
                        "(วางใบเหลืองไว้ใต้หมอนคุณ) ถ้าใครไม่เชื่อ ให้เขาดูใบนี้ครับ ผมเซ็นไว้แล้ว | (puts the yellow card under your pillow) If anybody doubts you, show them this. I’ve signed it.",
                        "neutral",
                    ),
                    proof=4,
                ),
                doubted=out(
                    "meeting",
                    R(
                        A,
                        "ผมเชื่อเรื่องไส้ติ่งครับ เรื่องอื่นขอจดไว้ก่อน | I believe the appendix. I’ll make a note of the rest.",
                        "neutral",
                    ),
                    proof=1,
                ),
            ),
            things=[
                thing(
                    "water",
                    "flask",
                    "น้ำขวดของหัวหน้า | The boss’s water",
                    'บนป้ายเขียนว่า "ห้ามดื่มก่อนผ่าตัด เอามาให้ถือเฉยๆ จะได้มีอะไรอยู่ในมือ" | The label says: “Not to be drunk before the operation. It’s just so you have something to hold”',
                    20,
                    93,
                    9,
                    act="touch",
                ),
            ],
        ),
        scene(
            "meeting",
            "ประชุมทั้งบริษัท จากข้างเตียง | A company meeting, from a bedside",
            "hospital-ward",
            [
                L(
                    W,
                    "(หลังม่าน เสียงเปลี่ยนเป็นอีกคน) สวัสดีค่ะทุกคน ดิฉันอยู่ที่สัมมนา ขอเริ่มประชุมเร็วขึ้นสิบนาที | (behind the curtain, in the voice of a different person) Good morning, everybody. I’m at the conference. We’ll start ten minutes early.",
                    "cut:static music:tense voice:serious shot:closer gap:long",
                    "neutral",
                    card="8:10 น. | 8:10 AM",
                ),
                L(
                    B,
                    "วันวิ แม่ขอหมอนอีกใบ | Wan, could I have another pillow?",
                    "voice:soft gap:quick",
                    "neutral",
                ),
                L(
                    W,
                    "...นั่นคือ... วิทยากรค่ะ | ...That was... our speaker.",
                    "voice:nervous gap:long shot:whip fx:sweat",
                    "shocked-rage",
                ),
                L(
                    None,
                    "บนมือถือคุณ หน้าจอประชุมเปิดขึ้น หนึ่งร้อยแปดสิบคน ข้างหลังเธอมีม่านสีเขียว และเท้าข้างหนึ่งโผล่ออกมา เท้านั้นเป็นของคุณ | The meeting opens on your phone, with a hundred and eighty people. Behind her is a green curtain. A foot is sticking out from under it. The foot is yours.",
                    "shot:drop fx:bang- music:playful gap:long",
                ),
            ],
            ask(
                'มีคนพิมพ์ในแชตประชุมว่า "เท้าใครคะ" | Somebody writes in the chat: “Whose foot is that?”',
                [
                    opt(
                        "foot-wave",
                        "(ขยับนิ้วเท้าทักทาย) | (waves with your toes)",
                        R(
                            None,
                            'หนึ่งร้อยแปดสิบคนพิมพ์ "555" พร้อมกัน คุณวันวิสาบอกว่าเป็นงานศิลปะ | A hundred and eighty people write “haha”. Wanwisa says that it is a work of art.',
                        ),
                        "khing",
                        tone="playful",
                        proof=-1,
                        minutes=1,
                    ),
                    opt(
                        "foot-hide",
                        "(ดึงเท้ากลับ) | (pulls it back)",
                        R(
                            B,
                            "(ยื่นมือลอดม่านมาห่มผ้าให้เท้าคุณ) เดี๋ยวหนาว | (reaches under the curtain, and puts a blanket over your foot) You’ll catch cold.",
                            "neutral",
                        ),
                        "khing",
                        tone="kind",
                        minutes=3,
                    ),
                    opt(
                        "cover-for",
                        '(พิมพ์ในแชต) "สัญญาณสัมมนาไม่ค่อยดี เริ่มจากทีมบัญชีก่อนไหม" | (writes in the chat) “Bad signal at the conference. Shall Accounts go first?”',
                        R(
                            W,
                            "(อ่านชื่อคนพิมพ์ เงียบไปหนึ่งวินาที) ...ดีค่ะ บัญชีก่อน | (reads who wrote it. A second of silence) ...Good. Accounts, please.",
                            "neutral",
                        ),
                        "khing",
                        tone="sweet",
                        minutes=2,
                        proof=3,
                    ),
                ],
            ),
        ),
        scene(
            "khing",
            "พี่สาวอ่านแฟ้ม | Your sister reads the chart",
            "hospital-ward",
            [
                L(
                    K,
                    "(หยิบแฟ้มปลายเตียง อ่านสามวินาที) ...นี่ใครจะเปลี่ยนลิ้นหัวใจให้เธอ | (takes the chart from the end of the bed, and reads for three seconds) ...Who’s giving you a new heart valve?",
                    "cut:doors music:tense voice:serious shot:whip stand:sister-khing=left gap:long",
                    "shocked-rage",
                ),
                L("you", "เรื่องมันยาว | It’s a long story.", "voice:mutter gap:quick"),
                L(
                    K,
                    "ยายเตียงนั้นต้องผ่าแปดโมงครึ่ง ถ้าเลื่อน คิวหน้าอีกสองเดือน หัวใจแกรอไม่ได้ถึงตอนนั้น | That lady’s due at half past eight. If she misses it, the next slot’s in two months. Her heart won’t wait that long.",
                    "voice:low gap:long shot:closer music:quiet",
                    "neutral",
                ),
                L(
                    None,
                    "หลังม่าน ถ้วยเยลลี่ใบหนึ่งหล่นลงพื้น ยายได้ยินทุกคำ | Behind the curtain a jelly cup falls to the floor. She has heard every word.",
                    "sfx:plop shot:drop fx:freeze gap:long",
                ),
            ],
            ask(
                "แปดโมงสิบแปด พี่ขิงจับข้อมือคุณ มือเธอเย็น | It is 8:18. Khing takes your wrist. Her hand is cold.",
                [
                    opt(
                        "you-ok-here",
                        "พี่... กลับเข้ามาในโรงพยาบาลไหวไหม | Are you all right, being back in a hospital?",
                        R(
                            K,
                            "(มองพื้น) ...วันนี้เปิดประตูรถออกเลย ไม่ได้คิดด้วยซ้ำ | (looks at the floor) ...I just opened the car door this morning. I didn’t even think.",
                            "facepalm-done",
                        ),
                        "truth",
                        tone="kind",
                        proof=1,
                        minutes=2,
                    ),
                    opt(
                        "talk-gran",
                        "(เปิดม่าน) ยาย ได้ยินใช่ไหม ต้องเป็นวันนี้ | (opens the curtain) You heard, didn’t you? It has to be today",
                        R(
                            B,
                            "(กอดถ้วยเยลลี่) ...วันนี้ลูกยายประชุมทั้งวันเลยหนู | (hugs a jelly cup) ...But my girl’s in meetings all day.",
                            "facepalm-done",
                        ),
                        "truth",
                        tone="honest",
                        minutes=4,
                    ),
                    opt(
                        "go-instead",
                        "งั้นฉันไปแทนแล้วกัน | Then I’ll just go instead of her",
                        R(
                            K,
                            "หัวใจเธอดีอยู่แล้ว ไอ้บ้า ...ดีเกินไปด้วย | There’s nothing wrong with your heart, you idiot. ...Quite the opposite.",
                            "neutral",
                        ),
                        "truth",
                        tone="playful",
                        proof=-1,
                    ),
                ],
            ),
        ),
        scene(
            "truth",
            "ม่านเปิด | The curtain opens",
            "hospital-ward",
            [
                L(
                    None,
                    "ม่านถูกดึงออกจากอีกฝั่ง คุณวันวิสายืนอยู่ตรงหน้า หูฟังข้างหนึ่งยังประชุมอยู่ เธอมองสายน้ำเกลือ มองหน้าซีดๆ ของคุณ แล้วมองป้ายข้อมือ | The curtain is pulled back from the other side. Wanwisa stands before you, with the meeting still going on in one ear. She looks at the drip, at your white face, and at the band on your wrist.",
                    "cut:none music:epic shot:whip fx:flash gap:long stand:boss-wanwisa=centre",
                ),
                L(
                    W,
                    "...คุณป่วยจริง | ...You really are ill.",
                    "voice:low gap:long shot:closer",
                    "shocked-rage",
                ),
                L(
                    W,
                    "(อ่านป้าย) แล้วทำไมคุณใส่ชื่อแม่ฉัน | (reads the band) And why are you wearing my mother’s name?",
                    "voice:shaky gap:long shot:hand music:quiet",
                    "neutral",
                ),
                L(
                    B,
                    "(เบาๆ) แม่ทำเอง ลูก | (softly) I did that, dear.",
                    "voice:soft gap:long shot:pull",
                    "facepalm-done",
                ),
            ],
            ask(
                'ในหูฟังเธอมีคนถามว่า "คุณวันวิสา ได้ยินไหมคะ" | In her earpiece somebody says: “Wanwisa? Can you hear us?”',
                [
                    opt(
                        "she-waits",
                        "ยายไม่ได้กลัวผ่าตัด ยายรอวันที่คุณว่าง | She isn’t afraid of the operation. She’s waiting for a day when you’re free",
                        R(
                            W,
                            "(อ้าปาก ไม่มีเสียง เป็นครั้งแรกที่เธอไม่มีคำตอบ) | (opens her mouth, and nothing comes out. For the first time she has no answer)",
                            "facepalm-done",
                        ),
                        "ride",
                        tone="honest",
                        minutes=5,
                    ),
                    opt(
                        "both-lied",
                        "คุณบอกว่าสัมมนา ฉันบอกว่าไส้ติ่ง เสาร์ที่แล้ว ...เราเสมอกัน | You said “conference”. I said “appendix”, last Saturday. ...We’re even",
                        R(
                            W,
                            "(เกือบยิ้ม) ...ของคุณมีโหม่งด้วยค่ะ | (almost smiles) ...Yours had a header in it.",
                            "neutral",
                        ),
                        "ride",
                        tone="playful",
                        proof=2,
                        minutes=1,
                    ),
                    opt(
                        "fourteen",
                        "รู้ไหมว่ายายจดเวลาไว้ วันที่ฝนตกคุณอยู่สิบสี่นาที แกวงไว้สามวง | She writes down your minutes. When it rained you stayed fourteen. She circled it, thrice",
                        R(
                            W,
                            "(เอามือปิดปาก) ... | (puts a hand to her mouth) ...",
                            "facepalm-done",
                        ),
                        "ride",
                        needs=when(found=["calendar"]),
                        tone="kind",
                        minutes=6,
                    ),
                ],
                to=W,
                believed=out(
                    "ride",
                    R(
                        W,
                        "(ถอดหูฟังข้างหนึ่ง) ...ฉันอ่านใบลาป่วยมาสองพันใบ ไม่เคยถามใครเลยว่าใครอยู่เฝ้า | (takes the earpiece out) ...I’ve read two thousand sick notes. I never once asked who was sitting with them.",
                        "facepalm-done",
                    ),
                    minutes=4,
                ),
                doubted=out(
                    "ride",
                    R(
                        W,
                        "ขอบคุณค่ะ เดี๋ยวประชุมเสร็จแล้วค่อยคุยกัน (หันไปหาแม่) ...แม่ รอหนูแป๊บนะ | Thank you. We’ll talk after the meeting. (to her mother) ...Wait for me, Mum. I shan’t be long.",
                        "neutral",
                    ),
                    minutes=1,
                ),
            ),
        ),
        scene(
            "ride",
            "เปลสองคัน | Two beds",
            "hospital-ward",
            [
                L(
                    T,
                    "(เข็นเปลมา มองป้ายข้อมือคุณ มองป้ายยาย มองคุณ) ...ผมว่าผมเข็นผิดคนมาทั้งเช้าแล้วครับ | (arrives with a bed; looks at your band, at hers, and at you) ...I think I’ve had the wrong one all morning.",
                    "cut:doors music:playful voice:nervous shot:pan stand:ally-tong=right gap:long",
                    "shocked-rage",
                ),
                L(
                    None,
                    "ยายแกะป้ายที่ข้อมือตัวเอง มือไม่สั่นเลย เธอแปะมันกลับให้คุณ ลูบให้เรียบด้วยนิ้วโป้ง | The old lady undoes the band on her wrist. Her hands are perfectly steady. She puts it back on yours, and smooths it down with her thumb.",
                    "shot:hand gap:long music:quiet",
                ),
                L(
                    B,
                    "ชื่อหนูดีอยู่แล้ว เก็บไว้ใช้นานๆ นะ | It’s a good name, yours. See that you use it for a long time.",
                    "voice:warm gap:long shot:closer",
                    "neutral",
                ),
                L(
                    T,
                    "ยายครับ เพลงอะไรดี | What would you like to hear, Mrs Buaphan?",
                    "voice:soft gap:quick",
                    "neutral",
                ),
            ],
            ask(
                "ยายยังไม่ตอบ เธอมองลูกสาว ลูกสาวมองโทรศัพท์ที่กำลังสั่น | She does not answer. She looks at her daughter. Her daughter looks at the phone, which is ringing.",
                [
                    opt(
                        "walk-with",
                        "(ลุกขึ้น ลากเสาน้ำเกลือ) ฉันเดินไปส่งด้วย | (gets up, with your drip) I’ll walk with you",
                        R(
                            A,
                            "(ยื่นแขนให้) ผมก็เดินช้าพอดีครับ | (offers you his arm) I’m slow today as well.",
                            "neutral",
                        ),
                        "lift",
                        tone="sweet",
                        minutes=3,
                    ),
                    opt(
                        "song-pick",
                        "เอาเพลงที่ลูกสาวชอบสิ | Ask for one that your girl likes",
                        R(
                            B,
                            '"สุขกันเถอะเรา" ตอนเด็กๆ เขาร้องผิดทุกท่อนเลย | An old dance tune. When she was small she got every line of it wrong.',
                            "roast-laugh",
                        ),
                        "lift",
                        tone="kind",
                        minutes=3,
                    ),
                    opt(
                        "hurry",
                        "แปดโมงยี่สิบหกแล้ว! | It’s 8:26!",
                        R(
                            T,
                            "(จับพวงมาลัย) รัดเข็มขัดครับยาย! | (grips the handles) Seat belts, please!",
                            "roast-laugh",
                        ),
                        "ramp",
                        tone="bold",
                        proof=1,
                    ),
                ],
            ),
        ),
        scene(
            "lift",
            "ลิฟต์ไม่มีสัญญาณ | No signal in the lift",
            "elevator-inside",
            [
                L(
                    None,
                    "ลิฟต์คนไข้ใหญ่พอสำหรับเปลหนึ่งคัน เสาน้ำเกลือหนึ่งต้น และคนห้าคนที่ไม่กล้าสบตากัน ประตูปิด แล้วลิฟต์ก็หยุด ระหว่างชั้นสามกับชั้นสี่ | The bed lift has room for one bed, one drip, and five people who dare not look at each other. The doors close. Between the third and the fourth floor it stops.",
                    "cut:doors mood:dark music:mystery sfx:clock shot:drop gap:long",
                ),
                L(
                    W,
                    "ฮัลโหล? ฮัลโหล... ไม่มีสัญญาณ (มองโทรศัพท์ เหมือนเพิ่งเห็นว่ามันเป็นแค่กระจก) | Hello? Hello... No signal. (looks at the phone, as if she has only just noticed that it is a piece of glass)",
                    "voice:nervous gap:long shot:hand stand:boss-wanwisa=right",
                    "shocked-rage",
                ),
                L(
                    B,
                    "(บนเปล สบายใจมาก) นาทีนี้นับไหมลูก หรือว่าแถม | (on the bed, perfectly happy) Does this minute count, dear, or is it extra?",
                    "voice:playful gap:long shot:closer music:quiet stand:grandma-buaphan=left",
                    "roast-laugh",
                ),
                L(
                    W,
                    "...แถมค่ะ (นั่งลงบนขอบเปล เป็นครั้งแรก) | ...Extra. (sits down on the edge of the bed, for the first time)",
                    "voice:soft gap:long shot:pull",
                    "facepalm-done",
                ),
            ],
            ask(
                "ลิฟต์เงียบมาก ได้ยินแม้แต่น้ำเกลือหยด | It is so quiet that you can hear the drip.",
                [
                    opt(
                        "face-wall",
                        "(หันหน้าเข้าผนัง ให้สองคนนั้นได้อยู่ด้วยกัน) | (turns to face the wall, to leave the two of them alone)",
                        R(
                            A,
                            "(หันตามทันที) ผนังสวยนะครับ | (at once does the same) It’s a nice wall.",
                            "neutral",
                        ),
                        "doors",
                        tone="sweet",
                        minutes=4,
                    ),
                    opt(
                        "sing",
                        "(ฮัมเพลงที่ยายชอบ ผิดคีย์) | (hums her favourite song, out of tune)",
                        R(
                            B,
                            "นั่นแหละ! วันวิร้องผิดแบบนี้เป๊ะเลย! | That’s it! That’s just how Wan used to get it wrong!",
                            "roast-laugh",
                        ),
                        "doors",
                        tone="playful",
                        minutes=3,
                    ),
                    opt(
                        "push-alarm",
                        "(กดปุ่มฉุกเฉินรัวๆ) | (hammers on the alarm button)",
                        R(
                            T,
                            "ลิฟต์ตัวนี้หยุดเองทุกวันครับ หนึ่งนาทีพอดี ...ผมเลยชอบพาคนมาตัวนี้ | This one stops every day, for exactly a minute. ...That’s why I like to bring people this way.",
                            "neutral",
                        ),
                        "doors",
                        tone="bold",
                        proof=1,
                    ),
                ],
            ),
        ),
        scene(
            "ramp",
            "ทางลาดสนามแข่ง | The racing ramp",
            "hospital-ward",
            [
                L(
                    T,
                    "ลิฟต์ช้าครับ! ใช้ทางลาด! ผมทำเวลาไว้ห้าสิบเอ็ดวินาที! | The lift’s too slow! We’ll take the ramp! My record’s fifty-one seconds!",
                    "cut:wipe music:action voice:excited shot:whip fx:lines stand:ally-tong=right gap:quick",
                    "roast-laugh",
                    moves=[move(T, (0, 104, 6, 90), (0.5, 70, 8, 96), (1, 74, 6, 94))],
                ),
                L(
                    B,
                    "วี้ดดด! | Wheee!",
                    "voice:excited gap:quick shot:cuts fx:shake- stand:grandma-buaphan=left",
                    "roast-laugh",
                ),
                L(
                    None,
                    'คุณวันวิสาวิ่งตาม ส้นสูงข้างหนึ่งหลุด เธอไม่ได้หยุดเก็บ โทรศัพท์ยังแนบหู "ค่ะท่านประธาน ดิฉัน... กำลังวิ่งค่ะ" | Wanwisa runs behind. One of her heels comes off, and she does not stop for it. The phone is still at her ear. “Yes, Chairman. I’m... running.”',
                    "sfx:steps shot:pan gap:long",
                ),
                L(
                    A,
                    "(กะเผลกสุดแรง ถือส้นสูงข้างนั้นมาด้วย) ผม... ตามทัน... ครับ | (limps along as fast as he can, with her shoe in his hand) I’m... keeping... up.",
                    "voice:shaky gap:long shot:closer stand:boss-anan=near",
                    "facepalm-done",
                ),
            ],
            ask(
                "โค้งสุดท้าย เปลเอียง ยายกางแขนสองข้าง | The last bend. The bed tilts. The old lady spreads her arms.",
                [
                    opt(
                        "ride-on",
                        "(กระโดดขึ้นท้ายเปล พร้อมเสาน้ำเกลือ) | (jumps on to the back, with your drip)",
                        R(
                            T,
                            "สี่สิบเก้าวินาที!! สถิติใหม่!! | FORTY-NINE SECONDS! A new record!",
                            "roast-laugh",
                        ),
                        "doors",
                        tone="bold",
                        proof=-1,
                        minutes=1,
                    ),
                    opt(
                        "hold-hand",
                        "(จับมือยายไว้ ให้อีกมือว่าง) | (holds one of her hands, and leaves the other free)",
                        R(
                            W,
                            "(มองมือข้างที่ว่าง วิ่งเร็วขึ้น) | (looks at the free hand, and runs faster)",
                            "neutral",
                        ),
                        "doors",
                        tone="kind",
                        minutes=4,
                    ),
                    opt(
                        "slow-down",
                        "ช้าหน่อย! ฉันก็คนไข้นะ! | Slow down! I’m a patient, too!",
                        R(
                            T,
                            "(เบรก) ...จริงด้วย คุณป่วยจริงนี่ครับ | (brakes) ...So you are. You’re really ill, aren’t you?",
                            "neutral",
                        ),
                        "doors",
                        tone="honest",
                        proof=3,
                    ),
                ],
            ),
        ),
        scene(
            "doors",
            "ประตูห้องผ่าตัด | The theatre doors",
            "hospital-ward",
            [
                L(
                    None,
                    "ประตูสองบาน ป้ายไฟแดง เลยเส้นเหลืองไปคือเข้าได้คนเดียว เปลจอดคร่อมเส้นพอดี | Two doors, and a red light. Beyond the yellow line only one person may go in. The bed has stopped right across it.",
                    "cut:black music:quiet shot:rise gap:long",
                    card="8:29 น. | 8:29 AM",
                ),
                L(
                    W,
                    "(โทรศัพท์แนบหู) ค่ะท่านประธาน... ค่ะ ตัวเลขไตรมาสสี่... ค่ะ อีกหนึ่งนาที | (with the phone at her ear) Yes, Chairman... Yes, the figures for the fourth quarter... Yes, in one minute.",
                    "voice:fast gap:long shot:closer stand:boss-wanwisa=right music:tense",
                    "neutral",
                ),
                L(
                    B,
                    "(จับชายเสื้อสูทลูกไว้ สองนิ้ว แล้วก็ปล่อย) ...ไปเถอะลูก แม่หลับแป๊บเดียว | (holds on to the hem of her jacket with two fingers, and lets go) ...Off you go, dear. I’ll only be asleep for a little while.",
                    "voice:soft gap:long shot:hand music:sad stand:grandma-buaphan=left",
                    "facepalm-done",
                ),
                L(
                    None,
                    "ในมือถือ มีหนึ่งร้อยแปดสิบคนรออยู่ บนเปล มีคนหนึ่งคนไม่ได้บอกว่ารอ | A hundred and eighty people are waiting on the phone. On the bed is one who does not say that she is.",
                    "shot:pull gap:long fx:pulse-",
                ),
            ],
            ask(
                "คุณยืนอยู่ตรงกลาง มีเสาน้ำเกลือ มีมือถือที่ยังต่อสายประชุม | You stand between them, with a drip, and a phone that is still in the meeting.",
                [
                    opt(
                        "leave-form",
                        "(ยื่นใบลาที่อยู่ในกระเป๋าโน้ตบุ๊กของเธอ) กรอกไว้แล้วตั้งสิบปี ขาดแค่วันที่ | (gives her the form from her bag) You wrote this ten years ago. It only needs a date",
                        R(
                            W,
                            "(มองลายมือตัวเอง) ...ฉันเขียนไว้ วันที่สามสิบเอ็ด แล้วไม่กล้ายื่น | (looks at her own writing) ...I wrote this on day thirty-one. I didn’t dare to hand it in.",
                            "facepalm-done",
                        ),
                        "finish",
                        needs=when(found=["bag"]),
                        tone="kind",
                        minutes=6,
                    ),
                    opt(
                        "ill-present",
                        "(หยิบโทรศัพท์จากมือเธอ) ตัวเลขไตรมาสสี่ เดี๋ยวฉันอ่านเอง | (takes the phone out of her hand) I’ll read out the fourth quarter",
                        R(W, "คุณป่วยอยู่นะคะ! | But you’re ILL!", "shocked-rage"),
                        "finish",
                        tone="bold",
                        proof=5,
                    ),
                    opt(
                        "gran-mic",
                        "(ยื่นมือถือให้ยาย) ยาย คนทั้งบริษัทอยู่ในนี้ อยากบอกอะไรเขาไหม | (holds the phone out to her mother) Would you like to tell the whole firm something?",
                        R(
                            B,
                            "(จับไมค์เหมือนจับคาราโอเกะ) ฮัลโหล... นี่แม่วันวินะ | (holds it as if it were karaoke) Hello... This is Wan’s mum.",
                            "neutral",
                        ),
                        "finish",
                        tone="playful",
                        minutes=4,
                    ),
                    opt(
                        "say-nothing",
                        "(ก้มหน้า ไม่ใช่เรื่องของเรา) | (looks at the floor. It is none of your business)",
                        R(
                            B,
                            "(ยิ้มให้คุณ) ไม่เป็นไรหนู | (smiles at you) Never mind, dear.",
                            "neutral",
                        ),
                        "finish",
                        tone="dodge",
                        minutes=-3,
                    ),
                ],
            ),
            things=[
                thing(
                    "bag",
                    "backpack",
                    "กระเป๋าโน้ตบุ๊ก | The laptop bag",
                    'ช่องหลังสุดมีใบลาเก่าหนึ่งใบ พับจนขาดตามรอย กรอกครบทุกช่อง "เหตุผล: อยู่เป็นเพื่อนพ่อ" ช่องวันที่ว่างอยู่ | In the last pocket is an old leave form, worn through along the folds. Everything is filled in. “Reason: to be with my father.” Only the date is missing',
                    20,
                    93,
                    14,
                    act="open",
                ),
            ],
        ),
    ],
    endings=[
        ending(
            "day-thirty-one",
            "secret",
            "วันที่สามสิบเอ็ด | Day Thirty-One",
            'เธอขีดคำว่า "พ่อ" ออก เขียนว่า "แม่" แล้วใส่วันที่ของวันนี้ หัวหน้าอนันต์เซ็นอนุมัติเดี๋ยวนั้น เวลา 8:30 พอดี เธอกดวางสายประธาน ถอดส้นสูง แล้วเดินข้ามเส้นเหลืองไปเท่าที่เขายอมให้เดิน จับมือแม่ไว้จนยาสลบออกฤทธิ์ ยายหลับไปทั้งที่ยังนับอยู่ "สิบเอ็ด... สิบสอง..." | She crosses out “father”, writes “mother”, and puts in today’s date. Anan signs it on the spot, at 8:30 exactly. She hangs up on the chairman, takes off her heels, crosses the yellow line as far as they let her, and holds her mother’s hand. The old lady falls asleep counting. “Eleven... twelve...”',
            "ค้นกระเป๋าของคนที่ไม่เคยลา | Look in the bag of somebody who never takes a day off",
            [
                L(
                    None,
                    "ห้องพักฟื้น บ่ายสอง เตียงสองเตียงติดกัน ไม่มีม่าน ยายลืมตา | The recovery room, two in the afternoon. Two beds, side by side, with no curtain. The old lady opens her eyes.",
                    "mood:clear music:romantic shot:pan gap:long",
                ),
                L(
                    B,
                    "...กี่นาทีแล้วลูก | ...How many minutes is it, dear?",
                    "voice:soft gap:long shot:closer stand:grandma-buaphan=left",
                    "neutral",
                ),
                L(
                    W,
                    "(กินเยลลี่สตรอว์เบอร์รีถ้วยที่เจ็ด) ไม่ได้นับค่ะ | (on her seventh strawberry jelly) I haven’t been counting.",
                    "voice:warm gap:long shot:hand stand:boss-wanwisa=right fx:stars-",
                    "roast-laugh",
                ),
            ],
            when(picked=["leave-form"]),
            "hospital-ward",
        ),
        ending(
            "stand-in",
            "good",
            "ผู้ป่วยนำเสนอ | Presented by the Patient",
            'คุณนำเสนอตัวเลขไตรมาสสี่จากบนเปล ในชุดคนไข้ มีเสาน้ำเกลือเป็นไม้ชี้ พี่ขิงถือสไลด์ ก้องส่องไฟวงแหวนให้ หนึ่งร้อยแปดสิบคนเงียบกริบ พอจบ ประธานถามว่า "คุณป่วยจริงเหรอ" คุณตอบว่าใช่ แล้วสลบไปอย่างสวยงาม คราวนี้ทุกคนเชื่อ | You presented the fourth quarter from a hospital bed, in a gown, pointing with your drip. Khing held up the slides, and Kong the ring light. A hundred and eighty people did not make a sound. At the end the chairman said: “Are you really ill?” You said yes, and fainted beautifully. This time they believed you.',
            "ทำงานแทนเธอ ตอนที่เธอต้องอยู่ที่อื่น | Do her work while she is needed elsewhere",
            [
                L(
                    W,
                    "(ข้างเตียงคุณ ตอนค่ำ) แม่ผ่านแล้วค่ะ ...ของคุณอีกสิบนาทีเข้าห้องผ่าตัด ฉันจะอยู่ตรงนี้ | (by your bed, that evening) Mum’s through it. ...You go in, in ten minutes. I’ll be here.",
                    "mood:night music:quiet voice:soft gap:long shot:closer stand:boss-wanwisa=right",
                    "neutral",
                ),
                L(
                    "you",
                    "สิบเอ็ดนาทีเหรอ | For eleven minutes?",
                    "voice:playful,groan gap:quick",
                ),
                L(
                    W,
                    "(ปิดโน้ตบุ๊ก) ไม่ได้ตั้งเวลาไว้ค่ะ | (shuts her laptop) I haven’t set a timer.",
                    "voice:warm gap:long shot:hand music:romantic",
                    "roast-laugh",
                ),
            ],
            when(picked=["ill-present"]),
            "hospital-ward",
        ),
        ending(
            "whole-company",
            "funny",
            "ประชุมที่สั้นที่สุดในโลก | The Shortest Meeting in the World",
            '"ลูกแม่ไม่ได้ไปสัมมนานะ มันมาเฝ้าแม่ มันอายเลยโกหก แล้วพวกหนูล่ะ วันนี้โทรหาแม่กันหรือยัง" หนึ่งร้อยแปดสิบช่องดับลงทีละช่อง จนเหลือช่องเดียว ท่านประธาน เขากระแอม "ขอตัวก่อนนะครับ ...แม่ผมรับสายช้า" บริษัทหยุดงานหนึ่งวันโดยไม่มีใครประกาศ | “She isn’t at a conference. She’s been sitting with me, and she was ashamed, so she fibbed. And you, dears? Have you rung your mothers today?” A hundred and eighty windows go dark, one after another, until only the chairman is left. He clears his throat. “Excuse me. ...My mum’s slow to pick up.”',
            "ยื่นไมค์ให้คนที่มีเรื่องจะพูด | Give the microphone to somebody with something to say",
            [
                L(
                    G,
                    'ผมโทรหาแม่แล้วครับ! แม่ถามว่า "ไลฟ์อยู่หรือเปล่า" ...ผมปิดแล้ว | I’ve rung my mum! She said: “Is this live?” ...I’d turned it off.',
                    "mood:clear music:festival voice:happy gap:long shot:whip stand:gossip-kong=right",
                    "facepalm-done",
                ),
                L(
                    B,
                    "(บนเปล ประตูกำลังปิด) วันวิ แม่พูดดีไหม | (on the bed, as the doors close) Wan, did I speak well?",
                    "voice:excited gap:long shot:closer stand:grandma-buaphan=left",
                    "roast-laugh",
                ),
                L(
                    W,
                    "(หัวเราะทั้งน้ำตา) ดีกว่าหนูทุกครั้งเลยค่ะ | (laughs through her tears) Better than I ever did.",
                    "voice:shaky gap:long shot:hand music:romantic stand:boss-wanwisa=centre",
                    "roast-laugh",
                ),
            ],
            when(picked=["gran-mic"]),
            "hospital-ward",
        ),
        ending(
            "good-heart",
            "funny",
            "หัวใจดีมาก | A Very Good Heart",
            'ในความวุ่นวาย ต๋องเข็นผิดคนอีกจนได้ หมอหัวใจเปิดผ้าคลุม มองหน้าคุณ ฟังเสียงหัวใจ แล้วพูดว่า "ยายครับ นี่คือหัวใจที่ดีที่สุดที่ผมเคยฟัง ...แต่ไส้ติ่งแย่มาก" เขาเรียกห้องข้างๆ คุณได้ผ่าก่อนคิวแปดชั่วโมง ส่วนยายตัวจริงเข้าห้องถัดไป พร้อมลูกสาวที่วิ่งเท้าเปล่าตามเปลมา | In the confusion Tong wheels in the wrong one again. The heart surgeon lifts the sheet, and listens. “Mrs Buaphan, that’s the best heart I’ve ever heard. ...But your appendix is dreadful.” You are done eight hours early. The real Mrs Buaphan is next door, with a daughter who ran after her bed barefoot.',
            "แถจนไม่มีใครรู้ว่าใครเป็นใคร แล้วเงียบ | Fib until nobody knows who is who, and then keep quiet",
            [
                L(
                    T,
                    "ผมขอโทษนะครับ! ...แต่เพลงที่เปิดให้ เพราะไหม | I’m so sorry! ...But did you like the music?",
                    "mood:clear music:playful voice:nervous gap:long shot:whip stand:ally-tong=right",
                    "facepalm-done",
                ),
                L(
                    A,
                    '(ชูใบเหลือง) "ป่วยจริง ยืนยันแล้ว โดยแพทย์หัวใจ" | (holds up a yellow card) “Really ill. Confirmed by a heart surgeon.”',
                    "voice:happy gap:long shot:closer stand:boss-anan=left",
                    "roast-laugh",
                ),
                L(
                    B,
                    "(เตียงข้างๆ เสียงอ่อนแรง) หนู... เยลลี่ | (from the next bed, weakly) Dear... Jelly.",
                    "voice:whisper gap:long shot:hand music:chill",
                    "neutral",
                ),
            ],
            when(picked=["say-nothing"], proof=(None, 1)),
            "hospital-ward",
        ),
        ending(
            "fourteen-minutes",
            "bad",
            "สิบสี่นาที | Fourteen Minutes",
            'ประตูปิด ตัวเลขไตรมาสสี่ออกมาดีมาก การผ่าตัดก็เช่นกัน บ่ายสองยายลืมตาขึ้นมา คนแรกที่เห็นคือคุณ เพิ่งผ่าเสร็จ นอนหน้าซีดอยู่เตียงข้างๆ เธอมองเก้าอี้ว่าง แล้วหยิบดินสอ เขียนเลขศูนย์ในปฏิทิน แล้วลบออก เปลี่ยนเป็น "ลูกโทรมา" ซึ่งไม่จริง | The doors closed. The fourth quarter was excellent. So was the operation. At two the old lady opened her eyes, and saw you, white-faced, in the next bed. She looked at the empty chair. She took her pencil and wrote a nought in the calendar. Then she rubbed it out, and put: “She rang.” It wasn’t true.',
            "บางครั้งเรื่องของคนอื่น ก็รอให้ใครสักคนยุ่ง | Now and then other people’s business is waiting for somebody to interfere",
            [
                L(
                    "you",
                    "(เอื้อมมือข้ามช่องว่างระหว่างเตียง) ยาย เยลลี่ไหม ของฉันสตรอว์เบอร์รี | (reaches across the gap) Would you like a jelly? Mine’s strawberry.",
                    "mood:evening music:sad voice:soft,groan gap:long shot:hand",
                ),
                L(
                    B,
                    "เก็บไว้ให้วันวิ | Keep it for Wan.",
                    "voice:soft gap:long shot:closer stand:grandma-buaphan=centre",
                    "neutral",
                ),
                L(
                    None,
                    "ห้าทุ่ม มีเสียงฝีเท้าเปล่าเดินเข้ามาในวอร์ด ถือส้นสูงไว้ในมือ เธอนั่งลงบนเก้าอี้ เธอไม่ได้เปิดคอมพิวเตอร์ | At eleven that night somebody comes into the ward barefoot, with her heels in her hand. She sits down in the chair. She does not open her laptop.",
                    "mood:night sfx:steps- gap:long shot:pull music:quiet",
                ),
            ],
            None,
            "hospital-ward",
        ),
    ],
    words=words(
        "ไส้ติ่ง,ป้ายข้อมือ,ยาย,เยลลี่,สิบเอ็ดนาที,ม่าน",
        "appendix,wristband,grandma,jelly,eleven minutes,curtain",
        "ประกันชีวิต,ค่าห้อง,โควิด,วัคซีน",
        "life insurance,hospital bill,covid,vaccine",
    ),
    leads_to=(
        "s04-wfh-beach-boss-same-flight",
        'คุณวันวิสาได้วันหยุดค้างสิบปี สามร้อยวัน เธอโทรหาคุณ เสียงกระซิบ "สอนฉันหยุดงานหน่อย ฉันอยู่ที่สนามบิน" | Wanwisa has ten years of leave to use up. That is three hundred days. She rings you, in a whisper: “Teach me how to have a holiday. I’m at the airport”',
    ),
    cover={"who": W, "backdrop": "backdrop.hospital-ward"},
)
