from dsl import *

# TRUTH: You are MC of the company New Year raffle. You draw the grand prize (electric scooter)—and read your own name out loud for the THIRD year in a row. Everybody freezes. Procurement's Nam demands an audit of the ballot box.
# WHODUNIT: Cleaner Auntie Daeng (ป้าแดง), who empties and refills the raffle drum every year. Inside the box are 38 extra tickets with your name written in neat small blue ballpoint handwriting.
# WHY SHE DID IT: Three years ago on a pouring Friday night, Daeng slipped in the lobby and scattered her blood-pressure pills and lunchbox across the wet marble. Everyone stepped past. You sat in your wet shirt for twenty minutes picking up every capsule and rode with her to the pharmacy—then forgot all about it. Every year since, she slips extra tickets in hoping you'll finally win something good.
# CONTINUITY: Part 5 of the Khaosan -> Football -> Hospital -> Beach office saga! Wanwisa (boss-wanna) and Anan (boss-anan) are right here at the party, and the party budget shrunk because of the beach trip!
P, O, N, W, A, D = (
    "md-prapai",
    "ally-oat",
    "gossip-nam",
    "boss-wanna",
    "boss-anan",
    "cleaner-daeng",
)

play(
    "s04-year-end-raffle-rigged",
    "ฉลากลายมือใคร | Whose Handwriting on the Ticket",
    "จับฉลากปีใหม่แล้วได้ชื่อตัวเองสามปีซ้อน แต่คราวนี้มีคนแอบหย่อนชื่อคุณไว้ทั้งกล่อง | You drew your own name for the grand prize three years running—and someone stuffed the box for you",
    "คุณรับหน้าที่พิธีกรจับฉลากปีใหม่ ล้วงรางวัลใหญ่สกู๊ตเตอร์ไฟฟ้าขึ้นมา แล้วชื่อบนใบฉลากคือชื่อคุณเป็นปีที่สามติดกัน พอเทกล่องดู กลับเจอฉลากชื่อคุณเกือบสี่สิบใบในลายมือที่ไม่รู้จัก | As New Year MC you draw the grand-prize scooter—and read your own name a third year straight. Dumping the box reveals nearly forty tickets in an unknown hand.",
    "wild",
    "s04-office-startup",
    cast=[
        cast(
            P,
            "คุณประไพ ฝ่ายจัดงาน | Khun Prapai, Event Chair",
            "character.gen-f9ab95",
            "เอ็มดีรุ่นใหญ่ผู้จัดงานปีใหม่มาสิบแปดปี ถือคติความยุติธรรมต้องเห็นชัดต่อหน้าทุกคน | Veteran MD who has run eighteen New Year parties. Insists justice must be seen by all",
            "ปีแรกกับปีที่สองเธอก็แอบสงสัย แต่ปีนี้เธอตั้งใจจะเปิดกล่องตรวจเอง | Suspected you years one and two; tonight she came ready to dump the box",
        ),
        cast(
            O,
            "โอ๊ต กรรมการจัดงาน | Oat from Party Committee",
            "cast.classroom-r301.captain-joke.neutral",
            "คนพับฉลากและเปิดดรัมโรล รีบกดซาวด์เอฟเฟกต์ผิดทุกจังหวะเพราะตื่นเต้น | Ticket folder and drumroll operator. Hits the wrong sound cue whenever nervous",
            "เผลอทิ้งกล่องฉลากไว้หน้าห้องแม่บ้านยี่สิบนาทีตอนไปขนน้ำแข็ง | Left the raffle box by the cleaner’s closet for twenty minutes while hauling ice",
        ),
        cast(
            N,
            "น้ำ ฝ่ายจัดซื้อ | Nam from Procurement",
            "avatar.f3-scholar",
            "ตรวจใบเสร็จละเอียดระดับจุลทรรศน์ พกแว่นขยายมางานเลี้ยงปีใหม่จริงๆ | Audits receipts under a microscope. Literally brought a magnifier to the New Year party",
            "อยากได้สกู๊ตเตอร์ไฟฟ้าไปขี่จากปากซอยเข้าบ้านเพราะเดินไกลทุกเช้า | Desperately wants the scooter for her long walk from the main road every morning",
        ),
        cast(
            W,
            "คุณวันวิสา | Wanwisa, the director",
            "character.shark-legal",
            "ผู้อำนวยการที่เพิ่งกลับจากทะเล ใส่ชุดราตรีแต่ยังพกรองเท้าแตะไว้ในกระเป๋า | The director back from the sea. Wearing evening dress with sandals stashed in her bag",
            "รู้ทันทีว่าลายมือบนฉลากไม่ใช่ลายมือคุณ เพราะเธออ่านลายเซ็นใบลาคุณบ่อยที่สุด | Knows immediately the handwriting isn’t yours—she reads your leave forms all the time",
        ),
        cast(
            A,
            "หัวหน้าอนันต์ | Anan, the boss",
            "character.gen-4c5c4c",
            "หัวหน้าใจดีที่ยังเอาต้นไม้พลาสติกมาตั้งบนโต๊ะงานเลี้ยงด้วย | Kind boss who brought the office plastic plant to the banquet table",
            "จำปากกาลูกลื่นสีน้ำเงินหัวเล็กของป้าแดงได้จากสมุดเซ็นเวร | Recognizes Auntie Daeng’s fine blue pen from the cleaning logbook",
        ),
        cast(
            D,
            "ป้าแดง แม่บ้านตึก | Auntie Daeng the Cleaner",
            "cast.case.janitor.neutral",
            "แม่บ้านเงียบๆ ที่คอยเก็บแก้วและกวาดเศษกระดาษหลังงานเลี้ยงทุกปี | Quiet cleaner who sweeps confetti and gathers cups after every party",
            "เป็นคนเขียนฉลากสามสิบแปดใบใส่กล่องเพื่อตอบแทนคืนฝนตกเมื่อสามปีก่อนที่คุณลืมไปแล้ว | Wrote thirty-eight tickets to repay a rainy night three years ago that you forgot",
        ),
    ],
    follows=after(
        "s04-wfh-beach-boss-same-flight",
        "ทำงานจากหาด | Working from the Beach",
        5,
        (
            "next-week",
            "อาทิตย์หน้า | Next Week",
            [
                L(
                    None,
                    "กลับจากทะเลพร้อมรองเท้าแตะเปื้อนทราย คุณวันวิสาประกาศตัดตารางงานเลี้ยงปีใหม่เหลือแค่วงข้าวกับจับฉลาก รางวัลใหญ่มีชิ้นเดียวคือสกู๊ตเตอร์ไฟฟ้า | Back from the sea with sandy sandals, Wanwisa trimmed the New Year party down to dinner and one raffle. Grand prize: a single electric scooter.",
                    "mood:clear music:festival shot:pan",
                ),
            ],
        ),
        (
            "same-sunset",
            "ออฟฟิศริมหาด | The Office on the Beach",
            [
                L(
                    None,
                    "หลังจากทริปทะเลของทั้งบริษัท งบงานปีใหม่เลยเหลือพอแค่ห้องจัดเลี้ยงโรงแรมกับสกู๊ตเตอร์ไฟฟ้าหนึ่งคัน และทุกคนลงมติให้คุณเป็นพิธีกรอีกปี | After the whole firm’s beach trip, the New Year budget stretched only to a ballroom and one electric scooter. Everyone voted you MC again.",
                    "mood:clear music:festival shot:pan",
                ),
            ],
        ),
        (
            "chairman-shower",
            "ท่านประธานก็อาบน้ำ | The Chairman’s in the Shower",
            [
                L(
                    None,
                    "ท่านประธานบริจาคสกู๊ตเตอร์ไฟฟ้าเป็นรางวัลใหญ่แลกกับการที่ไม่มีใครพูดถึงกางเกงลายสับปะรดอีก แล้วส่งไมค์พิธีกรใส่มือคุณ | The chairman donated an electric scooter so nobody would mention his pineapple trunks again, and handed you the MC mic.",
                    "mood:clear music:playful shot:pan",
                ),
            ],
        ),
        (
            "hat-overboard",
            "หุ่นไล่กาดีเด่น | Scarecrow of the Year",
            [
                L(
                    None,
                    "คุณวันวิสากลับมาทำงานพร้อมรอยยิ้มแปลกใหม่และหมวกใบใหญ่ที่แขวนไว้หลังเก้าอี้ คืนงานปีใหม่เธอให้คุณเป็นพิธีกรจับรางวัลใหญ่ | Wanwisa returned with a new smile and a giant hat hung on her chair. At the New Year banquet she put you onstage to draw the grand prize.",
                    "mood:clear music:playful shot:hand",
                ),
            ],
        ),
        (
            "efficient-rest",
            "พักผ่อนเสร็จสิ้น | Holiday Completed",
            [
                L(
                    None,
                    "ทุกคนกลับมานั่งโต๊ะเดิมหลังพักร้อนสั้นๆ งานปีใหม่จัดอย่างเรียบง่ายในโรงแรม และคุณก็ขึ้นเวทีจับฉลากเป็นปีที่สามติดต่อกัน | Everyone returned to their desks after the brief break. The New Year party is modest, and you take the raffle mic for a third year running.",
                    "mood:evening music:quiet shot:pan",
                ),
            ],
        ),
        [
            L(
                None,
                "งานเลี้ยงปีใหม่บริษัท ห้องจัดเลี้ยงเต็มไปด้วยเสียงหัวเราะ คุณถือไมค์ล้วงกล่องรางวัลใหญ่เป็นปีที่สามติดกัน | Company New Year banquet. The ballroom buzzes as you reach into the grand-prize drum for the third year running.",
                "mood:clear music:festival shot:pan",
            ),
        ],
    ),
    meters=[
        meter(
            "alibi",
            "พิสูจน์ความบริสุทธิ์ | Clearing your name",
            -1,
            6,
            "clue",
            "ขึ้นเมื่อหาหลักฐานได้ว่าคุณไม่ได้โกง | Rises when you prove you did not rig the box",
        ),
        meter(
            "grace",
            "หัวใจของคนเขียน | Finding the heart",
            -1,
            6,
            "heart",
            "ขึ้นเมื่อเข้าใจว่าทำไมใครสักคนอยากให้คุณชนะ | Rises when you understand why someone wanted you to win",
        ),
    ],
    scenes=[
        scene(
            "third-draw",
            "ปีที่สามติดกัน | Three years running",
            "hotel-lobby",
            [
                L(
                    None,
                    "โอ๊ตตีกลองรัว คุณล้วงมือลงกล่องใส คลี่กระดาษสีขาวออกแล้วชะงัก เสียงทั้งห้องเงียบกริบ | Oat hits the drumroll. You reach into the raffle box, unfold a slip, and freeze. The ballroom goes dead silent.",
                    "cut:curtain mood:clear music:festival shot:closer sfx:drumroll+ fx:freeze",
                    card="งานเลี้ยงปีใหม่ 21:15 น. | New Year Banquet, 9:15 PM",
                ),
                L(
                    "you",
                    "(อ่านเสียงแผ่วออกไมค์) ...รางวัลใหญ่สกู๊ตเตอร์ไฟฟ้า ได้แก่... ชื่อฉันเอง | (softly into the mic) ...Grand prize electric scooter goes to... my own name.",
                    "voice:nervous gap:long",
                ),
                L(
                    O,
                    "(รีบกดเอฟเฟกต์แต่ดันกดผิดปุ่ม) แปร๋นนน—เอ๊ย โทษครับ กดเสียงแตรผิด! | (smashes the wrong button) Sad trombone—oops, wrong button!",
                    "voice:scared stand:ally-oat=left sfx:trombone",
                    "shocked-rage",
                ),
                L(
                    N,
                    "(ลุกขึ้นชูแว่นขยาย) สามปีซ้อนแล้วนะคะ! ปีแรกหม้อทอด ปีที่สองทีวี ปีนี้สกู๊ตเตอร์! ขอเปิดกล่องตรวจเดี๋ยวนี้ค่ะ! | (stands up waving a magnifier) Three years straight! Air fryer, TV, now a scooter! Open the box right now!",
                    "voice:angry stand:gossip-nam=right,ally-oat=left",
                    "shocked-rage",
                ),
                L(
                    P,
                    "(เดินขึ้นเวทีเทกล่องลงบนโต๊ะ) โอ๊ย... ชื่อคุณกองอยู่ตรงนี้สามสิบแปดใบ! เหมือนกันเป๊ะทุกใบเลย! | (marches onstage and dumps the box) Good heavens... thirty-eight slips with your name! All in the same neat hand!",
                    "voice:stern stand:md-prapai=centre gap:long shot:cuts fx:knock",
                    "shocked-rage",
                    moves=[
                        move(
                            P,
                            (0, 82, 0, 100, 0, "neutral"),
                            (0.6, 50, 0, 108, 0, "shocked-rage"),
                        )
                    ],
                ),
                L(
                    W,
                    "(ลุกขึ้นยืนจากโต๊ะผู้บริหาร มองกองกระดาษนิ่งๆ) เดี๋ยวก่อนนะคะคุณประไพ อย่าเพิ่งตัดสิน ขอฉันดูลายมือบนใบนั้นก่อน | (rises from the executive table, studying the pile) Hold on, Prapai. Don’t rush judgment—let me see that handwriting first.",
                    "voice:calm stand:boss-wanna=left,md-prapai=centre",
                    "neutral",
                ),
                L(
                    A,
                    "(ชะโงกหน้ามาดูด้วย) จริงด้วยครับ ใบนี้เขียนชื่อเล่นกับนามสกุลเต็มยศครบทุกตัวอักษรเลย ขนาดเจ้าตัวยังขี้เกียจเขียนขนาดนี้ | (leans in) True—full first and last name written neatly on every slip. Even they are too lazy to write that nicely.",
                    "voice:playful stand:boss-anan=right,md-prapai=centre",
                    "roast-laugh",
                ),
            ],
            ask(
                "กระดาษสามสิบแปดใบเขียนชื่อคุณด้วยปากกาลูกลื่นสีน้ำเงินตัวเล็กเป็นระเบียบ ทั้งห้องจ้องคุณเป็นตาเดียว | Thirty-eight slips bear your name in neat tiny blue ballpoint. Every eye locks onto you.",
                [
                    opt(
                        "show-my-handwriting",
                        "เทียบลายมือได้เลย! ลายมือฉันอย่างกับไก่เขี่ย ไม่มีทางเขียนสวยขนาดนี้! | Compare handwriting! Mine looks like chicken scratch—I could never write this neatly!",
                        R(
                            W,
                            "(หยิบใบฉลากขึ้นมาส่อง) ยืนยันค่ะ ลายมือคุณอ่านไม่ออกกว่านี้เยอะมาก ใบลาป่วยครั้งก่อนฉันแกะอยู่สิบนาที | (inspects a slip) Confirmed. Your handwriting is far worse—your last sick note took me ten minutes.",
                            "roast-laugh",
                        ),
                        "hall-quiet",
                        tone="honest",
                        alibi=3,
                    ),
                    opt(
                        "forfeit-now",
                        "ขอสละสิทธิ์จับใหม่เดี๋ยวนี้เลย แต่ขอเวลาสิบนาทีหาว่าใครแกล้งยัดชื่อฉัน! | Forfeit and redraw right now—just give me ten minutes to find who stuffed it!",
                        R(
                            P,
                            "ยุติธรรมดีค่ะ ฉันให้สิบห้านาทีก่อนจับใหม่ ไม่งั้นเรื่องนี้จะค้างคาไปทั้งปี | Fair. Fifteen minutes before we redraw, or this hangs over everyone all year.",
                            "neutral",
                        ),
                        "hall-quiet",
                        tone="bold",
                        alibi=2,
                        grace=2,
                    ),
                    opt(
                        "blame-fanclub",
                        "บางทีอาจจะมีแฟนคลับลับๆ อยากเห็นฉันขี่สกู๊ตเตอร์ไปซื้อแตงโมปั่นก็ได้นะ | Maybe I have a secret fan club who want to see me ride a scooter for watermelon shakes",
                        R(
                            N,
                            "แฟนคลับเขียนด้วยปากการุ่นเดียวกับใบเบิกของออฟฟิศเลยนะคะ! น่าสงสัยมาก! | A fan club using standard office ballpoints? Highly suspicious!",
                            "shocked-rage",
                        ),
                        "oat-booth",
                        tone="playful",
                        alibi=1,
                    ),
                ],
                to=P,
                believed=out(
                    "hall-quiet",
                    R(
                        P,
                        "ฉันเชื่อว่าคุณคงไม่โง่เขียนชื่อตัวเองตั้งสามสิบแปดใบหรอกค่ะ แต่ต้องหาตัวคนเขียนให้เจอ | Nobody is silly enough to write their own name thirty-eight times. Find who did.",
                        "neutral",
                    ),
                    alibi=3,
                ),
                doubted=out(
                    "oat-booth",
                    R(
                        P,
                        "คุณเป็นคนถือกล่องไว้ข้างเวทีนะคะ ถ้าไม่พิสูจน์ให้ชัด ฉันต้องบันทึกเรื่องนี้ | You stood beside the drum all night. Prove it or I log it.",
                        "shocked-rage",
                    ),
                    alibi=1,
                ),
            ),
            things=[
                thing(
                    "blue-ticket",
                    "ticket-stub",
                    "ฉลากลายมือปริศนา | Ticket in unknown hand",
                    "กระดาษฉีกจากสมุดบัญชีเก่า เขียนชื่อคุณตัวบรรจง มุมกระดาษมีรอยพับสามทบเหมือนกันหมด และมีกลิ่นแป้งเย็นอ่อนๆ | Torn from an old notebook, your name written carefully in tiny neat script, folded three times, faint scent of cooling powder",
                    81,
                    93,
                    10,
                    as_="paper",
                    act="smell",
                ),
            ],
        ),
        scene(
            "ballot-audit",
            "กองฉลากสามสิบแปดใบ | Thirty-eight slips",
            "hotel-lobby",
            [
                L(
                    None,
                    "ข้างเวที คุณวันวิสา หัวหน้าอนันต์ โอ๊ต และน้ำ มุงดูฉลากสามสิบแปดใบบนโต๊ะกลม | Offstage, Wanwisa, Anan, Oat, and Nam gather around the pile of thirty-eight slips.",
                    "cut:blinds music:mystery shot:pan",
                ),
                L(
                    O,
                    "(หน้าจ๋อย) ผมสารภาพก็ได้... ตอนสองทุ่มผมวางกล่องไว้หน้าห้องแม่บ้านยี่สิบนาทีเพื่อไปช่วยขนน้ำแข็ง | (hangs his head) Confessing: at eight I left the box outside the cleaner’s room for twenty minutes to haul ice.",
                    "voice:nervous stand:ally-oat=left",
                    "facepalm-done",
                ),
                L(
                    A,
                    "(หยิบใบฉลากขึ้นมาเพ่ง) เดี๋ยวนะครับ ลายมือตัวเล็กๆ ม้วนหัวกลมแบบนี้... ผมเคยเห็นในสมุดเซ็นเวรทำความสะอาดชั้นสิบสองครับ | (squints at a slip) Wait... tiny neat letters with round loops... I’ve seen this hand in the floor-12 cleaning log.",
                    "voice:curious stand:boss-anan=right,ally-oat=left",
                    "neutral",
                ),
                L(
                    W,
                    "(มองไปยังมุมห้องที่ป้าแดงกำลังก้มเก็บเศษริบบิ้นเงียบๆ) ป้าแดงเหรอคะ... ทำไมป้าแดงถึงอยากให้คุณได้สกู๊ตเตอร์ขนาดนั้น | (glances toward the corner where Auntie Daeng quietly sweeps ribbon) Auntie Daeng? Why would she want you to win so badly?",
                    "voice:soft stand:boss-wanna=centre gap:long",
                    "neutral",
                ),
                L(
                    N,
                    "(ยกแว่นขยายส่องรอยหมึกสีน้ำเงินอีกที) ไม่ใช่แค่สามสิบแปดใบนะคะ ดูขอบกระดาษสิ มีคำว่า 'ปีที่ 3' จางๆ ด้วย! | (raises her magnifier again) Not just thirty-eight slips—look at the corner, faintly pencilled 'Year 3'!",
                    "voice:excited stand:gossip-nam=left,boss-wanna=centre",
                    "shocked-rage",
                ),
                L(
                    "you",
                    "(ขมวดคิ้วมองฉลากในมือ) ปีที่ 3... แปลว่าสองปีก่อนก็คนเดียวกันเหรอ | (frowns at the slip) Year 3... meaning the last two years were the same person?",
                    "voice:curious gap:quick",
                ),
            ],
            ask(
                "น้ำจดจ่อจะเดินไปซักป้าแดงทันที ส่วนอนันต์เสนอให้เช็กสมุดเวรกับกล้องวงจรปิดก่อน | Nam wants to confront Daeng immediately; Anan suggests checking the cleaning log first.",
                [
                    opt(
                        "stop-nam-check-log",
                        "อย่ารุมป้าแกเลย เดี๋ยวฉันไปดูสมุดเซ็นเวรกับหัวหน้าอนันต์ก่อน | Don’t crowd her. Let me check the cleaning log with Anan first",
                        R(
                            A,
                            "ดีครับ ถ้ารีบไปถามกลางห้องจัดเลี้ยง ป้าแดงคงตกใจแย่ | Good call. Questioning her in the ballroom would frighten her.",
                            "neutral",
                        ),
                        "fork-logbook",
                        tone="kind",
                        grace=3,
                        alibi=1,
                    ),
                    opt(
                        "talk-daeng-soft",
                        "ฉันเดินไปช่วยป้าแดงเก็บของหลังห้องเอง คุยกันเงียบๆ สองคน | I’ll go help Auntie Daeng clear cups backstage and talk quietly",
                        R(
                            W,
                            "ดีค่ะ ฉันจะช่วยดึงคุณน้ำไว้ตรงนี้ก่อน สิบนาทีนะคะ | Good. I’ll keep Nam busy here. Ten minutes.",
                            "neutral",
                        ),
                        "fork-backstage",
                        tone="sweet",
                        grace=3,
                    ),
                    opt(
                        "check-nam-motive",
                        "เดี๋ยวนะ น้ำ พกแว่นขยายมางานเลี้ยงทำไม หรือน้ำเองที่อยากได้สกู๊ตเตอร์ | Hold on, Nam—why bring a magnifier to a banquet? Are you eyeing that scooter?",
                        R(
                            N,
                            "(หน้าแดง) ก็บ้านฉันอยู่ในซอยลึก! เดินตากแดดทุกเช้า แต่ฉันไม่โกงใครแน่นอนค่ะ! | (blushes) My lane is two kilometres deep! I walk in the sun daily—but I’d never cheat!",
                            "shocked-rage",
                        ),
                        "fork-logbook",
                        tone="playful",
                        alibi=2,
                    ),
                ],
            ),
            things=[
                thing(
                    "nam-glass",
                    "magnifier",
                    "แว่นขยายของคุณน้ำ | Nam’s magnifier",
                    "ส่องดูรอยพับบนฉลากทั้ง 38 ใบ มีรอยนิ้วมือเปื้อนผงซักฟอกอ่อนๆ กับวันที่เขียนจางๆ ที่ขอบหลัง: 'ปีที่ 3' | Under the lens, faint detergent dust and tiny pencil notes on the back edge: 'Year 3'",
                    18,
                    93,
                    9,
                    act="look",
                ),
            ],
        ),
        scene(
            "fork-logbook",
            "สมุดเวรชั้นสิบสอง | The cleaning log",
            "karaoke",
            [
                L(
                    None,
                    "ในห้องเก็บของข้างห้องคาราโอเกะ หัวหน้าอนันต์เปิดสมุดเซ็นเวรเก่าสามปีก่อน ลายมือตรงกับฉลากทุกตัวอักษร | In the service alcove by the karaoke room, Anan opens the three-year-old cleaning log. Every loop matches the tickets.",
                    "cut:wipe music:quiet shot:closer",
                ),
                L(
                    A,
                    "(พลิกไปหน้าวันที่ 12 พฤศจิกายน สามปีก่อน) ดูหมายเหตุตรงนี้สิครับ 'ลื่นล้มหน้าล็อบบี้ ยาตกหมด น้องแผนกไอทีช่วยเก็บจนเปียกทั้งตัว แล้วนั่งแท็กซี่ไปซื้อยาใหม่ให้ ไม่ยอมรับเงินคืน' | (turns to November 12, three years ago) Look at this margin note: 'Slipped in lobby, pills scattered. Young staff got soaked picking up every one and rode by taxi to replace them, refused repayment.'",
                    "voice:soft stand:boss-anan=centre gap:long",
                    "neutral",
                ),
                L(
                    "you",
                    "(นิ่งไป ค่อยๆ นึกออก) ...คืนฝนตกวันศุกร์ที่ฉันต้องใส่เสื้อเปียกกลับบ้าน... ฉันลืมไปแล้วนะเนี่ย | (slowly remembers) ...That pouring Friday I rode home soaked... I completely forgot.",
                    "voice:soft gap:long shot:hand",
                ),
                L(
                    A,
                    "คุณลืม แต่ป้าแดงจดไว้ทุกปีเลยครับ ดูหน้าหลังสิ มีรายชื่อรางวัลที่ป้าลุ้นให้คุณได้ทุกปีเลย | You forgot. Auntie Daeng kept a note every year. Look at the back page—every prize she wished you would win.",
                    "voice:warm gap:long",
                    "roast-laugh",
                ),
            ],
            ask(
                "คุณเพิ่งจำคืนฝนตกนั้นได้ อนันต์ปิดสมุดลงอย่างเบามือ | That rainy night rushes back. Anan closes the log gently.",
                [
                    opt(
                        "go-find-daeng",
                        "ไปหาป้าแดงกันเถอะ อย่าให้ป้าโดนใครดุเด็ดขาด | Let’s find Auntie Daeng—nobody is scolding her tonight",
                        R(
                            A,
                            "ผมเดินไปด้วยครับ เรื่องนี้ต้องจบให้สวยที่สุด | Right behind you. Let’s end this properly.",
                            "roast-laugh",
                        ),
                        "kitchen-whisper",
                        tone="sweet",
                        grace=4,
                    ),
                    opt(
                        "keep-log-proof",
                        "พกสมุดเวรไปด้วย เผื่อคุณประไพขอดูหลักฐาน แต่จะขอคุยกับป้าแดงก่อน | Bring the log in case Prapai demands proof, after I speak with Daeng first",
                        R(
                            A,
                            "รอบคอบดีครับ ทั้งความจริงทั้งน้ำใจไม่ตกหล่น | Careful and kind. Both truth and grace covered.",
                            "neutral",
                        ),
                        "kitchen-whisper",
                        tone="honest",
                        alibi=2,
                        grace=2,
                    ),
                    opt(
                        "take-blame-myself",
                        "หรือฉันจะยอมรับผิดแทนป้าแกไปเลยดี ป้าจะได้ไม่โดนตำหนิเรื่องงาน | What if I take the blame myself so her job isn’t put at risk?",
                        R(
                            A,
                            "ใจหล่อมากครับ แต่คุณประไพกับคุณวันวิสาไม่ได้ใจร้ายขนาดนั้น คุยความจริงเถอะ | Noble, but Prapai and Wanwisa aren’t cruel. Try the truth first.",
                            "neutral",
                        ),
                        "kitchen-whisper",
                        tone="bold",
                        grace=3,
                    ),
                ],
            ),
            things=[
                thing(
                    "cleaning-log",
                    "notebook",
                    "สมุดเซ็นเวรสามปีก่อน | Three-year-old logbook",
                    "ด้านหลังสมุดเขียนว่า: 'ปีแรกได้หม้อทอดขอให้กินของร้อน ปีสองได้ทีวีขอให้หายเหงา ปีสามขอให้ได้รถขี่กลับบ้านไม่ต้องตากฝน' | Back page: 'Year 1 fryer for hot meals. Year 2 TV so you aren’t lonely. Year 3 a ride home out of the rain.'",
                    80,
                    93,
                    10,
                    as_="paper",
                    act="read",
                ),
            ],
        ),
        scene(
            "kitchen-whisper",
            "หน้าห้องเก็บแก้ว | Outside the pantry",
            "karaoke",
            [
                L(
                    None,
                    "คุณกับหัวหน้าอนันต์เดินเลาะหลังม่านมาเจอป้าแดงกำลังพับถุงพลาสติกเงียบๆ อยู่ข้างรถเข็นทำความสะอาด | You and Anan slip behind the curtain to find Auntie Daeng quietly folding bags beside her cleaning cart.",
                    "cut:wipe music:quiet shot:pan",
                ),
                L(
                    D,
                    "(ชะงักมือเมื่อเห็นสมุดเวรในมืออนันต์) คุณ... ป้าขอโทษนะ ป้าแค่อยากให้คุณได้สกู๊ตเตอร์ขี่กลับบ้าน ไม่ต้องเปียกฝนเหมือนคืนนั้น | (freezes at sight of the logbook) I’m sorry... I only wanted you riding home dry, never soaked like that night.",
                    "voice:shaky stand:cleaner-daeng=centre gap:long",
                    "facepalm-done",
                ),
                L(
                    "you",
                    "ป้าแดงไม่ต้องขอโทษเลย ฉันจำคืนฝนตกนั้นได้แล้ว และขอบคุณที่ป้าจำกันได้มาตั้งสามปี | Don’t apologize, Auntie Daeng. I remember that rainy night—and thank you for remembering me for three years.",
                    "voice:warm gap:long",
                ),
                L(
                    A,
                    "(ยิ้มตาหยี) แต่ปีหน้าไม่ต้องเขียนสามสิบแปดใบแล้วนะครับป้า เขียนใบเดียวพอ เดี๋ยวผมช่วยลุ้น | (smiles warmly) Next year just write one slip, Auntie—not thirty-eight. I’ll cheer with you.",
                    "voice:warm stand:boss-anan=left,cleaner-daeng=right",
                    "roast-laugh",
                ),
            ],
            go("daeng-talk"),
        ),
        scene(
            "fork-backstage",
            "หลังม่านเก็บแก้ว | Behind the curtain",
            "karaoke",
            [
                L(
                    None,
                    "หลังฉากห้องคาราโอเกะ ป้าแดงกำลังพับถุงพลาสติกอย่างเงียบๆ มือเธอชะงักเมื่อเห็นคุณถือฉลากสีขาวเดินเข้ามา | Behind the karaoke curtain, Auntie Daeng folds plastic bags quietly. Her hands freeze when she sees the white slip in yours.",
                    "cut:black mood:night music:quiet shot:pull",
                ),
                L(
                    D,
                    "(รีบเช็ดมือกับผ้ากันเปื้อน เสียงสั่น) คุณ... ป้าขอโทษนะ ป้าแค่เขียนใส่ไปไม่กี่ใบเอง ไม่นึกว่าจะเทกล่องออกมาดู ป้าไม่ให้คุณเดือดร้อนนะ เดี๋ยวป้าเดินไปบอกคุณประไพเอง | (wipes hands on apron, voice shaking) I’m sorry... I only meant to slip a few in. Never thought they’d dump the box. Don’t get in trouble—I’ll go tell Khun Prapai myself.",
                    "voice:shaky stand:cleaner-daeng=centre gap:long",
                    "shocked-rage",
                ),
                L(
                    "you",
                    "เดี๋ยวก่อนป้าแดง ไม่ต้องไปไหน... ทำไมป้าถึงเขียนชื่อฉันตั้งสามปีล่ะ | Wait, Auntie Daeng, stay... why did you put my name in for three years?",
                    "voice:soft gap:quick",
                ),
                L(
                    D,
                    "(ยิ้มเขินๆ น้ำตาคลอ) คุณจำไม่ได้เหรอ คืนฝนตกสามปีก่อนที่ป้าล้มหน้าล็อบบี้ ยาความดันป้ากลิ้งเต็มพื้น ทุกคนเดินข้ามหมด มีแต่คุณที่นั่งตากเสื้อเปียกช่วยเก็บทุกเม็ด แล้วนั่งรถไปซื้อใหม่ให้ป้า | (shy smile, eyes brimming) Don’t you remember? Rainy night three years back—I fell in the lobby, blood-pressure pills everywhere. Everyone walked past. You sat in a wet shirt picking up every pill and rode with me to replace them.",
                    "voice:warm shot:closer gap:long",
                    "facepalm-done",
                ),
            ],
            ask(
                "ป้าแดงก้มมองถุงยาในกระเป๋าผ้ากันเปื้อน กลัวว่าจะทำให้คุณเสียชื่อเสียง | Daeng stares at her apron pocket, terrified she ruined your night.",
                [
                    opt(
                        "hug-memory",
                        "ฉันจำได้แล้วป้า... แต่วันนี้ป้าห้ามโทษตัวเองนะ ขอบคุณที่จำกันได้มาตั้งสามปี | I remember now... don’t blame yourself tonight. Thank you for remembering for three years",
                        R(
                            D,
                            "(น้ำตาไหลพราก ยิ้มกว้าง) ป้าแค่อยากเห็นคุณได้ขี่รถดีๆ กลับบ้าน ไม่ต้องเดินตากฝนอีก | (tears spilling, beaming) I just wanted you riding home dry, never walking in the rain again.",
                            "roast-laugh",
                        ),
                        "pantry-tea",
                        tone="sweet",
                        grace=4,
                    ),
                    opt(
                        "ask-how-many",
                        "ว่าแต่ปีแรกกับปีที่สอง ป้าก็แอบหย่อนให้ด้วยใช่ไหมเนี่ย | Wait—did you stuff the box years one and two as well?",
                        R(
                            D,
                            "(หัวเราะเขิน) ปีแรกใส่สิบใบ ปีสองใส่ยี่สิบ ปีนี้กลัวไม่โดนเลยใส่สามสิบแปดใบจ้ะ | (sheepish laugh) Ten in year one, twenty in year two—this year I panicked and wrote thirty-eight.",
                            "roast-laugh",
                        ),
                        "pantry-tea",
                        tone="playful",
                        grace=2,
                        alibi=2,
                    ),
                    opt(
                        "plan-gentle-truth",
                        "ไม่ต้องกลัวนะ เดี๋ยวเราไปคุยกับคุณประไพด้วยกัน ไม่มีใครว่าป้าแน่นอน | Don’t worry. We’ll talk to Prapai together—nobody’s scolding you",
                        R(
                            D,
                            "ป้าขอเก็บขวดให้เรียบร้อยก่อนนะ จะได้ไม่เสียมารยาท | Let me tidy these bottles first so I look proper.",
                            "neutral",
                        ),
                        "pantry-tea",
                        tone="honest",
                        alibi=2,
                        grace=2,
                    ),
                ],
            ),
            things=[
                thing(
                    "apron-pen",
                    "pill-bottle",
                    "ปากกาน้ำเงินกับตลับยา | Blue pen and pill case",
                    "ปากกาลูกลื่นหัวเล็กเสียบคู่ตลับยาความดัน มีใบเสร็จร้านยาเมื่อสามปีก่อนพับเก็บไว้ข้างใน | Fine blue pen clipped to a pill case holding a folded three-year-old pharmacy receipt",
                    18,
                    93,
                    9,
                    act="open",
                ),
            ],
        ),
        scene(
            "pantry-tea",
            "น้ำอุ่นหลังเวที | Warm tea backstage",
            "karaoke",
            [
                L(
                    None,
                    "คุณรินน้ำอุ่นให้ป้าแดงหนึ่งแก้ว เธอกอดแก้วไว้ด้วยมือที่ยังอุ่นจากงานกวาดถู | You pour Auntie Daeng a warm cup of tea. She wraps both hands around it.",
                    "cut:none music:quiet shot:hand",
                ),
                L(
                    D,
                    "ตอนคุณช่วยเก็บยาคืนนั้น ป้าไม่มีเงินทอนให้คุณเลย คุณบอกว่าไม่เป็นไร ขอแค่ป้ากินยาครบก็พอ ป้าจำคำนั้นทุกวัน | That night you refused the taxi money and said just take your pills on time. I remembered every day.",
                    "voice:warm stand:cleaner-daeng=centre gap:long",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(ยิ้มเบาๆ) แล้วกินยาครบทุกวันหรือเปล่าล่ะป้า | (smiles softly) And have you been taking them on time?",
                    "voice:warm gap:quick",
                ),
                L(
                    D,
                    "ครบทุกเม็ดจ้ะ หมอยังชมเลยว่าความดันป้าดีขึ้นเยอะ | Every single one, dear. Doctor says my pressure is great now.",
                    "voice:happy gap:long",
                    "roast-laugh",
                ),
            ],
            go("daeng-talk"),
        ),
        scene(
            "daeng-talk",
            "สกู๊ตเตอร์ไฟฟ้าคันเดียว | One electric scooter",
            "karaoke",
            [
                L(
                    None,
                    "คุณวันวิสากับคุณประไพเดินเข้ามาหลังฉากเงียบๆ ได้ยินเรื่องคืนฝนตกครบทุกคำ | Wanwisa and Prapai step quietly behind the curtain, having caught every word of the rainy night.",
                    "cut:none mood:night music:quiet shot:pan sfx:steps-",
                ),
                L(
                    P,
                    "(ยืนนิ่งไปนาน ก่อนถอนหายใจยิ้มๆ) สิบแปดปีที่ฉันจัดงานปีใหม่มา ไม่เคยเจอคดีโกงฉลากที่ฟังแล้วอยากร้องไห้แบบนี้เลยค่ะ | (stands still a long beat, then exhales with a smile) Eighteen years of New Year raffles, and I’ve never heard a rigging case that made me want to cry.",
                    "voice:warm stand:md-prapai=left,cleaner-daeng=right gap:long",
                    "roast-laugh",
                ),
                L(
                    W,
                    "(กอดอกทำหน้าดุแต่ตามีรอยยิ้ม) กฎคือกฎค่ะ จับใหม่ต้องจับใหม่... แต่ฉันขอถามนิดนึง ทำไมป้าแดงไม่มีชื่อในกล่องฉลากเลยคะ | (folds arms sternly, eyes smiling) Rules are rules—we must redraw. One question first: why wasn’t Auntie Daeng’s own name in the box?",
                    "voice:serious stand:boss-wanna=centre gap:long",
                    "neutral",
                ),
                L(
                    D,
                    "ป้าเป็นแม่บ้านจ้างช่วงจ้ะ ไม่ใช่พนักงานประจำ ป้าแค่มาช่วยกวาดก็ดีใจแล้ว | I’m outsourced cleaning staff, dear. Not on the company list. Happy just to sweep up.",
                    "voice:soft gap:long",
                    "facepalm-done",
                ),
                L(
                    A,
                    "(ก้าวเข้ามาข้างป้าแดง) แต่ทุกเช้าที่พวกเรามาถึง โต๊ะสะอาด กาแฟพร้อม น้ำแข็งเต็ม ล้วนฝีมือป้าแดงกับทีมแม่บ้านนะครับ | (steps beside Daeng) Yet every morning our desks are clean and coffee ready because of Auntie Daeng and her team.",
                    "voice:warm stand:boss-anan=left,cleaner-daeng=right",
                    "neutral",
                ),
                L(
                    O,
                    "(แอบโผล่หน้ามาจากหลังม่าน) ผมเตรียมกระดาษฉลากใหม่ไว้ครบแล้วครับ ถ้าเพิ่มชื่อพี่ๆ แม่บ้านด้วย ใช้เวลาสองนาทีเสร็จ! | (peeks through the curtain) Blank slips ready! Adding the cleaning team takes two minutes flat!",
                    "voice:excited stand:ally-oat=far-left",
                    "roast-laugh",
                ),
            ],
            ask(
                "ห้องจัดเลี้ยงข้างนอกเริ่มนับถอยหลังสิบห้านาที คุณประไพหันมาถามความเห็นคุณในฐานะพิธีกร | Out in the ballroom the fifteen-minute timer winds down. Prapai asks your call as MC.",
                [
                    opt(
                        "put-daeng-in-box",
                        "จับใหม่แบบยุติธรรม แต่ขอใส่ชื่อป้าแดงและพี่ๆ แม่บ้าน รปภ. ลงกล่องด้วย! | Redraw fairly—and add Auntie Daeng plus all cleaners and guards to the box!",
                        R(
                            W,
                            "(ดีดนิ้ว) อนุมัติเดี๋ยวนี้เลยค่ะ! งบโบนัสผู้อำนวยการฉันสมทบสกู๊ตเตอร์อีกคันด้วย! | (snaps fingers) Approved on the spot! My director budget adds a second scooter too!",
                            "roast-laugh",
                        ),
                        "ticket-pocket",
                        tone="sweet",
                        grace=4,
                        alibi=2,
                    ),
                    opt(
                        "give-nam-chance",
                        "เอาฉลากซ้ำออกให้หมด เหลือคนละใบ แล้วให้น้ำเป็นคนจับรางวัลเอง! | Clear duplicates, leave one per person, and let Nam draw the winner!",
                        R(
                            P,
                            "โปร่งใสที่สุดในประวัติศาสตร์บริษัทค่ะ โอ๊ต เตรียมดรัมโรลรอบใหม่! | Most transparent draw in company history. Oat, queue a fresh drumroll!",
                            "roast-laugh",
                        ),
                        "exit-rain",
                        tone="honest",
                        alibi=4,
                    ),
                    opt(
                        "protect-daeng-story",
                        "อย่าประกาศชื่อป้าแดง บอกข้างนอกแค่ว่าเครื่องพิมพ์ค้าง แล้วจับใหม่เงียบๆ | Don’t name Daeng—tell everyone the printer jammed duplicates and redraw",
                        R(
                            D,
                            "(บีบมือคุณแน่น) ขอบใจนะลูก... ขอบใจจริงๆ | (squeezes your hand tightly) Thank you, dear... truly.",
                            "roast-laugh",
                        ),
                        "ticket-pocket",
                        tone="kind",
                        grace=3,
                        alibi=1,
                    ),
                ],
                to=P,
                believed=out(
                    "ticket-pocket",
                    R(
                        P,
                        "ฉันภูมิใจที่ให้คุณถือไมค์คืนนี้นะคะ ขึ้นเวทีกันเถอะ | Proud I handed you the mic tonight. Back onstage.",
                        "roast-laugh",
                    ),
                    alibi=2,
                    grace=2,
                ),
                doubted=out(
                    "exit-rain",
                    R(
                        P,
                        "ตกลงค่ะ แต่คราวนี้ให้ฝ่ายจัดซื้อตรวจกล่องต่อหน้าทุกคนก่อนจับนะคะ | Agreed—and Procurement inspects the box live first.",
                        "neutral",
                    ),
                    alibi=2,
                ),
            ),
        ),
        scene(
            "redraw-stage",
            "จับใหม่ต่อหน้าทุกคน | The live redraw",
            "hotel-lobby",
            [
                L(
                    None,
                    "ไฟเวทีเปิดสว่าง น้ำส่องแว่นขยายตรวจกล่องฉลากใหม่ทุกใบต่อหน้าคนทั้งห้อง โอ๊ตเตรียมกดปุ่มซาวด์ด้วยมือสั่นๆ | Stage lights blaze. Nam inspects every slip in the fresh box with her magnifier as Oat hovers over the soundboard.",
                    "cut:doors mood:clear music:festival shot:rise sfx:drumroll-",
                    card="21:35 น. · จับรางวัลใหญ่รอบใหม่ | 9:35 PM · Fresh Grand Draw",
                ),
                L(
                    N,
                    "ตรวจสอบแล้วค่ะ! หนึ่งคนหนึ่งใบ ไม่มีซ้ำ ไม่มีลายมือแอบแฝง! จับได้ค่ะ! | Audited! One ticket per person, zero duplicates! Ready to draw!",
                    "voice:excited stand:gossip-nam=left",
                    "roast-laugh",
                ),
                L(
                    W,
                    "(ยิ้มจับไมค์อีกตัว) และปีนี้บริษัทขอเพิ่มชื่อพี่ๆ แม่บ้านกับรปภ. ที่ดูแลตึกเรามาตลอดปีลงกล่องด้วยค่ะ | (smiles into a second mic) And tonight we’re adding the cleaners and guards who care for our building all year.",
                    "voice:warm stand:boss-wanna=right,gossip-nam=left sfx:applause+",
                    "roast-laugh",
                ),
                L(
                    O,
                    "เชิญล้วงเลยครับ! รอบนี้ผมกดปุ่มแตรถูกอันแน่นอน! | Reach in! I promise I’ll hit the fanfare button this time!",
                    "voice:excited stand:ally-oat=centre",
                    "roast-laugh",
                ),
                L(
                    P,
                    "(ยิ้มกว้างให้คนทั้งห้อง) เอาล่ะค่ะ รอบนี้โปร่งใสที่สุดในประวัติศาสตร์สิบแปดปี ใครพร้อมลุ้นแล้วปรบมือดังๆ ค่ะ! | (beams at the ballroom) Most transparent draw in eighteen years. Let’s hear a hand!",
                    "voice:happy stand:md-prapai=right sfx:applause-",
                    "roast-laugh",
                ),
                L(
                    A,
                    "(ชูต้นไม้พลาสติกขึ้นเชียร์จากโต๊ะหน้า) ลุ้นยิ่งกว่าบอลศิษย์เก่าอีกครับ! | (lifts the plastic plant from the front table) Tenser than alumni football!",
                    "voice:excited stand:boss-anan=left",
                    "roast-laugh",
                ),
                L(
                    W,
                    "(ยิ้มให้คุณ) ไม่ว่าจะจับได้ชื่อใคร คืนนี้บริษัทเราชนะตั้งแต่เปิดกล่องแล้วค่ะ | (smiles at you) Whoever’s name comes out, this company already won the moment we opened that box.",
                    "voice:warm stand:boss-wanna=right,boss-anan=left",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(สูดหายใจลึกก่อนยื่นมือลงกล่องใส) โอเค... คราวนี้ขอให้ได้ชื่อใครก็ได้ที่ไม่ใช่ฉัน! | (takes a deep breath reaching into the clear box) Okay... anybody’s name except mine!",
                    "voice:playful gap:long",
                ),
            ],
            ask(
                "มือคุณอยู่ในกล่องฉลากใหม่ เหลืออีกเสี้ยววินาทีก่อนเปิดชื่อผู้ชนะตัวจริง | Your hand reaches into the fresh drum. One heartbeat before the real winner.",
                [
                    opt(
                        "let-daeng-draw",
                        "ขอเชิญป้าแดงขึ้นมาเป็นคนจับรางวัลใหญ่คืนนี้แทนฉันได้ไหม! | Invite Auntie Daeng onstage to draw tonight’s grand prize instead of me!",
                        R(
                            D,
                            "(เดินขึ้นมาอย่างเขินๆ ท่ามกลางเสียงปรบมือ) ป้าจับจริงนะ... อ้าว ได้ชื่อคุณน้ำ ฝ่ายจัดซื้อจ้ะ! | (walks up shyly to thunderous applause) Reaching in... oh! It’s Khun Nam from Procurement!",
                            "roast-laugh",
                        ),
                        "finish",
                        tone="sweet",
                        grace=4,
                    ),
                    opt(
                        "draw-cleanly",
                        "ล้วงขึ้นมาหนึ่งใบแล้วโชว์กล้องชัดๆ ให้ทั้งห้องอ่านพร้อมกัน! | Pull one slip and hold it straight to the camera for everyone to read!",
                        R(
                            None,
                            "บนจอยักษ์ขึ้นลายมือชัดเจน โอ๊ตกดเสียงแตรฟันแฟร์ถูกปุ่มจนได้! | Clear handwriting fills the screen. Oat nails the fanfare button at last!",
                        ),
                        "finish",
                        tone="honest",
                        alibi=4,
                    ),
                    opt(
                        "keep-ticket-souvenir",
                        "ขอเก็บฉลากลายมือป้าแดงหนึ่งใบไว้ในกระเป๋าตังค์ก่อนจับใหม่ | Tuck one of Auntie Daeng’s handwritten slips into your wallet before drawing",
                        R(
                            A,
                            "(ยิ้มพยักหน้า) ใบนั้นมีค่ากว่าสกู๊ตเตอร์อีกครับ | (nods with a smile) Worth more than any scooter.",
                            "roast-laugh",
                        ),
                        "finish",
                        tone="kind",
                        grace=3,
                        alibi=2,
                    ),
                    opt(
                        "step-off-quiet",
                        "วางไมค์ลงเงียบๆ ให้คุณประไพจับใหม่แทน แล้วเดินลงเวที | Set the mic down quietly so Prapai can redraw, and step offstage",
                        R(
                            P,
                            "(รับไมค์เงียบๆ) ขอบคุณที่สละสิทธิ์ค่ะ จับใหม่กันเลย | (takes the mic quietly) Thank you for stepping aside. Redrawing now.",
                            "neutral",
                        ),
                        "finish",
                        tone="silent",
                        grace=-4,
                        alibi=-4,
                    ),
                ],
                to=N,
                believed=out(
                    "finish",
                    R(
                        N,
                        "รอบนี้ยุติธรรมร้อยเปอร์เซ็นต์ค่ะ! ขอโทษที่เมื่อกี้สงสัยคุณแรงไปหน่อยนะคะ | One hundred percent fair! Sorry I came in so hot earlier.",
                        "roast-laugh",
                    ),
                    alibi=2,
                ),
                doubted=out(
                    "finish",
                    R(
                        N,
                        "เดี๋ยวขอส่องแว่นขยายใบนี้ด้วยนะคะ... โอเค ผ่านค่ะ! | Let me put the magnifier on this one too... okay, certified!",
                        "neutral",
                    ),
                    alibi=1,
                ),
            ),
            things=[
                thing(
                    "fresh-box",
                    "ballot-box",
                    "กล่องฉลากใสใบใหม่ | Fresh clear ballot box",
                    "คราวนี้มีชื่อครบทุกแผนก รวมทั้งแม่บ้านและรปภ. เขียนด้วยปากกาหลากสี | Every department represented now, cleaners and guards included, in every colour of ink",
                    80,
                    93,
                    11,
                    act="watch",
                ),
            ],
        ),
        scene(
            "hall-quiet",
            "มุมโต๊ะอาหาร | Banquet table",
            "hotel-lobby",
            [
                L(
                    None,
                    "ลงจากเวทีมาพักตรงโต๊ะกลม บนโต๊ะมีต้นไม้พลาสติกของหัวหน้าอนันต์ผูกโบว์ปีใหม่วางอยู่ เสียงซุบซิบจากโต๊ะข้างๆ ลอยมาเป็นระยะ | Stepping offstage to a round table, you spot Anan’s plastic plant wearing a New Year bow. Whispers ripple from nearby tables.",
                    "cut:none music:chill shot:hand",
                ),
                L(
                    A,
                    "ใจเย็นๆ ครับ ผมช่วยดูลายมือให้ เอาฉลากมากางข้างเวทีกัน สามสิบแปดใบนี้เขียนตั้งใจเกินกว่าคนโกงทั่วไปครับ | Stay calm. Let’s lay those slips out offstage. Thirty-eight neat slips—too careful for a regular cheat.",
                    "voice:warm stand:boss-anan=centre",
                    "neutral",
                ),
                L(
                    W,
                    "(เดินถือแก้วน้ำส้มตามมา) ลายมือนี้ฉันคุ้นตาค่ะ เหมือนเคยเห็นบนป้ายหน้าห้องแม่บ้าน | (walks over with orange juice) I recognize this hand—seen it on notes outside the cleaning closet.",
                    "voice:curious stand:boss-wanna=right,boss-anan=left",
                    "neutral",
                ),
                L(
                    "you",
                    "ถ้าเป็นคนในห้องแม่บ้านจริง ทำไมเขาต้องอยากให้ฉันได้รางวัลใหญ่ขนาดนี้ | If it’s someone from cleaning, why on earth would they want me to win?",
                    "voice:curious gap:quick",
                ),
                L(
                    W,
                    "ไปดูฉลากทั้งสามสิบแปดใบให้ชัดก่อนค่ะ เผื่อมีคำตอบซ่อนอยู่ | Let’s inspect all thirty-eight slips closely first. The answer may be right on them.",
                    "voice:calm",
                    "neutral",
                ),
            ],
            go("ballot-audit"),
        ),
        scene(
            "oat-booth",
            "โต๊ะซาวด์ของโอ๊ต | Oat’s soundboard",
            "karaoke",
            [
                L(
                    None,
                    "ข้างโต๊ะซาวด์ โอ๊ตกำลังแปะโพสต์อิตสีแดงไว้บนปุ่มแตรเศร้าว่า 'ห้ามกด' เหงื่อซึมเต็มหน้าผาก | At the soundboard, Oat slaps a red note over the sad trombone: 'DO NOT PRESS', sweating bullets.",
                    "cut:none music:playful shot:hand",
                ),
                L(
                    O,
                    "พี่ครับ ผมนึกอะไรออกแล้วเรื่องกล่องฉลากตอนสองทุ่ม มาตรงโต๊ะข้างเวทีด่วนเลย! | Wait—I just remembered something about the raffle box at eight! Come offstage!",
                    "voice:nervous stand:ally-oat=centre",
                    "shocked-rage",
                ),
                L(
                    N,
                    "(เดินตามมาพร้อมแว่นขยาย) ไม่ต้องหนีเลยนะคะ ทั้งพิธีกรทั้งคนเปิดซาวด์ ฉันขอฟังด้วยค่ะ! | (marches up with her magnifier) Don’t run—MC and sound guy, I’m listening too!",
                    "voice:stern stand:gossip-nam=right,ally-oat=left",
                    "shocked-rage",
                ),
            ],
            go("ballot-audit"),
        ),
        scene(
            "exit-rain",
            "ลมหนาวหน้าห้อง | Cool air outside",
            "hotel-lobby",
            [
                L(
                    None,
                    "ก่อนกลับขึ้นเวที ลมหนาวปลายปีพัดผ่านประตูโรงแรม โอ๊ตรีบวิ่งถือกล่องฉลากใสใบใหม่มาส่ง | Before returning onstage, winter air drifts through the doors as Oat jogs up with a brand-new clear box.",
                    "cut:none music:quiet shot:pull",
                ),
                L(
                    O,
                    "เขียนชื่อใหม่ครบทุกแผนกแล้วครับ รอบนี้ผมเฝ้ากล่องไม่ห่างแม้แต่วินาทีเดียว! | Fresh names for every team—I didn’t take my eyes off this box for one second!",
                    "voice:excited stand:ally-oat=left",
                    "roast-laugh",
                ),
                L(
                    A,
                    "ผมเอาชื่อป้าแดงกับทีมแม่บ้านใส่เพิ่มตามที่คุณวันวิสาอนุมัติแล้วนะครับ ทุกใบพับเท่ากันเป๊ะ | Added Auntie Daeng and the cleaning crew per Wanwisa’s sign-off—every slip folded identically.",
                    "voice:warm stand:boss-anan=right,ally-oat=left",
                    "roast-laugh",
                ),
            ],
            go("scooter-check"),
        ),
        scene(
            "ticket-pocket",
            "ใบฉลากในกระเป๋า | Ticket in pocket",
            "hotel-lobby",
            [
                L(
                    None,
                    "คุณพับฉลากลายมือป้าแดงเก็บหนึ่งใบ กระดาษแผ่นเล็กในกระเป๋าเสื้อยังอุ่นอยู่ ป้าแดงยืนจัดผ้าปูโต๊ะอยู่ไกลๆ | You fold one of Daeng’s neat blue-ink slips into your pocket. It feels warm as Daeng straightens tablecloths nearby.",
                    "cut:none music:quiet shot:hand",
                ),
                L(
                    W,
                    "(ยิ้มจับไมค์) พร้อมขึ้นเวทีรอบสองไหมคะ พิธีกร คราวนี้ทั้งห้องจะได้เห็นของจริง | (smiles with a mic) Ready for round two, MC? Let’s show the room how it’s done.",
                    "voice:warm stand:boss-wanna=centre",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "พร้อมแล้ว แต่ขอเปลี่ยนลำดับนิดนึงนะ คืนนี้คนจับรางวัลไม่ควรเป็นฉันคนเดียว | Ready—with one small tweak. I shouldn’t be the only one drawing tonight.",
                    "voice:warm gap:quick",
                ),
            ],
            go("scooter-check"),
        ),
        scene(
            "scooter-check",
            "สกู๊ตเตอร์ข้างเวที | Scooter by the stage",
            "hotel-lobby",
            [
                L(
                    None,
                    "ข้างบันไดเวที สกู๊ตเตอร์ไฟฟ้าคันสีขาวผูกโบว์แดงจอดรอเจ้าของ โอ๊ตเช็ดแฮนด์จนเงาวับ | By the stage steps, the white electric scooter waits under a red bow as Oat polishes the handlebars.",
                    "cut:wipe music:festival shot:pan sfx:bell-",
                ),
                L(
                    N,
                    "(ลูบแฮนด์เบาๆ อย่างเผลอตัว ก่อนรีบชักมือกลับ) มะ...ไม่ได้อยากได้ขนาดนั้นหรอกค่ะ แค่ตรวจคุณภาพสินค้าตามหน้าที่จัดซื้อ! | (strokes the grip absentmindedly, then snatches her hand back) N-not that I want it! Just Procurement quality inspection!",
                    "voice:nervous stand:gossip-nam=right",
                    "shocked-rage",
                ),
                L(
                    P,
                    "(หัวเราะเบาๆ) เอาล่ะค่ะ ครบสิบห้านาทีแล้ว ขึ้นเวทีจับใหม่ต่อหน้าทุกคนได้เลย! | (chuckles) Fifteen minutes up. Back onstage for the redraw!",
                    "voice:warm stand:md-prapai=left,gossip-nam=right",
                    "roast-laugh",
                ),
                L(
                    D,
                    "(เดินผ่านหลังเวทีพร้อมไม้กวาด ยิ้มให้คุณเบาๆ) สู้ๆ นะลูก คืนนี้คุณเป็นพิธีกรเก่งที่สุดเลย | (passes backstage with her broom, smiling softly) Go on, dear. You’re the best MC tonight.",
                    "voice:warm stand:cleaner-daeng=centre",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(ยิ้มตอบ) ป้าแดง อย่าเพิ่งไปไหนนะ ยืนดูอยู่ตรงข้างเวทีนี่แหละ | (smiles back) Don’t leave yet, Auntie Daeng. Stay right by the wing and watch.",
                    "voice:warm gap:quick",
                ),
            ],
            go("redraw-stage"),
        ),
    ],
    endings=[
        ending(
            "thirty-eighth-ticket",
            "secret",
            "ใบที่สามสิบแปด | Ticket Thirty-Eight",
            "คืนนั้นคุณไม่ได้สกู๊ตเตอร์ คุณน้ำได้ไปขี่เข้าซอย ส่วนคุณวันวิสาจับอีกคันให้ป้าแดงจนป้าแดงตกใจต้องให้หัวหน้าอนันต์สอนขี่ในลานจอดรถ คุณเก็บฉลากลายมือป้าแดงหนึ่งใบไว้หลังบัตรพนักงาน เช้าวันจันทร์ป้าแดงเดินมาวางขนมกล้วยร้อนๆ บนโต๊ะคุณ 'อันนี้ไม่ต้องจับฉลากนะลูก ป้าให้เลย' | Nam wins the scooter for her deep lane, and Wanwisa’s bonus scooter goes to Auntie Daeng, whom Anan coaches around the car park. You tuck one of Daeng’s handwritten tickets behind your staff badge. Monday morning she sets warm banana cake on your desk: 'No raffle for this one, dear. Just yours.'",
            "เก็บฉลากลายมือป้าแดงไว้เป็นที่ระลึก หลังเพิ่มชื่อพี่ๆ แม่บ้านลงกล่อง | Keep one of Daeng’s handwritten slips after adding the cleaners to the raffle",
            [
                L(
                    D,
                    "ขี่ง่ายกว่าไม้ถูพื้นอีกนะลูก เดี๋ยวป้าแวะซื้อน้ำเต้าหู้มาฝากทุกเช้าเลย | Steers easier than a mop, dear! I’ll bring you warm soy milk every morning.",
                    "mood:clear music:romantic voice:happy shot:closer stand:cleaner-daeng=centre fx:stars-",
                    "roast-laugh",
                ),
                L(
                    W,
                    "(ยิ้มถือรองเท้าแตะ) บริษัทเรามีเรื่องดีๆ เยอะกว่าที่ฉันเคยเห็นจากห้องผู้บริหารนะคะ | (smiles holding her sandals) This company has far more good in it than I ever saw from the corner office.",
                    "voice:warm stand:boss-wanna=left",
                    "roast-laugh",
                ),
            ],
            when(picked=["put-daeng-in-box", "keep-ticket-souvenir"]),
            "hotel-lobby",
        ),
        ending(
            "everyone-in-the-box",
            "good",
            "กล่องที่มีชื่อทุกคน | A Box With Every Name",
            "ตั้งแต่วันนั้น งานปีใหม่บริษัทเปลี่ยนกฎใหม่ข้อเดียว ใครทำงานใต้หลังคาเดียวกันมีสิทธิ์ลุ้นรางวัลเท่ากันหมด ป้าแดงขึ้นมาจับรางวัลให้คุณน้ำทั้งน้ำตาแห่งความดีใจ แล้วทั้งห้องลุกขึ้นปรบมือให้ป้าแดงนานกว่าตอนแจกโบนัสเสียอีก | From that night on, the New Year raffle keeps one rule: everyone under the same roof gets a ticket. Daeng draws Nam’s name onstage, and the ballroom applauds Auntie Daeng longer than it ever applauded the bonus speech.",
            "ให้ป้าแดงขึ้นเวทีและเปิดกล่องฉลากให้ทุกคนในตึกมีส่วนร่วม | Bring Daeng onstage and include every worker in the building",
            [
                L(
                    N,
                    "(กอดสกู๊ตเตอร์แน่น) ขอบคุณป้าแดงนะคะ! พรุ่งนี้เช้าฉันไม่ต้องเดินตากแดดแล้ว! | (hugs the scooter) Thank you, Auntie Daeng! No more walking in the sun tomorrow!",
                    "mood:clear music:triumph voice:happy shot:rise stand:gossip-nam=left,cleaner-daeng=right fx:confetti",
                    "roast-laugh",
                ),
                L(
                    P,
                    "ปีหน้าคุณเป็นพิธีกรอีกปีนะคะ แต่ห้ามจับได้ชื่อตัวเองแล้วนะ! | You’re MC again next year—just stop drawing your own name!",
                    "voice:playful stand:md-prapai=centre",
                    "roast-laugh",
                ),
            ],
            when(picked=["let-daeng-draw"]),
            "hotel-lobby",
        ),
        ending(
            "nam-auditor",
            "funny",
            "ผู้ตรวจฉลากแห่งชาติ | Certified Ballot Auditor",
            "การจับใหม่ผ่านไปอย่างขาวสะอาดจนคุณน้ำประทับใจ เธอออกใบรับรองความโปร่งใสติดตราจัดซื้อให้คุณ แถมคุณยังดันจับได้รางวัลปลอบใจเป็นหม้อหุงข้าวอีกใบจนทั้งห้องหัวเราะลั่นว่าดวงคุณแข็งจริงไม่พึ่งใคร | The redraw is so spotless that Nam issues you a stamped Procurement Integrity Certificate. Then you genuinely draw yourself a consolation rice cooker anyway, convincing the whole room your luck needs no help.",
            "พิสูจน์ความบริสุทธิ์อย่างขาวสะอาดต่อหน้าฝ่ายจัดซื้อ | Clear your name completely under Procurement’s microscope",
            [
                L(
                    N,
                    "(ส่องแว่นขยายดูใบหม้อหุงข้าว) ...ลายมือโอ๊ตครับ เอ๊ย ลายมือโอ๊ตค่ะ แปลว่าคุณดวงแข็งจริง ยอมแพ้เลย! | (checks the rice-cooker slip under her lens) ...Oat’s handwriting. Your luck really is supernatural. I surrender!",
                    "mood:clear music:playful voice:surprised shot:closer stand:gossip-nam=centre fx:stars-",
                    "roast-laugh",
                ),
                L(
                    O,
                    "เย่! คราวนี้ผมกดแตรฟันแฟร์ถูกปุ่มด้วย! | Yes! And I nailed the fanfare button!",
                    "voice:excited stand:ally-oat=left sfx:fanfare",
                    "roast-laugh",
                ),
            ],
            when(picked=["draw-cleanly"]),
            "hotel-lobby",
        ),
        ending(
            "printer-jam-legend",
            "funny",
            "คดีเครื่องพิมพ์ค้าง | The Printer-Jam Legend",
            "คุณปิดบังเรื่องป้าแดงไว้เนียนกริบ ทั้งบริษัทเชื่อว่าเครื่องพิมพ์ค้างจนพิมพ์ชื่อคุณออกมาสามสิบแปดใบ โอ๊ตโดนส่งไปอบรมการใช้เครื่องพิมพ์ใหม่ ส่วนคุณกับป้าแดงมีรหัสลับยิ้มให้กันหน้าลิฟต์ทุกเช้า | You cover smoothly for Daeng. The whole firm blames a jammed office printer, Oat gets sent to printer-maintenance training, and you and Daeng share a quiet smile by the lift every morning.",
            "ช่วยปิดเรื่องให้ป้าแดงอย่างแนบเนียนด้วยมุกเครื่องพิมพ์ค้าง | Cover gently for Daeng with the printer-jam story",
            [
                L(
                    O,
                    "แต่ผมเขียนมือทุกใบนะพี่... ช่างเถอะ เพื่อป้าแดงผมยอมไปอบรมเครื่องพิมพ์ก็ได้! | Wait, I wrote them by hand... oh well, for Auntie Daeng I’ll take printer class!",
                    "mood:clear music:playful voice:playful shot:pan stand:ally-oat=left,cleaner-daeng=right",
                    "roast-laugh",
                ),
                L(
                    D,
                    "เดี๋ยวป้าซักเสื้อเชิ้ตรีดเรียบให้ทั้งคู่เลยนะลูก | I’ll press both your shirts crisp as thanks!",
                    "voice:warm",
                    "roast-laugh",
                ),
            ],
            when(picked=["protect-daeng-story"]),
            "hotel-lobby",
        ),
        ending(
            "awkward-scooter",
            "bad",
            "สกู๊ตเตอร์ที่ไม่มีใครกล้าขี่ | The Untouched Scooter",
            "จับใหม่เสร็จแบบเงียบๆ คุณประไพยิ้มสุภาพแต่วางไมค์ลงเร็วกว่าทุกปี ป้าแดงก้มหน้ากวาดเศษริบบิ้นโดยไม่เงยหน้าขึ้นมองใคร ไม่มีใครรู้เรื่องคืนฝนตกเมื่อสามปีก่อน และไม่มีใครถามว่าทำไมในกล่องถึงมีฉลากสามสิบแปดใบ | The redraw finishes in polite silence. Prapai sets the mic down early. Daeng sweeps ribbons without lifting her eyes. Nobody learns of the rainy night three years ago, or why thirty-eight slips bore your name.",
            "จบการจับฉลากไปโดยไม่ได้เชื่อมความเข้าใจระหว่างห้องกับป้าแดง | Finish the redraw without bridging the story behind the tickets",
            [
                L(
                    A,
                    "(เดินมาตบไหล่เบาๆ) พรุ่งนี้เช้าลองแวะไปสวัสดีป้าแดงหน้าห้องเก็บของดูนะครับ ป้าแกคงดีใจ | (pats your shoulder softly) Say hello to Auntie Daeng by the utility room tomorrow. It’ll mean a lot.",
                    "mood:night music:sad voice:soft shot:pull stand:boss-anan=centre gap:long",
                    "neutral",
                ),
                L(
                    "you",
                    "...พรุ่งนี้จะซื้อขนมไปฝากป้าแต่เช้าเลย | ...I’ll bring her breakfast first thing tomorrow.",
                    "voice:soft gap:long",
                ),
            ],
            None,
            "hotel-lobby",
        ),
    ],
    words=words(
        "ฉลาก,สกู๊ตเตอร์,ลายมือ,ฝนตก,ป้าแดง,จับใหม่",
        "ticket,scooter,handwriting,rain,Auntie Daeng,redraw",
        "ขโมย,โกง,ไล่ออก,ติดคุก",
        "steal,rig,fired,prison",
    ),
    leads_to=(
        "s08-karaoke-bill-escape",
        "งานเลี้ยงบริษัทจบแล้ว แต่เพื่อนกลุ่มเก่าชวนไปต่อร้านคาราโอเกะ จนเหลือคุณคนเดียวกับบิลหนึ่งหมื่นสองบนโต๊ะ | The company banquet ends, and old friends drag you to karaoke—until you are left alone with the bill",
    ),
    cover={"who": P, "backdrop": "backdrop.hotel-lobby"},
)
