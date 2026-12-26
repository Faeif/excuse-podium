"""What was asked before the curtain, and where the answer comes back.
id: (who asks, ask, ideas, by, scene, before which line, who says it, line with {lie}, stage)"""

P, W = "phone", "letter"
LIES = {
    "classroom-r301": (
        "captain-joke",
        "พรุ่งนี้พรีเซนต์แล้วนะ เมื่อคืนทำไมไม่ตอบแชตกลุ่มเลยอะ | We present tomorrow. Why did you never answer the group last night?",
        [
            "เน็ตหอโดนแมวกัด | the cat bit through the dorm wifi",
            "ซ้อมพูดกับกระจกจนหลับ | I rehearsed at the mirror and fell asleep",
            "นั่งดูเธอพิมพ์แล้วไม่กล้าขัด | I watched you typing and did not dare interrupt",
        ],
        P,
        "back",
        1,
        "gossip-queen",
        'ข่าวแทรก! เมื่อคืนมีคนในกลุ่มอ้างว่า "{lie}" ดิฉันบันทึกไว้แล้วค่ะ | Breaking! Last night somebody in this group claimed "{lie}". It is on tape.',
        "fx:snap",
    ),
    "dorm-night": (
        "auntie-nee",
        "ห้องหนูเสียงดังตอนตีหนึ่ง ทำอะไรกันลูก | Your room was loud at one in the morning. What was that, dear?",
        [
            "ซ้อมย้ายตู้เย็น | practising how to move a fridge",
            "ตุ๊กแกจัดปาร์ตี้ | the gecko had a party",
            "ออกกำลังกายตามคลิป | a workout video",
        ],
        P,
        "dishes",
        1,
        "auntie-nee",
        'เมื่อคืนก่อนมีคนบอกป้าว่า "{lie}" ป้าเชื่อที่ไหนล่ะ ...แต่ป้าหัวเราะไปสองวัน | The other night somebody told me "{lie}". Believed it? No. Laughed for two days? Yes.',
        "voice:soft",
    ),
    "office-meeting": (
        "hr-head",
        "เมื่อวานบ่ายสามที่โต๊ะว่างนะคะ ไปไหนมาเอ่ย | Your desk was empty at three yesterday. Where were you?",
        [
            "ประชุมกับเครื่องถ่ายเอกสาร | in a meeting with the photocopier",
            "ช่วยป้าสาย้ายต้นไม้ | helping Auntie Sa move a plant",
            "หลงทางในบันไดหนีไฟ | lost in the fire stairs",
        ],
        P,
        "drawer",
        6,
        "auntie-sa",
        'ของหนูก็มีนะ... "สุขสันต์วันเกิดค่ะ ปีนี้ไม่ต้องอ้างว่า {lie} แล้วนะ อยากพักก็บอก" | There is one for you too... "Happy birthday. No need for {lie} this year. If you want a rest, just say so."',
        "voice:soft gap:long",
    ),
    "rooftop-mookata": (
        "palm",
        "เมื่อคืนได้ยินเสียงแกพูดคนเดียวในห้องอะ คุยกับใคร | I heard you talking in your room last night. To whom?",
        [
            "ซ้อมสั่งหมูกระทะ | rehearsing my barbecue order",
            "ให้กำลังใจต้นกระบองเพชร | cheering up the cactus",
            "เถียงกับพยากรณ์อากาศ | arguing with the weather forecast",
        ],
        P,
        "laundry",
        2,
        "palm",
        'เออ เมื่อวานถามว่าพูดกับใคร แกบอกว่า "{lie}" ...กลั้นขำแทบตาย ห้องติดกันนะแก | So when I asked who you were talking to and you said "{lie}"... I nearly died. We share a wall.',
        "fx:laugh",
    ),
    "fantasy-throne": (
        "king",
        "เรานับช้อนในวังแล้วขาดไปหนึ่งคัน ท่านพอจะทราบหรือไม่ | We have counted the palace spoons. One is missing. Might you know of it?",
        [
            "เป็ดยืมไปพายเรือ | a duck borrowed it to row with",
            "มันขอลาไปเที่ยวทะเล | it asked for leave to see the sea",
            "เอาไปทำกระจกให้หนู | it became a mirror for a mouse",
        ],
        W,
        "hall",
        3,
        "cook",
        'เรื่องช้อนที่หาย ท่านผู้นี้ให้การไว้ว่า "{lie}" ...ทั้งวังไม่มีใครพูดความจริงเลยครับ | On the missing spoon, this one testified "{lie}"... Nobody in this palace tells the truth, sire.',
        "",
    ),
    "s01-alien-transfer-student": (
        "class-rep-joke",
        "ย้ายมาพรุ่งนี้ใช่ไหม กรอกช่องนี้ด้วย: เหตุผลที่ย้ายโรงเรียน | You join us tomorrow, right? One box is empty: reason for changing schools",
        [
            "โรงเรียนเก่าโดนวัวกิน | cows ate my old school",
            "ตามหาข้าวไข่เจียวที่อร่อยกว่านี้ | looking for a better omelette",
            "พ่อแม่ทำงานที่สูง | my parents work high up",
        ],
        P,
        "nobody-asks",
        3,
        "class-rep-joke",
        'ก็ในใบย้ายเขียนมาว่า "{lie}" ...เราอ่านออกเสียงหน้าห้องไปแล้ว ไม่มีใครขำเลยนะ ทุกคนแค่ช่วยกันจำ | Your form said "{lie}". I read it out to the class. Nobody laughed. We all just learned it by heart.',
        "voice:soft gap:long",
    ),
    "s01-chopstick-wand-exam": (
        "ajarn-pae-archmage",
        "ใบสมัครสอบ ข้อสี่ โปรดระบุ: ผู้สมัครฝึกเวทมาจากที่ใด | Application, item four. State where you were trained in magic.",
        [
            "หลังร้านก๋วยเตี๋ยว ตอนน้ำเดือด | behind a noodle shop, while it boiled",
            "ฝันเอาครับท่าน ฝันทุกคืน | in my dreams, nightly",
            "อาจารย์เป็นแมว พูดไม่เยอะ | my master is a cat of few words",
        ],
        W,
        "verdict",
        3,
        "gossip-queen-kaimuk",
        'ขอโทษนะคะ แต่ในใบสมัครเขียนว่า "{lie}" ...ถ้าน้ำรั่ว ดิฉันว่ายน้ำไม่เป็นค่ะ | Excuse me, but the application says "{lie}"... If the ceiling leaks, I cannot swim.',
        "sfx:splash-",
    ),
    "s01-friendship-power-mookata": (
        "reporter-lens",
        "เช็กข้อมูลก่อนออกอากาศค่ะ เมื่อวานเย็นคุณอยู่ที่ไหน | Fact check before we air. Where were you yesterday evening?",
        [
            "ลับดาบแห่งมิตรภาพ | sharpening the blade of friendship",
            "ช่วยแมวลงจากพระอาทิตย์ตก | helping a cat down from the sunset",
            "ประชุมลับกับตัวเอง | a secret meeting with myself",
        ],
        P,
        "dawn",
        3,
        "reporter-lens",
        'ในเครื่องยังมีข้อความเมื่อคืนค่ะ "{lie}" ...สี่คน สี่เรื่อง ไม่มีใครอยู่ตรงนั้นเลย | I still have last night\'s message. "{lie}"... Four people, four stories, and nobody was there.',
        "gap:long",
    ),
    "s01-magical-idol-zipper": (
        "producer-kong",
        "ซ้อมใหญ่เมื่อวานหายไปยี่สิบนาที! ยี่สิบนาทีไม่อยู่ในสคริปต์! ไปไหนมา! | Twenty minutes missing at the dress rehearsal! That is not in the script! Where were you!",
        [
            "ติดอยู่ในกล่องกลิตเตอร์ | stuck in the glitter box",
            "ปลอบไมโครโฟนที่ประหม่า | calming a nervous microphone",
            "แมวประจำวงขอลายเซ็น | the band cat wanted an autograph",
        ],
        P,
        "curtain",
        2,
        "producer-kong",
        'ทำไมไม่มีใครบอกอะไรผมเลย! คนนี้ก็ "{lie}"! คนนั้นก็หายไปเฉยๆ! | Why does nobody tell me anything! This one says "{lie}"! That one just vanishes!',
        "fx:shake-",
    ),
    "s01-mecha-pilot-snack-run": (
        "commander-wasana",
        "บันทึกการบินเมื่อวานขาดไปสิบเจ็ดนาที รายงานเหตุผล | Seventeen minutes are missing from yesterday's flight log. Report.",
        [
            "หุ่นอยากดูนก | the robot wanted to watch birds",
            "หลบเมฆที่หน้าตาไม่น่าไว้ใจ | avoiding a cloud I did not trust",
            "ซ้อมจอดเทียบข้าง | practising parallel parking",
        ],
        P,
        "canal",
        3,
        "ai-tonkla",
        'ผู้บัญชาการเก็บรายงานเมื่อวานไว้ในลิ้นชักส่วนตัวค่ะ ที่เขียนว่า "{lie}" ท่านอ่านสองรอบ แล้วยิ้มหนึ่งครั้ง | The commander keeps yesterday\'s report in her own drawer. The one that says "{lie}". Read twice. Smiled once.',
        "",
    ),
    "s01-retired-demon-lord-tavern": (
        "auditor-ratri",
        "แบบสอบถามผู้ประกอบการ ข้อหก: ก่อนเปิดร้าน ท่านประกอบอาชีพใด | Tavern keeper's form, item six: your occupation before this tavern?",
        [
            "ดูแลปราสาทให้คนรู้จัก | I kept a castle for an acquaintance",
            "เลี้ยงมังกรแต่แพ้ขน | bred dragons, but I was allergic",
            "เป็นที่ปรึกษาด้านความมืด | consultant for darkness",
        ],
        W,
        "witnesses",
        3,
        "auditor-ratri",
        'ในแบบสอบถาม เถ้าแก่เขียนอาชีพเก่าไว้ว่า "{lie}" ดิฉันลงว่า "ตรวจแล้ว" มาสามปีติดกันค่ะ | On the form you gave your old job as "{lie}". For three years I have stamped it "verified".',
        "gap:long",
    ),
    "s01-skipped-training-arc": (
        "mage-rin",
        "ลงสมุดเวทประจำวัน: วันนี้ฝึกอะไรไปบ้าง ขอรายละเอียดด้วย | For today's entry in the book: what did you train? Details, please.",
        [
            "นั่งสมาธิใต้น้ำตกอุ่นๆ | meditation under a warm waterfall",
            "ฟันอากาศจนอากาศขอโทษ | cut the air until it apologised",
            "วิ่งแข่งกับหมอก เสมอกัน | raced the fog, a draw",
        ],
        W,
        "dawn",
        3,
        "mage-rin",
        'บันทึกสุดท้ายก่อนศึกเขียนว่า "{lie}" ...ฉันรู้ตั้งแต่ปีแรกแล้วล่ะ กลิ่นกาแฟมันติดเสื้อ | The last entry before battle says "{lie}"... I have known since the first year. You smell of coffee.',
        "voice:soft",
    ),
    "s01-summoned-rider-hero": (
        "squire-pon",
        "ของในคลังหายไปหนึ่งอย่างหลังท่านเดินผ่าน เรียนถามว่าทราบเรื่องไหมครับ | One item left the stores after you walked by. May I ask if you know of it?",
        [
            "มันเดินตามมาเอง | it followed me",
            "เอาไปชั่งน้ำหนักให้ | I took it to be weighed",
            "นึกว่าเป็นของแถม | I thought it came free",
        ],
        W,
        "below",
        5,
        "squire-pon",
        'ในบัญชีผมลงไว้ว่า "{lie}" ครับ... คลังวังนี้อยู่ได้ด้วยข้ออ้างมาสิบสามปีแล้ว | I entered it in the books as "{lie}". These stores have run on excuses for thirteen years.',
        "",
    ),
    "s01-tournament-fake-power-up": (
        "caster-namwan",
        "ขอข้อมูลลงจอใหญ่ค่ะ เคล็ดลับพลังของคุณคืออะไร | For the big screen: what is the secret of your power?",
        [
            "กินส้มตำไม่ใส่พริก | papaya salad, no chilli",
            "หลับวันละสิบสี่ชั่วโมง | fourteen hours of sleep a day",
            "ตบยุงมาทั้งชีวิต | a lifetime of swatting mosquitoes",
        ],
        P,
        "round-two",
        3,
        "caster-namwan",
        'บนจอขึ้นเคล็ดลับว่า "{lie}" แต่ในมือถือถุงใบเดียวค่ะ... ข้อมูลไม่ตรงกันเลย | The screen says the secret is "{lie}". All I see is one bag... The data does not match.',
        "",
    ),
    "s02-rainy-cafe-anonymous-notes": (
        "khaotu-roommate",
        "อือ... วันนี้ฝนตกอีกละ แกไปร้านนั้นทำไมทุกที | Mm... raining again. Why do you always go to that café?",
        [
            "ร่มมันชอบที่นั่น | my umbrella likes it there",
            "ไปนับลูกค้าให้เขา | I count their customers",
            "เก้าอี้ตรงนั้นช่วยเรื่องหลัง | that chair is good for my back",
        ],
        P,
        "cups",
        1,
        "khaotu-roommate",
        'ก็เมื่อวานถามว่ามาร้านนี้ทำไมทุกที แกบอกว่า "{lie}" ...ใครเขาจะเชื่อ | Yesterday I asked why it is always this café, and you said "{lie}"... Who would believe that?',
        "fx:laugh-",
    ),
    "s05-condo-elevator-alibi": (
        "auntie-praew",
        "ป้าไม่ได้ว่านะ แต่เมื่อคืนไฟห้องหนูเปิดทั้งคืนเลย ทำอะไรอยู่จ๊ะ | Not that I mind, but your light was on all night. Doing what, dear?",
        [
            "เฝ้าหม้อหุงข้าวคิดบัญชี | watching the rice cooker do its accounts",
            "กลัวความมืดแทนต้นไม้ | the plant is afraid of the dark",
            "รอดูว่าไฟจะดับเองไหม | waiting to see if it goes out by itself",
        ],
        P,
        "parcel",
        5,
        "inspector-khem",
        'ป้าแคปแชตคุณส่งมาเป็นหลักฐานครับ "{lie}" ...ท้ายข้อความ เธอพิมพ์ว่า "ดีจัง ยังมีคนตอบ" แล้วลบออก | She sent me your chat as evidence. "{lie}"... Below it she had typed "how nice, somebody answers", and deleted it.',
        "gap:long voice:soft",
    ),
    "s05-supreme-excuse-tribunal": (
        "sibling-pun",
        "แม่ถามว่าเมื่อวานทำไมไม่รับสาย ให้ตอบว่าไงดี คิดค่าจ้างชานมแก้วนึง | Mum asks why you missed her call yesterday. What do I tell her? My fee is one milk tea.",
        [
            "โทรศัพท์จมกองผ้า | the phone drowned in laundry",
            "เข้าใจว่าเป็นเสียงนกหวีด | I took it for a whistle",
            "กำลังรับสายอยู่แต่ไม่ได้พูด | I did answer, I just said nothing",
        ],
        P,
        "kitchen",
        6,
        "judge-mother",
        'ข้อล่าสุดเมื่อวานเองค่ะ "{lie}" ...ศาลไม่ได้โกรธเรื่องสายนะ แค่ทำกับข้าวเผื่อไว้ | The latest is from yesterday. "{lie}"... The court does not mind about the call. It had cooked for two.',
        "voice:soft gap:long",
    ),
    "s06-sleeper-train-berth-13": (
        "ally-golf",
        "เพื่อน พรุ่งนี้ขึ้นรถไฟแล้ว แม่แกถามว่าไปทำอะไรที่เชียงใหม่ ให้ตอบว่าไร | We take the train tomorrow. Your mum asks why Chiang Mai. What do I say?",
        [
            "ไปรับลมหนาวมาฝาก | to bring her some cold air",
            "ไปทวงร่มที่ลืมไว้ปีก่อน | to get back last year's umbrella",
            "ไปดูงานเรื่องข้าวซอย | a study trip on noodles",
        ],
        P,
        "cafe-more",
        2,
        "ally-golf",
        'คืนก่อนมันให้ผมบอกแม่ว่า "{lie}" ...แม่มันยังรอฟังว่าถึงหรือยังอยู่เลยป้า | I was told to tell this one\'s mum "{lie}"... She is still up, waiting to hear we arrived.',
        "voice:soft",
    ),
    "s08-fake-dentist-son-in-law": (
        "ally-praew",
        "พ่อถามว่าทำไมหมอฟันโพสต์รูปตอนบ่ายวันทำงาน ตอบว่าอะไรดีคะที่รัก | Dad asks why a dentist posts photos on a weekday afternoon. What do we say, darling?",
        [
            "คนไข้ยิ้มสวยเลยปิดเร็ว | they all smiled, so I closed early",
            "ลาพักให้ฟันได้พัก | teeth need holidays too",
            "รูปเก่า ฟันก็เก่า | old photo, old teeth",
        ],
        P,
        "label",
        2,
        "dad-somsak",
        'เรื่องรูปถ่ายวันทำงาน แพรวรายงานผมว่า "{lie}" ...ผมจดไว้ในสมุดเวร | About that weekday photo, Praew reported "{lie}"... I wrote it in the duty log.',
        "",
    ),
}
# Plays that quote {lie} in their own lines: only the question is added.
ASKED = {
    "s04-rooftop-headhunter-whistleblower": (
        "ally-lek",
        "ไอ้หนู ขึ้นลิฟต์มาชั้นบนสุดทำไม ดึกป่านนี้ | Kiddo, what brings you to the top floor this late?",
        [
            "มาดูว่าดาวยังอยู่ครบไหม | checking that the stars are all there",
            "ลิฟต์พามาเอง | the lift brought me",
            "ตามหาที่กินข้าวเงียบๆ | looking for a quiet place to eat",
        ],
        P,
    ),
    "s10-food-court-tissue-claim": (
        "ton",
        "เมื่อคืนหายไปไหนมา ไก่เย็นหมดแล้ว | Where were you last night? The chicken went cold",
        [
            "ช่วยแมวลงจากต้นไม้ | helping a cat out of a tree",
            "นั่งรถเมล์เลยไปสุดสาย | slept on the bus to the last stop",
            "ติดอยู่ในลิฟต์กับวงดนตรี | stuck in a lift with a band",
        ],
        P,
    ),
}


