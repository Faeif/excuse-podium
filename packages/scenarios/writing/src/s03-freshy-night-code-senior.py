from dsl import *

# TRUTH: All year long, 51 small gifts arrived at freshman Phupha's locker signed with YOUR student code: warm pork skewers, yellow sticky notes before midterms, a tiny fried-egg eraser. You sent NONE of them — you barely survive sophomore year while hiding your alien antenna under a headband.
# WHO DID IT: Khaohom, the quiet classmate who sits next to Phupha in every lecture. She was too shy to talk to him, heard you forgot your own code-junior, and borrowed your code number to send things he actually needed. Nam (from high school, whose dad delivers ice at 5 AM) helped drop them off before sunrise.
# GIFT 52: Still sealed in Ton's grill crate. Inside is a doodle of two people at a lecture bench, signed with Khaohom's real name — plus a green-blinking headband she sewed because she noticed yours slipped once in the rain.
P, T, K, J, N = (
    "nong-phupha",
    "ton-moopping",
    "khaohom-line",
    "class-rep-joke",
    "desk-mate-nam",
)

play(
    "s03-freshy-night-code-senior",
    "พี่รหัสที่ไม่เคยส่งของ | The Code Senior Who Sent Nothing",
    "น้องรหัสตามหาพี่รหัสเทพที่ส่งของให้ห้าสิบเอ็ดชิ้น ปัญหาคือคุณไม่เคยส่งสักชิ้น | Your junior hunts for the angel senior who sent fifty-one gifts. You sent zero",
    "คืนเปิดสายรหัส น้องภูผาถือกล่องของขวัญห้าสิบเอ็ดชิ้นเดินตามหาพี่รหัสในตำนาน ปัญหาคือรหัสบนป้ายชื่อคือรหัสคุณ แต่ทั้งปีคุณไม่เคยซื้อให้แม้แต่หมูปิ้งไม้เดียว | On reveal night, freshman Phupha carries fifty-one gifts looking for his legendary senior. The code on his tag is yours. You never bought him a single pork skewer.",
    "heart",
    "s03-campus-dorm",
    cast=[
        cast(
            P,
            "น้องภูผา น้องรหัส | Phupha the Freshman",
            "avatar.u1-highschool",
            "ปีหนึ่งถือสมุดจดของขวัญทุกชิ้น จำได้แม้แต่วันที่ฝนตกแล้วหมูปิ้งยังอุ่น | First-year carrying a logbook of every gift. Remembers which rainy Tuesday the pork was still warm",
            "กลัวว่าพี่รหัสตัวจริงจะไม่เหมือนในหัว | Afraid the real senior will not match the person he imagined",
        ),
        cast(
            T,
            "ต้น พ่อค้าหมูปิ้ง | Ton the Grill Vendor",
            "cast.dorm-night.ton.neutral",
            "ขายหมูปิ้งหน้าคณะ จำลูกค้าได้จากจำนวนไม้กับความเกรียม | Sells grilled pork by the faculty gate. Knows every student by stick count and char level",
            "เก็บกล่องที่ 52 ไว้ใต้ลังน้ำแข็งตามที่คนฝากสั่ง | Keeps gift 52 under the ice chest as the real sender asked",
        ),
        cast(
            K,
            "ข้าวหอม สายรหัสเดียวกัน | Khaohom of the Code Line",
            "avatar.f2-cafe",
            "นั่งข้างภูผาทุกวิชา เงียบที่สุดในแถวหลัง วาดรูปเก่งแต่ไม่เคยยื่นให้ใครดู | Sits beside Phupha in every lecture. Quietest in the back row, draws constantly, shows nobody",
            "เป็นคนส่งของขวัญทั้งห้าสิบเอ็ดชิ้นในชื่อรหัสของคุณ | Sent all fifty-one gifts under your code number",
        ),
        cast(
            J,
            "โจ๊ก ฝ่ายกิจกรรม | Joke from Activities",
            "cast.classroom-r301.captain-joke.neutral",
            "หัวหน้าห้องเก่าจากมัธยม ตอนนี้คุมไมค์เวทีเฟรชชี่ไนท์ และยังช่วยคุณกลบเกลื่อนเหมือนเดิม | Your old class rep from high school. Runs the Freshy Night mic, still covering for you on reflex",
            "แอบรู้ว่ารายชื่อสายรหัสถูกแก้ปากกาแดงเมื่อต้นเทอม | Noticed someone circled your code in red pen at term start",
        ),
        cast(
            N,
            "น้ำ เพื่อนส่งน้ำแข็ง | Nam the Ice Runner",
            "avatar.u2-sleepy",
            "เพื่อนร่วมโต๊ะขี้เซาจากมัธยม ช่วยพ่อส่งน้ำแข็งตีห้า เลยเห็นใครแอบวางของหน้าตึกทุกเช้า | Your sleepy high-school deskmate. Delivers ice at 5 AM and sees who drops parcels at dawn",
            "เป็นคนช่วยข้าวหอมวางกล่องตั้งแต่อาทิตย์ที่สอง | Has helped Khaohom drop off boxes since week two",
        ),
    ],
    follows=after(
        "s01-alien-transfer-student",
        "นักเรียนย้ายมาใหม่ หนวดเสาอากาศโผล่กลางคาบ | Transfer Student, Antenna Showing Mid-Class",
        2,
        (
            "still-missing",
            "ยังขาดอยู่คนหนึ่ง | Still One Missing",
            [
                L(
                    None,
                    "หนึ่งปีหลังครูเกษมถอดแว่นกลางสนาม ยานแม่ให้คุณเรียนต่อมหาลัยพร้อมโจ๊กกับน้ำ เงื่อนไขเดียวคือห้ามให้ที่คาดผมหลุดกลางงานรับน้อง | A year after Teacher Kasem took off his shades, the mothership let you start university with Joke and Nam. One rule: keep the headband on at Freshy Night.",
                    "mood:evening music:playful shot:pan",
                ),
            ],
        ),
        (
            "here",
            "ขอเวลาอีกหน่อย | A Little More Time",
            [
                L(
                    None,
                    "ยานแม่ต่อวีซ่าให้คุณอีกสี่ปีเพื่อศึกษาชีวิตมหาลัย อาหารมื้อแรกที่โจ๊กพามากินคือหมูปิ้งหน้าคณะ และคุณก็ลืมเรื่องจับสายรหัสไปสนิท | The mothership renewed your stay for four years of university research. Joke took you for grilled pork on day one, and you completely forgot about freshman code-line duty.",
                    "mood:evening music:playful shot:pan",
                ),
            ],
        ),
        (
            "observer-eight",
            "ผู้สังเกตการณ์แปด | Observer Eight",
            [
                L(
                    None,
                    "น้ำกลับลงมาจากยานแม่พร้อมความสามารถตื่นตีห้าไปส่งน้ำแข็ง ส่วนคุณได้เข้ามหาลัยเดียวกัน และเพิ่งรู้คืนนี้ว่าตัวเองมีน้องรหัส | Nam returned from orbit able to wake at five for ice runs. You enrolled at the same university, and only learned tonight you have a junior.",
                    "mood:evening music:chill shot:hand",
                ),
            ],
        ),
        (
            "a-plane",
            "เครื่องบิน | A Plane",
            [
                L(
                    None,
                    "ชมรมไขปริศนามัธยมแยกย้ายกันเข้ามหาลัย ไม่มีใครพูดเรื่องยานอีก ยกเว้นโจ๊กที่ยังพกที่คาดผมสำรองให้คุณเสมอในงานใหญ่ | The mystery club graduated into university. Nobody mentions the ship now, except Joke, who still carries a spare headband for you at big events.",
                    "mood:evening music:playful shot:pan",
                ),
            ],
        ),
        (
            "empty-desk",
            "โต๊ะริมหน้าต่าง | The Desk by the Window",
            [
                L(
                    None,
                    "คุณขอกลับลงมาเรียนมหาลัยเพราะคิดถึงไข่ดาวบนโต๊ะเลขที่ 32 โจ๊กจองที่นั่งข้างๆ ไว้ให้ แต่ไม่มีใครเตือนคุณเรื่องสายรหัส | You asked to come back down for university because you missed the fried egg on desk 32. Joke saved you a seat, and forgot to explain code seniors.",
                    "mood:evening music:quiet shot:hand",
                ),
            ],
        ),
        [
            L(
                None,
                "คืนเปิดสายรหัสหน้าตึกคณะ โจ๊กยืนถือไมค์อยู่บนเวที ส่วนคุณเพิ่งรู้เมื่อสิบนาทีก่อนว่าตัวเองมีน้องรหัส และเขาได้ของขวัญไปแล้วห้าสิบเอ็ดชิ้น | Code-reveal night outside the faculty. Joke holds the mic onstage, and you learned ten minutes ago that you have a junior who already received fifty-one gifts.",
                "mood:evening music:playful shot:pan",
            ),
        ],
    ),
    meters=[
        meter(
            "cover",
            "เนียนพี่รหัส | Senior cover",
            -1,
            6,
            "secret",
            "ขึ้นเมื่อตอบเรื่องของขวัญได้ไม่หลุด | Rises when you bluff past the gift details",
        ),
        meter(
            "warmth",
            "ตามหาคนส่งจริง | Finding the sender",
            -1,
            6,
            "heart",
            "ขึ้นเมื่อสืบหาคนที่แอบใจดีแทนคุณ | Rises when you trace who was really kind",
        ),
    ],
    scenes=[
        scene(
            "market-open",
            "กล่องห้าสิบเอ็ดใบ | Fifty-one boxes",
            "night-market",
            [
                L(
                    None,
                    "ไฟตลาดนัดหลังเวทีเฟรชชี่เปิดสว่าง น้องปีหนึ่งคนหนึ่งอุ้มลังพลาสติกใหญ่กว่าตัวเดินตรงมาหาคุณ บนลังมีสติกเกอร์รหัส 67042 แปะเรียงกันห้าสิบเอ็ดดวง | Lights blaze behind the Freshy stage. A freshman hugs a plastic crate wider than his shoulders straight toward you. Fifty-one stickers bearing code 67042 line its side.",
                    "cut:curtain mood:evening music:festival shot:pan sfx:bell-",
                    card="หลังเวทีเฟรชชี่ไนท์ 19:10 น. | Backstage, 7:10 PM",
                ),
                L(
                    P,
                    "พี่รหัสครับ! ในที่สุดก็เจอ! ผมเก็บริบบิ้นไว้ครบทุกเส้นเลยครับ! | Senior! Found you at last! I kept every single ribbon!",
                    "voice:excited shot:closer stand:nong-phupha=centre fx:stars-",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(จับที่คาดผมแน่น หนวดข้างซ้ายสั่นนิดๆ) เดี๋ยวนะ... ห้าสิบเอ็ดชิ้นเลยเหรอ | (grips headband; left antenna twitches) Hold on... fifty-one?",
                    "voice:nervous gap:quick",
                ),
                L(
                    J,
                    "(กระซิบข้างหู ถือไมค์บังปาก) เล่นตามน้ำก่อนแก เดี๋ยวฉันหาให้ว่าใครแอบใช้รหัสแกส่งของ | (whispers behind his mic) Play along for now. I’ll find out who used your code.",
                    "voice:whisper stand:class-rep-joke=left,nong-phupha=right",
                    "neutral",
                ),
                L(
                    P,
                    "ถามก่อนเลยครับเพื่อความชัวร์ ของขวัญชิ้นแรกที่พี่วางหน้าล็อกเกอร์ผมคืออะไรครับ | Quick test to be sure! What was the very first gift you left at my locker?",
                    "voice:curious gap:long shot:cuts",
                    "neutral",
                ),
            ],
            ask(
                "ภูผาเปิดสมุดจดรอคำตอบ ริบบิ้นสีเขียวโผล่ออกมาจากกล่อง | Phupha opens his logbook. A green ribbon pokes out of the crate.",
                [
                    opt(
                        "guess-pork",
                        "หมูปิ้งสี่ไม้ ข้าวเหนียวห่อหนึ่ง อุ่นๆ เลย | Four pork skewers and sticky rice, still warm",
                        R(
                            P,
                            "เกือบถูกครับ! อันนั้นชิ้นที่สาม ชิ้นแรกเป็นยางลบไข่ดาว แต่พี่จำข้าวเหนียวได้ก็เจ๋งแล้วครับ! | Close! That was gift three. First was a fried-egg eraser, though remembering the rice counts!",
                            "roast-laugh",
                        ),
                        "early-check",
                        tone="bluff",
                        cover=2,
                    ),
                    opt(
                        "ask-hint",
                        "ลองเปิดสมุดหน้าแรกให้ดูสิ อยากรู้ว่าลายมือนั้นยังชัดไหม | Show me page one. Want to see if the ink held up",
                        R(
                            P,
                            "พี่นี่ถ่อมตัวจัง ลายมือสวยจะตายครับ ตัวกลมๆ เอียงซ้ายนิดนึงเหมือนคนถนัดซ้ายเลย | So modest! The handwriting is gorgeous, round and slanted left like a left-hander’s.",
                            "neutral",
                        ),
                        "early-check",
                        tone="sneaky",
                        warmth=2,
                    ),
                    opt(
                        "confess-early",
                        "ถ้าบอกว่าไม่ได้เป็นคนส่งเลยสักชิ้น จะเชื่อไหม | If I said I didn’t send a single one, would you believe it?",
                        R(
                            P,
                            "(หัวเราะลั่น) มุกนี้พี่โจ๊กก็เตือนไว้แล้วครับ ว่าพี่รหัสผมชอบแกล้งหน้าตาย! | (laughs loudly) Joke warned me you do deadpan pranks!",
                            "roast-laugh",
                        ),
                        "early-check",
                        tone="honest",
                        warmth=1,
                        cover=1,
                    ),
                ],
                to=P,
                believed=out(
                    "early-check",
                    R(
                        P,
                        "โห พี่จำละเอียดขนาดนี้ ผมเกือบน้ำตาไหลแล้วครับ! | Whoa, you remember that much? I’m actually tearing up!",
                        "roast-laugh",
                    ),
                    cover=3,
                ),
                doubted=out(
                    "early-check",
                    R(
                        P,
                        "เอ๊ะ... แปลกจัง ปกติพี่จำได้แม้แต่รสชาติยาดมผมนะครับ | Huh... weird. Usually you even remember my inhaler brand.",
                        "shocked-rage",
                    ),
                    warmth=2,
                ),
            ),
            things=[
                thing(
                    "logbook",
                    "notebook",
                    "สมุดจดของขวัญภูผา | Phupha’s gift logbook",
                    "ห้าสิบเอ็ดบรรทัด มีโน้ตทุกวันอังคารเวลา 06:40 น. เขียนด้วยปากกาสีเขียวหมึกซึม ตัวอักษรเอียงซ้าย | Fifty-one entries, every Tuesday at 6:40 AM, in green fountain ink slanted left",
                    82,
                    93,
                    10,
                    as_="paper",
                    act="read",
                ),
            ],
        ),
        scene(
            "grill-clue",
            "กลิ่นหมูปิ้งตีห้า | Five-AM smoke",
            "night-market",
            [
                L(
                    None,
                    "คุณพาภูผาแวะซื้อน้ำแล้วปลีกตัวมาหน้าเตาหมูปิ้ง ควันหอมฟุ้ง ต้นพ่อค้าหมูปิ้งพลิกไม้อย่างใจเย็น | You send Phupha for a drink and slip over to the pork stall. Fragrant smoke curls up as Ton flips skewers calmly.",
                    "cut:wipe music:playful shot:pan sfx:sizzle-",
                ),
                L(
                    T,
                    "อ้าว รหัส 67042 มาเองเหรอครับ ปกติเห็นฝากคนอื่นมารับทุกวันอังคาร | Oh, code 67042 in person? Usually someone else picks them up every Tuesday.",
                    "voice:calm stand:ton-moopping=right",
                    "neutral",
                ),
                L(
                    "you",
                    "เดี๋ยวนะ ใครมารับทุกวันอังคาร | Wait. Who picks them up every Tuesday?",
                    "voice:surprised gap:quick",
                ),
                L(
                    T,
                    "ผู้หญิงตัวเล็กๆ สะพายกระเป๋าผ้าสีครีมครับ สั่งแบบไม่เอาส่วนไหม้ บอกว่าน้องเป็นร้อนในง่าย แล้วก็ชอบจ่ายเหรียญสิบเรียงใหม่เอี่ยม | Small woman, cream tote bag. Orders no burnt edges because her junior gets mouth ulcers, and pays in shiny ten-baht coins.",
                    "voice:warm shot:closer",
                    "roast-laugh",
                ),
                L(
                    K,
                    "(เดินถือแก้วน้ำแข็งผ่านมา ชะงักกึกแล้วรีบดึงสายกระเป๋าผ้าสีครีมหลบ) ...เอ่อ พี่ต้น ขอน้ำจิ้มเพิ่มถุงหนึ่งค่ะ | (walks past with iced tea, freezes, tucks her cream tote behind her) ...Um, Ton, one extra chilli dip please.",
                    "voice:nervous stand:khaohom-line=back-left,ton-moopping=right fx:sweat",
                    "shocked-rage",
                    moves=[
                        move(
                            K,
                            (0, 12, 0, 100, 0, "neutral"),
                            (0.6, 22, 0, 105, -4, "shocked-rage"),
                        )
                    ],
                ),
            ],
            ask(
                "ข้าวหอมกำลังจะเดินหนี ส่วนโจ๊กโบกมือเรียกจากหลังเวที | Khaohom is edging away while Joke waves from backstage.",
                [
                    opt(
                        "follow-khaohom",
                        "ตามข้าวหอมไปคุยเงียบๆ ตรงหลังซุ้ม | Follow Khaohom quietly behind the stalls",
                        R(
                            K,
                            "(กอดกระเป๋าแน่น) มะ...ไม่มีอะไรค่ะ แค่มาซื้อหมูปิ้งให้เพื่อน | (hugs her tote) N-nothing! Just buying pork for a friend.",
                            "shocked-rage",
                        ),
                        "fork-khaohom",
                        tone="kind",
                        warmth=3,
                    ),
                    opt(
                        "check-stage",
                        "ไปหาโจ๊กหลังเวที ขอดูรายชื่อสายรหัสก่อน | Head backstage to Joke and check the code sheet first",
                        R(
                            J,
                            "มาพอดีเลยแก รายชื่อสายรหัสมีรอยปากกาสีเขียวแก้เลขไว้ด้วย | Right on time. Someone marked your number in green ink on the roster.",
                            "neutral",
                        ),
                        "fork-register",
                        tone="bold",
                        cover=2,
                        warmth=1,
                    ),
                    opt(
                        "ask-ton-crate",
                        "ถามพี่ต้นว่ามีของฝากอะไรทิ้งไว้ใต้เคาน์เตอร์ไหม | Ask Ton if anything was left behind the counter",
                        R(
                            T,
                            "(ยิ้มมุมปาก) มีกล่องหนึ่งครับ คนฝากบอกว่าให้ยื่นตอนเที่ยงคืน ถ้าพี่รหัสตัวจริงยังไม่โผล่ | (smirks) One box. Sender said hand it over at midnight if the real senior never showed.",
                            "roast-laugh",
                        ),
                        "fork-khaohom",
                        tone="sneaky",
                        warmth=2,
                        cover=1,
                    ),
                ],
            ),
            things=[
                thing(
                    "grill-box",
                    "cardboard-boxes",
                    "กล่องหมายเลข 52 ใต้ลัง | Box #52 under the ice chest",
                    "กล่องผูกริบบิ้นสีเขียวสด ข้างบนเขียนเลข 52 ยังไม่ได้แกะ มีกลิ่นแป้งโดว์กับกระดาษวาดเขียน | A box tied with bright green ribbon, marked 52, still sealed. Smells faintly of sketch paper",
                    16,
                    93,
                    11,
                    act="smell",
                ),
            ],
        ),
        scene(
            "fork-khaohom",
            "กระเป๋าผ้าสีครีม | The cream tote",
            "night-market",
            [
                L(
                    None,
                    "หลังเต็นท์ขายน้ำ ลมพัดธงราวสะบัด ข้าวหอมนั่งถือแก้วชาที่น้ำแข็งละลายหมดแล้ว | Behind the drinks tent, bunting flutters. Khaohom sits with a tea whose ice has completely melted.",
                    "cut:blinds music:quiet shot:pull",
                ),
                L(
                    K,
                    "พี่อย่าโกรธหนูนะคะ ที่แอบใช้เลขรหัสพี่... วันแรกที่รับน้อง ภูผานั่งรอพี่รหัสอยู่คนเดียวจนลานมืดเลยค่ะ | Please don’t be mad I used your code... On day one Phupha sat waiting for his senior until the courtyard went dark.",
                    "voice:soft stand:khaohom-line=centre gap:long",
                    "facepalm-done",
                ),
                L(
                    "you",
                    "แล้วทำไมไม่บอกเขาไปเลยว่าเธอเป็นคนส่ง | Then why didn’t you tell him it was you?",
                    "voice:warm gap:quick",
                ),
                L(
                    K,
                    "หนูพูดกับเขาทีไร เสียงสั่นทุกทีเลยค่ะ แค่วางของแล้วเขียนรหัสพี่ไว้ หนูยังแอบดูเขายิ้มได้จากโต๊ะข้างๆ | Every time I speak to him my voice shakes. Writing your code meant I could still watch him smile from the next seat.",
                    "voice:hesitant shot:closer",
                    "facepalm-done",
                ),
                L(
                    N,
                    "(โผล่มาจากข้างรถเข็นน้ำแข็ง ตาปรือ) บอกแล้วใช่ไหม ว่าวันนึงเขาจะจับได้... หนวดพี่มันกระดิกตอนพี่ตกใจด้วยนะ | (emerges beside an ice cart, half-asleep) Told you they’d find out... Also, your antenna wiggles when you’re startled.",
                    "voice:deadpan stand:desk-mate-nam=left,khaohom-line=right",
                    "neutral",
                ),
            ],
            ask(
                "ข้าวหอมก้มมองถุงมือวาดรูปที่เปื้อนหมึกสีเขียว | Khaohom stares down at green ink on her left fingers.",
                [
                    opt(
                        "promise-quiet",
                        "งั้นเดี๋ยวรับหน้าให้ก่อน แต่กล่องที่ 52 เธอต้องเป็นคนให้เอง | I’ll cover for now, but you hand over box 52 yourself",
                        R(
                            K,
                            "(เงยหน้า ตาวาว) ...จริงเหรอคะ แต่หนูยังไม่ได้ซ้อมพูดเลย | (looks up, eyes bright) ...Really? I haven’t rehearsed a single word.",
                            "shocked-rage",
                        ),
                        "ice-cart",
                        tone="kind",
                        warmth=3,
                    ),
                    opt(
                        "tease-nam",
                        "น้ำ! นายช่วยเขามาทั้งปีแล้วไม่เคยบอกกันเลยนะ | Nam! You helped her all year and never said a word?",
                        R(
                            N,
                            "ก็พี่หลับทุกเช้าตอนตีห้า ส่วนข้าวหอมตื่นมานั่งรอน้ำแข็งพร้อมหมูปิ้ง | You were asleep at five AM. Khaohom was already waiting by the ice truck with pork.",
                            "roast-laugh",
                        ),
                        "ice-cart",
                        tone="playful",
                        cover=2,
                        warmth=1,
                    ),
                    opt(
                        "take-credit-plan",
                        "เธอสอนข้อมูลทั้ง 51 ชิ้นมาเลย เดี๋ยวคืนนี้แสดงให้สมบทบาทเอง | Brief me on all 51 gifts. Tonight I’ll play the part properly",
                        R(
                            K,
                            "(ลังเลก่อนพยักหน้าช้าๆ) ค่ะ... ขอแค่ภูผาไม่ผิดหวังก็พอ | (hesitates, then nods slowly) Okay... as long as Phupha isn’t disappointed.",
                            "facepalm-done",
                        ),
                        "ice-cart",
                        tone="bluff",
                        cover=3,
                    ),
                ],
            ),
            things=[
                thing(
                    "ink-sketch",
                    "photo-strip",
                    "ภาพสเก็ตช์ในกระเป๋าข้าวหอม | Sketch inside Khaohom’s tote",
                    "รูปวาดภูผาหลับฟุบโต๊ะเลกเชอร์ มีขนมปังวางข้างข้อศอก ข้างล่างเขียนวันที่ทุกแผ่น | Sketches of Phupha napping on a lecture bench with bread beside his elbow, every page dated",
                    79,
                    93,
                    10,
                    as_="paper",
                    act="look",
                ),
            ],
        ),
        scene(
            "fork-register",
            "รายชื่อปากกาเขียว | The green-ink roster",
            "concert-stage",
            [
                L(
                    None,
                    "หลังเวทีเฟรชชี่เสียงซาวด์เช็กดังตึ้บๆ โจ๊กกางบอร์ดรายชื่อสายรหัสให้ดูใต้ไฟฉายมือถือ | Behind the stage, bass thumps through soundcheck. Joke shines his phone torch on the code-line clipboard.",
                    "cut:wipe music:mystery shot:closer sfx:static-",
                ),
                L(
                    J,
                    "ดูตรงนี้ รหัส 67042 ของแก มีคนเอาปากกาเขียววงไว้ แล้วข้างใต้มีโน้ตเล็กๆ ว่า 'น้องแพ้ถั่ว' | Look here. Your code 67042 is circled in green ink, with a tiny note: 'allergic to peanuts'.",
                    "voice:serious stand:class-rep-joke=left",
                    "neutral",
                ),
                L(
                    N,
                    "(เดินถือแก้วน้ำแข็งมาวางบนลำโพง) ปากกาเขียวด้ามนั้นของข้าวหอมครับ ผมเป็นคนขี่รถไปส่งของกับเธอทุกเช้าวันอังคาร | (sets an ice cup on the amp) That green pen is Khaohom’s. I’ve been riding with her to drop gifts every Tuesday morning.",
                    "voice:calm stand:desk-mate-nam=right,class-rep-joke=left",
                    "neutral",
                ),
                L(
                    "you",
                    "เธอรู้เรื่องภูผาแพ้ถั่วได้ยังไง | How did she know Phupha is allergic to peanuts?",
                    "voice:curious gap:quick",
                ),
                L(
                    N,
                    "เพราะเธอนั่งข้างเขามาตลอดปีครับ วันสอบกลางภาคเขาเกือบหยิบคุกกี้ถั่ว เธอปัดตกพื้นแล้วแกล้งบอกว่าแมลงวันเกาะ | She sits next to him all year. At midterms he nearly ate a peanut cookie, so she knocked it off and blamed a fly.",
                    "voice:warm gap:long",
                    "roast-laugh",
                ),
            ],
            ask(
                "โจ๊กเตรียมเปิดเพลงเปิดตัวสายรหัสในอีกสิบห้านาที | Joke cues the reveal music in fifteen minutes.",
                [
                    opt(
                        "find-khaohom-now",
                        "พาไปหาข้าวหอมเดี๋ยวนี้เลย เรื่องนี้ต้องคุยกับเจ้าตัว | Take me to Khaohom right now. She needs to hear this",
                        R(
                            N,
                            "อยู่หลังซุ้มหมูปิ้งครับ กำลังกอดกล่องที่ 52 เหมือนกลัวมันระเบิด | Behind the pork stall, hugging box 52 like it might explode.",
                            "roast-laugh",
                        ),
                        "ice-cart",
                        tone="kind",
                        warmth=3,
                    ),
                    opt(
                        "study-roster",
                        "ถ่ายรูปรายชื่อกับโน้ตแพ้ถั่วไว้ เผื่อโดนภูผาซักบนเวที | Snap a photo of the peanut note in case Phupha quizzes me onstage",
                        R(
                            J,
                            "สมเป็นสายลับต่างดาว วางแผนเผื่อไว้ก่อนตลอด | Classic space spy. Always prepping contingency intel.",
                            "roast-laugh",
                        ),
                        "ice-cart",
                        tone="sneaky",
                        cover=3,
                    ),
                    opt(
                        "tell-joke-truth",
                        "โจ๊ก เปลี่ยนสคริปต์เวทีหน่อยได้ไหม คืนนี้ไม่ควรเป็นฉันคนเดียวที่รับคำขอบคุณ | Joke, can we tweak the stage script? I shouldn’t take the credit alone",
                        R(
                            J,
                            "(ยิ้มกว้าง) รอคำนี้อยู่เลย เดี๋ยวฉันเตรียมไมค์ไว้ให้สองตัว | (grins) Been waiting to hear that. I’ll set up two mics.",
                            "roast-laugh",
                        ),
                        "ice-cart",
                        tone="honest",
                        warmth=2,
                        cover=1,
                    ),
                ],
            ),
            things=[
                thing(
                    "roster-clip",
                    "clipboard",
                    "บอร์ดรายชื่อสายรหัส | Code-line clipboard",
                    "มุมกระดาษมีรอยวาดรูปไข่ดาวเล็กๆ เหมือนรูปในสมุดของภูผาเป๊ะ | In the corner sits a tiny doodled fried egg, identical to the one in Phupha’s logbook",
                    18,
                    93,
                    10,
                    as_="paper",
                    act="read",
                ),
            ],
        ),
        scene(
            "ice-cart",
            "ไข่ดาวบนลังน้ำแข็ง | Fried eggs on ice",
            "night-market",
            [
                L(
                    None,
                    "ข้างรถเข็นน้ำแข็งของน้ำ ไฟนีออนสีขาวสะท้อนไอน้ำเย็น นี่เป็นมุมเงียบที่สุดในงาน | Beside Nam’s ice cart, pale neon hits cold mist. It is the quietest corner of the fair.",
                    "cut:black mood:night music:quiet shot:pull",
                    card="ซอกหลังตึกคณะ 19:35 น. | Behind the faculty, 7:35 PM",
                ),
                L(
                    N,
                    "(ยื่นถุงน้ำแข็งให้คุณประคบขมับ) ข้าวหอมเคยเล่าให้ฟังว่า ตอนเปิดเทอมภูผาโทรหาแม่แล้วร้องไห้หลังตึกเพราะไม่มีเพื่อน | (hands you an ice pack) Khaohom told me Phupha cried on the phone to his mum behind this building in week one because he had no friends.",
                    "voice:soft stand:desk-mate-nam=left gap:long",
                    "neutral",
                ),
                L(
                    K,
                    "(นั่งกอดเข่าอยู่บนลัง) หนูก็ไม่มีเพื่อนเหมือนกันค่ะ แต่พอแกล้งส่งของให้ในชื่อพี่ หนูเลยมีเรื่องต้องตื่นเช้าทุกวันอังคาร | (hugs her knees on a crate) I had no friends either. Pretending to send things under your code gave me a reason to wake up every Tuesday.",
                    "voice:soft stand:khaohom-line=right,desk-mate-nam=left gap:long",
                    "facepalm-done",
                ),
                L(
                    "you",
                    "(นึกถึงไข่ดาวบนโต๊ะเรียนตอนมัธยม) ...ฉันเข้าใจนะ ว่าการมีใครวางของไว้ให้ตอนเช้ามันรู้สึกยังไง | (remembers the fried egg on the high-school desk) ...I know what it feels like when someone leaves food on your desk.",
                    "voice:warm gap:long shot:closer",
                ),
                L(
                    T,
                    "(เดินถือกล่องผูกริบบิ้นเขียวมาวางตรงกลาง) ห้าทุ่มยังไม่ถึง แต่ผมว่ากล่องที่ 52 ควรอยู่ตรงนี้แล้วล่ะครับ | (sets the green-ribbon box between you) Not midnight yet, but I reckon box 52 belongs here now.",
                    "voice:warm stand:ton-moopping=centre",
                    "roast-laugh",
                ),
            ],
            ask(
                "กล่องหมายเลข 52 วางอยู่ตรงหน้า ริบบิ้นสีเขียวผูกเป็นโบว์เบี้ยวๆ | Box 52 sits before you, its green ribbon tied in a crooked bow.",
                [
                    opt(
                        "open-52",
                        "ขออนุญาตเปิดกล่องที่ 52 ดูพร้อมกันได้ไหม | May we open box 52 together?",
                        R(
                            K,
                            "(หน้าแดงจนถึงหู) ...ข้างในมีของให้พี่ด้วยชิ้นหนึ่งค่ะ หนูเย็บเอง | (blushes to her ears) ...There’s something for you inside too. I sewed it myself.",
                            "shocked-rage",
                        ),
                        "box-reveal",
                        tone="sweet",
                        warmth=3,
                    ),
                    opt(
                        "ask-why-my-code",
                        "ถามจริง ทำไมถึงเลือกใช้รหัสฉันล่ะ | Honestly, why did you pick my code?",
                        R(
                            K,
                            "เพราะวันรับน้องพี่ลืมเอาร่ม แล้วพี่ก็ถอดเสื้อคลุมบังฝนให้หมาหน้าตึกค่ะ หนูเลยคิดว่าพี่ไม่น่าดุ | On orientation day you forgot an umbrella and covered a stray dog with your jacket. I figured you wouldn’t scold me.",
                            "roast-laugh",
                        ),
                        "box-reveal",
                        tone="honest",
                        warmth=2,
                        cover=1,
                    ),
                    opt(
                        "keep-closed",
                        "ยังไม่เปิดดีกว่า ให้ภูผาเป็นคนแกะเองบนเวที | Keep it sealed. Let Phupha open it himself onstage",
                        R(
                            T,
                            "ใจแข็งดีครับ แต่ระวังนะ ข้างในมีจดหมายลายมือจริงของข้าวหอมอยู่ด้วย | Steady nerves. Fair warning: Khaohom’s real signature is inside.",
                            "neutral",
                        ),
                        "rehearsal-crisis",
                        tone="dodge",
                        cover=-1,
                        warmth=-1,
                    ),
                ],
            ),
            things=[
                thing(
                    "ice-thermos",
                    "noodle-cup",
                    "ถุงหมูปิ้งอุ่นสำรอง | Warm spare skewer bag",
                    "ต้นใส่ถุงเก็บความร้อนไว้สองไม้ ไม่มีส่วนไหม้เลยแม้แต่นิดเดียว | Ton kept two skewers warm with not a single charred spot",
                    83,
                    93,
                    9,
                    act="touch",
                ),
            ],
        ),
        scene(
            "box-reveal",
            "ของขวัญชิ้นที่ 52 | Gift number 52",
            "night-market",
            [
                L(
                    None,
                    "ฝากล่องเปิดออก ข้างในมีสมุดภาพวาดสองคนนั่งโต๊ะเลกเชอร์เดียวกัน และที่คาดผมสีเขียวใบใหม่ที่เย็บขอบผ้านุ่มเป็นพิเศษ | The lid lifts. Inside lies a sketchbook of two students sharing a lecture bench, plus a soft new green headband with extra-thick lining.",
                    "cut:white music:romantic shot:hand sfx:chime- fx:stars-",
                ),
                L(
                    "you",
                    "(หยิบที่คาดผมขึ้นมามองนิ่ง) ...เธอรู้เรื่องหนวดฉันเหรอ | (holds up the headband, frozen) ...You know about my antenna?",
                    "voice:whisper gap:long",
                ),
                L(
                    K,
                    "(ยิ้มเบาๆ) วันฝนตกหนูเห็นมันกะพริบสีเขียวใต้ที่คาดผมเก่าค่ะ หนูเลยเย็บซับในหนาขึ้นให้ พี่จะได้ไม่ต้องคอยจับตลอด | (smiles softly) In the rain I saw it blink green under your old band. I lined this one thicker so you wouldn’t have to hold it down.",
                    "voice:warm stand:khaohom-line=centre gap:long",
                    "roast-laugh",
                ),
                L(
                    N,
                    "เห็นไหม คนบนโลกนี้ใจดีกว่าที่ยานแม่คิดไว้เยอะ | Told you. Earthlings are nicer than the mothership thinks.",
                    "voice:warm stand:desk-mate-nam=left",
                    "roast-laugh",
                ),
            ],
            ask(
                "บนเวทีโจ๊กประกาศเรียกสายรหัส 67042 เตรียมสแตนด์บายในห้านาที | Onstage, Joke calls code line 67042 to standby in five minutes.",
                [
                    opt(
                        "wear-new-band",
                        "เปลี่ยนใส่ที่คาดผมใหม่เลย แล้วชวนข้าวหอมเดินไปด้วยกัน | Put on the new headband and invite Khaohom to walk up with me",
                        R(
                            K,
                            "(น้ำตาคลอแต่หัวเราะ) มันพอดีเป๊ะเลยค่ะ ไม่กะพริบทะลุแล้วด้วย! | (eyes shining, laughing) Perfect fit! Not a flicker getting through!",
                            "roast-laugh",
                        ),
                        "rehearsal-crisis",
                        tone="sweet",
                        warmth=3,
                    ),
                    opt(
                        "hide-sketch",
                        "เก็บสมุดวาดไว้ก่อน เดี๋ยวพาภูผามารับจากมือเธอหลังเวทีดีกว่า | Keep the sketchbook safe; let’s bring Phupha backstage to get it from you",
                        R(
                            K,
                            "ขอบคุณนะคะ ที่ไม่บังคับหนูขึ้นไฟสปอตไลต์ | Thank you for not forcing me under the spotlight.",
                            "neutral",
                        ),
                        "rehearsal-crisis",
                        tone="kind",
                        warmth=2,
                        cover=1,
                    ),
                    opt(
                        "keep-secret-band",
                        "รับที่คาดผมไว้ แต่สัญญาว่าจะไม่บอกใครเรื่องเธอส่งของนะ | Take the band, and ask if she wants her secret kept",
                        R(
                            K,
                            "(ส่ายหน้าเบาๆ) เมื่อกี้หนูกลัวค่ะ แต่พอเห็นพี่ไม่โกรธ... หนูเริ่มอยากให้ภูผารู้แล้ว | (shakes her head gently) I was scared earlier, but seeing you aren’t mad... I kind of want him to know.",
                            "neutral",
                        ),
                        "rehearsal-crisis",
                        tone="honest",
                        cover=2,
                    ),
                ],
            ),
        ),
        scene(
            "rehearsal-crisis",
            "การทดสอบกลางเวที | The onstage quiz",
            "concert-stage",
            [
                L(
                    None,
                    "ไฟสปอตไลต์สาดลงกลางเวที โจ๊กยื่นไมค์ให้ภูผา คนดูทั้งคณะส่งเสียงเชียร์ | Spotlights sweep the stage. Joke hands Phupha a mic as the whole faculty cheers.",
                    "cut:doors mood:neon music:action shot:rise sfx:applause-",
                    card="เวทีกลางเฟรชชี่ไนท์ 19:50 น. | Main Stage, 7:50 PM",
                ),
                L(
                    J,
                    "และสายรหัสคู่ที่หวานที่สุดแห่งปี! น้องภูผาบอกว่าจะถามคำถามลับสามข้อก่อนกอดพี่รหัส! | And the sweetest code pair of the year! Phupha has a surprise quiz before hugging his senior!",
                    "voice:excited stand:class-rep-joke=left,nong-phupha=right",
                    "roast-laugh",
                ),
                L(
                    P,
                    "คำถามเด็ดเลยครับพี่! วันสอบแคลคูลัสที่ผมลืมเอาดินสอมา พี่แอบแปะอะไรไว้ใต้โต๊ะผมครับ! | Ultimate question! On calculus exam day when I forgot a pencil, what did you tape under my desk?",
                    "voice:excited shot:closer gap:long",
                    "roast-laugh",
                ),
                L(
                    None,
                    "ข้างล่างเวที ข้าวหอมยืนชูนิ้วทำท่าดินสอสองแท่งกับยาดม แต่ไฟส่องตาจนคุณเห็นเป็นเงารางๆ | Below stage, Khaohom mimes two pencils and an inhaler, half-blinded by the footlights.",
                    "shot:cuts fx:sweat",
                ),
            ],
            ask(
                "ภูผายื่นไมค์รอคำตอบ คนทั้งลานเงียบกริบ | Phupha holds the mic out. The whole courtyard hushes.",
                [
                    opt(
                        "mime-pencils",
                        "ดินสอสองแท่ง ผูกติดกับยาดมอันจิ๋ว | Two pencils taped to a mini inhaler",
                        R(
                            P,
                            "ถูกต้องครับ!! เป๊ะทุกมิลลิเมตร! พี่นี่ความจำระดับคอมพิวเตอร์เลยครับ! | Correct!! Down to the millimetre! Your memory is a computer!",
                            "roast-laugh",
                        ),
                        "antenna-glitch",
                        tone="bluff",
                        cover=3,
                    ),
                    opt(
                        "credit-peanut",
                        "จำได้ว่าวันนั้นมีคนปัดคุกกี้ถั่วตกพื้นด้วย ตกใจล่ะสิ | I also remember someone knocking a peanut cookie off your desk",
                        R(
                            P,
                            "(ชะงักตาโต) เฮ้ย... อันนั้นมีแค่ข้าวหอมที่นั่งข้างผมรู้คนเดียวนี่ครับ?! | (freezes, eyes wide) Wait... only Khaohom sitting next to me saw that?!",
                            "shocked-rage",
                        ),
                        "antenna-glitch",
                        tone="honest",
                        warmth=3,
                    ),
                    opt(
                        "blame-grill",
                        "หมูปิ้งไม้ยาวพิเศษ เหลาปลายเอาไว้ฝนกระดาษคำตอบ | An extra-long pork skewer sharpened to fill bubbles",
                        R(
                            P,
                            "(หัวเราะจนไมค์สั่น) พี่อย่ามาอำ! แต่ก็เกือบเหมือนหมูปิ้งจริงๆ นะครับ! | (laughs into the mic) Don’t mess with me! Though it did smell like pork!",
                            "roast-laugh",
                        ),
                        "antenna-glitch",
                        tone="playful",
                        cover=-1,
                        warmth=-1,
                    ),
                ],
                to=P,
                believed=out(
                    "antenna-glitch",
                    R(
                        P,
                        "โห สมแล้วที่เป็นพี่รหัสในตำนาน! คนทั้งคณะปรบมือหน่อยครับ! | Worthy of the legend! Give it up, everyone!",
                        "roast-laugh",
                    ),
                    cover=3,
                ),
                doubted=out(
                    "antenna-glitch",
                    R(
                        P,
                        "เดี๋ยวนะครับ... ทำไมพี่ตอบเหมือนกำลังแอบมองใครสักคนอยู่ข้างเวที | Hold on... why do you keep glancing at someone beside the stage?",
                        "shocked-rage",
                    ),
                    warmth=2,
                ),
            ),
            things=[
                thing(
                    "stage-mic",
                    "microphone",
                    "ไมค์สำรองข้างเวที | Spare mic at stage edge",
                    "โจ๊กวางไมค์ตัวที่สองเปิดสวิตช์รอไว้แล้ว ติดเทปเขียวเขียนว่า 'เผื่อมีคนกล้าขึ้นมา' | Joke left a second mic switched on with green tape: 'in case someone gets brave'",
                    15,
                    93,
                    9,
                    act="open",
                ),
            ],
        ),
        scene(
            "antenna-glitch",
            "ไฟสีเขียวกลางเวที | Green blink under the lights",
            "concert-stage",
            [
                L(
                    None,
                    "จังหวะที่คุณก้มหลบสายไฟ ไมค์หอนเสียงแหลม ที่คาดผมขยับนิดเดียว หนวดเสาอากาศข้างหนึ่งตั้งขึ้นมากะพริบสีเขียวเข้าจังหวะเพลง | Ducking a cable, the mic screeches. Your headband slips a fraction, and one antenna pops up blinking green to the beat.",
                    "cut:none music:tense shot:whip sfx:static+ fx:glitch",
                ),
                L(
                    J,
                    "(รีบคว้าไมค์พูดแทรกทันที) โอ้โห! พร็อพไฟแอลอีดีสุดล้ำของสายรหัส 67042 ครับทุกคน! | (snatches the mic instantly) Whoa! High-tech LED props from code line 67042, everybody!",
                    "voice:loud stand:class-rep-joke=left gap:none",
                    "roast-laugh",
                ),
                L(
                    P,
                    "(ขมวดคิ้วมองใกล้ๆ) เดี๋ยวนะพี่... ทำไมไฟแอลอีดีมันขยับตามคิ้วพี่ได้ด้วยครับ แถมไม่มีสายไฟเลย | (squints closer) Wait... how does an LED bend with your eyebrows with zero wires?",
                    "voice:curious stand:nong-phupha=right,class-rep-joke=left",
                    "shocked-rage",
                ),
                L(
                    T,
                    "(ตะโกนจากซุ้มข้างล่าง) น้องภูผา! หมูปิ้งไหม้แล้ว เอ๊ย กล่องที่ 52 อยู่นี่! | (shouts from the stall below) Phupha! Skewers burning—I mean, box 52 is down here!",
                    "voice:loud gap:quick",
                    "neutral",
                ),
            ],
            ask(
                "ไฟสปอตไลต์จ้องที่หน้าผากคุณ ภูผาเริ่มจับพิรุธได้ทั้งเรื่องหนวดและเรื่องของขวัญ | The spotlight pins your forehead. Phupha is catching onto both the antenna and the gifts.",
                [
                    opt(
                        "wifi-excuse",
                        "นี่เสารับสัญญาณไวไฟคณะ ไม่งั้นส่งงานไม่ทัน | Faculty wifi booster. Only way assignments upload",
                        R(
                            P,
                            "โห คณะเราเน็ตช้าจริงครับ เข้าใจเลย! | Yeah, campus wifi really is terrible. Makes total sense!",
                            "roast-laugh",
                        ),
                        "backstage-talk",
                        tone="bluff",
                        cover=3,
                    ),
                    opt(
                        "pull-down-band",
                        "(ดึงที่คาดผมลง) ช่างไฟก่อน ลงไปดูกล่องที่ 52 กันเถอะ มีเรื่องสำคัญกว่า | (tugs band down) Forget the light. Come see box 52—something bigger waits",
                        R(
                            P,
                            "(พยักหน้าจริงจัง) พี่พูดเสียงแบบนี้ แปลว่าเรื่องใหญ่จริง ไปครับ | (nods seriously) That tone means it’s real. Lead the way.",
                            "neutral",
                        ),
                        "backstage-talk",
                        tone="honest",
                        warmth=3,
                    ),
                    opt(
                        "blink-rhythm",
                        "(สั่งให้หนวดกะพริบเป็นจังหวะดิสโก้) เอ้า ปรบมือตามจังหวะ! | (blinks the antenna in disco time) Everybody clap on the beat!",
                        R(
                            J,
                            "(กุมขมับแต่หัวเราะ) ยานแม่ต้องส่งรายงานด่วนแล้วคืนนี้ | (facepalms, laughing) The mothership is filing an emergency report tonight.",
                            "facepalm-done",
                        ),
                        "backstage-talk",
                        tone="bold",
                        cover=2,
                        warmth=1,
                    ),
                ],
                to=P,
                believed=out(
                    "backstage-talk",
                    R(
                        P,
                        "พี่นี่มันตัวตึงคณะจริงๆ ครับ ลงไปกินหมูปิ้งกัน! | You’re a campus legend! Let’s go grab skewers!",
                        "roast-laugh",
                    ),
                    cover=2,
                ),
                doubted=out(
                    "backstage-talk",
                    R(
                        P,
                        "พี่ไม่ต้องแกล้งฮาแล้วครับ... ลงไปคุยกันข้างล่างเถอะ | You don’t have to joke your way out... let’s talk downstairs.",
                        "facepalm-done",
                    ),
                    warmth=2,
                ),
            ),
        ),
        scene(
            "backstage-talk",
            "คำถามที่ไม่มีในสมุด | The question not in the log",
            "night-market",
            [
                L(
                    None,
                    "ใต้ต้นหูกวางหลังซุ้มหมูปิ้ง เสียงดนตรีเบาลง เหลือแค่เสียงพัดลมเป่าถ่านเบาๆ | Under the almond tree behind the grill, music fades to the low hum of the charcoal fan.",
                    "cut:black mood:night music:quiet shot:pull sfx:crickets-",
                ),
                L(
                    P,
                    "(วางสมุดลงบนโต๊ะพับ) พี่ครับ... ผมถามตรงๆ นะ คนที่ส่งของให้ผมทั้งปี ไม่ใช่พี่ใช่ไหมครับ | (sets his logbook on the folding table) Be straight with me. You weren’t the one sending gifts all year, were you?",
                    "voice:soft stand:nong-phupha=left gap:long",
                    "facepalm-done",
                ),
                L(
                    "you",
                    "รู้ตั้งแต่เมื่อไหร่ | Since when did you know?",
                    "voice:soft gap:quick",
                ),
                L(
                    P,
                    "ตั้งแต่ชิ้นที่สามสิบครับ ตอนผมแกล้งเขียนว่าอยากกินขนมเปี๊ยะไส้ฟัก ทั้งที่ผมไม่ชอบ แล้ววันอังคารต่อมา ข้าวหอมก็เผลอบ่นในห้องว่าหาซื้อไส้ฟักยากมาก | Since gift thirty. I jokingly said I wanted winter-melon pastry, which I hate. Next Tuesday Khaohom muttered in class how hard it was to find.",
                    "voice:warm gap:long shot:closer",
                    "neutral",
                ),
                L(
                    K,
                    "(ยืนหลบหลังเสาไฟ มือกำริบบิ้นเขียวแน่นจนสั่น) ...ภูผาได้ยินด้วยเหรอคะ | (steps from behind a pole, clutching green ribbon) ...You heard that?",
                    "voice:shaky stand:khaohom-line=right,nong-phupha=left",
                    "shocked-rage",
                ),
            ],
            ask(
                "ทั้งคู่ยืนห่างกันสามก้าว ต้นกับโจ๊กแอบมองจากหลังเตาอย่างลุ้นสุดขีด | They stand three paces apart. Ton and Joke watch breathlessly from the grill.",
                [
                    opt(
                        "hand-52-both",
                        "ยื่นกล่องที่ 52 ให้ภูผา แล้วเปิดชื่อเจ้าของตัวจริง | Hand box 52 to Phupha and let him see the real sender",
                        R(
                            P,
                            "(เปิดกล่องเห็นรูปวาดตัวเองหลับฟุบโต๊ะ ยิ้มกว้าง) ลายเส้นนี้... เธอวาดตอนวิชาเคมีทุกอาทิตย์เลยนี่ | (opens the box, sees the napping sketches, beams) That line work... you drew me in chemistry every week!",
                            "roast-laugh",
                        ),
                        "quiet-bench",
                        tone="honest",
                        warmth=4,
                        needs=when(picked=["open-52"]),
                    ),
                    opt(
                        "step-back-let-talk",
                        "ฉันเป็นแค่คนให้ยืมเลขรหัส ส่วนห้าสิบเอ็ดสัปดาห์ที่ผ่านมา เป็นของเธอหมดเลย | I only lent a number. All fifty-one weeks belong to her",
                        R(
                            K,
                            "(สูดหายใจลึก แล้วยื่นกล่องให้ภูผาเอง) กล่องที่ 52... ไม่มีเลขรหัสใครแล้วนะ ชื่อเราเอง | (takes a breath and holds out the box) Box 52... no borrowed code this time. Just my name.",
                            "roast-laugh",
                        ),
                        "quiet-bench",
                        tone="kind",
                        warmth=3,
                    ),
                    opt(
                        "claim-co-op",
                        "จริงๆ แล้วเราตั้งสมาคมลับดูแลแกทั้งทีม ข้าวหอมประธาน ต้นฝ่ายเสบียง ฉันฝ่ายรับหน้า | Actually we formed a secret committee: Khaohom is chair, Ton is catering, I’m the decoy",
                        R(
                            T,
                            "(ยกคีมคีบหมูคำนับ) ฝ่ายเสบียงรายงานตัวครับ! สั่งเพิ่มได้ลดสิบบาท! | (salutes with tongs) Catering reporting! Ten baht off refills!",
                            "roast-laugh",
                        ),
                        "quiet-bench",
                        tone="playful",
                        cover=3,
                        warmth=1,
                    ),
                ],
            ),
        ),
        scene(
            "quiet-bench",
            "หมูปิ้งไม้สุดท้าย | The last skewer",
            "night-market",
            [
                L(
                    None,
                    "ต้นย่างหมูปิ้งแถมให้ห้าไม้ โจ๊กยื่นเก้าอี้พลาสติกมาล้อมวง ไฟตลาดเริ่มทยอยดับทีละดวง | Ton grills five free skewers. Joke pulls up plastic stools as market lights switch off one by one.",
                    "cut:none mood:night music:lullaby shot:pan sfx:sizzle-",
                ),
                L(
                    P,
                    "เอาจริงๆ นะครับ... ผมไม่ได้โกรธพี่เลยที่พี่ไม่เคยส่งของ เพราะถ้าพี่ส่งเอง ผมก็คงไม่ได้นั่งคุยกับข้าวหอมคืนนี้ | Honestly... I’m not mad you never sent anything. If you had, I wouldn’t be talking to Khaohom tonight.",
                    "voice:warm stand:nong-phupha=left,khaohom-line=right gap:long",
                    "roast-laugh",
                ),
                L(
                    K,
                    "(ยื่นหมูปิ้งไม้ที่ไม่มีรอยไหม้ให้ภูผา) พรุ่งนี้เลกเชอร์แปดโมง... ไม่ต้องแอบวางบนโต๊ะแล้วนะ กินด้วยกันเลย | (passes Phupha an unburnt skewer) Eight AM lecture tomorrow... no more sneaking food onto your desk. Eat with me.",
                    "voice:warm gap:long",
                    "roast-laugh",
                ),
                L(
                    N,
                    "(มองขึ้นฟ้า) ยานแม่คงงงน่าดู รายงานสัปดาห์นี้เขียนว่ามนุษย์สื่อสารกันด้วยหมูปิ้งกับยางลบไข่ดาว | (gazes up) The mothership will be baffled. This week’s report: humans bond via pork skewers and egg erasers.",
                    "voice:deadpan stand:desk-mate-nam=centre",
                    "neutral",
                ),
            ],
            ask(
                "โจ๊กเปิดไมค์ส่งสัญญาณเพลงสุดท้ายก่อนเลิกงาน | Joke cues the closing song on the mic.",
                [
                    opt(
                        "report-earth",
                        "พิมพ์รายงานส่งยานแม่ว่าดาวดวงนี้มีคนแอบใจดีอยู่เยอะเกินคาด | Send a report to the mothership: this planet has more secret kindness than expected",
                        R(
                            J,
                            "ส่งไปแล้วอย่าลืมสั่งข้าวไข่เจียวลงมาฝากด้วยนะแก | Send it, and ask them to drop omelettes too.",
                            "roast-laugh",
                        ),
                        "hallway-echo",
                        tone="sweet",
                        warmth=2,
                    ),
                    opt(
                        "buy-round",
                        "งั้นคืนนี้พี่รหัสตัวจริงขอประเดิมชิ้นแรก เลี้ยงหมูปิ้งทั้งโต๊ะเลย | Then the real senior makes gift number one: skewers for the whole table",
                        R(
                            T,
                            "พูดแล้วห้ามคืนคำนะครับ! เตานี้ยังมีอีกสามสิบไม้! | No take-backs! Thirty sticks left on this grill!",
                            "roast-laugh",
                        ),
                        "dawn-delivery",
                        tone="bold",
                        cover=2,
                        warmth=1,
                    ),
                    opt(
                        "check-band",
                        "ขยับที่คาดผมให้แน่น แล้วถามข้าวหอมว่าจะรับงานเย็บอีกไหม | Adjust the headband and ask Khaohom if she takes commissions",
                        R(
                            K,
                            "คิดค่าแรงเป็นความลับเรื่องบนฟ้าหนึ่งเรื่องต่อหนึ่งอันค่ะ | My fee is one story about the sky per headband.",
                            "roast-laugh",
                        ),
                        "hallway-echo",
                        tone="playful",
                        warmth=2,
                        cover=1,
                    ),
                ],
            ),
        ),
        scene(
            "final-stage",
            "ถ่ายรูปรวมสายรหัส | The code-line photo",
            "concert-stage",
            [
                L(
                    None,
                    "ไฟเวทีเปิดอีกครั้งสำหรับภาพรวมสายรหัส โจ๊กตั้งกล้องนับสามสองหนึ่ง ภูผาถือกล่องที่ 52 ไว้ตรงกลาง | Stage lights rise one last time for the group photo. Joke sets the timer while Phupha holds box 52 in the centre.",
                    "cut:wipe mood:clear music:triumph shot:pull sfx:shutter",
                ),
                L(
                    J,
                    "เอ้า สายรหัส 67042! อยากให้จารึกในทำเนียบรุ่นว่ายังไงดี! | Code line 67042! How do you want to go down in the yearbook?",
                    "voice:excited stand:class-rep-joke=left",
                    "roast-laugh",
                ),
                L(
                    P,
                    "พี่ครับ ผมว่ามันต้องมีคำพูดปิดท้ายสักประโยคนะครับ! | Give us a closing line, Senior!",
                    "voice:excited stand:nong-phupha=right,class-rep-joke=left",
                    "roast-laugh",
                ),
            ],
            ask(
                "กล้องกำลังจะลั่นชัตเตอร์ โจ๊กนับสาม สอง... | The shutter counts down. Three, two...",
                [
                    opt(
                        "say-antenna-pride",
                        "(ถอดที่คาดผมให้หนวดกะพริบเขียว) สายรหัสนี้ส่งตรงจากนอกโลก! | (slips headband off, antenna blinking green) Code line from orbit!",
                        R(
                            None,
                            "แฟลชสว่างวาบ หนวดสีเขียวสว่างกว่าสปอตไลต์ทั้งเวที ไม่มีใครสงสัยสักคน ทุกคนนึกว่าพร็อพสั่งทำ | The flash fires. Your green antenna outshines every spotlight. Nobody suspects a thing; everyone asks where to buy one.",
                        ),
                        "finish",
                        tone="bold",
                        cover=4,
                    ),
                    opt(
                        "pull-khaohom-center",
                        "(ดันข้าวหอมไปยืนข้างภูผาตรงกลาง) เจ้าของของขวัญห้าสิบสองชิ้นอยู่ตรงนี้! | (nudges Khaohom beside Phupha at centre) Here is the sender of all fifty-two gifts!",
                        R(
                            K,
                            "(ยิ้มกว้างเป็นครั้งแรกของคืนนี้) ...ยิ้มให้กล้องสิภูผา! | (beams for the first time tonight) ...Smile for the camera, Phupha!",
                            "roast-laugh",
                        ),
                        "finish",
                        tone="kind",
                        warmth=3,
                    ),
                    opt(
                        "hold-skewer",
                        "(ชูหมูปิ้งขึ้นสูง) สายรหัสหมูปิ้งไม่ไหม้ อร่อยตั้งแต่ตีห้า! | (raises a skewer) Team Unburnt Pork, warm since five AM!",
                        R(
                            T,
                            "(กระโดดเข้าเฟรมพร้อมคีมคีบ) ถ่ายติดป้ายร้านผมด้วยนะครับ! | (leaps into frame with tongs) Get my stall sign in the shot!",
                            "roast-laugh",
                        ),
                        "finish",
                        tone="playful",
                        cover=3,
                    ),
                    opt(
                        "step-back-photo",
                        "(ยืนหลบขอบเฟรมเงียบๆ) ถ่ายกันไปเลย เดี๋ยวฉันช่วยจับไฟให้ | (steps to the edge quietly) Go ahead—I’ll hold the lamp",
                        R(
                            P,
                            "(ยิ้มสุภาพ) ขอบคุณมากครับพี่ ไว้เจอกันที่คณะนะครับ | (smiles politely) Thanks, Senior. See you around campus.",
                            "neutral",
                        ),
                        "finish",
                        tone="silent",
                        warmth=-3,
                        cover=-3,
                    ),
                ],
                to=P,
                believed=out(
                    "finish",
                    R(
                        P,
                        "สายรหัสนี้ดีที่สุดในคณะเลยครับ! | Best code line in the whole faculty!",
                        "roast-laugh",
                    ),
                    warmth=3,
                ),
                doubted=out(
                    "finish",
                    R(
                        P,
                        "ถึงพี่จะแถเก่งกว่าให้ของ แต่ผมก็ดีใจที่พี่อยู่สายนี้นะครับ | You bluff better than you gift, and I’m still glad you’re my senior.",
                        "neutral",
                    ),
                    cover=1,
                ),
            ),
        ),
        scene(
            "early-check",
            "ซองใบเสร็จเก่า | Old receipts",
            "night-market",
            [
                L(
                    None,
                    "ระหว่างพาภูผาไปซื้อน้ำ ใบเสร็จแผ่นเล็กปลิวหล่นจากลังลงแทบเท้าคุณ โจ๊กก้มเก็บให้พลางขมวดคิ้ว | Walking Phupha to the drinks stall, a receipt flutters from his crate. Joke picks it up frowning.",
                    "cut:none music:mystery shot:hand sfx:paper",
                ),
                L(
                    J,
                    "ใบเสร็จซื้อปากกาเขียวกับยางลบไข่ดาว เวลาหกโมงสิบสองนาที... แกตื่นหกโมงเช้ายังไม่เคยเลยนะ | Green pens and an egg eraser at 6:12 AM... You have never seen 6 AM in your life.",
                    "voice:deadpan stand:class-rep-joke=left",
                    "neutral",
                ),
                L(
                    "you",
                    "เงียบก่อน กลิ่นหมูปิ้งหน้าเตานั้นเหมือนร้านในสมุดภูผาเป๊ะ ไปดูกัน | Quiet. That pork stall ahead matches Phupha’s logbook. Let’s go.",
                    "voice:whisper gap:quick",
                ),
            ],
            go("grill-clue"),
            things=[
                thing(
                    "old-receipt",
                    "receipt",
                    "ใบเสร็จร้านเครื่องเขียน | Stationery receipt",
                    "ซื้อปากกาสีเขียวสามด้าม ยางลบไข่ดาวหนึ่งก้อน วันที่ 14 สิงหาคม เวลา 06:12 น. | Three green pens, one fried-egg eraser. August 14, 6:12 AM",
                    20,
                    93,
                    9,
                    act="read",
                ),
            ],
        ),
        scene(
            "hallway-echo",
            "เดินขึ้นเวทีด้วยกัน | Walking up together",
            "concert-stage",
            [
                L(
                    None,
                    "ทางเดินข้างเวทีเต็มไปด้วยเสียงหัวเราะ ข้าวหอมเดินเคียงข้างภูผาโดยไม่หลบหลังเสาอีกแล้ว | Laughter fills the backstage ramp. Khaohom walks beside Phupha without hiding behind a pole.",
                    "cut:wipe music:romantic shot:pan",
                ),
                L(
                    K,
                    "ขอบคุณนะคะพี่ ที่ไม่ทิ้งกล่องที่ 52 ไว้ใต้ลังน้ำแข็ง | Thank you for not leaving box 52 under the ice chest.",
                    "voice:warm stand:khaohom-line=right",
                    "roast-laugh",
                ),
                L(
                    P,
                    "รีบขึ้นเวทีกันครับ พี่โจ๊กตั้งกล้องรอแล้ว! | Hurry onstage—Joke already set the timer!",
                    "voice:excited stand:nong-phupha=left,khaohom-line=right",
                    "roast-laugh",
                ),
            ],
            go("final-stage"),
        ),
        scene(
            "dawn-delivery",
            "เตาหมูปิ้งรอบดึก | Late-night skewers",
            "night-market",
            [
                L(
                    None,
                    "ต้นย่างหมูปิ้งแถมอีกรอบจนควันหอมลอยไปถึงหน้าเวที ทุกคนถือไม้หมูปิ้งคนละสองไม้เดินขึ้นบันได | Ton grills a fresh batch whose smoke drifts onstage. Everyone climbs the steps holding two sticks each.",
                    "cut:wipe music:festival shot:pan sfx:sizzle-",
                ),
                L(
                    T,
                    "กินให้อิ่มก่อนถ่ายรูปนะครับ ถือว่าผมสมทบทุนสายรหัส 67042 ด้วยคน! | Eat up before the photo—my contribution to code line 67042!",
                    "voice:happy stand:ton-moopping=centre",
                    "roast-laugh",
                ),
                L(
                    N,
                    "ถ้าพี่โจ๊กถ่ายติดไม้หมูปิ้งในรูปทำเนียบรุ่น ยานแม่ต้องขอดูสูตรน้ำจิ้มแน่ | If those skewers make the yearbook photo, the mothership will demand the dipping sauce recipe.",
                    "voice:deadpan stand:desk-mate-nam=left,ton-moopping=right",
                    "neutral",
                ),
            ],
            go("final-stage"),
        ),
    ],
    endings=[
        ending(
            "gift-52",
            "secret",
            "กล่องหมายเลข 52 | Box Number 52",
            "บนบอร์ดสายรหัสมีรูปใหม่แปะอยู่ คุณสวมที่คาดผมสีเขียวที่ข้าวหอมเย็บให้ ภูผาถือสมุดสเก็ตช์ที่เปิดหน้ารูปไข่ดาว วันอังคารต่อมา เวลาหกโมงสี่สิบ บนโต๊ะเรียนของคุณเองมีหมูปิ้งสองไม้วางอยู่ ไม่มีรอยไหม้ แนบโน้ตปากกาเขียวว่า 'ค่าให้ยืมรหัสหนึ่งปี ขอบคุณที่ห่มเสื้อให้หมาวันนั้น' | A new photo hangs on the code board: you in Khaohom’s thick green headband, Phupha holding the fried-egg sketchbook. Next Tuesday at 6:40 AM, two unburnt skewers wait on your own desk with a green-ink note: 'Rent for borrowing your code all year. Thanks for covering that dog in the rain.'",
            "เปิดกล่องที่ 52 พร้อมข้าวหอม แล้วให้ภูผารู้ความจริง | Open box 52 with Khaohom and let Phupha see who sent it",
            [
                L(
                    K,
                    "ที่คาดผมใหม่แน่นดีไหมคะ ถ้าหลวมเดี๋ยวหนูเย็บเพิ่มให้อีกชั้น | Does the new band hold up? If it’s loose I’ll add another lining.",
                    "mood:dawn music:romantic voice:warm shot:closer stand:khaohom-line=left,nong-phupha=right fx:petals-",
                    "roast-laugh",
                ),
                L(
                    P,
                    "วันอังคารหน้าผมเลี้ยงเองครับ ทั้งพี่รหัส ทั้งเจ้าของลายมือเลย! | Next Tuesday is on me—both my senior and the real handwriting!",
                    "voice:happy gap:quick",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(ยิ้มจับที่คาดผม) ไม่ต้องส่งรายงานขึ้นยานแล้วมั้ง ดาวนี้สอบผ่านตั้งนานแล้ว | (touches headband, smiling) No need to file that report. This planet passed long ago.",
                    "voice:warm gap:long shot:pull",
                ),
            ],
            when(picked=["open-52", "hand-52-both"]),
            "night-market",
        ),
        ending(
            "two-seniors",
            "good",
            "พี่รหัสสองคน | Two Code Seniors",
            "คณะไม่เคยมีกฎห้ามน้องหนึ่งคนมีพี่รหัสสองคน ภูผาได้ทั้งข้าวหอมที่จำได้ทุกอย่างว่าเขาแพ้อะไร และได้คุณที่ช่วยแบกของตอนฝนตก สมุดของภูผาขึ้นหน้าใหม่ หน้า 53 เขียนว่า 'หมูปิ้งกินด้วยกันสามคน อร่อยกว่ากินคนเดียวเยอะ' | Nothing in the faculty rules forbids one freshman from having two seniors. Phupha gets Khaohom, who knows every allergy, and you, who haul crates in the rain. Page 53 of his logbook reads: 'Pork skewers eaten together beat eating alone.'",
            "เปิดทางให้ข้าวหอมได้รับคำขอบคุณด้วยตัวเอง | Step back and let Khaohom take the credit she earned",
            [
                L(
                    P,
                    "หน้า 53 ผมให้ข้าวหอมเซ็นชื่อจริงลงไปด้วยนะครับ ห้ามเขียนเลข 67042 แล้ว | Page 53 gets Khaohom’s real name. No more writing 67042.",
                    "mood:clear music:triumph voice:happy shot:pan stand:nong-phupha=left,khaohom-line=right",
                    "roast-laugh",
                ),
                L(
                    K,
                    "(เซ็นชื่อตัวกลมเอียงซ้ายลงไปช้าๆ) ...ครบแล้วค่ะ ไม่ต้องแอบอีกแล้ว | (signs in neat left-slanted letters) ...Done. No more hiding.",
                    "voice:relieved gap:long shot:closer",
                    "roast-laugh",
                ),
            ],
            when(picked=["pull-khaohom-center"]),
            "concert-stage",
        ),
        ending(
            "pork-angel",
            "funny",
            "สมาคมลับหมูปิ้งตีห้า | The 5 AM Skewer Guild",
            "เรื่องสมาคมลับดูแลน้องรหัสกลายเป็นตำนานใหม่ของคณะ ต้นเปิดแพ็กเกจ 'สายรหัสไม่ไหม้' ขายดีจนต้องตั้งเตาเพิ่มสองเตา โจ๊กจัดคิว น้ำส่งน้ำแข็ง ส่วนคุณได้ตำแหน่งประธานกิตติมศักดิ์ที่หน้าที่เดียวคือชิมก่อนส่ง | Your secret freshman-care guild becomes campus folklore. Ton launches an 'Unburnt Senior' bundle and needs two extra grills. Joke runs logistics, Nam brings ice, and you serve as honorary chair whose sole duty is taste-testing.",
            "แถจนทีมหมูปิ้งกลายเป็นสมาคมลับทั้งคณะ | Bluff the whole crew into a legendary skewer committee",
            [
                L(
                    T,
                    "ออเดอร์เช้านี้ร้อยยี่สิบไม้ครับประธาน! ชิมไม้แรกให้หน่อยครับ! | Hundred and twenty sticks this morning, Chair! Taste the first!",
                    "mood:clear music:festival voice:excited shot:rise stand:ton-moopping=centre fx:confetti",
                    "roast-laugh",
                ),
                L(
                    J,
                    "นี่เราเรียนวิศวะหรือเปิดแฟรนไชส์หมูปิ้งกันแน่เนี่ย | Are we majoring in engineering or franchising grilled pork?",
                    "voice:playful stand:class-rep-joke=left",
                    "facepalm-done",
                ),
            ],
            when(picked=["hold-skewer"]),
            "night-market",
        ),
        ending(
            "antenna-reveal",
            "funny",
            "พร็อพไฟแอลอีดีแห่งปี | LED Prop of the Year",
            "รูปหนวดกะพริบสีเขียวของคุณบนเวทีกลายเป็นไวรัลทั้งมหาลัย วันจันทร์นักศึกษาสามร้อยคนใส่ที่คาดผมมีเสาไฟกระพริบเดินเต็มลาน ข้าวหอมเย็บขายไม่ทัน ยานแม่สแกนลงมาแล้วงงหนัก สั่งเลื่อนการตรวจสอบออกไปอีกห้าสิบปีเพราะแยกไม่ออกว่าใครเป็นสายลับตัวจริง | Your green-blinking photo goes campus-wide. By Monday three hundred students wear blinking antennae across the quad. Khaohom sells out her handmade headbands, and the mothership postpones inspection fifty years because it cannot tell who the real scout is.",
            "ปล่อยให้หนวดกะพริบกลางเวทีอย่างภาคภูมิ | Let the antenna blink proudly right onstage",
            [
                L(
                    N,
                    "ยานแม่ส่งข้อความมาว่า 'สายลับเพิ่มจากหนึ่งเป็นสามร้อย ขอเวลาตั้งสติ' | The mothership just messaged: 'Scouts jumped from one to three hundred. Need a minute.'",
                    "mood:neon music:playful voice:deadpan shot:closer stand:desk-mate-nam=centre fx:stars-",
                    "roast-laugh",
                ),
                L(
                    J,
                    "ดีเลยแก ทีนี้ต่อให้หนวดโผล่กลางห้องสอบก็ไม่มีใครสนแล้ว | Brilliant. Now you could pop antennae in finals and nobody would blink.",
                    "voice:happy stand:class-rep-joke=right",
                    "roast-laugh",
                ),
            ],
            when(picked=["say-antenna-pride"]),
            "concert-stage",
        ),
        ending(
            "empty-hands",
            "bad",
            "พี่รหัสกระเป๋าเปล่า | The Empty-Handed Senior",
            "งานเลิกแล้ว ภูผาเดินกลับหอพร้อมกล่องห้าสิบเอ็ดใบและรอยยิ้มสุภาพ ข้าวหอมเก็บกล่องที่ 52 กลับลงกระเป๋าผ้าสีครีมเงียบๆ คืนนั้นคุณยืนอยู่หน้าเตาหมูปิ้งที่ดับถ่านแล้ว เพิ่งนึกออกว่าตัวเองยังไม่เคยจำได้เลยว่าน้องรหัสชอบกินอะไร | The fair ends. Phupha walks back to the dorm with fifty-one boxes and a polite smile. Khaohom slips box 52 quietly back into her cream tote. Standing by Ton’s cold grill, you realise you still never learned what your junior likes to eat.",
            "ปล่อยให้ทั้งความลับและคำขอบคุณค้างคาอยู่ข้างหลัง | Leave both the secret and the thank-you unspoken",
            [
                L(
                    T,
                    "(เช็ดเตาเงียบๆ) พรุ่งนี้ตีห้าผมยังตั้งเตาเหมือนเดิมนะครับ เผื่อพี่อยากมาซื้อเองสักไม้ | (wipes the grill quietly) Five AM tomorrow, same spot. In case you want to buy a skewer yourself.",
                    "mood:night music:sad voice:soft shot:pull stand:ton-moopping=centre gap:long",
                    "neutral",
                ),
                L(
                    "you",
                    "...พรุ่งนี้ขอสี่ไม้ ไม่เอาส่วนไหม้นะ | ...Four sticks tomorrow. No burnt bits.",
                    "voice:soft gap:long shot:hand",
                ),
            ],
            None,
            "night-market",
        ),
    ],
    words=words(
        "หมูปิ้ง,สายรหัส,ของขวัญ,ไข่ดาว,ปากกาเขียว,ที่คาดผม",
        "skewers,code line,gift,fried egg,green pen,headband",
        "ยานอวกาศ,เอเลี่ยน,ขโมย,หลอกลวง",
        "spaceship,alien,steal,fraud",
    ),
    leads_to=(
        "s08-fake-guardian-parent-night",
        "คืนถัดไปมีคนขอให้คุณปลอมเป็นอีกบทบาทหนึ่ง คราวนี้ไม่ใช่พี่รหัส แต่เป็นผู้ปกครองในห้องเรียนเด็กมัธยม | The next night someone asks you to play another borrowed role: a parent on a tiny school chair",
    ),
    cover={"who": P, "backdrop": "backdrop.night-market"},
)
