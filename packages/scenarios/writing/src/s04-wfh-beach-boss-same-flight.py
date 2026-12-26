from dsl import *

# TRUTH: Wanwisa has three hundred days of leave and no idea what to do with one. Her mother, home with a new heart valve, has sent her away with a list on the back of a calendar page: ELEVEN THINGS ONE DOES ON A HOLIDAY.
# She ticks them off like a report. "Item 4: Relax. Done, 14:10 to 14:25."
# Item 11 is folded over and stapled shut.
# In her suitcase is a pair of child's sandals, never worn, with the price still on. When she was nine her father promised her the sea. She sat on the step with her bag. The office rang. "Next week," he said. They never went.
# ITEM 11 says: "Put on the sandals."
# YOU: signed off to "work from home" while your scar heals. You are at the beach.
# THE OTHER TWENTY-ONE: are also at the beach. The same one. Everybody has hung up a photo of an office behind them. Only Anan is really at the office, alone, watering twenty-three desks.
# CLUES: waves in everybody's microphone; the same dog walks through three people's meetings; the melon lady has twenty-three open tabs under "office".
W, I, G, B, A, M = (
    "boss-wanna",
    "ally-ice",
    "gossip-golf",
    "grandma-buaphan",
    "boss-anan",
    "auntie-taeng",
)

