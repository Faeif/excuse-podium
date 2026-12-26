from dsl import *

# TRUTH: twenty-two years ago Anan was number nine of this very school. In the last minute of the final he missed a penalty. Nobody was angry. They simply never rang him again, and each thought that somebody else had.
# Three years ago he walked past the ground on a Saturday and saw seven of his own staff playing, all of whom had written in sick. They had no referee. He bought a whistle.
# He approves every sick note himself, within a minute, so that they are eleven. He has never said that he knows. He has never been asked to play.
# His yellow cards are not punishments. He writes on them what he sees: who has a bad knee, who drinks without ice. He has 212 of them.
# On the back of yours he has written: "Can run. So he's better. Good."
# HALF-TIME: you fake an injury, he sprints to help, and twists his own ankle on your boot. That one is real.
# CLUES: he calls everybody by the right shirt name; the notes come back approved at 6:01 every Saturday; the lunch box for one; a man cut off at the edge of the old team photo, with a 9.
A, B, J, K, T, D = (
    "boss-anan",
    "ally-bank",
    "gossip-jeab",
    "sister-khing",
    "ally-ton",
    "dad-prasit",
)

play(
    "s04-sick-day-football-referee",
    "ลาป่วยไส้ติ่ง กับกรรมการคนเดิม | Off Sick, and the Referee Knows You",
    "คุณลาป่วยไปเตะบอล แล้วกรรมการคือหัวหน้า | You call in sick to play football, and the referee is your boss",
    "เสาร์นี้คุณลาป่วยว่าไส้ติ่งอักเสบ แล้วมายืนกลางสนามโรงเรียนเก่าในชุดบอล กรรมการเป่านกหวีด หันมา เขาคือหัวหน้าคุณ และเขาเพิ่งกดอนุมัติใบลาเมื่อเช้า | This Saturday you are off with appendicitis. You are also on your old school’s pitch, in full kit. The referee turns round. It is your boss, who approved your sick note this morning.",
    "laugh",
    "s04-office-startup",
    cast=[
        cast(
            A,
            "หัวหน้าอนันต์ | Anan, the boss",
            "character.gen-4c5c4c",
            "ผู้จัดการฝ่ายปฏิบัติการ สุภาพจนน่ากลัว เสาร์นี้ใส่ชุดดำถือนกหวีด | Your manager. So polite that it is frightening. On Saturdays he wears black, and has a whistle",
            "เป็นกรรมการคนเดียวที่จดใบเหลืองยาวกว่ารายงานประชุม | The only referee whose yellow cards are longer than the minutes of a meeting",
        ),
        cast(
            B,
            "แบงก์ กัปตันทีม | Bank, the captain",
            "avatar.m3-sporty",
            'กัปตันทีมศิษย์เก่า ตะโกนอย่างเดียวว่า "ส่ง!" อยู่ฝ่ายบัญชีบริษัทเดียวกับคุณ | Captain of the old boys and girls. Only ever shouts “Pass!” Works in accounts, at the same firm as you',
            "ลาป่วยเป็นไมเกรนมาแล้วสามสิบสี่เสาร์ | Has had a migraine on thirty-four Saturdays",
        ),
        cast(
            J,
            "เจี๊ยบ ฝ่ายธุรการ | Jeab from the office",
            "avatar.f1-creator",
            "ถ่ายวิดีโอทุกงานกีฬา ลงกลุ่มบริษัททันที แล้วค่อยถามว่าลงได้ไหม | Films every sports event, posts it to the company chat, and then asks if she may",
            "เป็นคนรับใบลาป่วยทุกใบ ก่อนส่งให้หัวหน้า | Every sick note goes through her hands before it goes to the boss",
        ),
        cast(
            K,
            "พี่ขิง | Sister Khing",
            "cast.office-meeting.hr-head.neutral",
            "พี่สาวคุณ วินิจฉัยทุกคนตั้งแต่เดินเข้ามา ตอนนี้เย็บหมวกช้างขาย | Your sister. Diagnoses people as they walk in. Sews elephant hats for a living",
            "ยังพกเข็มกับด้ายติดตัวเสมอ | Still never goes anywhere without a needle and thread",
        ),
        cast(
            T,
            "ต้น | Ton",
            "cast.dorm-night.ton.neutral",
            "เพื่อนคุณ มั่นใจร้อยเปอร์เซ็นต์ ถูกสามเปอร์เซ็นต์ เอาโรตีมาขายข้างสนาม | Your friend. A hundred per cent sure, three per cent right. Is selling roti on the touchline",
            "เป็นคนเขียนใบลาป่วยให้คุณ และค้นอาการไส้ติ่งจากละคร | Wrote your sick note. Looked appendicitis up in a soap opera",
        ),
        cast(
            D,
            "พ่อ | Dad",
            "cast.case.guard-uncle.neutral",
            "พ่อของคุณ พกนกหวีดยามติดคอ เป่าเสียงดังกว่ากรรมการ | Your dad. Wears his night guard’s whistle round his neck. It is louder than the referee’s",
            "ไม่รู้กติกาฟุตบอลเลย แต่รู้ว่าใครเจ็บ | Knows none of the rules of football, but he knows when somebody is hurt",
        ),
    ],
    follows=after(
        "s08-khaosan-sister-sighting",
        "หมวกช้างของคนบ้านเดียวกัน | One Street, One Family, One Elephant Hat",
        2,
        (
            "red-shoes-again",
            "รองเท้าแดง คู่เดิม | The Same Red Shoes",
            [
                L(
                    None,
                    "หลังแม่ได้ที่สี่ ทั้งบ้านก็ติดนิสัยไปเชียร์กัน พ่อเป่านกหวีด พี่ขิงถือไฟฉาย เสาร์นี้ถึงตาคุณลงสนาม คุณบอกที่บ้านหมด บอกทุกคน ยกเว้นหัวหน้า | Since Mum came fourth your family has got into the habit of cheering. Dad has the whistle, and Khing the torch. This Saturday it is your turn to play. You have told everybody. Except your boss.",
                    "mood:clear music:festival shot:pan",
                ),
            ],
        ),
        (
            "white-elephant-hat",
            "ช้างเผือก | The White Elephant",
            [
                L(
                    None,
                    'หมวกช้างเผือกของพี่ขิงถูกยืมไปสิบเก้าครั้งแล้ว เช้านี้คุณยืมบ้าง ไม่ใช่เพราะเปิดประตูรถไม่ออก แต่เพราะต้องกดส่งข้อความว่า "ไส้ติ่งอักเสบ" ให้หัวหน้า | Khing’s white elephant hat has been borrowed nineteen times. This morning you borrowed it. You could open the car door. What you couldn’t do was press “Send” on a message to your boss that said “appendicitis”.',
                    "mood:clear music:playful shot:hand",
                ),
            ],
        ),
        (
            "empty-house",
            "บ้านที่ไม่มีใครอยู่ | Nobody Home",
            [
                L(
                    None,
                    "บ้านคุณเลิกโกหกกันแล้ว เหลือแค่โกหกที่ทำงาน เช้านี้ทั้งบ้านช่วยกันแต่งใบลาป่วยให้ พ่อเลือกโรค แม่แก้คำผิด หมาเป็นคนกดส่ง | Your family has stopped lying to each other. Now it only lies to offices. This morning they all helped with your sick note: Dad chose the illness, Mum corrected the spelling, and the dog pressed “Send”.",
                    "mood:clear music:playful shot:pan",
                ),
            ],
        ),
        (
            "on-the-list",
            "คนที่ต้องห่วง | On the Worry List",
            [
                L(
                    None,
                    'ในกลุ่มบ้าน ทุกคนถามพี่ขิงว่ากินข้าวหรือยัง เช้านี้เธอพิมพ์กลับมาถามคุณบ้าง "ไส้ติ่งข้างไหนอักเสบ" คุณตอบว่าซ้าย เธอส่งรูปช้างเอามือปิดหน้า | In the family chat they all ask Khing if she has eaten. This morning she asked you something back: “Which side is your appendix on?” You wrote: “The left.” She sent an elephant with its trunk over its eyes.',
                    "mood:clear music:chill sfx:message shot:closer",
                ),
            ],
        ),
        (
            "monday-coat",
            "เช้าวันจันทร์ | Monday Morning",
            [
                L(
                    None,
                    "พี่ขิงเอาป้ายหมวกใบนั้นมาแปะบนตู้เย็น แล้วแขวนเสื้อกาวน์เก็บเข้าตู้ ไม่มีใครพูดอะไร แต่เสาร์นี้เธอขอมาดูคุณเตะบอล เป็นครั้งแรกที่เธอขออะไรสักอย่าง | Khing stuck that hat label on the fridge, and hung the white coat away. Nobody said a word. But this Saturday she asked if she could come and watch you play. It is the first time that she has ever asked for anything.",
                    "mood:clear music:quiet shot:pan",
                ),
            ],
        ),
        [
            L(
                None,
                'เสาร์นี้มีบอลศิษย์เก่า เช้ามืดคุณส่งข้อความถึงหัวหน้าว่า "ไส้ติ่งอักเสบ ขอลาป่วย" เขาอนุมัติภายในหนึ่งนาที | There is a match for old pupils this Saturday. At dawn you wrote to your boss: “Appendicitis. I need the day off.” He approved it within a minute.',
                "mood:clear music:playful shot:hand sfx:message",
            ),
        ],
    ),
    meters=[
        meter(
            "sick",
            "อาการป่วยลาม | The illness spreads",
            -1,
            6,
            "laugh",
            "ขึ้นเมื่อโรคของคุณพิสดารขึ้น | Rises as your illness gets stranger",
        ),
        meter(
            "nine",
            "เสื้อเบอร์เก้า | Shirt number nine",
            -2,
            5,
            "heart",
            "ขึ้นเมื่อมองกรรมการเป็นคนคนหนึ่ง | Rises when you see the referee as a person",
        ),
    ],
    scenes=[
        scene(
            "whistle",
            "นกหวีดคุ้นหู | A whistle you know",
            "school-football-field",
            [
                L(
                    None,
                    "ปรี๊ด เสียงนกหวีดสั้นๆ สุภาพ เหมือนคนเคาะประตูก่อนเข้าห้องประชุม | Peep. It is a short, polite whistle, like somebody knocking before a meeting.",
                    "cut:curtain music:action sfx:whistle shot:rise gap:long",
                    card="เสาร์ 8:57 น. | Saturday, 8:57 AM",
                ),
                L(
                    A,
                    "(หันมา หยุด มองคุณ มองโทรศัพท์ มองคุณ) ...ผ่าตัดเสร็จเร็วนะครับ | (turns round, stops, looks at you, at his phone, and at you) ...That was a quick operation.",
                    "voice:deadpan shot:closer fx:freeze gap:long music:tense stand:boss-anan=centre",
                    "neutral",
                ),
                L(
                    None,
                    'ในมือเขา ข้อความของคุณยังเปิดอยู่ "ไส้ติ่งอักเสบเฉียบพลัน กำลังเข้าห้องผ่าตัด" ส่งเมื่อหกโมงเช้า อนุมัติเมื่อหกโมงหนึ่งนาที | Your message is still open in his hand. “Acute appendicitis. On my way to the theatre.” Sent at 6:00. Approved at 6:01.',
                    "shot:hand gap:long fx:sweat",
                ),
            ],
            ask(
                "ยี่สิบเอ็ดคนในสนามแกล้งผูกเชือกรองเท้าพร้อมกัน | Twenty-one players all bend down at once to tie their laces.",
                [
                    opt(
                        "theatre",
                        "เขาบอกว่าให้ออกกำลังกายเบาๆ หลังผ่า | They told me to take some light exercise",
                        R(
                            A,
                            "สี่สิบห้านาที สองครึ่งนะครับ | Two halves of forty-five minutes.",
                            "neutral",
                        ),
                        "huddle",
                        tone="bluff",
                        sick=2,
                    ),
                    opt(
                        "twin",
                        "คุณจำคนผิดแล้ว ฉันเป็นฝาแฝด | You’ve got the wrong person. I’m the twin",
                        R(
                            A,
                            '(จดในใบเหลือง) "มีฝาแฝด" ...ฝาแฝดเข้างานวันจันทร์ด้วยไหมครับ | (writes on a yellow card) “Has a twin.” ...Will the twin be in on Monday?',
                            "neutral",
                        ),
                        "huddle",
                        tone="playful",
                        sick=3,
                    ),
                    opt(
                        "you-too",
                        "หัวหน้า... มาทำอะไรที่นี่ | Boss... What are you doing here?",
                        R(
                            A,
                            "(นิ่งไปนิด เหมือนไม่มีใครเคยถาม) ...ทีมคุณไม่มีกรรมการครับ | (a pause, as if nobody had ever asked) ...Your team had no referee.",
                            "facepalm-done",
                        ),
                        "huddle",
                        tone="honest",
                        nine=3,
                    ),
                ],
            ),
            things=[
                thing(
                    "sheet",
                    "clipboard",
                    "ใบรายชื่อนักเตะ | The team sheet",
                    "ชื่อยี่สิบสองคน ลายมือหัวหน้า ข้างชื่อคนเจ็ดคนมีเครื่องหมายเล็กๆ รูปเทอร์โมมิเตอร์ | Twenty-two names in your boss’s handwriting. Next to seven of them he has drawn a tiny thermometer",
                    80,
                    93,
                    11,
                    act="read",
                ),
            ],
        ),
        scene(
            "huddle",
            "เจ็ดโรคในหนึ่งทีม | Seven illnesses, one team",
            "school-football-field",
            [
                L(
                    B,
                    "(กอดคอล้อมวง กระซิบดังมาก) ใครลาป่วยมาบ้าง ยกมือ | (in a huddle, in a very loud whisper) Hands up, everybody who’s off sick.",
                    "cut:wipe music:playful voice:whisper shot:closer stand:ally-bank=left gap:quick",
                    "neutral",
                ),
                L(
                    B,
                    "...ไม่ใช่ถามว่าใครอยากเป็นกองหน้านะ ถามว่าใครป่วย | ...I’m not asking who wants to be striker. I’m asking who’s ill.",
                    "voice:whisper gap:quick shot:cuts",
                    "facepalm-done",
                ),
                L(
                    None,
                    "เจ็ดมือ ไมเกรน ท้องเสีย ตาแดง ปวดหลัง ข้อเท้าแพลง ฟันคุด และไส้ติ่งของคุณ ทั้งหมดอยู่บริษัทเดียวกัน | Seven hands go up. A migraine, a bad stomach, a red eye, a sore back, a sprained ankle, a wisdom tooth, and your appendix. They all work for the same firm.",
                    "shot:pan gap:long fx:laugh-",
                ),
                L(
                    B,
                    "เขาเป็นกรรมการให้เรามาสามปี! ฉันนึกว่าเขาหน้าเหมือน! | He’s refereed us for three years! I thought he only LOOKED like him!",
                    "voice:scared gap:long shot:whip",
                    "shocked-rage",
                ),
                L(
                    None,
                    "สามปี ร้อยกว่าเสาร์ เจ็ดคนป่วยพร้อมกันทุกครั้ง และใบลาไม่เคยถูกปฏิเสธสักใบ | Three years. More than a hundred Saturdays. Each time seven people fell ill at once, and he never turned down a single note.",
                    "gap:long music:mystery shot:pull",
                ),
            ],
            ask(
                "นกหวีดเป่าเรียก ทุกคนต้องรีบมีแผน | The whistle calls. You need a plan, and quickly.",
                [
                    opt(
                        "act-ill",
                        "ทุกคนเล่นให้ดูป่วยหน่อย | Everybody: play as if you were ill",
                        R(
                            B,
                            "(กุมหัว วิ่งซิกแซก) แบบนี้เหรอ | (holds his head, and runs in zigzags) Like this?",
                            "roast-laugh",
                        ),
                        "yellow",
                        tone="playful",
                        sick=3,
                    ),
                    opt(
                        "he-knew",
                        "เขารู้มาตลอดสามปี แล้วทำไมไม่พูด | He’s known all along. Why didn’t he say?",
                        R(
                            B,
                            "...นั่นแหละที่น่ากลัว | ...That’s what frightens me.",
                            "neutral",
                        ),
                        "yellow",
                        tone="honest",
                        nine=3,
                    ),
                    opt(
                        "win-first",
                        "ชนะก่อน แล้วค่อยตกงาน | Let’s win first, and be fired later",
                        R(B, "ส่ง!! | PASS!", "roast-laugh"),
                        "yellow",
                        tone="bold",
                        sick=1,
                    ),
                ],
            ),
        ),
        scene(
            "yellow",
            "ใบเหลืองใบแรก | The first yellow card",
            "school-football-field",
            [
                L(
                    None,
                    "นาทีที่สี่ บอลลอยมา คุณโหม่ง สวยมาก สวยเกินไปสำหรับคนเพิ่งผ่าท้อง | In the fourth minute the ball comes over, and you head it. It is beautiful. It is too beautiful for somebody who has just been cut open.",
                    "cut:none music:action shot:whip fx:lines sfx:punch gap:long",
                ),
                L(
                    B,
                    "สุดยอด!! ...เอ่อ แปลว่า น่าสงสารมาก!! | BRILLIANT! ...Er, I mean: you poor thing!",
                    "voice:shout gap:quick shot:cuts stand:ally-bank=left",
                    "roast-laugh",
                ),
                L(
                    A,
                    "ปรี๊ด (ชูใบเหลือง) ข้อหา ลงเล่นโดยไส้ติ่งยังอักเสบครับ | Peep. (holds up a yellow card) For playing with an inflamed appendix.",
                    "voice:serious gap:long shot:rise sfx:whistle stand:boss-anan=right",
                    "neutral",
                ),
                L(
                    None,
                    "เขาจดยาวมาก ยาวกว่าชื่อคุณ เขาพลิกไปจดต่อด้านหลัง แล้วเก็บใส่กระเป๋าอก เหมือนเก็บรูปถ่าย | He writes for a long time, far longer than your name. He turns it over and goes on. Then he puts it in his breast pocket, like a photograph.",
                    "shot:hand gap:long music:quiet",
                ),
            ],
            ask(
                "ใครเขียนอะไรยาวขนาดนั้นในใบเหลือง | Who writes that much on a yellow card?",
                [
                    opt(
                        "what-wrote",
                        "จดอะไรยาวจัง | What are you writing?",
                        R(
                            A,
                            "รายละเอียดครับ (ปิดกระเป๋า) เล่นต่อ | Details. (buttons his pocket) Play on.",
                            "neutral",
                        ),
                        "live",
                        tone="honest",
                        nine=2,
                    ),
                    opt(
                        "symptom",
                        "โหม่งเป็นอาการข้างเคียง | Heading is a side effect",
                        R(
                            A,
                            '(จดเพิ่ม) "ผลข้างเคียง: โหม่งแม่น" | (adds a line) “Side effects: a good header.”',
                            "neutral",
                        ),
                        "live",
                        tone="bluff",
                        sick=2,
                    ),
                    opt(
                        "good-ref",
                        "เป็นกรรมการที่ดีนะ ยุติธรรม | You’re a good referee, you know. Fair",
                        R(
                            A,
                            "(ลืมเป่านกหวีดไปสามวินาที) ...ขอบคุณครับ ไม่ค่อยมีคนพูดกับกรรมการ | (for three seconds he forgets to blow) ...Thank you. People don’t talk to referees much.",
                            "facepalm-done",
                        ),
                        "live",
                        tone="kind",
                        nine=4,
                    ),
                ],
                to=A,
                believed=out(
                    "live",
                    R(
                        A,
                        "...ครับ (ดูนาฬิกา ทั้งที่ไม่ต้องดู) เล่นต่อเถอะครับ คุณวิ่งได้ดีนะ | ...I see. (looks at his watch, for no reason) Play on. You run well.",
                        "neutral",
                    ),
                    nine=3,
                ),
                doubted=out(
                    "live",
                    R(
                        A,
                        "คำชี้แจงนี้ผมให้ใบเหลืองอีกใบครับ | For that explanation you get another one.",
                        "neutral",
                    ),
                    sick=2,
                ),
            ),
        ),
        scene(
            "live",
            "ถ่ายสดเข้ากลุ่มบริษัท | Live in the company chat",
            "school-football-field",
            [
                L(
                    J,
                    "สวัสดีค่าาา เจี๊ยบอยู่ข้างสนามศิษย์เก่า ถ่ายสดเข้ากลุ่มบริษัทนะคะ มีคนดูแปดสิบสองคนแล้ว! | Hellooo! It’s Jeab, at the old pupils’ match, live in the company chat! Eighty-two people are watching!",
                    "cut:static music:playful voice:loud shot:whip stand:gossip-jeab=right gap:quick",
                    "roast-laugh",
                    moves=[move(J, (0, 108, 6, 84), (0.6, 80, 6, 92), (1, 76, 6, 94))],
                ),
                L(
                    None,
                    'ข้อความไหลขึ้น "นั่นแบงก์ไม่ใช่เหรอ ไหนว่าไมเกรน" "ข้างหลังนั่นใครปวดหลัง ตีลังกาอยู่" "กรรมการหน้าคุ้นๆ" | Messages race up the screen. “Isn’t that Bank? I thought he had a migraine.” “Whose sore back is doing that somersault?” “The referee looks familiar.”',
                    "fx:comments+ shot:closer gap:long sfx:message",
                ),
                L(
                    None,
                    'แล้วก็มีข้อความหนึ่งจากรองประธาน "ใครจัดกิจกรรมนี้ ดีมาก" | Then there is one from the vice-president: “Who organised this? Very good.”',
                    "gap:long sfx:message- shot:pull",
                ),
                L(
                    J,
                    "(กล้องหันมา) เอ๊ะ คุณที่เบอร์เจ็ด... หน้าเหมือนใบลาที่เจี๊ยบรับเมื่อเช้าเลย | (the camera swings round) Hey, number seven... You look just like a sick note I had this morning.",
                    "voice:curious gap:long shot:drop",
                    "neutral",
                ),
            ],
            ask(
                "ไฟแดงบนมือถือเธอกะพริบ แปดสิบสองคนกลั้นหายใจ | The red light on her phone is blinking. Eighty-two people hold their breath.",
                [
                    opt(
                        "doctor-angle",
                        "(กุมท้อง) เจี๊ยบ เรียกหมอ! ฉันเดินละเมอมาจากโรงพยาบาล! | (clutches stomach) Jeab, get a doctor! I’ve sleepwalked out of hospital!",
                        R(
                            J,
                            "ละเมอใส่สตั๊ดด้วยเหรอคะ | In football boots?",
                            "shocked-rage",
                        ),
                        "stands",
                        tone="bluff",
                        sick=4,
                    ),
                    opt(
                        "why-post",
                        "เธอเห็นใบลาทุกใบ เธอก็รู้มาตลอดสิ | You see every note. So you’ve known, too",
                        R(
                            J,
                            '(ลดมือถือลง) ...หัวหน้าบอกว่า "ป่วยวันเสาร์ อย่าไปถามเขา" ทุกอาทิตย์เลยค่ะ | (lowers the phone) ...The boss says: “When they’re ill on a Saturday, don’t ask.” He says it every week.',
                            "neutral",
                        ),
                        "bag",
                        tone="honest",
                        nine=4,
                    ),
                    opt(
                        "duck",
                        "(โหม่งบอลใส่กล้อง) | (heads the ball at the camera)",
                        R(
                            J,
                            "กล้องไม่เป็นไรค่ะ! ศักดิ์ศรีเจี๊ยบเป็น! | The phone’s fine! My dignity isn’t!",
                            "roast-laugh",
                        ),
                        "stands",
                        tone="bold",
                        sick=1,
                    ),
                ],
            ),
        ),
        scene(
            "stands",
            "อัฒจันทร์บ้านคุณ | Your family, on the terraces",
            "school-football-field",
            [
                L(
                    D,
                    "ปรี๊ดดดด!! ลูกพ่ออออ!! เตะลูกกลมๆ!! | PEEEEP! THAT’S MY CHILD! KICK THE ROUND THING!",
                    "cut:wipe music:festival voice:shout sfx:whistle shot:rise stand:dad-prasit=left gap:quick",
                    "roast-laugh",
                ),
                L(
                    None,
                    "สนามหยุดเล่น เพราะไม่มีใครรู้ว่านกหวีดไหนจริง หัวหน้าอนันต์มองนกหวีดในมือตัวเอง มันเล็กกว่าของพ่อเยอะ | The game stops. Nobody knows which whistle counts. Anan looks at the one in his hand. It is a good deal smaller than Dad’s.",
                    "shot:pan gap:long fx:shake-",
                ),
                L(
                    K,
                    "(มองกรรมการ ไม่กะพริบ) เข่าขวาเคยผ่า นานแล้ว เขาลงน้ำหนักข้างซ้าย ...คนนี้เคยเตะบอล เก่งด้วย | (watches the referee without blinking) Right knee, operated on, a long time ago. He favours the left. ...He used to play. He was good.",
                    "voice:calm gap:long shot:closer music:mystery stand:sister-khing=right",
                    "neutral",
                ),
            ],
            ask(
                "ต้นยื่นโรตีให้คุณข้ามรั้ว | Ton passes you a roti over the fence.",
                [
                    opt(
                        "ask-khing",
                        "พี่รู้ได้ยังไงว่าเขาเก่ง | How do you know he was good?",
                        R(
                            K,
                            "ทุกครั้งที่มีคนยิงพลาด เท้าเขาขยับก่อน | Each time somebody misses, his foot moves first.",
                            "neutral",
                        ),
                        "water",
                        tone="kind",
                        nine=4,
                    ),
                    opt(
                        "ton-plan",
                        "ต้น มีแผนหนีไหม | Ton, have you got an escape plan?",
                        R(
                            T,
                            "ล้ม! ในละครไส้ติ่งแตกแล้วล้มสวยมาก เชื่อฉัน! | Collapse! In the soap opera it burst, and they fell beautifully! Trust me!",
                            "roast-laugh",
                        ),
                        "water",
                        tone="sneaky",
                        sick=3,
                    ),
                    opt(
                        "dad-stop",
                        "พ่อ หยุดเป่าก่อน! | Dad, stop blowing!",
                        R(D, "(เป่าเบาๆ) ปี๊ด | (blows it softly) Pip.", "neutral"),
                        "water",
                        tone="playful",
                        sick=1,
                    ),
                ],
            ),
            things=[
                thing(
                    "roti",
                    "lunch-tray",
                    "โรตีของต้น | Ton’s roti",
                    "หอมเนยจนกองหลังฝั่งโน้นวิ่งมาผิดข้าง | It smells so much of butter that the other side’s defenders keep running the wrong way",
                    20,
                    93,
                    12,
                    act="smell",
                ),
            ],
        ),
        scene(
            "bag",
            "กระเป๋ากรรมการ | The referee’s bag",
            "school-football-field",
            [
                L(
                    None,
                    "เจี๊ยบลากคุณไปหลังม้านั่ง กระเป๋าของหัวหน้าเปิดอยู่ ข้างในมีน้ำหนึ่งขวด ข้าวกล่องหนึ่งกล่อง และใบเหลืองที่เขียนแล้ว มัดยางไว้เป็นปึกๆ | Jeab pulls you behind the bench. The boss’s bag is open. In it are one bottle of water, one lunch box, and bundles of yellow cards with rubber bands round them, all written on.",
                    "cut:doors music:mystery shot:drop gap:long stand:gossip-jeab=left",
                ),
                L(
                    J,
                    '(อ่าน) "แบงก์ เข่าซ้ายเจ็บ อย่าให้ยกของวันจันทร์" ...วันจันทร์หัวหน้าให้แบงก์ย้ายไปโต๊ะใกล้ลิฟต์จริงๆ ด้วย | (reads) “Bank: left knee hurts. No lifting on Monday.” ...And that Monday he really did move Bank to the desk by the lift.',
                    "voice:surprised gap:long shot:hand",
                    "shocked-rage",
                ),
                L(
                    J,
                    '"น้องฝน ยิ้มครั้งแรกในรอบเดือน" ..."พี่ชัย ไม่กินน้ำแข็ง" ...นี่มันไม่ใช่ใบเหลืองนี่คะ | “Fon: smiled, for the first time this month.” ...“Chai: no ice in his water.” ...These aren’t yellow cards at all.',
                    "voice:soft gap:long shot:closer music:quiet",
                    "facepalm-done",
                ),
            ],
            ask(
                "ในสนาม เขากำลังวิ่งอยู่คนเดียว ห่างจากทุกคนสิบเมตรพอดี อย่างที่กรรมการต้องทำ | Out on the pitch he is running alone, exactly ten metres from everybody else, as a referee should.",
                [
                    opt(
                        "count-cards",
                        "มีกี่ใบ | How many are there?",
                        R(
                            J,
                            "สองร้อยสิบเอ็ดค่ะ ...สิบสอง รวมของคุณวันนี้ | Two hundred and eleven. ...Twelve, with yours.",
                            "neutral",
                        ),
                        "water",
                        tone="kind",
                        nine=4,
                    ),
                    opt(
                        "lunch-one",
                        "ข้าวกล่องเดียว ทั้งที่มียี่สิบสองคน | One lunch box, and there are twenty-two of us",
                        R(
                            J,
                            "เราไปกินหมูกระทะกันต่อทุกเสาร์เลยค่ะ ...ไม่เคยมีใครชวนกรรมการ | We all go for a barbecue afterwards. Every Saturday. ...Nobody ever asks the referee.",
                            "facepalm-done",
                        ),
                        "water",
                        tone="honest",
                        nine=4,
                    ),
                    opt(
                        "steal-mine",
                        "(หยิบใบของตัวเองคืน) ทำลายหลักฐาน! | (looks for your own) Destroy the evidence!",
                        R(
                            J,
                            "ของคุณอยู่ในกระเป๋าอกเขาค่ะ | Yours is in his breast pocket.",
                            "neutral",
                        ),
                        "water",
                        tone="sneaky",
                        sick=2,
                    ),
                ],
            ),
            things=[
                thing(
                    "cards",
                    "sticky-notes",
                    "ใบเหลืองปึกแรก | The oldest bundle",
                    'ใบแรกสุด สามปีก่อน "เจ็ดคนที่ลาป่วยวันนี้ อยู่ตรงนี้หมด หัวเราะกันเสียงดังมาก ที่ออฟฟิศไม่เคยได้ยินเลย พรุ่งนี้ซื้อนกหวีด" | The very first, three years ago: “All seven who are off sick today are here. They laugh so loudly. I’ve never heard that at the office. Tomorrow: buy a whistle”',
                    80,
                    93,
                    10,
                    act="read",
                ),
                thing(
                    "lunch",
                    "noodle-cup",
                    "ข้าวกล่องหัวหน้า | The boss’s lunch",
                    "ข้าวไข่ดาวหนึ่งฟอง ช้อนสองคัน คันหนึ่งยังอยู่ในพลาสติก เขาเผื่อไว้ทุกเสาร์ | Rice and one fried egg. There are two spoons. One is still in its wrapper. He brings a spare every Saturday",
                    20,
                    93,
                    9,
                    act="open",
                ),
            ],
        ),
        scene(
            "water",
            "พักดื่มน้ำ | A water break",
            "school-football-field",
            [
                L(
                    A,
                    "ปรี๊ด พักดื่มน้ำครับ (วางขวดเรียงเป็นแถว ยี่สิบสองขวด) | Peep. Water break. (sets out a row of bottles, twenty-two of them)",
                    "cut:wipe music:chill voice:calm shot:pan sfx:whistle stand:boss-anan=right gap:long",
                    "neutral",
                ),
                L(
                    None,
                    'บนขวดมีชื่อติดไว้ทุกขวด ขวดของพี่ชัยไม่มีน้ำแข็ง ของน้องฝนใส่เกลือแร่ ของคุณแปะกระดาษเพิ่มว่า "จิบทีละนิด แผลผ่าตัด" | Every bottle has a name on it. Chai’s has no ice. Fon’s has salts in it. On yours there is an extra note: “Small sips. Mind the stitches.”',
                    "shot:hand gap:long fx:idea-",
                ),
                L(
                    B,
                    "(ดูดน้ำ ไม่ได้อ่านป้าย) เออ ใครเอาน้ำมาให้ทุกอาทิตย์วะ ดีจัง | (drinks, without reading the label) Say, who brings us water every week? It’s really nice of them.",
                    "voice:happy gap:quick shot:closer stand:ally-bank=left",
                    "roast-laugh",
                ),
                L(
                    None,
                    "หัวหน้านับขวดเปล่าใส่ถุง ยี่สิบสองขวด เขาไม่ได้เอาขวดของตัวเองมา | Your boss counts the empty bottles into a bag. Twenty-two. He has not brought one for himself.",
                    "shot:pull gap:long music:quiet",
                ),
            ],
            ask(
                "แดดแรงขึ้น เสื้อดำของเขาเปียกทั้งหลัง | The sun is getting stronger. The back of his black shirt is soaked.",
                [
                    opt(
                        "share-water",
                        "(ยื่นขวดของตัวเองให้) แบ่งกัน | (holds out your bottle) Have some of mine",
                        R(
                            A,
                            "(มองขวดนานมาก) ...กรรมการห้ามรับของจากผู้เล่นครับ (จิบหนึ่งอึก) | (looks at it for a long time) ...A referee may not accept gifts from a player. (takes one sip)",
                            "facepalm-done",
                        ),
                        "dive",
                        tone="sweet",
                        nine=4,
                    ),
                    opt(
                        "tell-bank",
                        "แบงก์ อ่านป้ายบนขวดสิ | Bank, read the label",
                        R(
                            B,
                            '"แบงก์ เข่าซ้าย อย่าลืมยืด" ...ลายมือคุ้นๆ เหมือนในใบประเมินเลย | “Bank: left knee. Don’t forget to stretch.” ...I know that writing. It’s the one on my appraisal.',
                            "shocked-rage",
                        ),
                        "dive",
                        tone="honest",
                        nine=3,
                    ),
                    opt(
                        "sip-act",
                        "(จิบทีละนิด กุมท้อง) โอ๊ย แผล | (takes small sips, clutching your side) Ow, my stitches",
                        R(
                            A,
                            "(พยักหน้าเห็นใจ) ข้างซ้ายเหรอครับ ...ไส้ติ่งอยู่ข้างขวาครับ | (nods with sympathy) On the left? ...The appendix is on the right.",
                            "neutral",
                        ),
                        "dive",
                        tone="bluff",
                        sick=3,
                    ),
                ],
            ),
        ),
        scene(
            "dive",
            "การล้มที่สวยที่สุด | The finest fall of your life",
            "school-football-field",
            [
                L(
                    None,
                    'นาทีที่สี่สิบสี่ คุณตัดสินใจ ไม่มีใครแตะตัวคุณเลย คุณลอยขึ้น หมุนหนึ่งรอบ กุมท้องกลางอากาศ แล้วร้องว่า "ไส้ติ่ง!" | In the forty-fourth minute you make up your mind. Nobody has touched you. You take off, turn once in the air, clutch your stomach and cry: “My appendix!”',
                    "cut:none music:epic shot:whip fx:lines sfx:gasp gap:long",
                ),
                L(
                    A,
                    "(ทิ้งใบ ทิ้งนกหวีด วิ่งมาสุดแรง) อย่าขยับ! อย่าขยับครับ! | (drops his cards and his whistle, and runs as fast as he can) Don’t move! Don’t move!",
                    "voice:shout shot:cuts gap:quick stand:boss-anan=near",
                    "shocked-rage",
                ),
                L(
                    None,
                    "กร๊อบ เขาเหยียบสตั๊ดคุณ เสียงนั้นไม่ได้มาจากคุณ | Crack. He has stepped on your boot. That sound did not come from you.",
                    "sfx:crash fx:freeze shot:drop gap:long music:quiet",
                ),
                L(
                    A,
                    "(นั่งลงข้างๆ หน้าซีด ยังกุมมือคุณ) ...คุณเจ็บตรงไหนครับ | (sits down next to you, white in the face, and still holds your hand) ...Where does it hurt?",
                    "voice:shaky gap:long shot:closer music:sad",
                    "neutral",
                ),
            ],
            ask(
                "ข้อเท้าเขาบวมขึ้นต่อหน้าต่อตา เขายังมองแต่ท้องคุณ | His ankle is swelling as you watch. He has eyes only for your stomach.",
                [
                    opt(
                        "fine-you",
                        "ฉันไม่เจ็บเลย คุณต่างหาก! | I’m not hurt at all! YOU are!",
                        R(
                            A,
                            "(มองข้อเท้าตัวเอง) ...อ้อ ครับ (ยิ้มโล่งใจ) งั้นก็ดีแล้ว | (looks at his ankle) ...Oh. So I am. (smiles with relief) That’s all right, then.",
                            "neutral",
                        ),
                        "treat",
                        tone="honest",
                        nine=5,
                    ),
                    opt(
                        "keep-acting",
                        "โอ๊ย... มองเห็นแสงสว่าง | Ohh... I can see a light",
                        R(
                            K,
                            "(ส่องไฟฉายใส่ตาคุณ) นั่นไฟฉายฉัน ลุกขึ้น คนเจ็บจริงอยู่ข้างๆ | (is shining a torch in your eye) That’s my torch. Get up. The one who’s hurt is next to you.",
                            "neutral",
                        ),
                        "treat",
                        tone="bluff",
                        sick=3,
                    ),
                    opt(
                        "carry",
                        "(แบกเขาขึ้นหลัง) | (lifts him on to your back)",
                        R(
                            A,
                            "คุณเพิ่งผ่าตัดมานะครับ!! | You’ve just had an OPERATION!",
                            "shocked-rage",
                        ),
                        "treat",
                        tone="kind",
                        nine=4,
                    ),
                ],
            ),
        ),
        scene(
            "treat",
            "พักครึ่ง | Half-time",
            "nurse-room",
            [
                L(
                    K,
                    "ไม่หัก เอ็นยืด (ฉีกหมวกช้างครึ่งใบ พันข้อเท้าเขา) งวงอยู่ข้างนอกนะ จะได้รู้ว่าข้างไหนเจ็บ | It’s not broken. A sprain. (tears an elephant hat in two and wraps it round his ankle) I’ve left the trunk outside, so you can see which one it is.",
                    "cut:doors music:chill voice:calm shot:hand stand:sister-khing=left gap:long",
                    "neutral",
                    card="0-0 พักครึ่ง | 0-0, half-time",
                ),
                L(
                    A,
                    "คุณหมอมือเบามากครับ | You have a very light hand, Doctor.",
                    "voice:warm gap:quick stand:boss-anan=right",
                    "neutral",
                ),
                L(
                    K,
                    "ไม่ใช่หมอค่ะ (หยุด) เย็บหมวก ...พูดคำนี้ได้โดยไม่ต้องหลบตาแล้วนะ | I’m not a doctor. (a pause) I sew hats. ...I can say that now without looking away.",
                    "voice:soft gap:long shot:closer music:quiet",
                    "neutral",
                ),
                L(
                    A,
                    "(พยักหน้านานมาก) ...ใช้เวลานานไหมครับ กว่าจะพูดได้ | (nods for a long time) ...Did it take you long? To be able to say it?",
                    "voice:low gap:long shot:pull",
                    "facepalm-done",
                ),
            ],
            ask(
                "เขากำลังจะพูดอะไรสักอย่าง แล้วก็ดูนาฬิกาแทน | He is about to say something. He looks at his watch instead.",
                [
                    opt(
                        "your-turn",
                        "แล้วคุณล่ะ มีเรื่องที่ยังพูดไม่ได้ไหม | And you? Is there something you can’t say yet?",
                        R(
                            A,
                            "ผมเป็นกรรมการครับ กรรมการไม่มีเรื่อง | I’m the referee. Referees haven’t got a story.",
                            "neutral",
                        ),
                        "locker",
                        tone="kind",
                        nine=4,
                    ),
                    opt(
                        "who-refs",
                        "แล้วครึ่งหลังใครจะเป่า | Who’s going to referee the second half?",
                        R(
                            D,
                            "(เสียงจากหน้าต่าง) ปรี๊ดดดด!! | (from the window) PEEEEP!",
                            "roast-laugh",
                        ),
                        "bench",
                        tone="playful",
                        sick=1,
                        nine=1,
                    ),
                    opt(
                        "insurance",
                        "เบิกประกันได้ไหม | Can you claim for this?",
                        R(
                            A,
                            "ผมต้องเขียนว่าลาป่วยครับ ...ผมไม่เคยลาป่วยเลย | I’d have to put in a sick note. ...I’ve never had a day off sick.",
                            "neutral",
                        ),
                        "bench",
                        tone="dodge",
                        sick=1,
                    ),
                ],
                to=K,
                believed=out(
                    "locker",
                    R(
                        K,
                        "(กระซิบกับคุณ) เข่าขวา เบอร์เก้า ฉันว่าเธอควรไปดูรูปเก่าๆ ในห้องแต่งตัว | (whispers to you) The right knee. A number nine. Go and look at the old photos in the changing room.",
                        "neutral",
                    ),
                    nine=3,
                ),
                doubted=out(
                    "bench",
                    R(
                        K,
                        "พูดเพ้อเจ้อ ไปล้างหน้าไป | You’re talking nonsense. Go and wash your face.",
                        "neutral",
                    ),
                    sick=1,
                ),
            ),
        ),
        scene(
            "locker",
            "รูปเก่าในห้องแต่งตัว | The old photo",
            "school-football-field",
            [
                L(
                    None,
                    "บนผนังห้องแต่งตัวมีรูปทีมทุกรุ่น รูปเมื่อยี่สิบสองปีก่อนใส่กรอบเล็กไปหน่อย คนขอบขวาสุดเลยถูกตัดหาย เหลือแค่แขนเสื้อ กับเลขเก้าครึ่งตัว | On the changing room wall hangs every team there ever was. The one from twenty-two years ago is in a frame that is too small. Whoever stood on the far right has been cut off. There is only a sleeve, and half a number nine.",
                    "cut:black music:quiet shot:pan gap:long",
                ),
                L(
                    B,
                    "ตำนานเลยคนนี้ เบอร์เก้า ยิงมาทั้งปี แล้วนัดชิง นาทีสุดท้าย ยิงจุดโทษข้ามคาน | That one’s a legend. Number nine. Scored all year. Then in the final, in the last minute, he put a penalty over the bar.",
                    "voice:low gap:long shot:closer stand:ally-bank=left",
                    "neutral",
                ),
                L(
                    "you",
                    "แล้วเขาหายไปไหน | What became of him?",
                    "voice:curious gap:quick",
                ),
                L(
                    B,
                    "ไม่มีใครโกรธเขาหรอก ทุกคนแค่... นึกว่าคนอื่นโทรชวนแล้ว | Nobody was angry. It’s only... they each thought somebody else had rung him.",
                    "voice:soft gap:long shot:pull music:sad",
                    "facepalm-done",
                ),
            ],
            ask(
                "แบงก์มองแขนเสื้อในรูป แล้วมองออกไปนอกหน้าต่าง ที่ชายชุดดำพันงวงช้าง | Bank looks at the sleeve in the picture. Then he looks out of the window, at a man in black with an elephant’s trunk round his ankle.",
                [
                    opt(
                        "its-him",
                        "...แบงก์ | ...Bank",
                        R(
                            B,
                            '...ฉันเห็นแล้ว (นั่งลงบนพื้น) สามปี ฉันตะโกนใส่เขาว่า "กรรมการตาบอด" | ...I see it. (sits down on the floor) For three years I’ve been shouting “Are you blind, ref?” at him.',
                            "facepalm-done",
                        ),
                        "bench",
                        tone="silent",
                        nine=5,
                    ),
                    opt(
                        "take-photo",
                        "(แกะรูปออกจากกรอบ) | (takes the photo out of its frame)",
                        R(
                            None,
                            "ด้านในกรอบ รูปเต็มๆ พับซ่อนอยู่ เขายืนยิ้มกว้างที่สุดในทีม | The rest of it is folded away behind the frame. He is there, with the biggest smile in the team.",
                        ),
                        "bench",
                        tone="bold",
                        nine=4,
                    ),
                    opt(
                        "not-now",
                        "ครึ่งหลังจะเริ่มแล้ว ไปเถอะ | Second half. Come on",
                        R(
                            B,
                            "(ยังไม่ขยับ) ...เดี๋ยว | (does not move yet) ...Just a minute.",
                            "neutral",
                        ),
                        "bench",
                        tone="dodge",
                        nine=1,
                    ),
                ],
            ),
            things=[
                thing(
                    "photo",
                    "photo-torn",
                    "ครึ่งที่ถูกพับ | The folded half",
                    'หลังรูปเขียนรายชื่อสิบเอ็ดคน ชื่อสุดท้าย "อนันต์ (9) โทรบอกเรื่องเลี้ยงรุ่นด้วย" ไม่มีใครขีดออก | On the back are eleven names. The last says: “Anan (9). Somebody ring him about the reunion.” Nobody has ticked it off',
                    80,
                    93,
                    11,
                    act="look",
                ),
            ],
        ),
        scene(
            "bench",
            "ม้านั่งสำรอง | The substitutes’ bench",
            "school-football-field",
            [
                L(
                    None,
                    "หัวหน้าอนันต์นั่งอยู่บนม้านั่งคนเดียว ข้าวกล่องบนตัก งวงช้างยื่นออกจากข้อเท้า พ่อคุณกำลังให้ใบแดงเสาธง | Anan sits alone on the bench, with his lunch on his knees and a trunk sticking out from his ankle. Your dad is showing the flagpole a red card.",
                    "cut:page music:chill shot:pan gap:long stand:boss-anan=centre",
                ),
                L(
                    A,
                    "พ่อคุณให้ใบแดงไปหกใบแล้วครับ สองใบให้นก (หัวเราะ แล้วเก็บเสียงกลับไป) | Your father’s given six red cards so far. Two of them to birds. (laughs, and quickly puts the laugh away)",
                    "voice:warm gap:long shot:closer",
                    "roast-laugh",
                ),
                L(
                    A,
                    "รู้ไหมครับ ที่ออฟฟิศ พอผมเดินเข้าไป เสียงคุยจะหยุด ที่นี่ไม่หยุด เพราะผมเป็นแค่กรรมการ | You know, at the office, when I walk in, people stop talking. Here they don’t. Here I’m only the referee.",
                    "voice:soft gap:long music:sad shot:pull",
                    "neutral",
                ),
                L(
                    None,
                    "ในสนามมีคนตะโกนชื่อเล่นกัน แปดชื่อ เก้าชื่อ เขาขยับปากตามทุกชื่อ เขาจำได้หมด | Out on the pitch they are shouting to each other by nickname, eight of them, nine. His lips move with every one. He knows them all.",
                    "shot:pan gap:long",
                ),
                L(
                    None,
                    "เขาหยิบช้อนคันที่สองออกมา มองมัน แล้วเก็บกลับ | He takes a second spoon out of the box, looks at it, and puts it back.",
                    "shot:hand gap:long",
                ),
            ],
            ask(
                "ในสนาม ทีมคุณเหลือสิบคน ตะโกนเรียกคุณอยู่ | On the pitch your team is down to ten, and shouting for you.",
                [
                    opt(
                        "take-spoon",
                        "(หยิบช้อนคันนั้นมา ตักไข่) | (takes the spoon, and helps yourself to some egg)",
                        R(
                            A,
                            "...เอาไข่แดงไปเลยครับ ผมอิ่มแล้ว (โกหก) | ...Have the yolk. I’m full. (that is a lie)",
                            "facepalm-done",
                        ),
                        "second",
                        tone="sweet",
                        nine=5,
                    ),
                    opt(
                        "sorry-lies",
                        "ฉันโกหกเรื่องไส้ติ่ง ...ขอโทษ | I lied about my appendix. ...I’m sorry",
                        R(
                            A,
                            "ผมก็อนุมัติทั้งที่รู้ครับ เท่ากับโกหกกันสองคน (มองสนาม) ...ถ้าไม่อนุมัติ พวกคุณก็มีไม่ครบสิบเอ็ด | And I approved it, knowing that. So there were two of us. (looks at the pitch) ...If I hadn’t, there wouldn’t have been eleven of you.",
                            "neutral",
                        ),
                        "second",
                        tone="honest",
                        nine=4,
                    ),
                    opt(
                        "monday-ok",
                        "แล้ววันจันทร์ ฉันยังมีงานอยู่ไหม | So... have I still got a job on Monday?",
                        R(A, "มีครับ กองใหญ่เลย | You have. A big pile of it.", "neutral"),
                        "second",
                        tone="dodge",
                        sick=1,
                        nine=1,
                    ),
                ],
                to=A,
                believed=out(
                    "second",
                    R(
                        A,
                        "(ยื่นช้อนคันที่สองให้ โดยไม่มองหน้า) ...ผมเผื่อมาครับ | (holds out the second spoon, without looking at you) ...I always bring a spare.",
                        "facepalm-done",
                    ),
                    nine=4,
                ),
                doubted=out(
                    "second",
                    R(
                        A,
                        "ขอบคุณครับ ไปเถอะ เขาเรียกคุณแล้ว ...เขาไม่ได้เรียกผม | Thank you. Go on, they’re calling you. ...It’s not me they’re calling.",
                        "neutral",
                    ),
                    nine=1,
                ),
            ),
        ),
        scene(
            "second",
            "ครึ่งหลัง กติกาของพ่อ | The second half, by Dad’s rules",
            "school-football-field",
            [
                L(
                    D,
                    "ปรี๊ด! คนนี้หน้าซีด ไปกินน้ำ! คนนั้นวิ่งไม่ใส่หมวก แดดแรง ใบเหลือง! | PEEP! You’re pale: go and drink something! You there, no hat in this sun: yellow card!",
                    "cut:none music:action voice:shout sfx:whistle shot:whip stand:dad-prasit=right gap:quick",
                    "neutral",
                ),
                L(
                    None,
                    "ในสิบนาที ทั้งสองทีมใส่หมวกช้าง กินน้ำครบ และไม่มีใครแน่ใจว่าประตูไหนของใคร สกอร์ 3-3 ตามที่พ่อจำได้ | Within ten minutes both teams are wearing elephant hats, have had enough to drink, and no longer know whose goal is whose. It is 3-3, as far as Dad remembers.",
                    "shot:cuts fx:laugh gap:long",
                ),
                L(
                    T,
                    "(ขายโรตีให้กองหลังระหว่างเกม) อีกสามนาที! ใครล้มในเขตนี้ได้จุดโทษนะ ฉันอ่านมา! | (is selling roti to the defenders) Three minutes left! If anybody falls down in this box, it’s a penalty! I’ve read about it!",
                    "voice:excited gap:long stand:ally-ton=left shot:pan",
                    "neutral",
                ),
            ],
            ask(
                "บอลมาหาคุณในเขตโทษ กองหลังวิ่งเข้ามา ในมือเขามีโรตี | The ball comes to you in the box. A defender is running at you with a roti in his hand.",
                [
                    opt(
                        "stay-up",
                        "(ไม่ล้ม วิ่งต่อ) | (stays up, and runs on)",
                        R(
                            None,
                            "กองหลังลื่นโรตีเอง แล้วกวาดคุณล้มไปด้วย คราวนี้ของจริง | He slips on his own roti, and takes you with him. This time it is real.",
                        ),
                        "spot",
                        tone="honest",
                        nine=2,
                    ),
                    opt(
                        "fall-again",
                        "(ล้มอย่างสวยงาม ครั้งที่สอง) | (falls beautifully, once more)",
                        R(
                            D,
                            "ปรี๊ด! ...ลูกพ่อเจ็บจริงหรือเปล่าเนี่ย | PEEP! ...Are you really hurt, this time?",
                            "neutral",
                        ),
                        "spot",
                        tone="bluff",
                        sick=3,
                    ),
                    opt(
                        "eat-roti",
                        "(กัดโรตี) | (takes a bite of the roti)",
                        R(
                            None,
                            "กองหลังโกรธมาก ดึงเสื้อคุณ พ่อเป่านกหวีดจนหน้าแดง | He is furious, and pulls your shirt. Dad blows until he is red in the face.",
                        ),
                        "spot",
                        tone="playful",
                        sick=1,
                    ),
                ],
            ),
        ),
        scene(
            "spot",
            "จุดโทษ | The penalty",
            "school-football-field",
            [
                L(
                    None,
                    "นาทีสุดท้าย จุดโทษ ทั้งสนามเงียบ ไม่มีใครในทีมเดินไปที่ลูกบอล ทุกคนมองเท้าตัวเอง | The last minute. A penalty. The whole ground is silent. Nobody in your team goes to the ball. They are all looking at their feet.",
                    "cut:none music:epic shot:pull gap:long sfx:clock-",
                ),
                L(
                    J,
                    "(เบา ถ่ายอยู่) สองร้อยสิบคนดูอยู่ค่ะ ทั้งบริษัทเลย ...ไม่มีใครพิมพ์อะไรเลย | (softly, still filming) Two hundred and ten are watching. That’s the entire firm. ...Nobody’s typing anything.",
                    "voice:whisper gap:long shot:closer stand:gossip-jeab=back-right",
                    "neutral",
                ),
                L(
                    B,
                    "(กระซิบ) ฉันไม่ยิงนะ ...จุดโทษนาทีสุดท้ายที่สนามนี้ มันมีอาถรรพ์ | (whispers) I’m not taking it. ...A last-minute penalty on this ground. It’s cursed.",
                    "voice:nervous gap:long shot:closer stand:ally-bank=left",
                    "neutral",
                ),
                L(
                    None,
                    "ที่ม้านั่งสำรอง หัวหน้าอนันต์ลุกขึ้นยืนโดยไม่รู้ตัว เท้าขวาของเขาขยับไปข้างหน้าหนึ่งนิ้ว แล้วก็ถอยกลับ | On the bench Anan has got up without knowing it. His right foot moves forward by an inch. Then it goes back.",
                    "shot:hand gap:long music:quiet fx:pulse-",
                ),
            ],
            ask(
                "ลูกบอลอยู่บนจุด รอใครสักคน | The ball is on the spot, waiting for somebody.",
                [
                    opt(
                        "call-nine",
                        "(ตะโกน) เบอร์เก้า! มายิง! | (shouts) Number nine! This one’s yours!",
                        R(
                            A,
                            "(มองซ้าย มองขวา ชี้ตัวเอง) ...ผมเหรอครับ | (looks left, looks right, points at himself) ...Me?",
                            "shocked-rage",
                        ),
                        "finish",
                        needs=when(found=["photo"]),
                        tone="kind",
                        nine=5,
                    ),
                    opt(
                        "invite-bbq",
                        "(ยิงเอง แล้วตะโกนไปที่ม้านั่ง) เสร็จแล้วไปหมูกระทะกัน! หัวหน้าด้วย! | (takes it yourself, and shouts to the bench) Barbecue afterwards! You, too, boss!",
                        R(
                            None,
                            "คุณยิงไปทางไหนไม่มีใครจำได้ ทุกคนหันไปมองม้านั่งพร้อมกัน | Nobody remembers where the ball went. They have all turned to look at the bench.",
                        ),
                        "finish",
                        tone="sweet",
                        nine=3,
                    ),
                    opt(
                        "seven-ill",
                        "(หันหาแขนเจี๊ยบ ออกกล้อง) พวกเราทั้งเจ็ดคนป่วยจริง! ดู! | (to Jeab’s camera) All seven of us really are ill! Look!",
                        R(
                            None,
                            "เจ็ดคนล้มพร้อมกันกลางสนาม คนละอาการ | Seven people fall down in the middle of the pitch, each with different symptoms.",
                        ),
                        "finish",
                        tone="bluff",
                        sick=5,
                    ),
                    opt(
                        "kick-quiet",
                        "(ยิงเข้า ไม่มองม้านั่ง) | (scores, and does not look at the bench)",
                        R(
                            A,
                            "(ปรบมือคนเดียว เบาๆ แล้วนั่งลง) | (claps, softly, alone, and sits down)",
                            "neutral",
                        ),
                        "finish",
                        tone="dodge",
                        nine=-2,
                    ),
                ],
            ),
        ),
    ],
    endings=[
        ending(
            "over-the-bar",
            "secret",
            "ข้ามคาน | Over the Bar",
            "เขาเดินกะเผลกไปที่จุดโทษ งวงช้างแกว่ง ยี่สิบสองปี เขาสูดหายใจ แล้วยิง ข้ามคาน สูงกว่าเดิมอีก เงียบไปหนึ่งวินาที แล้วทั้งทีมก็วิ่งเข้ามากอดเขา กองทับกันสิบคน ไม่มีใครกลับบ้าน ไม่มีใครนึกว่าคนอื่นชวนแล้ว ทุกคนชวนเอง พร้อมกันหมด | He limps to the spot, with the trunk swinging. Twenty-two years. He takes a breath, and shoots. Over the bar, and higher than last time. One second of silence. Then the whole team is on top of him, ten deep. Nobody goes home. Nobody thinks that somebody else will ask him. They all ask, all at once.",
            "ดูรูปเก่าในห้องแต่งตัวให้เต็มใบ แล้วเรียกเขาด้วยเบอร์ | Look at the whole of the old photo, and call him by his number",
            [
                L(
                    A,
                    "(อยู่ล่างสุดของกอง) ...พลาดอีกแล้วครับ | (from the bottom of the pile) ...I’ve missed again.",
                    "mood:evening music:triumph voice:happy gap:long shot:closer sfx:applause stand:boss-anan=centre",
                    "roast-laugh",
                ),
                L(
                    B,
                    "เสาร์หน้าซ้อมจุดโทษ เก้าโมง! ห้ามป่วย! | Penalty practice next Saturday, nine o’clock! And nobody’s allowed to be ill!",
                    "voice:shout gap:long shot:rise stand:ally-bank=right fx:confetti",
                    "roast-laugh",
                ),
                L(
                    None,
                    'คืนนั้น ใบเหลืองใบที่สองร้อยสิบสามเขียนว่า "อนันต์ เบอร์ 9 ข้อเท้าซ้น หัวเราะเสียงดังมาก" | That night, yellow card number two hundred and thirteen says: “Anan, no. 9. Sprained ankle. Laughs very loudly.”',
                    "shot:hand gap:long music:romantic fx:stars-",
                ),
            ],
            when(picked=["call-nine"]),
            "school-football-field",
        ),
        ending(
            "extra-spoon",
            "good",
            "ช้อนคันที่สอง | The Second Spoon",
            'หมูกระทะโต๊ะยาว ยี่สิบสามที่ หัวหน้านั่งหัวโต๊ะเพราะไม่มีใครยอมให้นั่งริม ตอนแรกไม่มีใครพูดอะไร แล้วแบงก์ก็ถามว่า "หัวหน้ากินน้ำแข็งไหม" เขานิ่งไปนาน "ไม่มีใครเคยถามเลยครับ" ห้าทุ่มเขาถูกดึงเข้ากลุ่มแชตทีม เขาอ่านย้อนหลังสามปีจนเช้า แล้วพิมพ์คำแรกว่า "มา" | A long table at the barbecue, laid for twenty-three. They will not let him sit at the end of it. At first nobody speaks. Then Bank says: “Do you take ice, boss?” “Nobody’s ever asked,” he says. At eleven they add him to the team chat. He reads three years of it until dawn. His first message is: “I’m in.”',
            "ชวนคนที่ไม่เคยมีใครชวน | Ask the one nobody ever asks",
            [
                L(
                    A,
                    "ผมย่างให้ครับ ...ชิ้นนี้ของคุณ ไส้ติ่งต้องกินสุกๆ | I’ll do the grilling. ...This one’s yours. Well done, for your appendix.",
                    "mood:night music:chill voice:warm sfx:sizzle gap:long shot:closer stand:boss-anan=centre",
                    "roast-laugh",
                ),
                L(
                    J,
                    "หัวหน้าคะ วันจันทร์เจี๊ยบต้องทำยังไงกับใบลาเจ็ดใบ | Boss? What shall I do with those seven sick notes on Monday?",
                    "voice:curious gap:quick stand:gossip-jeab=right",
                    "neutral",
                ),
                L(
                    A,
                    "(คิดจริงจัง) ...เขียนว่าหายแล้วครับ ทุกคน | (thinks it over seriously) ...Write “recovered”. All of them.",
                    "voice:happy gap:long shot:pull",
                    "neutral",
                ),
            ],
            when(picked=["invite-bbq"]),
            "rooftop-mookata",
        ),
        ending(
            "seven-operations",
            "funny",
            "เจ็ดคนเจ็ดเตียง | Seven Patients, Seven Beds",
            'เจี๊ยบถ่ายสดจนคนดูโทรเรียกรถพยาบาลมาเจ็ดคัน ตอนนี้คุณนอนอยู่ในห้องผู้ป่วยรวม ทั้งทีมใส่ชุดเดียวกัน หัวหน้าอนันต์นอนเตียงที่แปด เขาเป็นคนเดียวที่เจ็บจริง และเป็นคนเดียวที่หมอบอกให้กลับบ้านได้ ส่วนไส้ติ่งของคุณ หมอบอกว่า "ไหนๆ ก็มาแล้ว" | Jeab’s viewers were so moved that they sent for seven ambulances. Now you are all in one ward, in matching gowns. Anan has bed number eight. He is the only one who is really hurt, and the only one they are letting go home. As for your appendix, the doctor says: “Well, as you’re here...”',
            "ป่วยให้สุดทาง ต่อหน้าทั้งบริษัท | Be as ill as you can, in front of the entire firm",
            [
                L(
                    A,
                    "(ไม่ยอมกลับ) ผมขออยู่ดูแลลูกน้องครับ | (refuses to leave) I’d rather stay and look after my staff.",
                    "mood:clear music:playful voice:serious gap:long shot:pan stand:boss-anan=right",
                    "neutral",
                ),
                L(
                    T,
                    "(โผล่มาที่ประตู) ในละคร ตอนนี้แหละที่มีคนสารภาพรัก! | (looks round the door) In the soap opera this is where somebody says “I love you”!",
                    "voice:excited gap:quick shot:whip stand:ally-ton=left",
                    "roast-laugh",
                ),
                L(
                    None,
                    'แปดเตียงเงียบ แล้วแบงก์ก็พูดว่า "...เสาร์หน้าเตะกันอีกไหม" แปดเสียงตอบพร้อมกัน | Eight beds are silent. Then Bank says: “...Same again next Saturday?” Eight voices answer at once.',
                    "gap:long shot:rise fx:laugh music:festival",
                ),
            ],
            when(picked=["seven-ill"], sick=(10, None)),
            "hospital-ward",
        ),
        ending(
            "your-card",
            "good",
            "ใบเหลืองของคุณ | Your Yellow Card",
            'ไม่มีใครเชื่อสักคน และไม่มีใครว่าอะไร ขณะทุกคนยังนอนหัวเราะกันอยู่กลางสนาม หัวหน้าเดินกะเผลกมาวางใบเหลืองไว้บนอกคุณ ด้านหน้าเขียนว่า "ไส้ติ่งอักเสบ" ด้านหลังเขียนว่า "วิ่งได้ แปลว่าหายแล้ว ดีใจด้วย" คุณเพิ่งรู้ว่าเขาจดทั้งหมดนี้ เพราะไม่รู้จะพูดกับใคร | Nobody believes a word of it, and nobody minds. While you all lie there laughing, he limps up and puts a yellow card on your chest. The front says “Appendicitis”. The back says: “Can run, so must be better. I’m glad.” Now you see why he wrote it all down. He had nobody to say it to.',
            "แกล้งป่วยหมู่ แต่ยังไม่ทันจะเนียน | Fake it together, but not too well",
            [
                L(
                    "you",
                    "(ลุกขึ้นนั่ง ยื่นปากกาคืน) ...ใบต่อไป อ่านให้ฟังเลยได้ไหม | (sits up, and hands him back his pen) ...Could you read the next one out loud?",
                    "mood:evening music:quiet voice:warm gap:long shot:closer",
                ),
                L(
                    A,
                    '(กระแอม) "วันนี้... สนุกมากครับ" | (clears his throat) “Today was... a lot of fun.”',
                    "voice:shaky,throat gap:long shot:hand stand:boss-anan=right",
                    "facepalm-done",
                ),
                L(
                    D,
                    "ปรี๊ดดด!! ได้ประตู!! | PEEEEP! GOAL!",
                    "voice:shout sfx:whistle gap:long shot:rise stand:dad-prasit=left music:festival",
                    "roast-laugh",
                ),
            ],
            when(picked=["seven-ill"]),
            "school-football-field",
        ),
        ending(
            "approved-6-01",
            "bad",
            "อนุมัติ 6:01 น. | Approved, 6:01 AM",
            'ชนะ 4-3 ทุกคนไปหมูกระทะ มีคนพูดว่า "เฮ้ย กรรมการล่ะ" อีกคนตอบว่า "มีคนชวนแล้วมั้ง" เสาร์ถัดมา ใบลาป่วยเจ็ดใบได้รับอนุมัติเวลา 6:01 น. เหมือนเดิม แต่ที่สนามไม่มีกรรมการ มีแค่นกหวีดเล็กๆ แขวนไว้ที่เสาประตู กับหมวกช้างครึ่งใบ ซักแล้ว พับเรียบร้อย | You win 4-3, and go for a barbecue. “Hey, what about the referee?” says somebody. “I expect someone’s asked him,” says somebody else. Next Saturday seven sick notes are approved at 6:01, as always. But there is no referee. A little whistle hangs on the goalpost, with half an elephant hat, washed and neatly folded.',
            "คนที่ไม่มีใครชวน มักเป็นคนที่ทุกคนนึกว่ามีคนชวนแล้ว | The ones nobody asks are the ones we all think somebody else has asked",
            [
                L(
                    B,
                    "(ถือนกหวีด) ...ฉันนึกว่าเธอชวน | (holds the whistle) ...I thought YOU’D asked him.",
                    "mood:rain music:sad voice:low gap:long shot:hand stand:ally-bank=left",
                    "facepalm-done",
                ),
                L(
                    K,
                    '(พลิกหมวกครึ่งใบ เจอกระดาษแผ่นเล็ก) "ข้อเท้าหายแล้วครับ ขอบคุณที่มือเบา" | (turns the half hat over, and finds a slip of paper) “The ankle’s better. Thank you for your light hand.”',
                    "voice:soft gap:long shot:closer stand:sister-khing=right",
                    "neutral",
                ),
                L(
                    "you",
                    "(กดโทรศัพท์) ...หัวหน้า ไม่ได้ลาป่วยนะ ฉันโทรมาชวน | (dials) ...Boss? No, I’m not off sick. I’m ringing to ask you along.",
                    "voice:warm sfx:ring- gap:long shot:pull music:quiet",
                ),
            ],
            None,
            "school-football-field",
        ),
    ],
    words=words(
        "ไส้ติ่ง,ลาป่วย,ใบเหลือง,นกหวีด,หัวหน้า,จุดโทษ",
        "appendix,sick,yellow card,whistle,boss,penalty",
        "โบนัส,ไล่ออก,ประชุมด่วน,ฟุตบอลโลก",
        "bonus,sacked,urgent meeting,World Cup",
    ),
    leads_to=(
        "s10-fake-sick-leave-ward",
        "คืนนั้นท้องคุณปวดขึ้นมาจริงๆ ข้างขวา คุณโทรลาป่วย คราวนี้ไม่มีใครเชื่อสักคน | That night your stomach really begins to hurt. On the right. You call in sick. This time nobody believes you",
    ),
    cover={"who": A, "backdrop": "backdrop.school-football-field"},
)
