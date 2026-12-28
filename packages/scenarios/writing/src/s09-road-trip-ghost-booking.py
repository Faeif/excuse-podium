from dsl import *

# TRUTH: 2 AM coastal road trip after the temple-fair dart night! You were in charge of booking the beach resort—except the pin leads to a deserted headland where the "resort" does not exist on Google Maps... until an eerie vintage wooden seaside inn lights up out of the mist with a brass key marked "Room 0"!
# HEART: You panic trying to hide that you got scammed by a fake booking page—until you realize your friends ALREADY knew since the petrol station twenty kilometres back! Nobody called you out because nobody wanted this last summer trip together before graduation/moving apart to end, and the ghostly inn itself only appears for travellers who need one extra night together.
S, J, K, O, U = (
    "somjeed-planner",
    "ally-jay",
    "gossip-khim",
    "officer-somchai",
    "gossip-uncle-kom",
)

play(
    "s09-road-trip-ghost-booking",
    "กุญแจห้องหมายเลขศูนย์ | Key Number Zero",
    "ทริปทะเลตีสอง รีสอร์ตที่จองไว้ไม่มีอยู่จริง แต่กลับมีเรือนไม้เปิดไฟรอพร้อมกุญแจหมายเลข 0 | 2 AM beach trip: the resort you booked doesn’t exist—yet a misty seaside inn lights up with Key #0",
    "ตีสองริมทะเล รีสอร์ตที่จองไว้ไม่มีอยู่จริง แต่กลับมีเรือนไม้เปิดไฟต้อนรับพร้อมกุญแจหมายเลข 0—และเพื่อนๆ ก็รู้ความจริงมาตั้งแต่ปั๊มน้ำมันแล้ว | 2 AM by the sea: your booked resort doesn’t exist—yet a misty inn lights up with Key #0. Your friends knew since the petrol station and just didn’t want the trip to end.",
    "spooky",
    "s09-thailand-chaos",
    cast=[
        cast(
            S,
            "ส้มจี๊ด หัวหน้าทริป | Trip Planner Somjeed",
            "cast.dorm-night.somjeed.neutral",
            "เพื่อนสาวจอมวางแผนที่จำทุกรายละเอียดทริปจากงานวัดได้แม่น แต่คืนนี้กลับไม่ดุคุณสักคำเรื่องจองผิด | Organised trip planner from the temple fair—strangely calm tonight despite your missing resort",
            "รู้ตั้งแต่ตอนแวะปั๊มแล้วว่าเพจรีสอร์ตปลอม แต่อยากอยู่เที่ยวกับเพื่อนอีกสักคืนก่อนแยกย้ายไปทำงาน | Knew the booking page was fake back at the petrol station, just wanted one more night together",
        ),
        cast(
            J,
            "เจ คนขับประจำแก๊ง | Jay the Driver",
            "cast.dorm-night.jay.neutral",
            "หนุ่มขับรถตู้ที่ขับฝ่าหมอกทะเลมาสี่ชั่วโมงเต็มพร้อมถุงขนมและเพลย์ลิสต์เพลงยุคเก้าศูนย์ | Loyal road-trip driver who steered four hours through coastal mist with retro playlists",
            "แอบชะลอรถขับอ้อมให้ถึงช้าลงอีกหน่อยเพราะอยากฟังเพื่อนคุยกันบนรถนานๆ | Intentionally took the scenic road to stretch out everyone’s midnight laughs",
        ),
        cast(
            K,
            "ขิม ตัวแม่ข่าวลือ | Khim the Rumour Queen",
            "cast.classroom-r301.gossip-queen.neutral",
            "สายสืบประจำแก๊งที่ชอบเล่าเรื่องผีโรงแรมหลอนตอนตีสองแต่จริงๆ กลัวความมืดที่สุด | Gang gossip spinning 2 AM ghost-hotel tales who is secretly terrified of the dark",
            "เช็กรีวิวรีสอร์ตแล้วเจอว่าร้างไปสิบปีแต่แกล้งเงียบไว้เพราะกลัวคุณเสียใจ | Found out the inn closed ten years ago yet stayed silent so you wouldn’t feel guilty",
        ),
        cast(
            O,
            "ปลัดสมชาย | Deputy Somchai",
            "character.sergeant",
            "คุณพ่อใจดีจากคืนงานวัดปาลูกโป่งที่ขับรถตามมาส่งขนมและดูแลความปลอดภัยให้เด็กๆ ริมหาด | Kind deputy from the temple-fair dart night who drove over with snacks to check on you",
            "รู้จักตำนาน 'เรือนรับรองหมายเลข 0' ที่เปิดไฟรับเฉพาะคนหลงทางที่รักกันจริง | Knows the coastal legend of Inn #0, lighting up only for travellers who treasure one more night",
        ),
        cast(
            U,
            "ลุงคม สายมู | Uncle Kom the Mystic",
            "character.charm-uncle",
            "เซียนสายมูจากงานวัดที่ติดรถปลัดสมชายมาหาของดีริมทะเล พกตะเกียงและธูปเต็มย่าม | Temple-fair mystic riding shotgun with Somchai, clutching a brass lantern and amulets",
            "รู้ดีว่าผีเรือนไม้นี้ไม่หลอกคน แต่ชงชาใบเตยร้อนไว้ต้อนรับแขกแค่คืนเดียวก่อนรุ่งสาง | Knows the ghostly inn never harms guests—just brews pandan tea for one night till dawn",
        ),
    ],
    follows=after(
        "s10-temple-fair-dart-rig",
        "ซุ้มปาลูกโป่ง ที่ไม่มีวันแตก | The Balloons That Never Pop",
        3,
        (
            "two-tickets",
            "ตั๋วสองใบ | Two Tickets",
            [
                L(
                    None,
                    "หลังค่ำคืนงานวัดที่ปลัดสมชายกับลูกสาวได้ตั๋วสองใบและคืนดีกัน แก๊งเพื่อนรวมถึงปลัดกับลุงคมก็ชวนกันจัดทริปทะเลฉลอง—จนรถมาจอดหน้าแหลมร้างตอนตีสอง | After the temple fair ended with two tickets and a warm reunion, the gang—with Deputy Somchai and Uncle Kom tagging along—took a celebration beach trip straight into a 2 AM mist.",
                    "mood:fog music:mystery shot:pan",
                ),
            ],
        ),
        (
            "three-stitches",
            "สามเข็ม | Three Stitches",
            [
                L(
                    None,
                    "หลังจากค่ำคืนแผลเป็นรูปพระจันทร์เสี้ยวที่ซุ้มปาลูกโป่ง ปลัดสมชาย ลุงคม และแก๊งส้มจี๊ดก็ชวนกันขับรถลงทะเลพักผ่อน—ก่อนพิกัดรีสอร์ตของคุณจะพาเลี้ยวเข้าแหลมร้างตีสอง | After that crescent-scar night at the dart stall, Somchai, Uncle Kom, and Somjeed’s crew drove to the coast—where your resort pin stops dead at a 2 AM misty cape.",
                    "mood:fog music:mystery shot:pan",
                ),
            ],
        ),
        (
            "never-pops",
            "ซุ้มปาไม่แตก | The Stall That Never Pops",
            [
                L(
                    None,
                    "หลังรับถ้วยซุ้มซื่อสัตย์ที่สุดจากงานวัด พวกคุณชวนปลัดสมชายกับลุงคมขับรถลงทะเลฉลอง แต่รีสอร์ตที่จองไว้กลับหายไปจากแผนที่ตอนตีสอง | Fresh off winning the honest-stall trophy at the temple fair, everyone drove to the sea—only for your booked resort to vanish off the map at 2 AM.",
                    "mood:fog music:spooky shot:pan",
                ),
            ],
        ),
        (
            "bang",
            "ปัง | Bang",
            [
                L(
                    None,
                    "หลังลูกโป่งห้าสิบลูกแตกสนั่นงานวัด ปลัดสมชายอุ้มหมีตัวใหญ่ขึ้นรถร่วมทริปทะเลกับแก๊งส้มจี๊ดและลุงคม—จนรถตู้หยุดหน้าเรือนไม้ปริศนาตอนตีสอง | After fifty balloons popped in one chain reaction, Somchai packed the giant bear into a beach road trip with Somjeed and Uncle Kom—stopping at a ghostly 2 AM inn.",
                    "mood:fog music:playful shot:pan",
                ),
            ],
        ),
        (
            "eleven-forty",
            "ห้าทุ่มสี่สิบ | Eleven Forty",
            [
                L(
                    None,
                    "หลังจากลูกดอกดอกที่สองร้อยสิบปิดท้ายงานวัดอย่างเงียบงัน ทุกคนรวมถึงปลัดสมชายกับลุงคมชวนกันขับรถหนีเมืองลงทะเลตอนดึก จนมาถึงปลายแหลมที่ไม่มีรีสอร์ตอยู่จริง | After dart two hundred ten closed the quiet temple fair, Somchai, Uncle Kom, and the crew drove straight for the coast—arriving at a phantom 2 AM headland.",
                    "mood:fog music:quiet shot:pan",
                ),
            ],
        ),
        [
            L(
                None,
                "ตีสองตรง หมอกทะเลหนาทึบ รถตู้จอดสนิทตรงปลายแหลมที่รีสอร์ตในใบจองไม่มีอยู่จริง—แต่ข้างหน้ากลับมีเรือนไม้เก่าเปิดไฟสีส้มรอรับแขกอยู่หนึ่งหลัง | 2:00 AM. Thick sea fog. Your van stops at an empty headland where your booked resort does not exist—yet one vintage timber inn glows warm ahead.",
                "mood:fog music:spooky shot:pan",
            ),
        ],
    ),
    meters=[
        meter(
            "nerve",
            "นิ่งสู้ผีโรงแรม | Ghost-inn nerve",
            -1,
            6,
            "rumour",
            "ขึ้นเมื่อคุมสติและกลบเกลื่อนเรื่องจองผิดได้เนียนท่ามกลางบรรยากาศหลอน | Rises as you keep your cool inside the mysterious midnight inn",
        ),
        meter(
            "bond",
            "คืนสุดท้ายของแก๊ง | One last night together",
            -1,
            6,
            "heart",
            "ขึ้นเมื่อยอมรับความจริงและเก็บความทรงจำคืนสุดท้ายกับเพื่อนๆ | Rises when you drop the bluff and treasure this extra night with your friends",
        ),
    ],
    scenes=[
        scene(
            "headland-2am",
            "ปลายแหลมตีสอง · กุญแจหมายเลข 0 | 2 AM Cape · Key #0",
            "island-villa",
            [
                L(
                    None,
                    "ตีสองห้านาที ไฟรถตู้ส่องทะลุหมอกเค็ม ไม่มีพูลวิลล่า มีเพียงเรือนไม้เก่าเปิดไฟส้ม บนเคาน์เตอร์ไร้คนมีกุญแจป้าย 'ห้อง 0' คู่ชาร้อน! | 2:05 AM. Headlights slice sea mist—zero pool villa, just a vintage timber inn glowing amber. On the empty desk sits brass Key 'Room 0' beside steaming tea!",
                    "cut:curtain mood:fog music:spooky shot:whip sfx:wind+ fx:snap",
                    card="02:05 น. · เรือนไม้ปลายแหลม · ห้อง 0 | 2:05 AM · Misty Inn · Room 0",
                ),
                L(
                    K,
                    "(กอดแขนเจแน่นตาเบิกกว้าง) เดี๋ยวนะ!! สระว่ายน้ำอินฟินิตี้ในรูปหายไปไหน ทำไมมีแต่ตะเกียงกับกุญแจหมายเลขศูนย์?! | (clutches Jay’s arm wide-eyed) Wait!! Where’s the infinity pool?! Why is there only a lantern and Key Number Zero?!",
                    "voice:scared stand:gossip-khim=right",
                    "shocked-rage",
                    moves=[
                        move(
                            K,
                            (0, 82, 0, 100, 0, "neutral"),
                            (0.5, 62, 0, 108, -3, "shocked-rage"),
                        )
                    ],
                ),
                L(
                    U,
                    "(ลุงคมก้าวลงจากรถปลัดสมชายพร้อมสูดกลิ่นชาใบเตยอย่างตื่นตาตื่นใจ) โอ้โห!! ของจริงนะเนี่ยปลัด! เรือนไม้เปิดไฟรับแขกคืนเดียวในตำนานชายหาด! | (Uncle Kom steps out sniffing the pandan tea in awe) Real deal, Deputy! The legendary one-night phantom seaside inn!",
                    "voice:excited stand:gossip-uncle-kom=left,gossip-khim=right",
                    "roast-laugh",
                ),
                L(
                    S,
                    "(ส้มจี๊ดมองหน้าคุณเงียบๆ แล้วยิ้มอ่อนโยนผิดคาด) ...ถึงที่พักแล้วเนอะ ไม่เป็นไรหรอก เอาของลงกันเถอะ | (Somjeed studies your panicked face with an unexpectedly gentle smile) ...We made it. Let’s grab our bags.",
                    "voice:warm stand:somjeed-planner=centre",
                    "roast-laugh",
                ),
                L(
                    J,
                    "(ดับเครื่องรถตู้พลางเปิดท้ายรถ) ชาร้อนยังอุ่นอยู่เลย แปลว่าเจ้าของบ้านเขาต้อนรับเรานะ | (kills the van engine, popping the trunk) Tea’s still steaming—whoever runs this place wants us dry and rested.",
                    "voice:calm stand:ally-jay=far-left",
                    "neutral",
                ),
            ],
            ask(
                "กุญแจทองเหลืองหมายเลข 0 วางอยู่ตรงหน้า ทุกคนกำลังดูท่าทีคุณในฐานะคนจองรีสอร์ต! | Brass Key #0 gleams on the counter. Everyone looks to you as the booking captain!",
                [
                    opt(
                        "bluff-vintage-theme",
                        "เทรนด์ใหม่ 'รีสอร์ตวินเทจไร้พนักงาน'! กุญแจหมายเลขศูนย์คือห้องวีไอพีสุดพิเศษ! | Brand-new trend—'staffless vintage eco-villa'! Key Zero is the ultra-VIP suite!",
                        R(
                            K,
                            "(หรี่ตาแต่แอบอมยิ้ม) วีไอพีจนไม่มีแม้แต่สัญญาณมือถือเลยเหรอแก! | (squints hiding a smirk) So exclusive even cell towers aren’t invited?",
                            "roast-laugh",
                        ),
                        "fork-porch-tea",
                        tone="bluff",
                        nerve=3,
                    ),
                    opt(
                        "admit-scam-now",
                        "ขอโทษทุกคน... ฉันโดนเพจปลอมหลอกโอนเงินมัดจำไปแล้ว รีสอร์ตจริงมันไม่มีอยู่บนแผนที่เลย! | Sorry everyone... a fake booking page scammed my deposit. The real resort doesn’t exist!",
                        R(
                            S,
                            "(ยิ้มเอ็นดูเดินมาตบบ่าคุณ) รู้ตั้งแต่ปั๊มน้ำมันยี่สิบกิโลที่แล้วจ้า แต่ไม่มีใครอยากพูดให้แกเสียใจหรอก | (pats your shoulder fondly) Known since the petrol station twenty kilometres back—nobody wanted you feeling bad.",
                            "roast-laugh",
                        ),
                        "fork-petrol-truth",
                        tone="honest",
                        bond=4,
                    ),
                    opt(
                        "ask-somchai-legend",
                        "ปลัดสมชายกับลุงคมรู้จักเรือนไม้หมายเลข 0 นี้ใช่ไหม มันปลอดภัยให้พวกเรานอนคืนเดียวหรือเปล่า | Deputy Somchai, Uncle Kom—you know Inn Zero? Is it safe to crash here till sunrise?",
                        R(
                            O,
                            "(เดินสำรวจชานไม้แล้วพยักหน้านิ่งๆ) ลมเย็น สะอาด ไม่มีกลิ่นอับ—ตำนานแถวนี้บอกว่าเรือนนี้รับแขกแค่คืนเดียวเพื่อส่งคนเดินทางให้หลับสบาย | (checks the spotless porch nodding calmly) Clean sea air, warm tea—old locals say this inn shelters travellers for one peaceful night.",
                            "neutral",
                        ),
                        "fork-porch-tea",
                        tone="kind",
                        nerve=2,
                        bond=2,
                    ),
                ],
                to=S,
                believed=out(
                    "fork-petrol-truth",
                    R(
                        S,
                        "คืนนี้ไม่ต้องเครียดเรื่องตารางเที่ยวแล้ว ถือว่าเรือนไม้แถมเวลาพิเศษให้พวกเราหนึ่งคืนนะ | Ditch the schedule tonight—call this one bonus evening gifted to us.",
                        "roast-laugh",
                    ),
                    bond=2,
                ),
                doubted=out(
                    "fork-porch-tea",
                    R(
                        S,
                        "รีสอร์ตวินเทจก็วินเทจจ้า หยิบกุญแจหมายเลข 0 ไปเปิดประตูกันเถอะ! | Vintage eco-villa it is—grab Key Zero and let’s check inside!",
                        "roast-laugh",
                    ),
                    nerve=2,
                ),
            ),
            things=[
                thing(
                    "key-zero",
                    "old-key",
                    "กุญแจทองเหลืองหมายเลข 0 | Brass key number 0",
                    "ตัวเรือนทองเหลืองอุ่นแปลกๆ เหมือนเพิ่งมีคนกำไว้ ป้ายไม้สลักข้อความว่า 'สำหรับผู้ที่ยังไม่อยากให้คืนนี้จบ' | Oddly warm brass key with a carved wooden tag: 'For guests not ready for tonight to end'",
                    80,
                    93,
                    10,
                    act="read",
                ),
            ],
        ),
        scene(
            "fork-porch-tea",
            "เปิดประตูห้องหมายเลข 0 | Unlocking Room Zero",
            "island-villa",
            [
                L(
                    None,
                    "คุณไขกุญแจหมายเลข 0 ประตูไม้สักเปิดออกอย่างนุ่มนวลโดยไม่มีเสียงเอี๊ยดอ๊าด ข้างในเป็นโถงกว้างปูฟูกสีขาวสะอาดเรียงหกที่พอดีจำนวนคน พร้อมเสียงคลื่นซัดใต้ถุนเบาๆ | You turn Key #0. The teak door glides open silently onto a breezy hall with six crisp white futons laid out—matching your exact headcount—above soft ocean waves.",
                    "cut:wipe mood:night music:mystery shot:pan sfx:door-",
                ),
                L(
                    K,
                    "(กลืนน้ำลายแต่เริ่มหายกลัว) หกที่พอดีเป๊ะเลยนะแก... ทั้งที่เราไม่ได้แจ้งจำนวนคนเข้าพักด้วยซ้ำ! | (swallows hard, awe edging out fear) Six futons exact... and we never even checked in!",
                    "voice:surprised stand:gossip-khim=right",
                    "shocked-rage",
                ),
                L(
                    U,
                    "(จุดตะเกียงวางบนโต๊ะไม้กลางห้องอย่างนอบน้อม) เจ้าของเรือนท่านรู้ใจคนเดินทางครับ อย่ารบกวนของตกแต่ง แค่นั่งคุยดื่มชาให้มีความสุขก็พอ | (sets his lantern respectfully centre-table) The house knows tired travellers. Treat it gently, drink the tea, and share good talk.",
                    "voice:warm stand:gossip-uncle-kom=left,gossip-khim=right",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(มองป้ายไม้บนกุญแจหมายเลข 0 อีกครั้ง) 'สำหรับผู้ที่ยังไม่อยากให้คืนนี้จบ'... ทำไมส้มจี๊ดกับเจถึงดูไม่ตกใจเรื่องรีสอร์ตปลอมเลย | (reads Key #0’s tag again) 'Not ready for tonight to end'... why weren’t Somjeed and Jay even shocked by the fake resort?",
                    "voice:curious gap:quick",
                ),
            ],
            go("petrol-receipt"),
        ),
        scene(
            "fork-petrol-truth",
            "ความลับตั้งแต่ปั๊มน้ำมัน | Secret from the petrol station",
            "island-villa",
            [
                L(
                    None,
                    "คุณวางเป้ลงบนระเบียงไม้รับลมทะเล ส้มจี๊ดรินชาใบเตยร้อนส่งให้ เจเดินเอาขนมจากท้ายรถมานั่งล้อมวงโดยไม่มีใครโทษคุณแม้แต่คำเดียว | Setting packs on the breezy timber porch, Somjeed pours steaming pandan tea while Jay brings road-trip snacks—not a single blame spoken.",
                    "cut:wipe mood:night music:lullaby shot:closer",
                ),
                L(
                    J,
                    "ตอนแวะปั๊มเมื่อกี้ ขิมเปิดกูเกิลแมปแล้วเห็นรีวิวเตือนเพจปลอมตั้งแต่ต้นซอยแล้วครับ แต่พวกเรามองหน้ากันแล้วตกลงว่าจะขับต่อมาเรื่อยๆ เอง | Back at the petrol station, Khim saw the scam warnings online. We looked at each other and kept driving anyway.",
                    "voice:warm stand:ally-jay=left gap:long",
                    "roast-laugh",
                ),
                L(
                    K,
                    "(ยิ้มตาแดงนิดๆ) ก็เดือนหน้าเจจะย้ายไปทำงานเชียงใหม่ ส้มจี๊ดก็จะไปเรียนต่อ... ถ้าบอกว่ารีสอร์ตปลอมแล้ววนรถกลับกรุงเทพฯ ทริปสุดท้ายของแก๊งเราก็จบตั้งแต่เที่ยงคืนสิ | (eyes misting softly) Next month Jay moves to Chiang Mai and Somjeed starts grad school... Turning back at midnight meant ending our last trip too soon.",
                    "voice:soft stand:gossip-khim=right,ally-jay=left gap:long",
                    "facepalm-done",
                ),
                L(
                    "you",
                    "(น้ำตาซึมแต่ยิ้มกว้าง) ...พวกแกนี่มันบ้าที่สุดเลย แต่เรือนไม้หมายเลข 0 ก็ดันโผล่มาต้อนรับเราจริงๆ แฮะ | (blinking happy tears) ...You’re all completely nuts—and somehow Inn Zero opened its doors just for us.",
                    "voice:warm gap:quick",
                ),
            ],
            go("petrol-receipt"),
        ),
        scene(
            "petrol-receipt",
            "กาน้ำชาใบเตยกลางดึก | Midnight pandan tea",
            "island-villa",
            [
                L(
                    None,
                    "ลมทะเลพัดม่านผ้าขาวปลิวเบาๆ ปลัดสมชายวางหมีตัวใหญ่จากงานวัดไว้ข้างเสาเรือน ทุกคนนั่งล้อมตะเกียงของลุงคมฟังเสียงคลื่นซัดหาดทราย | Salt breezes lift the white linen curtains. Deputy Somchai props his temple-fair bear against a post as everyone gathers round Uncle Kom’s warm lantern.",
                    "cut:none mood:night music:lullaby shot:pan sfx:splash-",
                ),
                L(
                    O,
                    "คืนนี้อากาศดีจริงๆ ครับ ปลัดเคยได้ยินคนแก่แถวหาดนี้เล่าว่า สมัยก่อนเคยมีบ้านพักชาวประมงเปิดรับคนหลงทางฟรีทุกคืนพายุ พอเจ้าของเสียไป เรือนก็ร้างไปสิบปี... แต่บางคืนจะมีไฟสว่างขึ้นมาอีก | Clear night air. Elders here say an old fisherman’s guest house used to shelter lost travellers for free. Closed ten years ago—yet some nights its amber lamp still glows.",
                    "voice:warm stand:officer-somchai=left gap:long",
                    "neutral",
                ),
                L(
                    S,
                    "(ชูแก้วชาใบเตยร้อน) ขอบคุณเจ้าบ้านที่ให้พวกเราอยู่ต่ออีกหนึ่งคืนนะคะ ถึงจะหลอนนิดๆ แต่ชาอร่อยมากเลย! | (raises her mug of pandan tea) Thank you, host, for gifting us one extra night—spooky or not, this tea is heaven!",
                    "voice:happy stand:somjeed-planner=centre,officer-somchai=left",
                    "roast-laugh",
                ),
                L(
                    U,
                    "แต่อย่าลืมกฎข้อเดียวของเรือนหมายเลข 0 นะทุกคน: ก่อนแดดแรกแตะขอบฟ้า ต้องวางกุญแจคืนบนเคาน์เตอร์ให้เรียบร้อย! | Just obey Room Zero’s single rule: before first sunlight breaks the sea, return Key #0 neatly to the desk!",
                    "voice:serious stand:gossip-uncle-kom=right",
                    "neutral",
                ),
            ],
            go("sea-breeze"),
        ),
        scene(
            "sea-breeze",
            "ลมทะเลตีสองครึ่ง | 2:30 AM sea breeze",
            "island-villa",
            [
                L(
                    None,
                    "ทุกคนขนกระเป๋าเก็บเรียงริมผนังไม้สักเรียบร้อย ปลัดสมชายวางกระติกขนมจากงานวัดไว้กลางวง ทะเลด้านนอกเงียบสงบจนเห็นเงาดาวสะท้อนผิวน้ำ | Bags line the teak wall neatly as Deputy Somchai sets temple-fair snacks centre-circle. Outside, the calm sea mirrors faint starlight.",
                    "cut:none mood:night music:lullaby shot:pull",
                ),
                L(
                    O,
                    "ใครหิวขนมเบื้องงานวัดหยิบได้เลยนะครับ ปลัดเหมามาฝากเด็กๆ ทั้งแก๊งเลย | Grab temple-fair crispy crepes whenever—bought out the stall for you kids.",
                    "voice:warm stand:officer-somchai=left",
                    "roast-laugh",
                ),
                L(
                    J,
                    "(เปิดลำโพงบลูทูธเบาๆ คลอเสียงคลื่น) มีชาใบเตย มีขนม มีทะเล ครบกว่าพูลวิลล่าไหนๆ แล้วเพื่อน! | (plays soft tunes beside the tide) Hot pandan tea, snacks, ocean—beats any pool villa!",
                    "voice:happy stand:ally-jay=right,officer-somchai=left",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(จิบชาร้อนพลางมองเพื่อนทุกคน) คืนนี้คุยกันให้คุ้มเลยนะ ไม่ต้องรีบนอนหรอก | (sips warm tea watching everyone) Let’s talk the night away—no rushing to sleep.",
                    "voice:warm gap:quick",
                ),
            ],
            go("midnight-porch"),
        ),
        scene(
            "midnight-porch",
            "ตีสาม · วงเล่าริมระเบียง | 3 AM · Porch Confessions",
            "island-villa",
            [
                L(
                    None,
                    "ตีสามตรง ฟ้าเปิดจนเห็นดาวเต็มทะเล ไม่มีใครอยากเข้านอนสักคน เสียงกระดิ่งลมไม้ไผ่หน้าเรือนดังกรุ๊งกริ๊งเบาๆ เหมือนเจ้าของบ้านกำลังแอบฟังอย่างเอ็นดู | 3:00 AM. Mist clears to a sea of stars. Nobody wants to sleep. Bamboo wind chimes tinkle softly under the eaves as if the house itself listens fondly.",
                    "cut:wipe mood:night music:quiet shot:pull sfx:bell-",
                    card="03:00 น. · ระเบียงไม้ริมทะเล | 3:00 AM · Seaside Porch",
                ),
                L(
                    J,
                    "(ดีดนิ้วเบาๆ ตามเสียงคลื่น) เอาจริงนะ ถึงเดือนหน้าฉันย้ายไปเชียงใหม่ แต่ถ้าแก๊งนี้โทรเรียกเมื่อไหร่ ฉันก็ขับรถตู้ลงมาได้ตลอด | (taps along with the tide) Even once I move to Chiang Mai next month, one call and I’m driving down anytime.",
                    "voice:warm stand:ally-jay=left",
                    "roast-laugh",
                ),
                L(
                    K,
                    "(เช็ดหางตาแล้วรีบเปลี่ยนเรื่องกลบเขิน) เฮ้ย... แต่เมื่อกี้ใครได้ยินเสียงฝีเท้าบนหลังคาไหม หรือแค่ลมทะเลวะ?! | (dabs her eyes then pivots quickly) Wait... anyone else hear footsteps on the roof, or just sea breeze?!",
                    "voice:nervous stand:gossip-khim=right,ally-jay=left",
                    "shocked-rage",
                ),
                L(
                    S,
                    "(หัวเราะเบาๆ ยื่นสมุดเยี่ยมเก่าแก่ของเรือนไม้ให้คุณดู) ดูสมุดลงชื่อแขกบนโต๊ะสิ มีชื่อแขกห้อง 0 เขียนขอบคุณไว้ตั้งแต่สิบปีก่อนเต็มเล่มเลย! | (smiles handing you a weathered leather guestbook) Look at the guestbook—ten years of thank-you notes from Room Zero travellers!",
                    "voice:warm stand:somjeed-planner=centre",
                    "roast-laugh",
                ),
            ],
            ask(
                "สมุดเยี่ยมแขกห้องหมายเลข 0 เปิดรออยู่หน้าว่างตรงหน้าคุณ เสียงคลื่นและดาวเต็มฟ้าโอบล้อมทั้งแก๊ง | Room Zero’s guestbook lies open on a fresh page beneath bright coastal stars.",
                [
                    opt(
                        "write-gang-vow",
                        "ชวนทั้งส้มจี๊ด เจ ขิม ปลัด และลุงคมเซ็นชื่อสัญญาว่าจะกลับมาเจอกันริมทะเลทุกปี! | Have Somjeed, Jay, Khim, Somchai, and Kom sign a vow to reunite by the sea every year!",
                        R(
                            S,
                            "(ยิ้มตาเป็นประกายรีบเซ็นเป็นคนแรก) ต่อให้แยกย้ายไปอยู่คนละจังหวัด ปีละคืนต้องมาเจอกันให้ได้นะ! | (signs first, eyes glowing) Different provinces or not—one seaside night every single year!",
                            "roast-laugh",
                        ),
                        "fork-guestbook-vow",
                        tone="sweet",
                        bond=4,
                    ),
                    opt(
                        "explore-inn-with-kom",
                        "ชวนลุงคมกับขิมเดินถือตะเกียงเช็กเสียงบนระเบียงข้างๆ ให้หายหลอนก่อนนอน! | Grab the lantern with Uncle Kom and Khim to check that soft creak on the side deck!",
                        R(
                            U,
                            "ไปดูกันเลยลูก! ลุงพกยันต์ป้องกันความหลอนรุ่นกันน้ำทะเลมาพร้อม! | Let’s inspect! Brought my waterproof sea-mist charm!",
                            "roast-laugh",
                        ),
                        "fork-side-deck",
                        tone="bold",
                        nerve=4,
                    ),
                    opt(
                        "thank-the-house",
                        "เขียนคำขอบคุณยาวหนึ่งหน้าให้เจ้าบ้านเรือนไม้ที่เก็บคืนนี้ไว้ให้พวกเราแทนรีสอร์ตปลอม! | Write a thank-you page to this inn for gifting us the night a scam almost stole!",
                        R(
                            O,
                            "(ยิ้มอบอุ่นพยักหน้า) กระดิ่งลมดังรับคำขอบคุณพอดีเลยครับ ท่านรับรู้แล้วแน่นอน | (nods warmly) Hear the wind chime answer? The house heard every word.",
                            "roast-laugh",
                        ),
                        "fork-guestbook-vow",
                        tone="honest",
                        bond=4,
                    ),
                ],
                to=S,
                believed=out(
                    "fork-guestbook-vow",
                    R(
                        S,
                        "คืนนี้ดีกว่ารีสอร์ตพูลวิลล่าห้าดาวทุกแห่งที่ฉันเคยหาไว้ในเน็ตเลยแก | Beats every five-star pool villa I ever bookmarked online.",
                        "roast-laugh",
                    ),
                    bond=2,
                ),
                doubted=out(
                    "fork-side-deck",
                    R(
                        K,
                        "ไปดูเสียงข้างระเบียงให้ชัวร์ก่อนค่อยนอนนะแก ไม่งั้นฉันหลับไม่ลงจริงๆ! | Check that deck sound first or I’m staring at the ceiling till noon!",
                        "shocked-rage",
                    ),
                    nerve=2,
                ),
            ),
            things=[
                thing(
                    "inn-guestbook",
                    "diary",
                    "สมุดเยี่ยมแขกห้อง 0 | Room Zero guestbook",
                    "เต็มไปด้วยลายมือคนที่เคยหลงทางมาพักคืนเดียวก่อนแยกย้าย ทุกคนลงท้ายว่า 'พอเช้าหันกลับไปมอง ก็เหลือแค่หาดทรายว่างเปล่า' | Filled with notes from lost friends who stayed one night before parting ways—every entry ends: 'At sunrise, only empty sand remained'",
                    18,
                    93,
                    10,
                    as_="paper",
                    act="read",
                ),
            ],
        ),
        scene(
            "fork-guestbook-vow",
            "ลายเซ็นใต้แสงตะเกียง | Signatures by lantern light",
            "island-villa",
            [
                L(
                    None,
                    "ทุกคนผลัดกันก้มเขียนข้อความลงในสมุดเยี่ยมใต้แสงตะเกียงสีส้มอุ่น เสียงปากกาขูดกระดาษคลอไปกับเสียงคลื่นทะเลที่ซัดเข้าฝั่งอย่างอ่อนโยน | Under amber lantern light, each friend writes into the guestbook while the soft surf whispers beneath the wooden stilts.",
                    "cut:wipe music:lullaby shot:closer",
                ),
                L(
                    S,
                    "ขอโทษนะที่ไม่ได้บอกแกตั้งแต่ปั๊มน้ำมันเรื่องเพจปลอม... แค่ไม่อยากเห็นแกโทษตัวเองในทริปสุดท้ายของเรา | Sorry we kept quiet about the scam at the petrol station... just didn’t want you blaming yourself on our last trip.",
                    "voice:soft stand:somjeed-planner=centre gap:long",
                    "facepalm-done",
                ),
                L(
                    "you",
                    "(ยิ้มจับมือส้มจี๊ดกับเจ) ไม่ต้องขอโทษเลย ถ้าไม่โดนเพจปลอมหลอก เราคงไม่เคยเจอเรือนไม้หมายเลข 0 กับคืนที่สวยที่สุดแบบนี้ | (grins squeezing their hands) Don’t apologize—without a fake resort, we’d never have found Room Zero.",
                    "voice:warm gap:quick",
                ),
                L(
                    J,
                    "(หาวเบาๆ ยิ้มสบายใจ) งั้นงีบเอาแรงกันสักสองชั่วโมงก่อนตะวันขึ้นนะทุกคน เดี๋ยวตื่นมาดูพระอาทิตย์ขึ้นริมหาดพร้อมกัน! | (yawns happily) Two-hour nap before sunrise, folks—we’re catching dawn over the sea together!",
                    "voice:happy stand:ally-jay=left,somjeed-planner=centre",
                    "roast-laugh",
                ),
            ],
            ask(
                "ใกล้ตีสี่แล้ว ทุกคนเริ่มเอนตัวลงบนฟูกสีขาวสะอาดใต้เสียงคลื่น | Nearly 4 AM. Everyone settles onto the crisp white futons.",
                [
                    opt(
                        "set-dawn-alarm",
                        "ตั้งนาฬิกาปลุกตีห้าครึ่งเป๊ะ จะได้คืนกุญแจหมายเลข 0 ก่อนแสงแรกแตะขอบฟ้าตามกฎ! | Set a 5:30 AM alarm sharp so we return Key #0 before first light per Uncle Kom’s rule!",
                        R(
                            U,
                            "รอบคอบมากลูก เคารพกฎเจ้าบ้านไว้ เดินทางกลับปลอดภัยตลอดทางแน่นอน! | Smart kid—honour the house rule and the road home stays blessed!",
                            "roast-laugh",
                        ),
                        "before-sunrise",
                        tone="honest",
                        bond=3,
                        nerve=2,
                    ),
                    opt(
                        "stay-up-stars",
                        "อยู่คุยกับส้มจี๊ดและปลัดสมชายดูดาวต่ออีกครึ่งชั่วโมง เก็บทุกนาทีของคืนพิเศษนี้ไว้! | Stay awake thirty more minutes stargazing with Somjeed and Somchai—savour every minute!",
                        R(
                            O,
                            "ดาวคืนนี้ชัดกว่าที่วัดตอนงานประจำปีอีกครับ นั่งคุยเป็นเพื่อนกันได้ถึงเช้าเลย | Stars are brighter than over the temple fair—happy to keep watch with you.",
                            "roast-laugh",
                        ),
                        "before-sunrise",
                        tone="sweet",
                        bond=4,
                    ),
                    opt(
                        "tuck-khim-blanket",
                        "ยื่นไฟฉายอันเล็กให้ขิมถือไว้ข้างหมอน จะได้หลับสบายไม่สะดุ้งเสียงคลื่น! | Hand Khim the small flashlight by her pillow so she sleeps easy without jumping at waves!",
                        R(
                            K,
                            "แง น่ารักที่สุดเลยแก! สัญญาเลยว่าจะไม่เล่าเรื่องผีบนรถขากลับแล้ว! | Lifesaver! Promise zero ghost stories on the drive back!",
                            "roast-laugh",
                        ),
                        "before-sunrise",
                        tone="kind",
                        bond=3,
                    ),
                ],
            ),
            things=[
                thing(
                    "lantern-glow",
                    "lantern",
                    "ตะเกียงทองเหลืองของลุงคม | Uncle Kom’s brass lantern",
                    "แสงสีส้มอุ่นสว่างนิ่งไม่ไหวเอนแม้ลมทะเลพัดแรง เหมือนบ้านหลังนี้ช่วยบังลมไว้ให้ | Warm amber flame burning steady despite brisk sea breezes, as though the inn shields it",
                    80,
                    93,
                    9,
                    act="watch",
                ),
            ],
        ),
        scene(
            "fork-side-deck",
            "ระเบียงไม้ฝั่งทะเล | The seaward deck",
            "island-villa",
            [
                L(
                    None,
                    "คุณ ลุงคม และขิมถือตะเกียงเดินย่องออกมาที่ระเบียงฝั่งทะเล—ไม่มีผีโผล่มาแฮ่ มีเพียงแมวลายสลิดอ้วนตัวหนึ่งกำลังนั่งมองคลื่นอยู่ข้างกระดิ่งลม และบนโต๊ะมีกาน้ำชาใบเตยกาใหม่ที่เพิ่งชงร้อนๆ! | You, Uncle Kom, and Khim tiptoe onto the seaward deck—no shrieking ghost, just a chubby tabby cat watching the surf beside a freshly brewed second pot of pandan tea!",
                    "cut:wipe music:playful shot:pan sfx:bell-",
                ),
                L(
                    K,
                    "(ถอนหายใจโล่งอกจนแทบทรุด) โธ่!! แค่แมวทะเลอ้วนๆ นี่เอง! แต่... ใครชงชาใบเตยกาใหม่มาวางตรงนี้วะเนี่ย?! | (collapses in relief) Just a chubby beach tabby! Wait... who brewed a brand-new pot of hot tea?!",
                    "voice:surprised stand:gossip-khim=right",
                    "roast-laugh",
                ),
                L(
                    U,
                    "(ยกมือไหว้อากาศกลางระเบียงอย่างสุภาพ) ขอบคุณเจ้าบ้านครับ! แมวตัวนี้คือพนักงานต้อนรับของเรือนหมายเลข 0 แน่นอน | (offers a polite wai to the sea breeze) Thank you, host! This tabby is clearly Room Zero’s night manager.",
                    "voice:warm stand:gossip-uncle-kom=left,gossip-khim=right",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(ยิ้มลูบหัวแมวลายสลิดเบาๆ) ไม่ต้องกลัวแล้วขิม เรือนนี้ใจดีกว่าพูลวิลล่าที่เราจองไม่ติดตั้งเยอะ | (scratches the tabby’s ears) Nothing to fear, Khim—this ghost inn treats us kinder than any real resort.",
                    "voice:warm gap:quick",
                ),
            ],
            ask(
                "แมวลายสลิดเดินนำพวกคุณกลับเข้าไปในโถงห้อง 0 ใกล้ตีสี่แล้ว | The tabby escorts you back into Room Zero as 4 AM nears.",
                [
                    opt(
                        "pour-tea-friends",
                        "รินชาร้อนกาใหม่ไปปลุกส้มจี๊ด เจ และปลัดมานั่งดูดาวก่อนงีบเอาแรง! | Bring the fresh hot tea back to Somjeed, Jay, and Somchai for one quiet starlit toast!",
                        R(
                            K,
                            "ดีเลย! หายกลัวผีร้อยเปอร์เซ็นต์แล้วตอนนี้ อยากนั่งคุยกับเพื่อนให้คุ้มที่สุด! | Zero fear left—let’s savour every minute with the squad!",
                            "roast-laugh",
                        ),
                        "before-sunrise",
                        tone="sweet",
                        bond=4,
                    ),
                    opt(
                        "snap-tabby-photo",
                        "แอบถ่ายรูปแมวพนักงานต้อนรับคู่กับกุญแจหมายเลข 0 เก็บไว้เป็นหลักฐานทริปหลอน! | Snap a quick photo of the tabby night manager beside Key #0 as proof of our ghost trip!",
                        R(
                            U,
                            "ถ่ายติดแมวแต่ระวังรูปเรือนไม้พรุ่งนี้เช้าจะจางหายไปนะลูก! | Cat will show up—just don’t be shocked if the inn fades in tomorrow’s daylight!",
                            "roast-laugh",
                        ),
                        "before-sunrise",
                        tone="playful",
                        nerve=4,
                    ),
                    opt(
                        "check-van-keys",
                        "เดินไปเช็กรถตู้กับเจให้แน่ใจว่าพร้อมออกเดินทางทันรุ่งสางเมื่อวางกุญแจคืน | Check the van with Jay so we’re ready to roll smoothly after returning Key #0 at dawn",
                        R(
                            J,
                            "น้ำมันเต็มถัง เพลย์ลิสต์พร้อม หลับสักงีบแล้วเจอกันตีห้าครึ่งนะเพื่อน! | Full tank, playlist queued—quick nap till 5:30!",
                            "roast-laugh",
                        ),
                        "before-sunrise",
                        tone="honest",
                        nerve=3,
                        bond=2,
                    ),
                ],
            ),
            things=[
                thing(
                    "petrol-slip",
                    "receipt",
                    "ใบเสร็จปั๊มน้ำมันตีหนึ่ง | 1 AM petrol station receipt",
                    "ด้านหลังมีลายมือเจกับส้มจี๊ดเขียนแผนลับไว้ว่า 'รู้แล้วว่ารีสอร์ตปลอม แต่ขับไปต่อเถอะ อย่าเพิ่งให้ทริปจบ!' | On back, Jay and Somjeed scribbled: 'Know it’s a fake resort—keep driving, don’t let the trip end yet!'",
                    18,
                    93,
                    10,
                    as_="paper",
                    act="read",
                ),
            ],
        ),
        scene(
            "before-sunrise",
            "ตีห้าครึ่ง · ขอบฟ้าเริ่มสาง | 5:30 AM · First Pale Glow",
            "beach-sunset",
            [
                L(
                    None,
                    "ตีห้าสามสิบ ท้องฟ้าเหนือทะเลเปลี่ยนเป็นสีครามอมส้มอ่อนๆ ทุกคนตื่นขึ้นมาอย่างสดชื่นแปลกประหลาดราวกับนอนเต็มอิ่มแปดชั่วโมง ขนสัมภาระกลับขึ้นรถตู้ครบทุกใบ | 5:30 AM. Pale indigo streaks warm orange along the horizon. Everyone wakes miraculously rested as if after eight full hours, loading every bag back into the van.",
                    "cut:none mood:dawn music:lullaby shot:rise sfx:splash-",
                ),
                L(
                    S,
                    "(ยืนมองเรือนไม้ที่เริ่มมีหมอกเช้าโอบล้อม) สดชื่นจนไม่น่าเชื่อเลยว่านอนไปแค่ชั่วโมงกว่าๆ | (gazes back at the mist-wrapped inn) Rested like a whole weekend—on ninety minutes of sleep.",
                    "voice:warm stand:somjeed-planner=centre",
                    "roast-laugh",
                ),
                L(
                    U,
                    "แสงแรกกำลังจะแตะผิวน้ำแล้วลูก รีบเอากุญแจทองเหลืองหมายเลข 0 ไปวางคืนบนเคาน์เตอร์หน้ามุขเลย! | First sun’s about to kiss the sea—set Brass Key #0 back on the reception desk now!",
                    "voice:serious stand:gossip-uncle-kom=left,somjeed-planner=centre",
                    "neutral",
                ),
                L(
                    J,
                    "(สตาร์ตรถตู้รออยู่บนทางทราย) วางเสร็จแล้วรีบวิ่งขึ้นรถนะเพื่อน เดี๋ยวเราดูพระอาทิตย์ขึ้นจากหัวแหลมกัน! | (idling the van on the sand track) Drop the key and hop in—we’ll watch sunrise from the headland!",
                    "voice:happy stand:ally-jay=right",
                    "roast-laugh",
                ),
            ],
            go("mist-rising"),
        ),
        scene(
            "mist-rising",
            "หมอกเช้าโอบเรือนไม้ | Morning mist wraps the inn",
            "beach-sunset",
            [
                L(
                    None,
                    "หมอกสีขาวบางๆ ลอยขึ้นจากผิวน้ำทะเลโอบล้อมเสาไม้สักของเรือนหมายเลข 0 กระดิ่งลมไม้ไผ่ดังเบาๆ เหมือนกำลังเอ่ยคำอำลา | Pale sea mist lifts off the waves to wrap the teak stilts of Room Zero as bamboo wind chimes whisper a gentle farewell.",
                    "cut:none mood:dawn music:lullaby shot:pull sfx:bell-",
                ),
                L(
                    U,
                    "(ยืนประนมมือหันหน้าเข้าหาตัวเรือนอย่างเคารพ) ขอบคุณเจ้าบ้านสำหรับที่พักและชาใบเตยร้อนๆ นะครับ ไว้โอกาสหน้าจะทำบุญอุทิศไปให้ | (offers a quiet wai toward the eaves) Thank you for shelter and warm pandan tea—we’ll dedicate merit your way.",
                    "voice:warm stand:gossip-uncle-kom=left",
                    "neutral",
                ),
                L(
                    O,
                    "(ยิ้มอ่อนโยนกอดตุ๊กตาหมีงานวัดไว้ในมือ) คืนนี้เป็นคืนที่สงบและอบอุ่นที่สุดในรอบปีเลยครับทุกคน | (smiles cradling his temple-fair bear) Most peaceful, heartfelt night I’ve had all year.",
                    "voice:warm stand:officer-somchai=right,gossip-uncle-kom=left",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(กำกุญแจทองเหลืองหมายเลข 0 ที่ยังอุ่นอยู่ในมือเดินขึ้นชานไม้) เหลือแค่วางกุญแจคืนบนเคาน์เตอร์ก่อนแสงแรกมาถึง | (steps onto the porch gripping warm brass Key #0) Just return the key before first sunlight breaks.",
                    "voice:soft gap:quick",
                ),
            ],
            go("key-return"),
        ),
        scene(
            "key-return",
            "คืนกุญแจหมายเลขศูนย์ | Returning Key Number Zero",
            "beach-sunset",
            [
                L(
                    None,
                    "แสงอาทิตย์สีทองดวงแรกโผล่พ้นขอบทะเล คุณยืนถือ กุญแจทองเหลืองหมายเลข 0 อยู่หน้ามุขเรือนไม้ที่เริ่มเลือนรางกลางหมอกเช้าอย่างแผ่วเบา | The first golden rim of sunrise clears the ocean. You stand holding Brass Key #0 before the reception desk as morning mist wraps the timber inn.",
                    "cut:doors mood:dawn music:romantic shot:closer sfx:bell-",
                    card="05:45 น. · คืนกุญแจก่อนตะวันขึ้น | 5:45 AM · Before Sunrise",
                ),
                L(
                    O,
                    "(ยืนรออยู่ข้างรถตู้พร้อมหมีตัวใหญ่) เรียบร้อยไหมครับ ทุกคนรอฟังคำลาเรือนไม้หมายเลข 0 อยู่ | (waits by the van beside his giant bear) Ready? Everyone’s waiting to say goodbye to Room Zero.",
                    "voice:warm stand:officer-somchai=left",
                    "roast-laugh",
                ),
                L(
                    K,
                    "(เกาะหน้าต่างรถตู้โบกมือเรียก) รีบวางกุญแจแล้ววิ่งมาดูทะเลด้วยกันเร็วแก! | (waves from the van window) Leave the key and get over here for sunrise!",
                    "voice:excited stand:gossip-khim=right,officer-somchai=left",
                    "roast-laugh",
                ),
                L(
                    S,
                    "(ยิ้มกว้างใต้แสงเช้า) ขอบคุณที่จองทริปนี้นะ—ไม่ว่ามันจะพาเรามาที่ไหนก็ตาม | (beaming in first sunlight) Thanks for booking this trip—wherever it led us.",
                    "voice:happy stand:somjeed-planner=centre",
                    "roast-laugh",
                ),
            ],
            ask(
                "แสงแรกกำลังสาดทั่วแหลมทราย คุณจะอำลาเรือนไม้หมายเลข 0 และปิดทริปนี้ยังไง | First sunlight sweeps the cape. How do you part with Room Zero?",
                [
                    opt(
                        "leave-key-with-vow",
                        "(วางกุญแจหมายเลข 0 คู่กาน้ำชา) ขอบคุณสำหรับคืนพิเศษนี้—ปีหน้าเราจะกลับมาเจอกันอีก! | (sets Key #0 by the teapot) Thank you for this bonus night—we’ll return next year!",
                        R(
                            S,
                            "(วิ่งมากอดคอคุณแน่นตอนหมอกจางลง) ปีหน้าไม่ต้องพึ่งเรือนผีแล้ว เรานัดเจอกันจริงทุกปีเลยนะ! | (throws an arm round you as the mist clears) Next year no phantom inn needed—real reunion every year!",
                            "roast-laugh",
                        ),
                        "empty-cape",
                        tone="sweet",
                        bond=4,
                        needs=when(bond=(4, None)),
                    ),
                    opt(
                        "bow-thank-inn",
                        "(วางกุญแจคืนแล้วยกมือไหว้ลาเรือนไม้ตามลุงคม ก่อนวิ่งไปขึ้นรถตู้ดูตะวันขึ้นกับเพื่อนๆ) | (returns the key with a respectful wai beside Kom, then joins friends for sunrise)",
                        R(
                            U,
                            "งามมากลูก! ดูสิ กระดิ่งลมดังส่งท้ายให้พวกเราเดินทางกลับปลอดภัยแล้ว! | Well done! Hear the chimes blessing our drive home!",
                            "roast-laugh",
                        ),
                        "empty-cape",
                        tone="honest",
                        bond=3,
                        nerve=2,
                    ),
                    opt(
                        "leave-five-star-note",
                        "(วางกุญแจคืนพร้อมแบงก์ร้อยกับโน้ตสั้นๆ 'รีวิว 5 ดาว! ชาใบเตยอร่อยกว่าพูลวิลล่า!') | (returns the key with a note: '5-star review! Pandan tea beats every pool villa!')",
                        R(
                            K,
                            "โอ๊ย รีวิวห้าดาวให้โรงแรมผี!! แกนี่มันตัวตึงประจำแก๊งจริงๆ!! | Five-star review for a ghost hotel!! Peak comedy!!",
                            "roast-laugh",
                        ),
                        "empty-cape",
                        tone="playful",
                        nerve=4,
                    ),
                    opt(
                        "pocket-key-accident",
                        "(เผลอยัดกุญแจหมายเลข 0 ใส่กระเป๋ากางเกงติดมือวิ่งขึ้นรถตู้เฉยเลย!) | (accidentally stuffs Key #0 into your pocket and sprints onto the van!)",
                        R(
                            U,
                            "เฮ้ย!! หยุดรถก่อน!! กุญแจหมายเลข 0 ยังอยู่ในกระเป๋ากางเกงหลาน! เดี๋ยวติดไปกรุงเทพฯ ทั้งหลังนะ!! | HALT!! Key Zero’s still in your pocket! You’ll drag a ghost inn back to Bangkok!!",
                            "shocked-rage",
                        ),
                        "empty-cape",
                        tone="dodge",
                        nerve=-3,
                        bond=-3,
                    ),
                ],
                to=S,
                believed=out(
                    "empty-cape",
                    R(
                        S,
                        "ขึ้นรถเร็ว! พระอาทิตย์ขึ้นพ้นทะเลแล้ว สวยสุดๆ เลย! | Hop in! Sunrise just broke the waves—gorgeous!",
                        "roast-laugh",
                    ),
                    bond=2,
                    nerve=2,
                ),
                doubted=out(
                    "empty-cape",
                    R(
                        J,
                        "ออกรถครับทุกคน! เดี๋ยวแวะกินข้าวต้มปลาร้อนๆ หน้าหาดก่อนกลับกรุงเทพฯ! | Rolling out! Stopping for hot fish congee by the pier before Bangkok!",
                        "roast-laugh",
                    ),
                    nerve=1,
                ),
            ),
            things=[
                thing(
                    "sunrise-sand",
                    "footprints",
                    "รอยเท้าบนหาดทรายยามเช้า | Dawn footprints on the sand",
                    "รอยเท้าหกคู่จากรถตู้เดินไปหยุดตรงหน้าผืนทรายว่างเปล่าที่เมื่อคืนยังมีเรือนไม้ตั้งอยู่ | Six pairs of footprints leading to smooth, sunlit sand where a glowing timber inn stood five minutes ago",
                    80,
                    93,
                    10,
                    act="look",
                ),
            ],
        ),
        scene(
            "empty-cape",
            "หันกลับไปมองแหลมทราย | Looking back at the cape",
            "beach-sunset",
            [
                L(
                    None,
                    "รถตู้แล่นขึ้นถนนเลียบทะเล เมื่อมองกระจกหลัง แดดเช้าเผยเพียงหาดทรายขาวกับต้นสน—เรือนไม้หายไปแล้ว เหลือเพียงแมวลายสลิดนั่งเลียขนใต้ต้นสน | Climbing the coastal road, everyone looks back. Morning reveals only white sand and pines—the timber inn is gone, save one tabby grooming beneath a tree.",
                    "cut:wipe mood:clear music:chill shot:pull",
                ),
                L(
                    K,
                    "(อ้าปากค้างมองกระจกหลัง) ...เรือนไม้หายไปแล้วจริงๆ ด้วย... แต่แก้วชาใบเตยกลิ่นยังติดมืออยู่เลยนะแก | (jaw dropped at the rear window) ...The whole inn vanished... yet my fingers still smell of pandan tea.",
                    "voice:surprised stand:gossip-khim=right",
                    "shocked-rage",
                ),
                L(
                    J,
                    "(เปิดเพลงยุคเก้าศูนย์คลอเบาๆ แล้วยิ้ม) อย่างน้อยทริปนี้ก็ไม่จบลงตั้งแต่ตีหนึ่งที่ปั๊มน้ำมันนะทุกคน | (turns on the retro playlist smiling) At least our trip didn’t end at 1 AM at a petrol station.",
                    "voice:warm stand:ally-jay=left,gossip-khim=right",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(ยิ้มเอนหัวพิงกระจกรถตู้รับแดดเช้า) เป็นรีสอร์ตที่ไม่มีอยู่จริง... ที่ดีที่สุดในชีวิตเลย | (leans into morning sunlight smiling) Best imaginary resort of my entire life.",
                    "voice:warm gap:quick",
                ),
            ],
            go("pier-congee"),
        ),
        scene(
            "pier-congee",
            "ข้าวต้มปลาริมท่าเรือ | Pier fish congee at sunrise",
            "beach-sunset",
            [
                L(
                    None,
                    "เจ็ดโมงเช้า แสงแดดใสส่องเรือประมงสีฟ้าจอดเรียงราย ทุกคนนั่งซดข้าวต้มปลาร้อนๆ ริมท่าเรือโดยมีเสียงคลื่นและเสียงหัวเราะคลอตลอดมื้อ | 7 AM. Bright sun glints off moored blue fishing boats as everyone spoons hot pier fish congee amidst easy laughter.",
                    "cut:none mood:clear music:chill shot:pan",
                ),
                L(
                    O,
                    "กินให้อิ่มนะครับทุกคน เดี๋ยวกลับเข้าเมืองเมื่อไหร่ปลัดช่วยตามเรื่องเพจปลอมให้เอง | Eat up, everyone—once we’re back in town I’ll help chase down that fake booking page.",
                    "voice:warm stand:officer-somchai=left",
                    "roast-laugh",
                ),
                L(
                    U,
                    "แต่เรื่องเรือนไม้หมายเลข 0 เก็บไว้เล่ากันเฉพาะแก๊งเรานะ เดี๋ยวคนแห่ไปนอนเต็มหาด! | Keep Room Zero between us—otherwise tourists will camp all over that cape!",
                    "voice:playful stand:gossip-uncle-kom=right,officer-somchai=left",
                    "roast-laugh",
                ),
                L(
                    S,
                    "(ยกแก้วโอเลี้ยงชนกับทุกคน) แด่ทริปที่ไม่มีวันจบของพวกเรา! | (raises iced coffee) To the road trip that refused to end!",
                    "voice:happy stand:somjeed-planner=centre",
                    "roast-laugh",
                ),
            ],
            go("finish"),
        ),
    ],
    endings=[
        ending(
            "annual-seaside-vow",
            "secret",
            "คืนพิเศษที่ไม่มีวันหาย | The Extra Night That Stayed",
            "หนึ่งปีต่อมา แม้เจจะอยู่เชียงใหม่และส้มจี๊ดจะเรียนต่อต่างประเทศ ทั้งแก๊ง—พร้อมปลัดสมชายและลุงคม—ก็ยังทำตามสัญญาในสมุดเยี่ยมกลับมาเจอกันที่ชายหาดเดิม แหลมทรายตอนกลางวันยังคงว่างเปล่า แต่ทุกคนรู้ดีว่าความทรงจำจากห้องหมายเลข 0 จะอยู่กับแก๊งนี้ตลอดไป | One year later—despite Jay working in Chiang Mai and Somjeed studying abroad—the entire crew plus Deputy Somchai and Uncle Kom keep their guestbook vow and reunite on that exact beach. By day the cape stays empty sand, yet Room Zero’s warmth never faded.",
            "รับรู้ความรักของเพื่อน วางกุญแจหมายเลข 0 คืนอย่างเคารพ และรักษาสัญญากลับมาเจอกันทุกปี | Honour Room Zero’s rule and keep the friends’ annual seaside reunion vow",
            [
                L(
                    S,
                    "(ชูแก้วชาใบเตยริมหาดในหนึ่งปีให้หลัง) ครบปีแล้วนะทุกคน! ยินดีต้อนรับสู่การรวมตัวประจำปีของห้องหมายเลข 0! | (raises pandan tea by the waves a year later) One year later—welcome to the Room Zero annual reunion!",
                    "mood:clear music:romantic voice:happy shot:closer stand:somjeed-planner=centre fx:stars-",
                    "roast-laugh",
                ),
                L(
                    J,
                    "ขับจากเชียงใหม่มาสิบชั่วโมงเพื่อคืนนี้คืนเดียวเลยครับเพื่อน! | Drove ten hours down from Chiang Mai just for tonight!",
                    "voice:warm stand:ally-jay=left",
                    "roast-laugh",
                ),
            ],
            when(picked=["leave-key-with-vow"]),
            "beach-sunset",
        ),
        ending(
            "blessed-sunrise-drive",
            "good",
            "รุ่งสางบนถนนเลียบทะเล | Blessed Sunrise Drive",
            "ทุกคนแวะกินข้าวต้มปลาร้อนๆ ริมท่าเรือแล้วขับรถกลับกรุงเทพฯ อย่างอิ่มอกอิ่มใจ ปลัดสมชายช่วยตามเรื่องแจ้งตำรวจไซเบอร์ปิดเพจรีสอร์ตปลอมให้จนได้เงินมัดจำคืนครบทุกบาท และคืนที่เรือนไม้หมายเลข 0 กลายเป็นเรื่องเล่าสุดอบอุ่นประจำแก๊งไปตลอดกาล | Over steaming pier fish congee before heading home, Deputy Somchai helps cyber-police shut down the scam booking page and recover your deposit in full—leaving Room Zero as your squad’s fondest midnight memory.",
            "คืนกุญแจอย่างสุภาพตามกฎเจ้าบ้านและเดินทางกลับพร้อมรุ่งสางอันอบอุ่น | Return Key #0 respectfully at dawn and head home safely together",
            [
                L(
                    O,
                    "ปิดเพจมิจฉาชีพได้แล้วแถมได้เงินมัดจำคืนครบทุกบาทครับทุกคน! | Scam page shut down and every baht of your deposit recovered!",
                    "mood:clear music:triumph voice:happy shot:pan stand:officer-somchai=left,gossip-uncle-kom=right fx:confetti",
                    "roast-laugh",
                ),
                L(
                    U,
                    "เพราะคืนกุญแจหมายเลข 0 ตรงเวลาแท้ๆ โชคลาภเลยตามมาทันตาเห็น! | Returning Key Zero on time brought pure good fortune!",
                    "voice:excited",
                    "roast-laugh",
                ),
            ],
            when(picked=["bow-thank-inn"]),
            "beach-sunset",
        ),
        ending(
            "five-star-ghost-review",
            "funny",
            "รีวิวห้าดาวให้เรือนหมายเลข 0 | Five-Star Ghost Inn Review",
            "โน้ตรีวิวห้าดาว 'ชาใบเตยอร่อยกว่าพูลวิลล่า' ของคุณกับรูปแมวลายสลิดที่ขิมโพสต์ลงโซเชียลกลายเป็นกระทู้ตำนานทริปทะเลแห่งปี ชาวเน็ตแห่ไปตามหาเรือนไม้หมายเลข 0 แต่เจอเพียงหาดทรายว่างเปล่ากับแมวลายสลิดอ้วนที่นั่งรอกินปลาทูอย่างอารมณ์ดี | Your five-star note and Khim’s photo of the tabby night manager become Thailand’s favourite travel thread of the year. Tourists visit the headland hunting Room Zero and find only clean sand and a plump tabby expecting mackerel.",
            "ทิ้งรีวิวห้าดาวให้เรือนไม้ผีใจดีจนกลายเป็นตำนานชาวเน็ต | Leave a glowing five-star review for the kindly phantom inn",
            [
                L(
                    K,
                    "กระทู้รีวิวห้องหมายเลข 0 แชร์ไปแสนครั้งแล้วแก! มีคนเอาปลาทูไปฝากเจ้าแมวหน้าหาดทุกวันเลย! | Our Room Zero review hit a hundred thousand shares—tourists bring that tabby mackerel daily!",
                    "mood:clear music:festival voice:excited shot:rise stand:gossip-khim=centre fx:confetti",
                    "roast-laugh",
                ),
                L(
                    S,
                    "รีสอร์ตที่ไม่มีอยู่จริงแต่ได้คะแนนรีวิวเต็มห้าดาว มีที่เดียวในโลก! | Five-star rating for a hotel that doesn’t exist—one of a kind!",
                    "voice:playful stand:somjeed-planner=left",
                    "roast-laugh",
                ),
            ],
            when(picked=["leave-five-star-note"]),
            "beach-sunset",
        ),
        ending(
            "calm-ghost-captain",
            "funny",
            "หัวหน้าทริปใจนิ่งสู้ผี | Unflappable Ghost-Trip Captain",
            "ความนิ่งของคุณที่พลิกเรือนผีให้เป็น 'รีสอร์ตวินเทจไร้พนักงาน' ทำให้ขิมหายกลัวผีเป็นปลิดทิ้ง ตลอดทางกลับกรุงเทพฯ ทุกคนหัวเราะกันไม่หยุดและยกให้คุณเป็นหัวหน้าทริปถาวร—แค่รอบหน้าขอให้ส้มจี๊ดช่วยเช็กเลขบัญชีก่อนโอนเงินด้วยก็พอ | Turning a ghostly headland into a 'staffless vintage eco-villa' cures Khim’s fear of the dark on the spot. Laughter fills the van all the way to Bangkok, crowning you permanent trip captain—provided Somjeed checks booking URLs first.",
            "คุมสติได้ยอดเยี่ยมท่ามกลางเรือนไม้ลึกลับจนทั้งแก๊งสนุกสุดเหวี่ยง | Stay ice-cool inside the phantom inn until everyone laughs off the chill",
            [
                L(
                    J,
                    "ทริปหน้าให้แกเลือกที่พักอีกนะ แต่ส่งลิงก์ให้ส้มจี๊ดสแกนก่อนโอนเงินด้วย! | Pick the next beach spot too—just let Somjeed vet the booking link!",
                    "mood:clear music:playful voice:playful shot:pan stand:ally-jay=left,somjeed-planner=right",
                    "roast-laugh",
                ),
                L(
                    K,
                    "อย่างน้อยเรือนผีก็ไม่เคยเก็บค่ามินิบาร์เพิ่มนะแก! | Hey, the ghost inn never overcharged for minibar tea!",
                    "voice:happy",
                    "roast-laugh",
                ),
            ],
            when(nerve=(5, None)),
            "beach-sunset",
        ),
        ending(
            "key-zero-to-bangkok",
            "bad",
            "กุญแจหมายเลขศูนย์ติดกลับกรุงเทพฯ | Key Zero Rides to Bangkok",
            "คุณเผลอพกกุญแจหมายเลข 0 ขึ้นรถตู้จนลุงคมต้องสั่งเบรกเอี๊ยดกลางถนนเลียบหาดแล้ววิ่งย้อนกลับไปวางบนโขดหินตรงปลายแหลมที่เรือนไม้หายไปแล้ว เสียงกระดิ่งลมดังขึ้นแผ่วๆ กลางอากาศว่างเปล่า ก่อนกุญแจทองเหลืองจะเลือนหายไปพร้อมกลิ่นชาใบเตยจางๆ | Accidentally pocketing Key #0 forces Uncle Kom to slam the brakes so you can sprint back and leave it on a headland rock where the inn once stood. Soft wind chimes ring in clear morning air as the brass key fades out with a faint whiff of pandan tea.",
            "เผลอพกกุญแจห้อง 0 ติดกระเป๋าจนต้องเบรกรถวิ่งย้อนกลับไปคืน | Accidentally take Key #0 onto the van and scramble back to return it",
            [
                L(
                    U,
                    "(ปาดเหงื่อถอนหายใจเฮือกใหญ่) เกือบได้พกห้องหมายเลข 0 กลับไปเปิดสาขากรุงเทพฯ แล้วไหมล่ะหลาน! | (wipes his brow sighing) Nearly opened a Bangkok franchise of Room Zero!",
                    "mood:clear music:sad voice:playful shot:pull stand:gossip-uncle-kom=centre gap:long",
                    "facepalm-done",
                ),
                L(
                    "you",
                    "(ยิ้มแหยๆ มองกระเป๋ากางเกงที่ว่างเปล่า) ขอโทษลุงคม... อย่างน้อยท่านก็รับกุญแจคืนไปแล้วนะ | (checks empty pocket sheepishly) Sorry Uncle Kom... at least the house took its key back.",
                    "voice:soft gap:long",
                ),
            ],
            None,
            "beach-sunset",
        ),
    ],
    words=words(
        "รีสอร์ต,กุญแจ,หมายเลขศูนย์,ทะเล,ตีสอง,ชาใบเตย",
        "resort,key,number zero,beach,2 AM,pandan tea",
        "หลอก,โกง,ฆ่า,ตาย",
        "scam,cheat,kill,die",
    ),
    leads_to=(
        "s06-hospital-night-escape",
        "กลับจากทริปทะเลลึกลับได้ไม่นาน คุณดันเข้าโรงพยาบาลแล้วแอบหนีลงมากินลูกชิ้นหน้าตึกตอนกลางคืน—โดยมีนางพยาบาลผีเดินคุมกายภาพบำบัดอยู่ข้างๆ | Not long after the misty beach trip, you sneak out of a hospital ward at midnight for meatballs—escorted by a ghost nurse running walking therapy",
    ),
    cover={"who": S, "backdrop": "backdrop.island-villa"},
)