def with_lies(p, i, t, L):
    if i in ASKED:
        who, ask, ideas, by = ASKED[i]
        return {
            **p,
            "oldLies": [
                {
                    "id": "old-lie",
                    "who": who,
                    "ask": t(ask),
                    "ideas": [t(x) for x in ideas],
                    "by": by,
                }
            ],
        }
    if i not in LIES:
        return p
    who, ask, ideas, by, at, before, says, line, st = LIES[i]
    assert who in {c["id"] for c in p["cast"]}, who
    assert len(t(ask)["th"]) <= 120 and len(t(ask)["en"]) <= 120, (
        "ask",
        len(t(ask)["en"]),
    )
    for x in ideas:
        assert max(map(len, t(x).values())) <= 60, x
    scene = next(s for s in p["scenes"] if s["id"] == at)
    assert says is None or says in {c["id"] for c in p["cast"]}, says
    assert before <= len(scene["lines"]), (i, len(scene["lines"]))
    new = L(says, line, st)
    lines = [l for l in scene["lines"] if "{lie}" not in l["say"]["th"]]
    scene["lines"] = lines[:before] + [new] + lines[before:]
    return {
        **p,
        "oldLies": [
            {
                "id": "old-lie",
                "who": who,
                "ask": t(ask),
                "ideas": [t(x) for x in ideas],
                "by": by,
            }
        ],
    }