play(
    "s04-wfh-beach-boss-same-flight",
    "ทำงานจากหาด | Working from the Beach",
    "คุณบอกว่าทำงานจากบ้าน เธอก็เหมือนกัน แล้วเจอกันที่ทะเล | You said you were working from home. So did she. You meet at the sea",
    "คุณลงระบบว่าพักฟื้นทำงานจากบ้าน แล้วขึ้นเครื่องไปทะเล คนที่นั่งข้างๆ ใส่หมวกใบใหญ่เท่าร่ม เธอคือผู้อำนวยการที่มีวันลาสะสมสามร้อยวัน และไม่รู้ว่าวันหยุดเขาทำอะไรกัน | You are down as working from home, and on a plane to the sea. The woman next to you, under a hat like an umbrella, is your director. She has three hundred days off, and no idea what to do with them.",
    "laugh",
    "s04-office-startup",
    cast=[
        cast(
            W,
            "คุณวันวิสา | Wanwisa, the director",
            "character.shark-legal",
            "ผู้อำนวยการ มีวันลาสามร้อยวัน พกตารางพักร้อนที่แบ่งช่องละสิบห้านาที | The director. Has three hundred days off, and a timetable for them in blocks of fifteen minutes",
            "ในกระเป๋าเดินทางมีของชิ้นหนึ่งที่เธอไม่ให้ใครช่วยยก | There is something in her suitcase, and she lets nobody carry it",
        ),
        cast(
            I,
            "ไอซ์ ฝ่ายระบบ | Ice from systems",
            "avatar.m1-eng",
            "คุมระบบประชุม รู้ว่าฉากหลังของใครปลอม แต่ไม่เคยพูด | Runs the online meetings. Knows whose background is fake, and never says",
            "ฉากหลังของเขาเองก็ปลอม | So is his own",
        ),
        cast(
            G,
            "กอล์ฟ ฝ่ายขาย | Golf from sales",
            "character.shark-founder",
            'แคปหน้าจอทุกอย่าง มีโฟลเดอร์ชื่อ "เผื่อได้ใช้" | Screenshots everything. Keeps a folder called “Might Come in Useful”',
            "ลืมถอดแว่นดำน้ำเข้าประชุมมาแล้วสองครั้ง | Has twice forgotten to take off his snorkel for a meeting",
        ),
        cast(
            B,
            "ยายบัวผัน | Grandma Buaphan",
            "cast.case.landlady.neutral",
            "แม่ของวันวิสา ลิ้นหัวใจใหม่ เสียงเก่า โทรมาตรวจการบ้านทุกเย็น | Wanwisa’s mother. A new heart valve, and the same old voice. Rings every evening to check the homework",
            "เย็บข้อสุดท้ายปิดไว้ด้วยลวดเย็บสี่ตัว | Has stapled the last item shut, with four staples",
        ),
        cast(
            A,
            "หัวหน้าอนันต์ | Anan, the boss",
            "character.gen-4c5c4c",
            "คนเดียวที่อยู่ออฟฟิศจริงๆ รดน้ำต้นไม้ให้ทุกโต๊ะ รวมทั้งต้นพลาสติก | The only one who really is at the office. Waters the plants on every desk, including the plastic one",
            "ได้ยินเสียงคลื่นในไมค์ของทุกคน | Can hear waves in everybody’s microphone",
        ),
        cast(
            M,
            "ป้าแตง แตงโมปั่น | Auntie Melon",
            "character.market-auntie",
            "ขายแตงโมปั่นริมหาด ให้ยืมปลั๊ก ยืมไวไฟ และยืมผนังสีขาวไว้ประชุม | Sells watermelon shakes on the beach. Lends out sockets, wifi, and a white wall for meetings",
            'มีลูกค้ายี่สิบกว่าคนที่บอกเธอว่า "อย่าบอกใครนะ" | Has some twenty customers who all said: “Don’t tell anybody”',
        ),
    ],
    follows=after(
        "s10-fake-sick-leave-ward",
        "ป่วยจริง ครั้งแรกในชีวิต | Really Ill, for Once",
        4,
        (
            "day-thirty-one",
            "วันที่สามสิบเอ็ด | Day Thirty-One",
            [
                L(
                    None,
                    'ใบลาใบแรกในรอบสิบปีของคุณวันวิสา ถูกใส่กรอบแขวนที่ฝ่ายบุคคล ใบที่สองเธอเขียนว่า "ลาพักร้อน" แล้วโทรหาคุณตอนตีห้า "เขาทำอะไรกันบ้างคะ ในวันพักร้อน" | Wanwisa’s first leave form in ten years hangs in a frame in HR. On the second she wrote “Holiday”. Then she rang you, at five in the morning. “What does one DO on a holiday?”',
                    "mood:clear music:playful sfx:ring- shot:hand",
                ),
            ],
        ),
        (
            "stand-in",
            "ผู้ป่วยนำเสนอ | Presented by the Patient",
            [
                L(
                    None,
                    'หลังคุณนำเสนอตัวเลขจากบนเปล ประธานสั่งให้คุณพัก "ทำงานจากบ้าน ห้ามเข้าออฟฟิศ" แผลเหลือรอยนิดเดียวแล้ว บ้านก็ร้อน ทะเลก็เย็น คุณคิดอยู่สี่วินาที | After you had presented the figures from a hospital bed, the chairman gave an order: “Work from home. Stay away from the office.” The scar is tiny now. Home was hot. The sea was cool. You thought it over for four seconds.',
                    "mood:clear music:playful shot:pan",
                ),
            ],
        ),
        (
            "whole-company",
            "ประชุมที่สั้นที่สุดในโลก | The Shortest Meeting in the World",
            [
                L(
                    None,
                    "ตั้งแต่วันที่ทั้งบริษัทวางสายไปโทรหาแม่ ประธานก็ให้ทุกคนทำงานจากบ้านได้ หนึ่งเดือนเต็ม คุณลงชื่อเป็นคนแรก แล้วกดจองตั๋วไปทะเล | Ever since the day when the whole firm hung up to ring its mothers, the chairman has let everybody work from home, for a month. You were the first to sign up. Then you booked a flight to the sea.",
                    "mood:clear music:festival shot:pan",
                ),
            ],
        ),
        (
            "good-heart",
            "หัวใจดีมาก | A Very Good Heart",
            [
                L(
                    None,
                    'ใบรับรองแพทย์ของคุณเขียนว่า "ไส้ติ่ง: ออกแล้ว หัวใจ: ดีที่สุดที่เคยฟัง ควรพักในที่อากาศดี" หมอหัวใจเซ็นเอง คุณตีความคำว่าอากาศดีว่าทะเล | Your medical certificate says: “Appendix: gone. Heart: the best I have ever heard. Should rest somewhere with good air.” The heart surgeon signed it himself. You took “good air” to mean the sea.',
                    "mood:clear music:playful shot:hand",
                ),
            ],
        ),
        (
            "fourteen-minutes",
            "สิบสี่นาที | Fourteen Minutes",
            [
                L(
                    None,
                    'คืนนั้นคุณวันวิสานั่งเฝ้าแม่จนเช้า ไม่ได้เปิดคอมพิวเตอร์ ตอนเช้ายายบัวผันลบเลขศูนย์ในปฏิทิน แล้วไล่ลูกไปเที่ยว "ไปเรียนมาให้เป็น แล้วค่อยกลับมานั่งเฉยๆ กับแม่" | Wanwisa sat with her mother until morning, and never opened her laptop. At dawn the old lady rubbed out the nought, and sent her off on a holiday. “Go and learn how it’s done. Then come back, and do nothing with me.”',
                    "mood:dawn music:quiet shot:hand",
                ),
            ],
        ),
        [
            L(
                None,
                'คุณลงระบบว่า "ทำงานจากบ้าน" ตอนหกโมงเช้า ตอนแปดโมงคุณอยู่สนามบิน บ้านกว้างดี มีเครื่องบินด้วย | At six this morning you wrote “working from home”. At eight you are at the airport. It is a roomy sort of home. It has planes.',
                "mood:clear music:playful shot:pan",
            ),
        ],
    ),
    meters=[
        meter(
            "holiday",
            "โหมดพักร้อน | Holiday mode",
            -1,
            6,
            "calm",
            "ขึ้นเมื่อปล่อยวางตาราง | Rises when you let go of the timetable",
        ),
        meter(
            "slip",
            "ฉากหลังหลุด | Background slipping",
            -1,
            6,
            "secret",
            "ขึ้นเมื่อความลับโผล่ในกล้อง | Rises when a secret gets into the picture",
        ),
    ],
    scenes=[
        scene(
            "gate",
            "หมวกใบใหญ่ | A very large hat",
            "airport-gate",
            [
                L(
                    None,
                    "ที่นั่งตรงข้ามมีคนกางหนังสือพิมพ์บังหน้า ข้างบนมีหมวกใบเท่าร่ม ข้างล่างมีส้นสูงที่คุณจำเสียงได้ | On the seat across from you somebody is hiding behind a newspaper. Above it is a hat like an umbrella. Below it are high heels that you know by their sound.",
                    "cut:wipe music:mystery shot:rise gap:long",
                    card="ประตูขึ้นเครื่อง 8:40 น. | The gate, 8:40 AM",
                ),
                L(
                    None,
                    "คุณยกนิตยสารขึ้นบัง หนังสือพิมพ์เลื่อนลงหนึ่งนิ้ว นิตยสารเลื่อนลงหนึ่งนิ้ว ตาสี่ดวงเจอกัน | You put up a magazine. The newspaper comes down by an inch. So does the magazine. Four eyes meet.",
                    "shot:closer fx:freeze gap:long sfx:gasp",
                ),
                L(
                    W,
                    "...คุณอยู่บ้านนี่คะ | ...But you’re at home.",
                    "voice:deadpan gap:long shot:cuts stand:boss-wanna=centre",
                    "shocked-rage",
                ),
            ],
            ask(
                "ประกาศเรียกขึ้นเครื่อง ไม่มีใครขยับ | They are calling the flight. Neither of you moves.",
                [
                    opt(
                        "big-home",
                        "บ้านฉันกว้าง นี่ห้องรับแขก | It’s a big house. This is the sitting room",
                        R(
                            W,
                            "...ห้องรับแขกคุณมีรันเวย์ค่ะ | ...Your sitting room has a runway.",
                            "neutral",
                        ),
                        "plane",
                        tone="bluff",
                        slip=2,
                    ),
                    opt(
                        "you-too",
                        "คุณวันวิสา... ก็อยู่บ้านเหมือนกันใช่ไหม | And you’re... at home as well, aren’t you?",
                        R(
                            W,
                            "(ดึงหมวกลง) ฉันไม่ใช่วันวิสาค่ะ ฉันเป็นฝาแฝด ...คำนี้ฉันได้มาจากคุณ | (pulls down her hat) I’m not Wanwisa. I’m the twin. ...I got that one from you.",
                            "facepalm-done",
                        ),
                        "plane",
                        tone="playful",
                        slip=1,
                        holiday=1,
                    ),
                    opt(
                        "truce",
                        "เราไม่เคยเจอกันที่นี่ ตกลงไหม | We never met here. Agreed?",
                        R(
                            W,
                            "(จับมือ เหมือนปิดดีล) ตกลงค่ะ ...แล้ววันหยุดเขาเริ่มตรงไหนคะ | (shakes on it, as if it were a deal) Agreed. ...And where does one start, on a holiday?",
                            "neutral",
                        ),
                        "plane",
                        tone="sneaky",
                        holiday=3,
                    ),
                ],
            ),
            things=[
                thing(
                    "paper",
                    "newspaper",
                    "หนังสือพิมพ์ของเธอ | Her newspaper",
                    'เธอถือกลับหัว ข้างในซ่อนหนังสือ "พักผ่อนอย่างมีประสิทธิภาพ" คั่นไว้ที่หน้าสาม | She is holding it upside down. Inside it is a book: “Resting Efficiently”. She has got as far as page three',
                    80,
                    93,
                    12,
                    act="look",
                ),
            ],
        ),
        scene(
            "plane",
            "ตารางพักร้อน | The holiday timetable",
            "airport-gate",
            [
                L(
                    W,
                    "(กางกระดาษ) 10:00 ถึงหาด 10:15 ผ่อนคลาย 10:30 ผ่อนคลายเสร็จ | (unfolds a sheet) 10:00, arrive at beach. 10:15, relax. 10:30, relaxing completed.",
                    "cut:doors music:playful voice:serious shot:hand stand:boss-wanna=right gap:long",
                    "neutral",
                    card="ที่นั่ง 14A และ 14B | Seats 14A and 14B",
                ),
                L("you", "แล้ว 10:31 ล่ะ | And at 10:31?", "voice:curious gap:quick"),
                L(
                    W,
                    "นั่นแหละค่ะที่ฉันนอนไม่หลับ | That’s what kept me awake.",
                    "voice:nervous gap:long shot:closer",
                    "facepalm-done",
                ),
                L(
                    None,
                    'แอร์โฮสเตสถามว่ารับอะไรดี คุณวันวิสาตอบว่า "ขอเป็นลายลักษณ์อักษรค่ะ" แล้วก็หน้าแดง | The stewardess asks what she would like. “May I have that in writing?” says Wanwisa, and blushes.',
                    "gap:long shot:cuts sfx:chime-",
                ),
                L(
                    None,
                    'อีกด้านของกระดาษเป็นปฏิทิน ลายมือยายบัวผัน "สิบเอ็ดอย่างที่คนเขาทำกันตอนพักร้อน" ข้อสิบเอ็ดพับปิดไว้ เย็บลวดสี่ตัว | The back of the sheet is a page from a calendar, in Grandma Buaphan’s writing: “Eleven things one does on a holiday.” The eleventh is folded over, with four staples in it.',
                    "shot:drop music:mystery gap:long fx:idea-",
                ),
            ],
            ask(
                "เธอยื่นปากกาให้คุณ อย่างเป็นทางการ | She hands you a pen, in a very official manner.",
                [
                    opt(
                        "tear",
                        "(ฉีกตารางทิ้ง) ข้อแรก ไม่มีตาราง | (tears up the timetable) Rule one: no timetable",
                        R(
                            W,
                            "(หายใจเข้า ไม่หายใจออก) ...ฉันมีสำเนาค่ะ | (breathes in, and does not breathe out) ...I’ve got a copy.",
                            "shocked-rage",
                        ),
                        "hut",
                        tone="bold",
                        holiday=3,
                    ),
                    opt(
                        "ask-eleven",
                        "ข้อสิบเอ็ดเขียนว่าอะไร | What does number eleven say?",
                        R(
                            W,
                            "แม่ห้ามเปิดก่อนทำครบสิบข้อค่ะ ฉันทำตามขั้นตอนเสมอ | Mum says I mustn’t open it until I’ve done the ten. I always follow procedure.",
                            "neutral",
                        ),
                        "hut",
                        tone="kind",
                        holiday=2,
                    ),
                    opt(
                        "add-row",
                        "(เพิ่มช่อง) 10:31 แตงโมปั่น | (adds a line) 10:31, watermelon shake",
                        R(
                            W,
                            "(จดทันที) ดีมากค่ะ ขนาดแก้วเท่าไร | (writes it down at once) Excellent. What size of glass?",
                            "roast-laugh",
                        ),
                        "hut",
                        tone="sweet",
                        holiday=2,
                    ),
                ],
            ),
            things=[
                thing(
                    "list",
                    "calendar-page",
                    "รายการของแม่ | Her mother’s list",
                    '"1 ถอดรองเท้า 2 กินของหวานก่อนข้าว 3 งีบโดยไม่ตั้งปลุก..." ทุกข้อมีช่องให้ติ๊ก ไม่มีช่องให้ใส่เวลา | “1. Take off your shoes. 2. Pudding before dinner. 3. A nap, with no alarm...” There is a box to tick for each. There is none for the time',
                    20,
                    93,
                    12,
                    flat=True,
                    act="read",
                ),
            ],
        ),
        scene(
            "hut",
            "ร้านแตงโมปั่น | The melon stall",
            "beach-sunset",
            [
                L(
                    M,
                    "มาแล้วเหรอลูก! ปลั๊กอยู่หลังตู้ ผนังขาวอยู่ข้างห้องน้ำ อย่าบอกใครว่าป้ามี | There you are! Sockets are behind the fridge, and the white wall’s by the toilet. Don’t tell anybody I’ve got one!",
                    "cut:page mood:clear music:festival voice:happy shot:pan stand:auntie-taeng=left gap:quick",
                    "roast-laugh",
                ),
                L("you", "...ผนังขาว? | ...A white wall?", "voice:curious gap:quick"),
                L(
                    M,
                    "ก็ไว้ประชุมไง คนกรุงเทพฯ ชอบกันจัง เช้านี้ต่อคิวกันแปดคน | For meetings! Bangkok people love it. There was a queue of eight this morning.",
                    "voice:playful gap:long shot:closer",
                    "neutral",
                ),
                L(
                    W,
                    "(เท้าเปล่า ถือส้นสูง ยืนแข็ง) ...ทรายมันขยับค่ะ | (barefoot, with her heels in her hand, standing very stiff) ...The sand moves.",
                    "voice:scared gap:long shot:drop stand:boss-wanna=right fx:tremble",
                    "shocked-rage",
                ),
            ],
            ask(
                "ข้อหนึ่ง ถอดรองเท้า เธอติ๊กแล้ว ข้อสอง ของหวานก่อนข้าว | Item one, take off your shoes. She has ticked it. Item two: pudding before dinner.",
                [
                    opt(
                        "who-queue",
                        "ป้า แปดคนนั้นหน้าตาเป็นยังไง | Auntie, what did those eight look like?",
                        R(
                            M,
                            "เสื้อเชิ้ต กางเกงว่ายน้ำ (ยักไหล่) เหมือนกันหมด | A shirt on top, and swimming trunks. (shrugs) All the same.",
                            "neutral",
                        ),
                        "tab",
                        tone="honest",
                        slip=3,
                    ),
                    opt(
                        "teach-toes",
                        "ขยับนิ้วเท้าสิ แบบนี้ | Wiggle your toes. Like this",
                        R(
                            W,
                            "(ขยับ หยุด ขยับอีก) ...มีใครทราบเรื่องนี้บ้างคะ | (wiggles, stops, wiggles again) ...Who else knows about this?",
                            "roast-laugh",
                        ),
                        "meeting",
                        tone="sweet",
                        holiday=4,
                    ),
                    opt(
                        "two-shakes",
                        "ป้า แตงโมปั่นสอง ลงบัญชีบริษัท | Two shakes, Auntie. Put them on the firm’s account",
                        R(
                            M,
                            "บริษัทไหนล่ะ สมุดป้ามีบริษัทเดียว ยี่สิบสามคน | Which firm? There’s only one in my book. Twenty-three people.",
                            "neutral",
                        ),
                        "tab",
                        tone="playful",
                        slip=3,
                        holiday=1,
                    ),
                ],
            ),
            things=[
                thing(
                    "shake",
                    "boba",
                    "แตงโมปั่น | The watermelon shake",
                    "หอมเย็นจนลืมไปว่ากำลังหลบใคร ข้างแก้วเขียนชื่อคุณ สะกดผิด แต่สะกดด้วยความรัก | It smells so cool that you forget who you are hiding from. Your name is on the glass. It is spelt wrong, but with love",
                    80,
                    93,
                    10,
                    act="smell",
                ),
            ],
        ),
        scene(
            "tab",
            "สมุดเชื่อของป้า | Auntie’s tab",
            "beach-sunset",
            [
                L(
                    None,
                    'สมุดเชื่อเล่มหนา หน้าแรกเขียนหัวว่า "ออฟฟิศ" ใต้หัวเป็นชื่อย่อยี่สิบสองชื่อ คุณรู้จักทุกคน คุณยืมที่เย็บกระดาษเขาอยู่คนหนึ่ง | It is a thick book. The first page is headed “The Office”. Under that are twenty-two nicknames. You know them all. You have still got a stapler that belongs to one of them.',
                    "cut:none music:mystery shot:hand gap:long fx:bang-",
                ),
                L(
                    M,
                    "คนนี้แว่นดำน้ำ คนนี้ถือโน้ตบุ๊กลงทะเลไปถึงเข่า คนนี้ร้องไห้ตอนเห็นพระอาทิตย์ตก บอกว่าลืมไปว่ามันมี | This one wears a snorkel. This one takes his laptop into the sea, up to his knees. This one cried at the sunset. She’d forgotten there were any, she said.",
                    "voice:warm gap:long shot:closer stand:auntie-taeng=left",
                    "neutral",
                ),
                L(
                    M,
                    'ทุกคนสั่งเหมือนกันหมด "ป้า อย่าบอกใครนะ โดยเฉพาะผู้อำนวยการ" (มองข้ามไหล่คุณ) ...คนนั้นใครน่ะ | And they all say the same thing: “Don’t tell anybody, Auntie. Least of all the director.” (looks over your shoulder) ...Who’s that?',
                    "voice:whisper gap:long shot:whip music:tense",
                    "shocked-rage",
                ),
            ],
            ask(
                "ข้างหลังคุณ คุณวันวิสากำลังตั้งใจเรียนรู้วิธีดูดหลอด | Behind you Wanwisa is concentrating on how to use a straw.",
                [
                    opt(
                        "cover-all",
                        "(ปิดสมุด) คนนั้นเป็นฝาแฝดของเขา | (shuts the book) That’s her twin",
                        R(
                            M,
                            "อ๋อ (ไม่เชื่อ) งั้นลงชื่อฝาแฝดไว้ คนที่ยี่สิบสาม | Oh. (does not believe it) Then I’ll put down “twin”. Number twenty-three.",
                            "neutral",
                        ),
                        "meeting",
                        tone="bluff",
                        slip=2,
                    ),
                    opt(
                        "why-hide",
                        "ทำไมไม่มีใครกล้าบอกกันเองเลยนะ | Why did none of us dare to tell each other?",
                        R(
                            M,
                            'ป้าก็ถามทุกคน ทุกคนตอบว่า "กลัวเป็นคนเดียวที่เหนื่อย" | I asked them all that. They all said: “I was afraid that I’m the only one who’s tired.”',
                            "facepalm-done",
                        ),
                        "meeting",
                        tone="kind",
                        holiday=3,
                        slip=1,
                    ),
                    opt(
                        "photo-book",
                        "(ถ่ายรูปหน้านั้นไว้) | (takes a photo of the page)",
                        R(
                            M,
                            "ป้าคิดค่าถ่ายห้าบาท ...อ้าว จ่ายจริงเหรอ | That’s five baht. ...Oh, you’re really paying?",
                            "neutral",
                        ),
                        "meeting",
                        tone="sneaky",
                        slip=3,
                    ),
                ],
            ),
            things=[
                thing(
                    "book",
                    "notebook",
                    "สมุดเชื่อ | The tab",
                    'ท้ายเล่มมีหน้าหนึ่งเขียนว่า "อนันต์ ออฟฟิศ โทรมาจ่ายให้ทุกคนแล้ว บอกอย่าบอกใคร" | On the last page: “Anan, from the office, rang and paid for everybody. Says I’m not to tell anyone”',
                    80,
                    93,
                    10,
                    flat=True,
                    act="open",
                ),
            ],
        ),
        scene(
            "meeting",
            "ประชุมบ่ายสอง | The two o’clock meeting",
            "beach-sunset",
            [
                L(
                    None,
                    'บ่ายสอง ทั้งทีมเข้าประชุม ทุกคนอยู่ "บ้าน" ฉากหลังเป็นชั้นหนังสือ ชั้นเดียวกัน ยี่สิบสองชั้น หนังสือเล่มสีแดงอยู่ที่เดิมทุกชั้น | At two the whole team is online. Everybody is “at home”, in front of a bookshelf. It is the same shelf, twenty-two times, with the same red book in the same place.',
                    "cut:static music:tense sfx:typing shot:pull gap:long",
                    card="14:00 น. ออนไลน์ 23 คน | 2 PM, 23 people online",
                ),
                L(
                    I,
                    "ภาพผมกระตุกนิดนึงนะครับ... เน็ตบ้าน (มีเสียงซ่าาา) ...ฝักบัวครับ | My picture’s a bit jumpy... It’s the wifi at home. (a long “whoosh”) ...That was the shower.",
                    "via:phone voice:nervous sfx:splash- gap:long shot:closer",
                    "neutral",
                ),
                L(
                    G,
                    "ของผมก็ฝักบัวครับ! (ซ่าาา) พร้อมกันเลย บังเอิญจัง | Mine, too! (“whoosh”) At the very same moment! What a coincidence!",
                    "via:phone voice:playful sfx:splash gap:quick shot:whip",
                    "roast-laugh",
                ),
                L(
                    W,
                    "น่าเป็นห่วงนะคะ ฝักบัวของทั้งแผนกมีกลิ่นครีมกันแดดผ่านจอมาเลย | I’m concerned. I can smell the sun cream on the whole department’s showers from here.",
                    "voice:deadpan gap:long shot:closer",
                    "neutral",
                ),
                L(
                    None,
                    "หมาสีน้ำตาลตัวหนึ่งเดินผ่านหลังไอซ์ สามวินาทีต่อมา มันเดินผ่านหลังกอล์ฟ | A brown dog walks past behind Ice. Three seconds later it walks past behind Golf.",
                    "shot:pan fx:freeze music:playful gap:long",
                ),
            ],
            ask(
                "คุณวันวิสานั่งห่างจากคุณสามเมตร หลังร่มคนละคัน กำลังเป็นประธานการประชุม | Wanwisa is three metres away, behind another umbrella, and in the chair.",
                [
                    opt(
                        "no-dog",
                        "หมาใครน่ะ | Whose dog is that?",
                        R(
                            I,
                            "หมา... ในฝักบัวครับ | It’s... in the shower.",
                            "shocked-rage",
                        ),
                        "slip",
                        tone="playful",
                        slip=3,
                    ),
                    opt(
                        "cover-ice",
                        "ฉันก็ฝักบัวเหมือนกัน วันนี้น้ำแรงทั้งกรุงเทพฯ | Mine’s on as well. The water’s very strong all over Bangkok today",
                        R(
                            None,
                            'ในแชตมีคนพิมพ์ "จริง" ยี่สิบเอ็ดคน ภายในสองวินาที | Within two seconds twenty-one people have written “True” in the chat.',
                        ),
                        "slip",
                        tone="sweet",
                        slip=1,
                        holiday=1,
                    ),
                    opt(
                        "mute-self",
                        "(ปิดไมค์ หัวเราะจนแผลตึง) | (mutes, and laughs until the scar hurts)",
                        R(
                            W,
                            "(หลังร่ม เงียบๆ) ...ฉันก็ได้ยินฝักบัวค่ะ (หลุดหัวเราะเป็นครั้งแรก) | (from behind her umbrella, quietly) ...I can hear the shower, too. (she laughs. It is the first time)",
                            "roast-laugh",
                        ),
                        "slip",
                        tone="silent",
                        holiday=3,
                    ),
                ],
                to=I,
                believed=out(
                    "slip",
                    R(
                        I,
                        '...ขอบคุณครับ (ข้อความลับเด้งขึ้น) "พี่อยู่หาดไหน ผมเห็นร่มพี่" | ...Thank you. (a private message pops up) “Which beach are you on? I can see your umbrella”',
                        "facepalm-done",
                    ),
                    slip=3,
                ),
                doubted=out(
                    "slip",
                    R(
                        I,
                        "ครับ... บันทึกการประชุมแล้วนะครับ ทุกเสียง | Right... This is all being recorded, by the way. Every sound.",
                        "neutral",
                    ),
                    slip=2,
                ),
            ),
        ),
        scene(
            "slip",
            "ฉากหลังหลุด | The background slips",
            "beach-sunset",
            [
                L(
                    None,
                    "ลมทะเลพัดร่มล้ม ฉากหลังชั้นหนังสือของคุณกะพริบหนึ่งครั้ง สองครั้ง แล้วหายไป เหลือทะเลทั้งผืน | The wind blows over your umbrella. The bookshelf behind you flickers once, twice, and is gone. There is nothing left but the entire sea.",
                    "cut:none music:action sfx:wind shot:whip fx:glitch gap:long",
                ),
                L(
                    G,
                    "โอ้โห!! แคปแล้ว!! แคปแล้วครับ!! | WOW! Got it! I’ve got a screenshot!",
                    "via:phone voice:loud gap:quick shot:cuts sfx:shutter",
                    "shocked-rage",
                ),
                L(
                    None,
                    "ยี่สิบสองช่องเงียบกริบ แล้วคุณก็เห็น ข้างหลังไหล่คุณในจอ หมวกใบใหญ่เท่าร่ม กำลังประชุมอยู่ | Twenty-two windows are silent. Then you see it, on the screen, over your shoulder: a hat like an umbrella, chairing a meeting.",
                    "shot:closer fx:freeze+ music:mystery gap:long",
                ),
                L(
                    W,
                    "(ในหู และข้างหลัง พร้อมกัน) ...คุณคะ อย่าขยับค่ะ | (in your ear and behind you, at once) ...Please don’t move.",
                    "voice:whisper gap:long shot:drop stand:boss-wanna=back-right",
                    "shocked-rage",
                ),
            ],
            ask(
                "กอล์ฟกำลังซูมรูป | Golf is zooming in.",
                [
                    opt(
                        "take-blame",
                        "ใช่ ฉันอยู่ทะเล คนเดียว ข้างหลังนั่นหุ่นไล่กา | Yes, I’m at the sea. Alone. That thing behind me is a scarecrow",
                        R(
                            W,
                            "(กางแขนออก เงียบๆ) | (quietly holds out her arms)",
                            "neutral",
                        ),
                        "swim",
                        tone="kind",
                        slip=1,
                        holiday=2,
                    ),
                    opt(
                        "golf-snorkel",
                        "กอล์ฟ... บนหัวนั่นแว่นดำน้ำใช่ไหม | Golf... Is that a snorkel on your head?",
                        R(
                            G,
                            "(จับหัว) ...แว่นกันฝักบัวครับ | (feels his head) ...It’s for the shower.",
                            "shocked-rage",
                        ),
                        "swim",
                        tone="sneaky",
                        slip=4,
                    ),
                    opt(
                        "fake-fake",
                        "นี่ก็ฉากหลังปลอม สวยใช่ไหม | This is a fake background as well. Pretty, isn’t it?",
                        R(
                            None,
                            "ปูตัวหนึ่งเดินข้ามหัวคุณ ในภาพ และในชีวิตจริง | A crab walks across your head, in the picture and in real life.",
                        ),
                        "swim",
                        tone="bluff",
                        slip=3,
                    ),
                ],
            ),
        ),
        scene(
            "swim",
            "ข้อห้า ลงน้ำถึงเข่า | Item five: knee-deep",
            "beach-sunset",
            [
                L(
                    W,
                    "(เดินลงน้ำทีละเซนติเมตร กระโปรงพับเรียบร้อย) ข้อเท้าค่ะ ...น่องค่ะ ...ขออนุมัติเข่า | (walks into the sea a centimetre at a time, with her skirt neatly folded) Ankles. ...Calves. ...Requesting approval for knees.",
                    "cut:wipe music:playful voice:nervous shot:pan sfx:splash- stand:boss-wanna=left gap:long",
                    "neutral",
                ),
                L(
                    None,
                    "ตรงหน้าเธอ ท่อหายใจสีส้มโผล่ขึ้นจากน้ำ เลี้ยวซ้าย เห็นรองเท้าคุณ หยุด แล้วค่อยๆ จมลง | Right in front of her an orange snorkel comes up out of the water. It turns left, sees your feet, stops, and slowly sinks.",
                    "shot:drop sfx:bubbles gap:long music:mystery",
                ),
                L(
                    G,
                    "(เสียงจากใต้น้ำ) บุ๋งๆ บุ๋ง บุ๋ง | (from under water) Blub. Blub-blub.",
                    "voice:scared sfx:bubbles gap:quick shot:closer stand:gossip-golf=right",
                    "shocked-rage",
                    moves=[
                        move(G, (0, 96, -20, 80), (0.5, 82, -12, 84), (1, 78, -16, 84))
                    ],
                ),
                L(
                    W,
                    "น่ารักจังค่ะ ปลาชนิดนี้ใส่นาฬิกาบริษัท | How sweet. This kind of fish wears one of the firm’s watches.",
                    "voice:curious gap:long shot:cuts",
                    "neutral",
                ),
            ],
            ask(
                "ท่อหายใจสั่นนิดๆ เขากลั้นหายใจได้อีกไม่นาน | The snorkel is trembling. He can’t hold his breath for much longer.",
                [
                    opt(
                        "save-golf",
                        "ปลานี่ต้องการความเป็นส่วนตัว ไปทางโน้นกันเถอะ | That fish needs some privacy. Let’s go over there",
                        R(
                            None,
                            "ข้างหลังคุณมีเสียงหายใจเฮือกใหญ่มาก แล้วก็เสียงว่ายน้ำหนีอย่างเร็ว | Behind you somebody takes an enormous breath, and swims away very fast.",
                        ),
                        "castle",
                        tone="kind",
                        holiday=2,
                    ),
                    opt(
                        "pull-pipe",
                        "(เอานิ้วอุดท่อ) | (puts a finger on the pipe)",
                        R(
                            G,
                            "(พุ่งขึ้นมา) ผมเป็นปลาครับ!! | (shoots up) I’M A FISH!",
                            "shocked-rage",
                        ),
                        "castle",
                        tone="bold",
                        slip=4,
                    ),
                    opt(
                        "approve-knee",
                        "อนุมัติเข่า | Knees approved",
                        R(
                            W,
                            "(ลงไปถึงเข่า คลื่นมา ถึงเอว) ...เกินงบประมาณค่ะ!! (หัวเราะ) | (up to her knees. A wave comes, and it is up to her waist) ...That’s OVER BUDGET! (she is laughing)",
                            "roast-laugh",
                        ),
                        "castle",
                        tone="playful",
                        holiday=4,
                    ),
                ],
            ),
        ),
        scene(
            "castle",
            "ข้อแปด ทำของไร้ประโยชน์ | Item eight: make something useless",
            "beach-sunset",
            [
                L(
                    W,
                    "(นั่งบนทราย จริงจังมาก) เสร็จแล้วค่ะ ปราสาททราย ชั้นบนประธาน ชั้นสองฉัน แล้วก็ยี่สิบสามหอคอย ห่างเท่ากันทุกหอ | (sitting in the sand, very much in earnest) There. A sandcastle. The chairman’s on top, I’m on the second floor, and there are twenty-three towers, all the same distance apart.",
                    "cut:page music:chill voice:serious shot:rise stand:boss-wanna=centre gap:long",
                    "neutral",
                ),
                L(
                    "you",
                    "...นี่มันผังองค์กร | ...That’s the organisation chart.",
                    "voice:deadpan gap:quick",
                ),
                L(
                    M,
                    "(เดินผ่าน ถือถาด ชี้หอริมสุด) หอนี้ทำไมอยู่ไกลเขาเพื่อนล่ะ | (passes with a tray, and points at the last tower) Why’s this one so far away from the rest?",
                    "voice:curious gap:long shot:closer stand:auntie-taeng=right",
                    "neutral",
                ),
                L(
                    W,
                    "อนันต์ค่ะ เขาไม่เคยขออะไร ฉันเลยไม่รู้จะวางเขาตรงไหน (มองอยู่นาน) | That’s Anan. He never asks for anything, so I never knew where to put him. (looks at it for a long time)",
                    "voice:soft gap:long shot:hand music:quiet",
                    "facepalm-done",
                ),
            ],
            ask(
                "คลื่นกำลังมา น้ำขึ้นแล้ว | A wave is coming. The tide has turned.",
                [
                    opt(
                        "move-anan",
                        "(ย้ายหอของอนันต์มาไว้ตรงกลาง) | (moves Anan’s tower into the middle)",
                        R(
                            W,
                            "(ย้ายหอตัวเองลงมาข้างๆ) ...สูงไปก็หนาวค่ะ | (puts her own tower down next to it) ...It’s cold at the top.",
                            "neutral",
                        ),
                        "lesson",
                        tone="kind",
                        holiday=4,
                    ),
                    opt(
                        "let-sea",
                        "ปล่อยให้ทะเลจัดผังใหม่ | Let the sea reorganise it",
                        R(
                            W,
                            "(คลื่นกวาดประธานหายไปเป็นคนแรก) ...โปร่งใสดีค่ะ | (the wave takes the chairman first) ...Very fair.",
                            "roast-laugh",
                        ),
                        "lesson",
                        tone="playful",
                        holiday=3,
                    ),
                    opt(
                        "flag",
                        "(ปักหลอดแตงโมปั่นเป็นธง) บริษัทนี้มีธงแล้ว | (plants a straw on top) Now the firm has a flag",
                        R(M, "ป้าขอเป็นผู้ถือหุ้น | Then I want shares.", "roast-laugh"),
                        "lesson",
                        tone="sweet",
                        holiday=2,
                        slip=1,
                    ),
                ],
            ),
        ),
        scene(
            "lesson",
            "บทเรียนที่สาม งีบ | Lesson three: a nap",
            "beach-sunset",
            [
                L(
                    W,
                    "(นอนตัวตรงบนเสื่อ มือแนบลำตัว ลืมตา) งีบมาหกนาทีแล้วค่ะ ฉันทำถูกไหม | (flat on a mat, arms at her sides, eyes open) I’ve been napping for six minutes. Am I doing it right?",
                    "cut:page mood:evening music:chill voice:serious shot:pan stand:boss-wanna=centre gap:long",
                    "neutral",
                ),
                L(
                    "you",
                    "ต้องหลับตาด้วย | You have to close your eyes.",
                    "voice:soft gap:quick",
                ),
                L(
                    W,
                    "...ถ้าหลับตา แล้วโทรศัพท์ดังล่ะคะ | ...What if I close them, and the phone rings?",
                    "voice:low gap:long shot:closer music:quiet",
                    "facepalm-done",
                ),
                L(
                    None,
                    "ข้างตัวเธอมีกระเป๋าเดินทางใบเล็ก เธอวางมือไว้บนนั้นตลอด แม้แต่ตอนงีบ | Next to her is a small suitcase. Her hand is on it all the time, even when she naps.",
                    "shot:hand gap:long",
                ),
            ],
            ask(
                "คลื่นซัดเข้ามา แล้วก็ถอยออกไป มันไม่ได้รีบ | The waves come in, and go out again. They are in no hurry.",
                [
                    opt(
                        "what-bag",
                        "กระเป๋านั่นมีอะไร | What’s in the bag?",
                        R(
                            W,
                            "เอกสารค่ะ (ตอบเร็วเกินไป) ...เอกสารเก่ามาก | Papers. (a little too quickly) ...Very old ones.",
                            "neutral",
                        ),
                        "suitcase",
                        tone="honest",
                        holiday=1,
                    ),
                    opt(
                        "hold-phone",
                        "เอามา ฉันถือให้ ถ้าดัง ฉันจะบอกว่าคุณอาบน้ำอยู่ | Give it to me. If it rings, I’ll say you’re in the shower",
                        R(
                            W,
                            "(ยื่นให้ช้ามาก) ...สิบห้านาทีนะคะ (หลับไปสองชั่วโมง) | (hands it over very slowly) ...Fifteen minutes. (she sleeps for two hours)",
                            "neutral",
                        ),
                        "call",
                        tone="sweet",
                        holiday=4,
                    ),
                    opt(
                        "wave-count",
                        "นับคลื่นแทนนับนาทีสิ | Count waves, not minutes",
                        R(
                            W,
                            "หนึ่ง... สอง... (เสียงเบาลง) ...พ่อเคยบอกว่าคลื่นลูกที่เจ็ดใหญ่สุด | One... two... (more softly) ...My father used to say that the seventh is the biggest.",
                            "facepalm-done",
                        ),
                        "suitcase",
                        tone="kind",
                        holiday=3,
                    ),
                ],
                to=W,
                believed=out(
                    "suitcase",
                    R(
                        W,
                        "(หลับตาลงข้างหนึ่งก่อน แล้วอีกข้าง) ...ฝากดูกระเป๋าด้วยนะคะ | (closes one eye, and then the other) ...Would you keep an eye on my bag?",
                        "neutral",
                    ),
                    holiday=4,
                ),
                doubted=out(
                    "call",
                    R(
                        W,
                        "ฉันบันทึกข้อเสนอแนะไว้แล้วค่ะ ขอเริ่มงีบใหม่ ครั้งที่สอง | Your feedback has been noted. I’ll start again. Nap, second attempt.",
                        "neutral",
                    ),
                    holiday=1,
                ),
            ),
        ),
        scene(
            "suitcase",
            "กระเป๋าใบเล็ก | The small suitcase",
            "beach-sunset",
            [
                L(
                    None,
                    "น้ำขึ้นมาอีกนิด ปราสาททรายเหลือแค่ฐาน ป้าแตงปิดร้านครึ่งหนึ่ง หาดเงียบลงจนได้ยินเสียงคนพิมพ์งานจากใต้ร่ม | The tide has come up a little. Only the foundations are left of the castle. Auntie Melon has half closed her stall, and it is so quiet that you can hear people typing under umbrellas.",
                    "mood:evening sfx:typing- shot:pan gap:long",
                ),
                L(
                    None,
                    "เธอหลับจริงๆ แล้ว ปากเปิดนิดหน่อย ลมพัดฝากระเป๋าที่ปิดไม่สนิทให้แง้มออก คุณไม่ได้ตั้งใจดู คุณแค่ตั้งใจจะปิดให้ | She is really asleep now, with her mouth a little open. The wind lifts the lid of the bag, which was not quite shut. You don’t mean to look. You only mean to close it.",
                    "cut:none music:quiet sfx:wind- shot:drop gap:long",
                ),
                L(
                    None,
                    "ข้างในไม่มีเอกสารเลย มีแค่รองเท้าแตะเด็กสีเหลืองหนึ่งคู่ ห่อกระดาษหนังสือพิมพ์เก่าสามสิบห้าปี | There are no papers in it. There is only a pair of yellow child’s sandals, wrapped in a newspaper that is thirty-five years old.",
                    "shot:hand gap:long music:sad fx:pulse-",
                ),
                L(
                    W,
                    "(พูดทั้งที่หลับตา) พ่อซื้อให้ตอนเก้าขวบค่ะ จะพาไปทะเล ฉันนั่งรอที่บันไดกับกระเป๋าใบนี้ แล้วที่ทำงานก็โทรมา | (with her eyes still shut) My father bought them when I was nine. He was going to take me to the sea. I sat on the step with this bag. Then his office rang.",
                    "voice:soft gap:long shot:closer stand:boss-wanna=centre",
                    "neutral",
                ),
                L(
                    W,
                    'เขาบอกว่า "อาทิตย์หน้านะลูก" ...เขาพูดจริงทุกครั้งเลยนะคะ แค่อาทิตย์หน้ามันไม่มาสักที | “Next week, darling,” he said. ...And he meant it, every time. It’s only that next week never came.',
                    "voice:low gap:long shot:pull",
                    "facepalm-done",
                ),
            ],
            ask(
                "รองเท้าเล็กมาก ป้ายราคายังติดอยู่ | They are very small. The price is still on them.",
                [
                    opt(
                        "sorry-look",
                        "ขอโทษ ฉันไม่ได้ตั้งใจดู | I’m sorry. I didn’t mean to look",
                        R(
                            W,
                            "ไม่เป็นไรค่ะ ...ฉันแบกมาตั้งไกล ก็อยากให้มีคนเห็นสักคนมั้ง | It’s all right. ...I carried them such a long way. Perhaps I wanted somebody to see them.",
                            "neutral",
                        ),
                        "call",
                        tone="honest",
                        holiday=3,
                    ),
                    opt(
                        "size",
                        "เบอร์อะไรเนี่ย น่ารักจัง | What size are they? They’re so sweet",
                        R(
                            W,
                            "(ยิ้มทั้งที่ตาแดง) ยี่สิบแปดค่ะ ฉันจำได้ ฉันจำตัวเลขเก่ง | (smiles, with red eyes) Twenty-eight. I remember. I’m good with figures.",
                            "roast-laugh",
                        ),
                        "call",
                        tone="sweet",
                        holiday=3,
                    ),
                    opt(
                        "wrap-back",
                        "(ห่อกลับ เบาๆ ไม่พูดอะไร) | (wraps them up again, gently, without a word)",
                        R(
                            None,
                            "เธอขยับมือมาวางบนกระเป๋า แล้วขยับออก เหลือที่ไว้ให้มือคุณด้วย | She puts her hand on the bag. Then she moves it a little, to leave room for yours.",
                        ),
                        "call",
                        tone="silent",
                        holiday=4,
                    ),
                ],
            ),
            things=[
                thing(
                    "sandals",
                    "flip-flop",
                    "รองเท้าแตะคู่เล็ก | The small sandals",
                    'พื้นรองเท้ายังใหม่ ไม่มีทรายสักเม็ด ใต้ส้นมีลายมือผู้ใหญ่ "วันวิ ทะเล" | The soles are like new, without a grain of sand. A grown-up has written under one heel: “Wan. The sea”',
                    80,
                    93,
                    10,
                    act="touch",
                ),
            ],
        ),
        scene(
            "call",
            "ตรวจการบ้าน | Checking the homework",
            "beach-sunset",
            [
                L(
                    B,
                    "(จอใกล้หน้ามาก เห็นแค่จมูก) ฮัลโหล วันวิ ทำถึงข้อไหนแล้วลูก | (much too close, so that you can see only her nose) Hello? Wan? How far have you got, dear?",
                    "cut:static music:playful via:phone voice:happy sfx:ring- shot:closer gap:long",
                    "roast-laugh",
                    card="17:40 น. | 5:40 PM",
                ),
                L(
                    W,
                    'ข้อสิบค่ะแม่ "ให้คนอื่นหัวเราะเรา" ทำแล้วเมื่อบ่ายสอง | Number ten, Mum. “Let somebody laugh at you.” I did that at two.',
                    "voice:serious gap:quick shot:cuts stand:boss-wanna=centre",
                    "neutral",
                ),
                L(
                    B,
                    'แล้วข้อเจ็ด "อย่าบอกใครว่าทำงานอะไร" ล่ะลูก | And number seven? “Tell nobody what you do for a living.”',
                    "via:phone voice:curious gap:quick",
                    "neutral",
                ),
                L(
                    W,
                    "...หนูบอกปูตัวหนึ่งไปแล้วค่ะแม่ | ...I’ve told a crab, Mum.",
                    "voice:nervous gap:long shot:closer",
                    "facepalm-done",
                ),
                L(
                    B,
                    "แล้วหนูไส้ติ่งอยู่ไหม ...ดี ดูเขาด้วยนะ ตอนเด็กๆ เขาเก็บเปลือกหอยใส่ซองเอกสาร แยกตามขนาด | Is the appendix there? ...Good. Keep an eye on her. When she was small she filed her shells in envelopes, by size.",
                    "via:phone voice:playful gap:long shot:pull",
                    "neutral",
                ),
                L(
                    B,
                    "วันวิ... ข้อสิบเอ็ด เปิดได้แล้วลูก (เสียงเปลี่ยน) แม่เขียนไว้ตั้งแต่คืนก่อนผ่าตัด เผื่อไม่ได้บอกเอง | Wan... You may open number eleven now. (in another voice) I wrote it the night before the operation. In case I couldn’t tell you myself.",
                    "via:phone voice:soft gap:long shot:closer music:quiet",
                    "facepalm-done",
                ),
            ],
            ask(
                "เธอถือกระดาษแผ่นนั้น มือที่เซ็นสัญญามาสองพันฉบับแกะลวดเย็บไม่ออก | She holds the sheet. The hands that have signed two thousand contracts cannot get four staples out.",
                [
                    opt(
                        "help-staple",
                        "(ช่วยแกะ ทีละตัว) | (helps her, one staple at a time)",
                        R(
                            W,
                            "(อ่านในใจ ไม่บอกว่าเขียนอะไร มองกระเป๋าใบเล็ก) ...แม่รู้ได้ยังไงว่าฉันเอามา | (reads it to herself, and does not say what it says. She looks at the small bag) ...How did Mum know that I’d brought them?",
                            "facepalm-done",
                        ),
                        "anan",
                        tone="kind",
                        holiday=4,
                    ),
                    opt(
                        "later-read",
                        "ยังไม่ต้องอ่านก็ได้ ไม่มีกำหนดส่ง | You needn’t read it yet. There’s no deadline",
                        R(
                            W,
                            "(พับเก็บไว้ในหมวก) ...ไม่มีกำหนดส่ง (พูดช้าๆ เหมือนชิมคำ) | (tucks it into her hat) ...No deadline. (slowly, as if she were tasting it)",
                            "neutral",
                        ),
                        "anan",
                        tone="sweet",
                        holiday=3,
                    ),
                    opt(
                        "gran-joke",
                        "ยาย เยลลี่หมดหรือยัง | Have you run out of jelly yet?",
                        R(
                            B,
                            "หนูเอ๊ย พยาบาลซ่อนไว้ ยายเจอแล้วสองที่ | Oh, dear, the nurse hides them. I’ve found two of the places.",
                            "roast-laugh",
                        ),
                        "anan",
                        tone="playful",
                        holiday=2,
                    ),
                ],
                to=B,
                believed=out(
                    "anan",
                    R(
                        B,
                        "พูดดี (จมูกพยักหน้า) วันวิ คนนี้เก็บไว้นะลูก อย่าไล่ออก | That was well said. (the nose nods) Keep this one, Wan. Don’t sack them.",
                        "neutral",
                    ),
                    holiday=3,
                ),
                doubted=out(
                    "anan",
                    R(
                        B,
                        "อืม เสียงเหมือนคนยังไม่ได้ถอดรองเท้า | Mm. You sound like somebody who’s still got their shoes on.",
                        "neutral",
                    ),
                    holiday=1,
                ),
            ),
        ),
        scene(
            "anan",
            "คนเดียวในออฟฟิศ | Alone at the office",
            "office-meeting",
            [
                L(
                    None,
                    "หกโมงเย็น ห้องประชุมใหญ่ เก้าอี้ยี่สิบสี่ตัว มีคนนั่งอยู่หนึ่งคน เขารดน้ำต้นไม้ครบทุกโต๊ะแล้ว รวมต้นพลาสติกด้วย | Six in the evening, in the big meeting room. There are twenty-four chairs, and one person. He has watered the plants on every desk, including the plastic one.",
                    "cut:static mood:evening music:sad shot:pull gap:long",
                    card="ออฟฟิศ 18:00 น. | The office, 6 PM",
                ),
                L(
                    A,
                    "สวัสดีครับ ผมเปิดกล้องไว้เฉยๆ ไม่ได้มีวาระอะไร ...ผมชอบเสียงฝักบัวของทุกคนครับ | Hello. I only left the camera on. There’s nothing on the agenda. ...I like the sound of everybody’s showers.",
                    "voice:warm gap:long shot:closer stand:boss-anan=centre",
                    "neutral",
                ),
                L(
                    A,
                    "ฝักบัวของไอซ์กับของคุณ ซ่าพร้อมกันพอดีเลยนะครับ ทุกเจ็ดวินาที (ยิ้ม) | Ice’s and yours go “whoosh” at exactly the same time, you know. Every seven seconds. (smiles)",
                    "voice:playful gap:long shot:hand",
                    "roast-laugh",
                ),
                L(
                    None,
                    "เขารู้ เขารู้มาตลอดอีกแล้ว บนโต๊ะเขามีตั๋วเครื่องบินหนึ่งใบ ยังไม่ได้เช็กอิน | He knows. He has known all along, once again. On his desk is a plane ticket. He has not checked in.",
                    "shot:drop gap:long music:quiet fx:idea-",
                ),
            ],
            ask(
                "เขาไม่ถามว่าอยู่ไหน เขาถามว่าลมแรงไหม | He does not ask where you are. He asks if it is windy.",
                [
                    opt(
                        "come",
                        "มาสิ ตั๋วนั่นของวันนี้ใช่ไหม | Come. That ticket’s for today, isn’t it?",
                        R(
                            A,
                            "ผมซื้อไว้... แล้วก็คิดว่าถ้าไม่มีใครชวน จะดูแปลกครับ | I bought it... and then I thought that it might look odd, as nobody had asked me.",
                            "facepalm-done",
                        ),
                        "sunset",
                        tone="kind",
                        holiday=2,
                        slip=2,
                    ),
                    opt(
                        "sorry-anan",
                        "ขอโทษนะ ที่ทิ้งให้อยู่คนเดียว | I’m sorry we left you there alone",
                        R(
                            A,
                            "ไม่เป็นไรครับ ต้นไม้คุยเก่ง โดยเฉพาะต้นพลาสติก มันไม่เถียง | That’s all right. The plants are good company. The plastic one never argues.",
                            "neutral",
                        ),
                        "sunset",
                        tone="honest",
                        slip=1,
                        holiday=1,
                    ),
                    opt(
                        "still-shower",
                        "ลม? ไม่มี นี่ฝักบัว | Wind? No. It’s the shower",
                        R(
                            A,
                            'ครับ (จด) "ฝักบัวแรง ดีใจด้วย" | I see. (writes) “A strong shower. I’m glad.”',
                            "neutral",
                        ),
                        "sunset",
                        tone="bluff",
                        slip=1,
                    ),
                ],
            ),
            things=[
                thing(
                    "ticket",
                    "ticket-stub",
                    "ตั๋วของหัวหน้า | Anan’s ticket",
                    "เที่ยวสุดท้ายของวันนี้ ที่นั่ง 14C ข้างๆ ที่ของคุณเมื่อเช้า เขารู้แม้แต่เลขที่นั่ง | The last flight today, seat 14C. It is next to yours of this morning. He even knew the number",
                    80,
                    93,
                    10,
                    flat=True,
                    act="look",
                ),
            ],
        ),
        scene(
            "sunset",
            "คลื่นลูกที่เจ็ด | The seventh wave",
            "beach-sunset",
            [
                L(
                    None,
                    "พระอาทิตย์แตะน้ำ ริมหาดมีร่มยี่สิบสองคัน ตั้งห่างกันอย่างระวัง ใต้ร่มทุกคันมีแสงจอสีฟ้า ทุกคนทำงานล่วงเวลา จากบ้าน | The sun touches the water. Along the beach stand twenty-two umbrellas, carefully far apart. Under each of them glows a blue screen. Everybody is working late, from home.",
                    "cut:black mood:evening music:romantic shot:pan gap:long",
                    card="18:20 น. | 6:20 PM",
                ),
                L(
                    W,
                    "(เท้าเปล่า กระเป๋าใบเล็กในมือ มองร่ม นับ) ...ยี่สิบสอง (เงียบ) ...ทั้งแผนกเลยเหรอคะ | (barefoot, with the small bag in her hand, counting umbrellas) ...Twenty-two. (a silence) ...The entire department?",
                    "voice:low gap:long shot:closer stand:boss-wanna=centre",
                    "shocked-rage",
                ),
                L(
                    G,
                    "(ลุกจากร่มข้างๆ แว่นดำน้ำบนหัว เห็นเธอ แข็งเป็นหิน) ...สวัสดีครับ ผม... ฝักบัว | (gets up under the next umbrella, with his snorkel on; sees her, and turns to stone) ...Good evening. I’m... the shower.",
                    "voice:scared gap:long shot:whip fx:freeze stand:gossip-golf=right",
                    "shocked-rage",
                ),
                L(
                    I,
                    "(โผล่จากอีกร่ม ถือหมาบังหน้า) ผมไม่อยู่ครับ | (looks out from another umbrella, holding the dog in front of his face) I’m not here.",
                    "voice:scared gap:long shot:cuts stand:ally-ice=left",
                    "shocked-rage",
                ),
                L(
                    None,
                    "ร่มยี่สิบสองคันหยุดหายใจ โทรศัพท์ในมือเธอดังขึ้น ท่านประธาน | Twenty-two umbrellas hold their breath. The phone rings in her hand. It is the chairman.",
                    "sfx:ring shot:hand gap:long music:tense",
                ),
            ],
            ask(
                "ริงแรก ริงสอง เธอมองทะเล มองกระเป๋า มองคุณ | It rings once, and twice. She looks at the sea, at the bag, and at you.",
                [
                    opt(
                        "sandals-on",
                        "ข้อสิบเอ็ด... ให้รองเท้าได้เหยียบทะเลก่อน แล้วค่อยรับ | Number eleven... Let the sandals have the sea first. Then answer it",
                        R(
                            W,
                            "(ปิดเสียงโทรศัพท์ เป็นครั้งแรกในชีวิต) ...อาทิตย์หน้ามาถึงแล้วค่ะพ่อ | (switches off the ringer, for the first time in her life) ...It’s next week, Dad.",
                            "facepalm-done",
                        ),
                        "finish",
                        needs=when(found=["sandals"]),
                        tone="kind",
                        holiday=5,
                    ),
                    opt(
                        "all-out",
                        "(ตะโกน) ทุกคน! ปิดฉากหลัง! | (shouts) Everybody! Backgrounds off!",
                        R(
                            None,
                            "ชั้นหนังสือยี่สิบสองชั้นดับลงพร้อมกัน เหลือพระอาทิตย์ตกดวงเดียวกัน ยี่สิบสองมุม | Twenty-two bookshelves go out at once. What is left is one sunset, from twenty-two sides.",
                        ),
                        "finish",
                        tone="bold",
                        slip=5,
                    ),
                    opt(
                        "take-call",
                        "(รับสายแทน) ฮัลโหล เธออาบน้ำอยู่ ทุกคนอาบน้ำอยู่ | (answers it for her) Hello? She’s in the shower. We’re all in the shower",
                        R(
                            None,
                            'ปลายสายเงียบไป แล้วมีเสียงซ่าาา "ผมก็เหมือนกัน" ท่านประธานกล่าว | There is a silence at the other end, and then a “whoosh”. “So am I,” says the chairman.',
                        ),
                        "finish",
                        tone="playful",
                        slip=3,
                        holiday=2,
                    ),
                    opt(
                        "let-answer",
                        "(ยื่นปากกาให้เธอ) งานสำคัญกว่า | (hands her a pen) Work comes first",
                        R(
                            W,
                            "(ใส่ส้นสูงกลับ) ...ค่ะ ขอบคุณที่สอนนะคะ | (puts her heels on again) ...Yes. Thank you for the lessons.",
                            "neutral",
                        ),
                        "finish",
                        tone="dodge",
                        holiday=-3,
                    ),
                ],
            ),
        ),
    ],
    endings=[
        ending(
            "next-week",
            "secret",
            "อาทิตย์หน้า | Next Week",
            "รองเท้าแตะเบอร์ยี่สิบแปดวางคู่กันบนทรายเปียก คุณวันวิสานั่งยองข้างๆ นับ หนึ่ง... สอง... คลื่นลูกที่เจ็ดมาถึง ใหญ่ที่สุดจริงๆ มันท่วมรองเท้า ท่วมชายกระโปรง ท่วมตารางพักร้อน เธอหัวเราะเสียงเหมือนเด็กเก้าขวบ โทรศัพท์ดังสิบสี่ครั้ง ไม่มีใครนับ | The sandals, size twenty-eight, stand side by side on the wet sand. Wanwisa crouches next to them, and counts. One... two... The seventh wave really is the biggest. It goes over the sandals, over her skirt, and over the timetable. She laughs like somebody of nine. The phone rings fourteen times. Nobody counts.",
            "ดูว่าในกระเป๋าใบเล็กมีอะไร | Find out what is in the small suitcase",
            [
                L(
                    W,
                    "(เทน้ำทะเลออกจากรองเท้าคู่เล็ก) มีทรายแล้วค่ะ (ชูให้ดู) มีทรายแล้ว | (tips the sea out of the small sandals) They’ve got sand in them. (holds them up) They’ve got sand in them!",
                    "mood:evening music:romantic voice:happy gap:long shot:closer stand:boss-wanna=centre fx:stars-",
                    "roast-laugh",
                ),
                L(
                    None,
                    'ข้อสิบเอ็ดเขียนว่า "ใส่รองเท้า" ใต้นั้นมีลายมืออีกคน เก่ากว่า จางกว่า "อาทิตย์หน้านะลูก พ่อสัญญา" แม่ตัดมาแปะไว้ | Number eleven says: “Put on the sandals.” Under it, in an older and paler hand, is a scrap that her mother has pasted in: “Next week, darling. I promise.”',
                    "shot:hand gap:long music:quiet",
                ),
                L(
                    W,
                    "พรุ่งนี้... ทำอะไรดีคะ ฉันไม่มีตารางแล้ว มันเปียก | What shall we do tomorrow? I haven’t got a timetable any more. It’s wet.",
                    "voice:playful gap:long shot:pull",
                    "roast-laugh",
                ),
            ],
            when(picked=["sandals-on"]),
            "beach-sunset",
        ),
        ending(
            "same-sunset",
            "good",
            "ออฟฟิศริมหาด | The Office on the Beach",
            'ยี่สิบสองคนลากร่มมารวมกันเป็นวง ไม่มีใครพูดว่า "จับได้แล้ว" มีแต่คนพูดว่า "เธอก็เหนื่อยเหรอ" เที่ยวบินสุดท้ายลงจอด หัวหน้าอนันต์เดินมาตามทราย ใส่สูท ถือต้นไม้พลาสติกมาด้วย "มันไม่เคยเห็นทะเลครับ" คุณวันวิสาประกาศนโยบายใหม่ข้อเดียว ใครเหนื่อย ให้พูดว่าเหนื่อย | Twenty-two people drag their umbrellas into a circle. Nobody says “Caught you”. They say: “You were tired as well?” The last flight lands. Anan comes along the sand in his suit, with the plastic plant. “It’s never seen the sea,” he says. Wanwisa announces one new rule: whoever is tired may say that they are tired.',
            "ให้ทุกคนปิดฉากหลังพร้อมกัน | Get everybody to switch off their backgrounds",
            [
                L(
                    I,
                    "พี่ครับ... หมาตัวนั้นของใครกันแน่ | So... whose dog is it really?",
                    "mood:night music:festival voice:curious gap:quick shot:pan stand:ally-ice=left",
                    "neutral",
                ),
                L(
                    A,
                    '(หมานอนบนตักเขาแล้ว) ผมจดชื่อมันไว้แล้วครับ "ฝักบัว" | (it is already asleep on his lap) I’ve written down its name. “Shower”.',
                    "voice:warm gap:long shot:closer stand:boss-anan=right",
                    "roast-laugh",
                ),
                L(
                    M,
                    "(ยกถาดมา ยี่สิบสี่แก้ว) ลงบัญชีออฟฟิศนะ คราวนี้ป้าบอกทุกคนได้แล้วใช่ไหม | (with a tray of twenty-four glasses) On the office’s tab! And now I can tell everybody, can’t I?",
                    "voice:happy gap:long shot:rise fx:confetti stand:auntie-taeng=centre",
                    "roast-laugh",
                ),
            ],
            when(picked=["all-out"]),
            "beach-sunset",
        ),
        ending(
            "chairman-shower",
            "funny",
            "ท่านประธานก็อาบน้ำ | The Chairman’s in the Shower",
            'ร่มคันที่ยี่สิบสามอยู่สุดหาด ใหญ่ที่สุด ท่านประธานเดินออกมาในกางเกงว่ายน้ำลายสับปะรด มือถือแนบหู ยังคุยกับคุณอยู่ คุณคุยกับเขาต่ออีกห้านาทีทั้งที่ยืนห่างกันสองเมตร ไม่มีใครกล้าวางก่อน สุดท้ายเขาพูดว่า "งั้นเจอกันพรุ่งนี้ที่ออฟฟิศ" แล้วทั้งคู่ก็เดินไปซื้อแตงโมปั่น | From under the biggest umbrella comes the chairman, in trunks with pineapples on, with a phone at his ear. You go on talking for five minutes, two metres apart. Neither dares to hang up first. “See you at the office tomorrow, then,” he says at last. You both go to buy a watermelon shake.',
            "รับสายแทน แล้วโกหกเรื่องฝักบัวให้สุดทาง | Answer the phone, and stick to the shower",
            [
                L(
                    M,
                    "ท่านประธานเหรอ คนนี้มาตั้งแต่วันจันทร์ ติดเงินป้าหกแก้ว | The chairman? He’s been here since Monday. He owes me for six shakes.",
                    "mood:evening music:playful voice:playful gap:long shot:closer stand:auntie-taeng=left",
                    "roast-laugh",
                ),
                L(
                    W,
                    "(มองกางเกงสับปะรด) ...ฉันขอลางีบค่ะ | (looks at the pineapples) ...I’m going to have a nap.",
                    "voice:deadpan gap:long shot:cuts stand:boss-wanna=right",
                    "neutral",
                ),
                L(
                    G,
                    '(ถือมือถือ ลังเล แล้วลบโฟลเดอร์ "เผื่อได้ใช้") ...ไม่ได้ใช้แล้วล่ะ | (holds his phone, hesitates, and deletes the folder “Might Come in Useful”) ...I shan’t be needing that.',
                    "voice:relieved gap:long shot:hand sfx:zip fx:confetti stand:gossip-golf=centre",
                    "facepalm-done",
                ),
            ],
            when(picked=["take-call"]),
            "beach-sunset",
        ),
        ending(
            "hat-overboard",
            "funny",
            "หุ่นไล่กาดีเด่น | Scarecrow of the Year",
            'รูปที่กอล์ฟแคปไว้หลุดเข้ากลุ่มบริษัท คำบรรยายว่า "หุ่นไล่กาหน้าคุ้นๆ" มียอดกดหัวใจสองร้อยสิบ ภายในคืนเดียว ร้านป้าแตงมีหุ่นไล่กาใส่หมวกใบใหญ่จริงๆ สามตัว นักท่องเที่ยวต่อคิวถ่ายรูป ตัวที่สองจากซ้ายนั่งตัวตรงมาก ดูดแตงโมปั่น และไม่ยอมขยับ เธอบอกว่านี่คือการพักผ่อนที่ดีที่สุดในชีวิต | Golf’s screenshot got into the company chat: “A scarecrow with a familiar face.” Two hundred and ten hearts. Now three scarecrows in big hats stand at Auntie Melon’s, and tourists queue for photos. The second from the left drinks a watermelon shake. She says it is the best holiday of her life.',
            "ปล่อยให้ความลับหลุด แต่อย่าให้ใครวางสาย | Let the secret slip, and put work first",
            [
                L(
                    W,
                    "(ไม่ขยับปาก) มีคนให้เงินฉันยี่สิบบาทค่ะ | (without moving her lips) Somebody has given me twenty baht.",
                    "mood:clear music:playful voice:whisper gap:long shot:closer stand:boss-wanna=centre",
                    "neutral",
                ),
                L(
                    M,
                    "เก่งมากลูก พรุ่งนี้มาอีกนะ มีค่าแรงให้ | You’re very good at it, dear. Come again tomorrow. I’ll pay you.",
                    "voice:warm gap:long shot:pan stand:auntie-taeng=left",
                    "roast-laugh",
                ),
                L(
                    W,
                    "...ฉันได้งานพักร้อนแล้วค่ะ (ภูมิใจมาก) | ...I’ve got a holiday job. (she is very proud)",
                    "voice:happy gap:long shot:rise fx:stars-",
                    "roast-laugh",
                ),
            ],
            when(picked=["let-answer"], slip=(10, None)),
            "beach-sunset",
        ),
        ending(
            "efficient-rest",
            "bad",
            "พักผ่อนเสร็จสิ้น | Holiday Completed",
            'เธอรับสายแม่นยำทุกตัวเลข ริมทะเล ในส้นสูงที่จมทรายทีละนิด พอวางสาย พระอาทิตย์ก็ไปแล้ว เธอติ๊กข้อสิบเอ็ดโดยไม่ได้เปิดอ่าน "เสร็จสิ้น ใช้วันลาไปหนึ่งวัน เหลือสองร้อยเก้าสิบเก้า" บนเครื่องขากลับ กระเป๋าใบเล็กอยู่บนตักเธอ ยังปิดอยู่ | She took the call by the sea, with every figure right, in heels that sank a little deeper at each sentence. Then the sun was gone. She ticked number eleven without opening it. “Completed. One day of leave used. Two hundred and ninety-nine remaining.” On the flight home the small bag was on her lap. It was still shut.',
            "บางคนต้องการให้ใครสักคนบอกว่า วางสายได้ | Now and then somebody needs to be told that they may hang up",
            [
                L(
                    "you",
                    "(บนเครื่อง มองกระเป๋า) ...พรุ่งนี้ยังมีเที่ยวบินอีกนะ | (on the plane, with a look at the bag) ...There’s another flight tomorrow, you know.",
                    "mood:night music:sad voice:soft gap:long shot:hand",
                ),
                L(
                    W,
                    "อาทิตย์หน้าค่ะ (ได้ยินตัวเองพูด หยุด) ...อาทิตย์หน้า | Next week. (hears herself say it, and stops) ...Next week.",
                    "voice:shaky gap:long shot:closer stand:boss-wanna=centre",
                    "facepalm-done",
                ),
                L(
                    W,
                    "(กดปุ่มเรียกพนักงาน) ขอโทษนะคะ ...เครื่องนี้กลับรถได้ไหม | (presses the button for the crew) Excuse me. ...Can this plane turn round?",
                    "voice:nervous gap:long shot:pull music:quiet",
                    "neutral",
                ),
            ],
            None,
            "airport-gate",
        ),
    ],
    words=words(
        "ทะเล,ทำงานจากบ้าน,ฝักบัว,ร่ม,แตงโมปั่น,พักร้อน",
        "sea,working from home,shower,umbrella,watermelon,holiday",
        "เงินเดือน,โบนัส,ลาออก,วีซ่า",
        "salary,bonus,resign,visa",
    ),
    leads_to=(
        "s04-year-end-raffle-rigged",
        'บริษัทกลับมาครบทุกคน ยกเว้นเงินจัดงานปีใหม่ มันกลายเป็นแตงโมปั่นไปแล้ว ฝ่ายขายเสนอให้จับฉลากแบบ "ประหยัด" | They are all back at the office. The money for the New Year party is not: it has turned into watermelon shakes. Sales suggests a “thrifty” raffle',
    ),
    cover={"who": W, "backdrop": "backdrop.beach-sunset"},
)
