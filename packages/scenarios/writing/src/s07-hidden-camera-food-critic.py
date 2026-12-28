from dsl import *

# TRUTH: Hidden-camera gourmet blind taste-test show! Blindfolded under bright studio lights, you praised a microwave 39-baht convenience-store fried rice as "world-class wok hei from a Michelin master"—right in front of fiery Chef Krong and ruthless Critic Ton!
# HEART: The 39-baht fried rice was NOT random factory junk. Its recipe was created by Sous-Chef Prae's mentor (an old night-shift cook dismissed from Krong's restaurant years ago for cooking "too humbly"). Prae swapped that single dish into the blind tasting hoping someone would finally taste the warmth in it—and every dish in the round is actually a memory from somebody in the room!
K, P, T, G, H = (
    "chef-krong",
    "sous-prae",
    "critic-ton",
    "praew-girlfriend",
    "owner-jae-hong",
)

play(
    "s07-hidden-camera-food-critic",
    "ช้อนพลาสติกสามสิบเก้าบาท | The 39-Baht Plastic Spoon",
    "รายการชิมปิดตาซ่อนกล้อง ดันชมข้าวผัดไมโครเวฟสามสิบเก้าบาทว่าฝีมือเชฟมิชลิน | Blindfolded on hidden-camera TV, you praised 39-baht microwave fried rice as Michelin mastery",
    "รายการชิมปิดตากล้องแอบถ่าย คุณชมข้าวผัดกล่องสามสิบเก้าบาทว่าฝีมือมิชลินต่อหน้าเชฟก้องกับนักวิจารณ์จอมโหด แต่เมื่อเปิดผ้าออก ทุกจานกลับซ่อนความทรงจำของคนในห้องนี้ | Hidden-camera blind tasting: you hailed 39-baht microwave fried rice as Michelin mastery before Chef Krong and Critic Ton. When the blindfold drops, each dish holds a memory.",
    "heart",
    "s07-survival-gameshow",
    cast=[
        cast(
            K,
            "เชฟก้อง เตาถ่าน | Chef Krong Charcoal",
            "character.chef",
            "เชฟชื่อดังสายเตาถ่านที่หวงศักดิ์ศรีกระทะเหล็กยิ่งกว่าทองคำ หน้าดุเสียงดังเวลาคนชมอาหารมั่วๆ | Charcoal-wok legend guarding culinary pride fiercely; fumes when diners praise food blindly",
            "จริงๆ แอบคิดถึงอาจารย์เก่าที่เคยสอนผัดข้าวผัดกระเทียมสูตรบ้านๆ ก่อนร้านจะหรูจนไล่แกออก | Secretly misses the humble old cook who taught him garlic fried rice before investors pushed him out",
        ),
        cast(
            P,
            "แพร ผู้ช่วยเชฟสายซัพพอร์ต | Sous-Chef Prae",
            "avatar.f2-cafe",
            "ผู้ช่วยเชฟสาวขยันขันแข็งที่คอยจัดจานชิมปิดตาอย่างประณีตและส่งช้อนพลาสติกซ่อนไว้ข้างถาด | Tireless sous-chef plating every blind dish—who slipped a plastic spoon beside dish three",
            "แอบเอาสูตรข้าวผัดสามสิบเก้าบาทของอดีตเชฟที่โดนปลดมาวางในรอบชิมปิดตาเพื่อพิสูจน์ว่ามันอร่อยจริง | Slipped the dismissed cook’s 39-baht fried-rice recipe into the blind test to prove its worth",
        ),
        cast(
            T,
            "ต้น นักวิจารณ์สายโหด | Critic Ton",
            "character.glasses-guy",
            "นักวิจารณ์อาหารปากกรรไกรที่ให้คะแนนเต็มสิบไม่เคยเกินหก ยืนรอหัวเราะคนทายผิดกลางรายการ | Razor-tongued food critic who rarely scores past six, waiting to mock anyone fooled by microwave rice",
            "ตอนสมัยเรียนไม่มีเงินเคยกินข้าวผัดกล่องสามสิบเก้าบาทประทังชีวิตทุกคืน | Survived broke student nights on that exact 39-baht fried rice",
        ),
        cast(
            G,
            "แพรว | Praew",
            "avatar.f4-chaotic",
            "คนรู้ใจที่ตามมาเชียร์แถวหน้าหลังจากคืนหมูกระทะโอที จำรสมือคุณกับร้านอร่อยได้แม่นกว่าใคร | Your partner cheering from row one after the rooftop-mookata night, with an uncanny palate",
            "รู้ว่าจานที่สองเป็นสูตรหมูกระทะเจ๊หงส์ตั้งแต่ยังไม่เปิดฝาครอบ | Recognized Jae Hong’s mookata marinade before the cloche even lifted",
        ),
        cast(
            H,
            "เจ๊หงส์ เจ้าของร้าน | Jae Hong the Owner",
            "character.market-auntie",
            "เจ้าของร้านหมูกระทะดาดฟ้าที่ถูกรายการเชิญมาเป็นกรรมการลับพร้อมน้ำจิ้มสูตรเด็ด | Rooftop-mookata owner invited as secret guest judge with her signature dipping sauce",
            "รู้จักอดีตเชฟผู้คิดสูตรข้าวผัดสามสิบเก้าบาทเพราะเคยมานั่งกินข้าวด้วยกันหลังร้านปิด | Knows the dismissed cook personally from late-night suppers after shift",
        ),
    ],
    follows=after(
        "s02-rooftop-mookata-overtime-lie",
        "โอทีกลิ่นหมูสามชั้น | Overtime Smells of Pork Belly",
        2,
        (
            "third-person",
            "คนเดียวที่ทำโอทีจริง | The Only Real Overtime",
            [
                L(
                    None,
                    "หลังจากสามคืนที่ล้างจานชดใช้หนี้กับแพรวและเจ๊หงส์จนสนิทกัน รายการชิมปิดตาสุดฮิตก็เชิญพวกคุณทั้งสามคนมาออกเทปพิเศษชิมรสชาติความทรงจำ | Three nights washing dishes alongside Praew and Jae Hong forged an unlikely bond—and landed all three of you on a hidden-camera blind tasting special.",
                    "mood:clear music:playful shot:pan",
                ),
            ],
        ),
        (
            "foam",
            "ติดโอทีของจริง | Genuine Overtime",
            [
                L(
                    None,
                    "หลังจากค่ำคืนฟองน้ำยาล้างจานที่ร้านเจ๊หงส์ คุณ แพรว และเจ๊หงส์ก็ถูกชวนมาออกรายการชิมปิดตาประชันลิ้นทองคำกลางสตูดิโอ | After that sudsy dish-washing night at Jae Hong’s, you, Praew, and Jae Hong get invited onto a primetime blind-tasting showdown.",
                    "mood:clear music:playful shot:pan",
                ),
            ],
        ),
        (
            "twelve",
            "ครบสิบสองคน | All Twelve Viewers",
            [
                L(
                    None,
                    "คลิปไลฟ์สิบสองคนจากดาดฟ้าหมูกระทะพาคุณ แพรว และเจ๊หงส์มาถึงเวทีรายการชิมปิดตาซ่อนกล้อง—ที่ผ้าปิดตาเพิ่งหลุดออกตรงหน้าข้าวผัดกล่องสามสิบเก้าบาท | Twelve loyal rooftop livestreamers propelled you, Praew, and Jae Hong straight onto a hidden-camera food-critic stage.",
                    "mood:clear music:festival shot:pan",
                ),
            ],
        ),
        (
            "bus-eight",
            "สองชั่วโมงครึ่งมันสั้นไป | Two and a Half Hours Too Short",
            [
                L(
                    None,
                    "หลังนั่งรถเมล์สายแปดกลับด้วยกันในคืนนั้น คุณ แพรว และเจ๊หงส์ก็ได้รับบัตรเชิญมาทดสอบลิ้นในรายการชิมปิดตากับเชฟชื่อดัง | After that late bus-eight ride home, you, Praew, and Jae Hong receive invites to test your palates on a hidden-camera gourmet show.",
                    "mood:clear music:quiet shot:pan",
                ),
            ],
        ),
        (
            "second-plate",
            "จานใบที่สอง | The Second Plate",
            [
                L(
                    None,
                    "ตั้งแต่คืนหมูกระทะจานที่สอง คุณกับแพรวก็ตระเวนชิมของอร่อยกับเจ๊หงส์ไม่หยุด จนรายการชิมปิดตาจับตัวมาขึ้นเวทีปะทะเชฟก้อง | Ever since that second rooftop plate, food hunts with Praew and Jae Hong landed you under studio spotlights facing Chef Krong.",
                    "mood:clear music:playful shot:pan",
                ),
            ],
        ),
        [
            L(
                None,
                "ไฟสตูดิโอสาดสว่าง ผ้าปิดตากำลังจะถูกเปิดออก—หลังคุณเพิ่งชมข้าวผัดกล่องสามสิบเก้าบาทว่าฝีมือเชฟมิชลินเต็มปากเต็มคำ | Studio floodlights flare as the blindfold drops—seconds after you hailed 39-baht microwave fried rice as Michelin mastery.",
                "mood:clear music:tense shot:pan",
            ),
        ],
    ),
    meters=[
        meter(
            "palate",
            "กู้หน้าลิ้นทองคำ | Palate save",
            -1,
            6,
            "laugh",
            "ขึ้นเมื่ออธิบายรสชาติจนเชฟกับนักวิจารณ์เถียงไม่ออก | Rises when your tasting notes stun both chef and critic",
        ),
        meter(
            "recipe",
            "เปิดใจเรื่องสูตร 39 บาท | Honouring the 39-baht cook",
            -1,
            6,
            "heart",
            "ขึ้นเมื่อสืบเจอและปกป้องศักดิ์ศรีของเชฟผู้คิดสูตรข้าวผัด 39 บาท | Rises when you uncover and defend the dismissed cook’s recipe",
        ),
    ],
    scenes=[
        scene(
            "blindfold-off",
            "เปิดผ้าปิดตา · กล่องสามสิบเก้าบาท | Blindfold Off · 39-Baht Box",
            "game-show-stage",
            [
                L(
                    None,
                    "ผ้าปิดตาสีดำเลื่อนพ้นดวงตา ไฟสปอตไลต์เผยให้เห็นจานหมายเลขสามตรงหน้าคุณ—ไม่ใช่จานกระเบื้องฝรั่งเศส แต่เป็นกล่องพลาสติกใสข้าวผัดกระเทียมสามสิบเก้าบาทพร้อมช้อนพลาสติกสีขาว! | The silk blindfold lifts. Spotlights hit Dish Three—not French porcelain, just a clear 39-baht convenience-store fried-rice tray with a flimsy white plastic spoon!",
                    "cut:curtain mood:neon music:playful shot:whip sfx:rimshot fx:flash",
                    card="รอบที่ 1 · เปิดฝาครอบจานที่ 3 | Round 1 · Cloche #3 Lifted",
                ),
                L(
                    T,
                    "(ปรบมือช้าๆ ยิ้มสะใจสุดขีด) ยอดเยี่ยมครับ! เมื่อกี้คุณพูดว่า 'มีกลิ่นกระทะถ่านระดับสามดาวและรสสัมผัสแห่งความรัก'—ให้กับข้าวผัดไมโครเวฟสามสิบเก้าบาท! | (slow claps gleefully) Bravo! You just praised 'three-star charcoal wok hei and tender artistry'—for a thirty-nine-baht microwave box!",
                    "voice:sarcastic stand:critic-ton=right",
                    "roast-laugh",
                    moves=[
                        move(
                            T,
                            (0, 82, 0, 100, 0, "neutral"),
                            (0.5, 62, 0, 108, -3, "roast-laugh"),
                        )
                    ],
                ),
                L(
                    K,
                    "(วางตะหลิวดังเคร้ง คิ้วขมวดชนกัน) เดี๋ยวนะครับ! จานของผมคือจานหนึ่งที่เคี่ยวน้ำซุปสิบสองชั่วโมง แต่คุณดันให้คะแนนเต็มกล่องพลาสติกเนี่ยนะ! | (slams his spatula down, frowning hard) Wait a second! My dish took twelve hours of charcoal reduction, and you gave ten out of ten to plastic?!",
                    "voice:angry stand:chef-krong=left,critic-ton=right",
                    "shocked-rage",
                ),
                L(
                    P,
                    "(ผู้ช่วยเชฟแอบกำช้อนพลาสติกในกระเป๋าผ้ากันเปื้อนแน่น กระซิบเบาๆ) ...แต่จานนั้นมันอร่อยจริงๆ นะคะเชฟ ลองชิมดูสักคำสิคะ | (clutches a spare plastic spoon in her apron, whispering) ...It really IS good, Chef—just try one spoonful.",
                    "voice:soft stand:sous-prae=centre",
                    "facepalm-done",
                ),
                L(
                    G,
                    "(นั่งหัวเราะกุมท้องแถวหน้าพร้อมเจ๊หงส์) เอาแล้วไง! ลิ้นทองคำของเราโดนกล้องแอบถ่ายเต็มๆ เลย! | (laughing in row one beside Jae Hong) Oh no—our gourmet critic just walked straight into the trap!",
                    "voice:playful stand:praew-girlfriend=far-left",
                    "roast-laugh",
                ),
            ],
            ask(
                "กล้องสี่ตัวซูมหน้าคุณคู่กล่องข้าวผัดสามสิบเก้าบาท นักวิจารณ์ต้นรอขยี้ซ้ำ! | Four cameras frame you beside the 39-baht tray. Critic Ton waits for blood!",
                [
                    opt(
                        "defend-39-taste",
                        "ไม่ถอนคำพูด! สามสิบเก้าบาทก็จริง แต่คนคิดสูตรผัดกระเทียมพริกไทยได้ถึงใจกว่าจานหรูเยอะ! | I stand by it! Thirty-nine baht or not, whoever built this garlic-pepper rice has soul!",
                        R(
                            P,
                            "(เงยหน้าขึ้นตาเป็นประกายทันที) ...คุณได้กลิ่นกระเทียมเจียวคั่วอ่อนๆ ในกล่องนั้นจริงๆ ด้วย! | (looks up, eyes brightening immediately) ...You actually tasted the slow-toasted garlic oil!",
                            "roast-laugh",
                        ),
                        "fork-taste-truth",
                        tone="honest",
                        recipe=3,
                        palate=1,
                    ),
                    opt(
                        "bluff-plastic-terroir",
                        "ช้อนพลาสติกคือเจตนาทางศิลปะ! มันช่วยคงอุณหภูมิข้าวผัดให้ไม่เย็นชืดเหมือนช้อนเงิน! | The plastic spoon is pure design—it won’t steal heat from fried rice like cold silver!",
                        R(
                            T,
                            "(ชะงักแล้วจดลงสมุดอย่างงงๆ) ...เดี๋ยวนะ การนำความร้อนของพลาสติกต่ำกว่าเงินจริงๆ ด้วย | (freezes, jotting notes) ...Wait. Plastic thermal conductivity IS lower than silver.",
                            "shocked-rage",
                        ),
                        "fork-plastic-spin",
                        tone="bluff",
                        palate=3,
                    ),
                    opt(
                        "dare-ton-taste",
                        "หัวเราะเก่งนัก ลองหยิบช้อนพลาสติกมาตักชิมเองคำหนึ่งสิคุณต้น กล้าหรือเปล่า! | Laughing loud, Ton—grab a plastic spoon and taste one bite yourself! Dare you!",
                        R(
                            H,
                            "เอาเลยคุณนักวิจารณ์! ถ้าไม่อร่อยเจ๊หงส์จ่ายค่าตัวให้สองเท่าเลย! | Go on, Critic! If it isn’t delicious, Jae Hong pays double!",
                            "roast-laugh",
                        ),
                        "fork-taste-truth",
                        tone="bold",
                        recipe=2,
                        palate=2,
                    ),
                ],
                to=T,
                believed=out(
                    "fork-taste-truth",
                    R(
                        T,
                        "(ชะงักมือค้างกลางอากาศก่อนตักชิมคำหนึ่งแล้วนิ่งไปสองวิ) ...เอ๊ะ รสกระเทียมเจียวนี้มันคุ้นแปลกๆ แฮะ | (freezes mid-chew after one bite) ...Wait. Why do I know this toasted garlic?",
                        "shocked-rage",
                    ),
                    recipe=2,
                ),
                doubted=out(
                    "fork-plastic-spin",
                    R(
                        T,
                        "แถเก่งระดับแชมป์โลก! งั้นมาดูรอบสองกันว่าลิ้นคุณจะทายจานต่อไปถูกไหม! | Olympic-grade bluffing! Let’s see your tongue survive Round Two!",
                        "roast-laugh",
                    ),
                    palate=2,
                ),
            ),
            things=[
                thing(
                    "plastic-spoon",
                    "lunch-tray",
                    "กล่องข้าวผัดสามสิบเก้าบาทกับช้อนพลาสติก | 39-baht rice tray and plastic spoon",
                    "ใต้กล่องมีสติกเกอร์เล็กๆ เขียนว่า 'สูตรลุงสิน · ครัวกะดึก 2558' ก่อนชื่อโรงงานจะถูกพิมพ์ทับ | Tiny batch sticker underneath reads 'Uncle Sin’s Night-Shift Recipe 2015'",
                    80,
                    93,
                    10,
                    act="smell",
                ),
            ],
        ),
        scene(
            "fork-taste-truth",
            "ช้อนที่สองของนักวิจารณ์ | The critic’s second bite",
            "game-show-stage",
            [
                L(
                    None,
                    "ทั้งสตูดิโอเงียบกริบเมื่อนักวิจารณ์ต้นเผลอตักข้าวผัดกล่องสามสิบเก้าบาทเข้าปากเป็นคำที่สองโดยไม่รู้ตัว เชฟก้องจ้องหน้าต้นเขม็ง | The studio hushes as Critic Ton absentmindedly scoops a SECOND spoonful of 39-baht fried rice while Chef Krong stares hard.",
                    "cut:wipe music:mystery shot:closer",
                ),
                L(
                    T,
                    "(วางช้อนพลาสติกลงช้าๆ สีหน้าเคร่งขรึมกว่าปกติ) ...สมัยผมเรียนปีสองแล้วเงินเดือนหมด ผมกินข้าวผัดสูตรนี้แทบทุกคืน รสชาติมันเหมือนเดิมเป๊ะเลย | (sets the plastic spoon down softly) ...Sophomore year, dead broke, I lived on this exact rice every midnight. Tastes identical.",
                    "voice:soft stand:critic-ton=right gap:long",
                    "facepalm-done",
                ),
                L(
                    H,
                    "(เจ๊หงส์เบิกตากว้างแล้วเดินเข้ามาดูใต้กล่อง) ตายจริง! นี่มันสูตรลุงสินอดีตพ่อครัวกะดึกร้านเก่าเชฟก้องไม่ใช่เหรอ! | (Jae Hong widens her eyes inspecting the lid) Hang on—isn’t this Uncle Sin’s recipe, the old night cook from Krong’s first kitchen?!",
                    "voice:surprised stand:owner-jae-hong=left,critic-ton=right",
                    "shocked-rage",
                ),
                L(
                    "you",
                    "(มองไปทางเชฟก้องที่ยืนนิ่งขึง) ...เชฟก้อง รู้จักลุงสินใช่ไหม | (looks toward a suddenly motionless Chef Krong) ...Chef Krong, you know Uncle Sin, don’t you?",
                    "voice:curious gap:quick",
                ),
            ],
            go("memory-dishes"),
        ),
        scene(
            "fork-plastic-spin",
            "วิทยาศาสตร์ช้อนพลาสติก | Science of the plastic spoon",
            "game-show-stage",
            [
                L(
                    None,
                    "มุกการนำความร้อนของช้อนพลาสติกทำเอาคนดูทั้งฮอลล์หัวเราะปรบมือลั่น เจ๊หงส์แอบเดินมาสะกิดแขนคุณข้างโต๊ะชิม | Your thermal-conductivity speech draws huge cheers across the studio as Jae Hong sidles up to nudge your elbow.",
                    "cut:wipe music:playful shot:pan sfx:applause-",
                ),
                L(
                    G,
                    "(กระซิบขำๆ) แถจนนักวิจารณ์จดเลกเชอร์ตามได้นี่มีแค่เธอคนเดียวจริงๆ! | (whispers laughing) Only you could get a feared food critic taking physics notes!",
                    "voice:playful stand:praew-girlfriend=left",
                    "roast-laugh",
                ),
                L(
                    H,
                    "(ลดเสียงลงชี้ใต้กล่องข้าวผัด) แต่อย่าเพิ่งขำนะลูก เจ๊จำกลิ่นพริกไทยขาวนี้ได้ นี่สูตรลุงสินพ่อครัวเก่าที่โดนบอร์ดร้านเชฟก้องไล่ออกเพราะหาว่าทำอาหารดูบ้านๆ เกินไป | (lowers voice, pointing at the tray) Joke aside, I know that white pepper—that’s Uncle Sin’s recipe, fired from Krong’s board for cooking 'too humble.'",
                    "voice:whisper stand:owner-jae-hong=right,praew-girlfriend=left",
                    "neutral",
                ),
                L(
                    "you",
                    "(หันไปเห็นผู้ช่วยเชฟแพรกำลังมองเชฟก้องอย่างลุ้นๆ) ...แพรเป็นคนเอากล่องนี้มาวางเองสินะ | (spots Sous-Chef Prae watching Krong anxiously) ...Prae slipped this dish in on purpose.",
                    "voice:curious gap:quick",
                ),
            ],
            go("memory-dishes"),
        ),
        scene(
            "memory-dishes",
            "จานแห่งความทรงจำ | Three dishes of memory",
            "game-show-stage",
            [
                L(
                    None,
                    "ไฟสตูดิโอหรี่ลงเป็นสีทองอุ่น พิธีกรประกาศพักเบรกห้านาทีก่อนรอบตัดสิน จานทั้งสามบนโต๊ะ—ซุปเตาถ่านของเชฟก้อง น้ำจิ้มหมูกระทะเจ๊หงส์ และข้าวผัดกล่องสามสิบเก้าบาท—ส่งกลิ่นหอมผสมกันกลางเวที | Studio lights warm to amber for a five-minute break. All three dishes—Krong’s charcoal broth, Jae Hong’s mookata dip, and the 39-baht rice—steam together onstage.",
                    "cut:none mood:evening music:quiet shot:pan",
                ),
                L(
                    K,
                    "(ยืนมองกล่องข้าวผัดสามสิบเก้าบาทเงียบๆ ไม่ได้โกรธอีกต่อไป) ...กลิ่นกระเทียมเจียวแบบนี้มีแค่ตาแก่คนเดียวในกรุงเทพฯ ที่ผัดได้ | (stares quietly at the 39-baht box, anger gone) ...Only one stubborn old man in Bangkok toasts garlic like that.",
                    "voice:soft stand:chef-krong=left gap:long",
                    "facepalm-done",
                ),
                L(
                    P,
                    "(ก้าวเข้ามาจับขอบโต๊ะอย่างกล้าๆ กลัวๆ) ขอโทษค่ะเชฟ... แพรเป็นคนแอบสอดข้าวผัดลุงสินเข้ามาเอง ลุงเขาฝากสูตรให้ร้านสะดวกซื้อตอนโดนปลดเพื่อจะได้มีเงินจ่ายค่ารักษาเข่า | (steps forward, hands gripping the table edge) Sorry Chef... I slipped Uncle Sin’s rice in. After he was let go, he sold the recipe to convenience stores to cover his knee surgery.",
                    "voice:shaky stand:sous-prae=centre,chef-krong=left gap:long",
                    "facepalm-done",
                ),
                L(
                    T,
                    "(ยืนพิงฉากฟังเงียบๆ ก่อนปรับแว่น) ...เดี๋ยวนะครับ รอบตัดสินกำลังจะเริ่มแล้ว เชฟก้องจะเอายังไงกับกล่องสามสิบเก้าบาทนี้ครับ | (listens quietly by the wing, adjusting his glasses) ...Final round rolls in five. What’s your call on that 39-baht box, Chef?",
                    "voice:serious stand:critic-ton=right",
                    "neutral",
                ),
            ],
            go("cloche-memory"),
        ),
        scene(
            "cloche-memory",
            "เบื้องหลังจานหมายเลขสอง | Dish number two’s story",
            "game-show-stage",
            [
                L(
                    None,
                    "ก่อนเดินเข้าครัวหลังฉาก เจ๊หงส์ยกฝาครอบจานที่สองขึ้นให้แพรวกับคุณดูใกล้ๆ กลิ่นหมูหมักน้ำผึ้งลอยขึ้นมาเตะจมูกคุ้นเคย | Before heading backstage, Jae Hong lifts the cloche on Dish Two for you and Praew—the familiar scent of honey-marinated rooftop pork drifts up.",
                    "cut:none music:lullaby shot:hand",
                ),
                L(
                    H,
                    "จานนี้เจ๊หมักเองกับมือเลยลูก กะให้พวกเธอจำคืนล้างจานร้านเจ๊ได้—แต่ไม่นึกว่าจานสามจะพาเรื่องลุงสินกลับมาด้วย | Marinated this myself so you’d remember our rooftop kitchen—never dreamed Dish Three would bring Uncle Sin back into the room.",
                    "voice:warm stand:owner-jae-hong=left",
                    "roast-laugh",
                ),
                L(
                    G,
                    "(ยิ้มจับมือคุณแน่น) ทุกรสชาติบนโต๊ะวันนี้เป็นเรื่องของคนจริงๆ ทั้งนั้นเลยเนอะ ไปช่วยเชฟก้องกับแพรหลังครัวกันเถอะ | (squeezes your hand smiling) Every single dish tonight belongs to someone real. Let’s go help Krong and Prae backstage.",
                    "voice:warm stand:praew-girlfriend=right,owner-jae-hong=left",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(เดินนำเข้าประตูครัวหลังฉาก) วันนี้ช้อนพลาสติกสามสิบเก้าบาทต้องได้เฉิดฉายแน่นอน | (pushes through the kitchen swing door) Tonight that 39-baht plastic spoon gets its moment.",
                    "voice:happy gap:quick",
                ),
            ],
            go("kitchen-wing"),
        ),
        scene(
            "kitchen-wing",
            "หลังครัวสตูดิโอ | Backstage prep kitchen",
            "mall-food-court",
            [
                L(
                    None,
                    "หลังฉากครัวเตรียมอาหาร เชฟก้องเปิดกล่องข้าวผัดสามสิบเก้าบาทขึ้นมาตักชิมด้วยช้อนพลาสติกเงียบๆ ท่ามกลางเสียงหม้อน้ำซุปที่เดือดปุดๆ | Backstage in the prep kitchen, Chef Krong quietly lifts a plastic spoonful of the 39-baht fried rice beside simmering stockpots.",
                    "cut:wipe mood:evening music:lullaby shot:closer sfx:sizzle-",
                    card="พักเบรก · หลังครัวสตูดิโอ | Break · Backstage Prep Kitchen",
                ),
                L(
                    K,
                    "(หลับตาเคี้ยวช้าๆ ก่อนหัวเราะขื่นๆ ออกมา) ...บ้าเอ๊ย ตอนบอร์ดหุ้นส่วนบีบให้ปลดลุงสินเพื่อปั้นร้านขึ้นดาวมิชลิน ผมดันไม่กล้าเถียงสักคำ ทั้งที่ลุงสินเป็นคนสอนผมถือกระทะใบแรก | (closes eyes chewing slowly, bitter chuckle) ...When investors forced Uncle Sin out to chase stars, I didn’t say a word—even though he taught me how to season my first wok.",
                    "voice:soft stand:chef-krong=left gap:long",
                    "facepalm-done",
                ),
                L(
                    P,
                    "ลุงสินไม่ได้โกรธเชฟเลยนะคะ ลุงฝากแพรบอกด้วยว่า 'เห็นเชฟออกทีวีใส่ชุดขาวแล้วลุงภูมิใจทุกวัน' | Uncle Sin was never angry, Chef. Told me every time he sees your white coat on TV, he beams with pride.",
                    "voice:warm stand:sous-prae=centre,chef-krong=left",
                    "neutral",
                ),
                L(
                    G,
                    "(โผล่หน้ามาแตะแขนคุณเบาๆ) เหลืออีกสามนาทีเข้ารอบสุดท้ายแล้ว เธอช่วยทำให้สองคนนี้ได้คุยกันกลางรายการได้ไหม | (touches your sleeve gently) Three minutes to the finale. Can you help bring them back together onstage?",
                    "voice:soft stand:praew-girlfriend=right",
                    "neutral",
                ),
            ],
            ask(
                "กล้องรอบตัดสินกำลังจะเริ่ม เชฟก้องยังถือช้อนพลาสติกนิ่งอยู่กลางครัว | Final round rolls in three minutes. Chef Krong still holds the plastic spoon.",
                [
                    opt(
                        "cook-with-krong",
                        "เชฟก้อง! รอบสุดท้ายมาผัดสูตรลุงสินบนเตาถ่านสดๆ แล้วประกาศชื่อลุงกลางรายการเลย! | Chef Krong! Cook Uncle Sin’s garlic fried rice fresh on charcoal and credit him live!",
                        R(
                            K,
                            "(ตาเป็นประกายเด็ดเดี่ยว ลุกขึ้นผูกผ้ากันเปื้อนแน่นทันที) แพร! ตั้งเตาถ่านไฟแรงสุด เดี๋ยวนี้เลย! | (eyes blazing, ties his apron tight) Prae! Fire up the charcoal to maximum, NOW!",
                            "roast-laugh",
                        ),
                        "fork-charcoal-wok",
                        tone="sweet",
                        recipe=4,
                    ),
                    opt(
                        "call-sin-via-hong",
                        "เจ๊หงส์มีเบอร์ลุงสินใช่ไหม! โทรชวนลุงสินมาดูหรือเปิดโฟนอินให้เชฟก้องขอโทษลุงสดๆ เลย! | Jae Hong has Uncle Sin’s number! Ring him on speaker so Krong can finally thank him!",
                        R(
                            H,
                            "ร้านลุงอยู่ห่างสตูดิโอแค่สองซอย! เดี๋ยวเจ๊ส่งวินไปรับลุงมาถึงในสิบนาที! | His stall’s two alleys away! Sending a motorbike taxi to fetch him right now!",
                            "roast-laugh",
                        ),
                        "fork-hong-call",
                        tone="kind",
                        recipe=4,
                    ),
                    opt(
                        "challenge-ton-blind",
                        "สลับบทกัน—จับนักวิจารณ์ต้นปิดตาชิมสามจานบ้าง ดูสิว่าจำข้าวผัดสมัยเรียนได้ไหม! | Flip the finale—blindfold Critic Ton and test if he recognizes his student-night rice!",
                        R(
                            T,
                            "(ยิ้มมุมปากอย่างท้าทาย) น่าสนใจครับ! ถ้าผมทายไม่ถูก ผมยอมให้คะแนนเต็มสิบครั้งแรกในชีวิตเลย! | (smirks, intrigued) Accepted! If I miss, I award my first-ever ten out of ten!",
                            "roast-laugh",
                        ),
                        "fork-hong-call",
                        tone="playful",
                        palate=4,
                    ),
                ],
                to=K,
                believed=out(
                    "fork-charcoal-wok",
                    R(
                        K,
                        "ตกลงครับ! คืนนี้เราจะพิสูจน์ว่าข้าวผัดสามสิบเก้าบาทมีหัวใจยิ่งกว่าอาหารจานละหมื่น! | Deal! Tonight we prove 39-baht rice holds more heart than ten-thousand-baht plates!",
                        "roast-laugh",
                    ),
                    recipe=2,
                ),
                doubted=out(
                    "fork-hong-call",
                    R(
                        K,
                        "ขอเวลาผมตั้งสติสองนาทีนะครับ เดี๋ยวตามออกไปหน้าเวทีพร้อมกระทะเหล็ก! | Give me two minutes to steady myself—bringing my iron wok right out!",
                        "neutral",
                    ),
                    palate=1,
                ),
            ),
            things=[
                thing(
                    "krong-wok",
                    "mookata",
                    "กระทะเหล็กใบแรกของเชฟก้อง | Chef Krong’s first iron wok",
                    "ด้ามไม้สลักชื่อย่อ 'ส.' ของลุงสินไว้จางๆ เชฟก้องยังพกมาถ่ายรายการทุกครั้งไม่เคยทิ้ง | Handle bears a worn carved initial 'S' from Uncle Sin—Krong still brings it to every shoot",
                    18,
                    93,
                    11,
                    act="touch",
                ),
            ],
        ),
        scene(
            "fork-charcoal-wok",
            "ควันกระทะถ่านหลังฉาก | Smoke of the iron wok",
            "mall-food-court",
            [
                L(
                    None,
                    "เชฟก้องเจียวกระเทียมกลีบเล็กบนเตาถ่านจนกลิ่นหอมตลบหลังครัว แพรเร่งซอยต้นหอมอย่างคล่องแคล่ว ส่วนคุณคอยหยิบพริกไทยขาวคั่วให้ตามจังหวะ | Chef Krong sizzles minced garlic over blazing charcoal while Prae chops spring onions fast and you hand over toasted white pepper on cue.",
                    "cut:wipe music:action shot:cuts sfx:sizzle+",
                ),
                L(
                    K,
                    "เห็นไหมครับ! กระเทียมต้องใช้ไฟกลางคั่วจนเหลืองทองห้ามไหม้ ลุงสินดุผมตั้งสิบครั้งกว่าจะจำได้! | See?! Medium heat till golden, never burnt—Uncle Sin scolded me ten times till I got it!",
                    "voice:excited stand:chef-krong=left",
                    "roast-laugh",
                ),
                L(
                    P,
                    "(ยิ้มตาแดงอย่างมีความสุข) นี่แหละกลิ่นครัวตอนแพรมาฝึกงานวันแรกเลยค่ะเชฟ! | (smiling through happy tears) That’s the exact smell from my first day in your kitchen, Chef!",
                    "voice:warm stand:sous-prae=right,chef-krong=left",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(ตักชิมหนึ่งปลายช้อนพลาสติกแล้วตาโต) เฮ้ย... เหมือนกล่องสามสิบเก้าบาทแต่หอมควันถ่านพุ่งขึ้นจมูกเลย! | (tests one plastic-spoon tip, eyes widening) Whoa—identical soul to the 39-baht tray, turbocharged with charcoal!",
                    "voice:happy gap:quick",
                ),
            ],
            ask(
                "ข้าวผัดจานพิเศษเสร็จพอดี เตรียมยกขึ้นเวทีรอบตัดสินพร้อมช้อนพลาสติกหนึ่งคัน | The special charcoal rice is plated—ready for the finale alongside one plastic spoon.",
                [
                    opt(
                        "serve-plastic-spoon",
                        "เสิร์ฟข้าวผัดจานนี้ในกล่องพลาสติกใสพร้อมช้อนพลาสติกสีขาว ให้สมศักดิ์ศรีสูตร 39 บาท! | Serve this charcoal fried rice in a plastic tray with a white plastic spoon!",
                        R(
                            K,
                            "สุดยอดไอเดีย!! ไม่ต้องใช้จานกระเบื้องฝรั่งเศสเลยครับ ยกออกไปแบบนี้แหละ! | Brilliant!! Ditch the French porcelain—taking it out exactly like this!",
                            "roast-laugh",
                        ),
                        "plate-walk",
                        tone="sweet",
                        recipe=4,
                    ),
                    opt(
                        "pair-hong-dip",
                        "ขอเติมพริกน้ำปลาเจ๊หงส์เคียงข้างไปอีกถ้วย รวมพลังครัวริมทางให้สุดทาง! | Add a side of Jae Hong’s chilli-fish-sauce for the ultimate street-kitchen alliance!",
                        R(
                            H,
                            "เอาเลยลูก! ครัวดาดฟ้ากับครัวเตาถ่านจับมือกันรับรองชนะขาด! | Do it! Rooftop grill and charcoal wok united!",
                            "roast-laugh",
                        ),
                        "plate-walk",
                        tone="playful",
                        palate=3,
                        recipe=2,
                    ),
                    opt(
                        "let-prae-carry",
                        "ให้แพรเป็นคนยกจานนี้ออกไปวางหน้ากล้องในฐานะคนที่รักษาสูตรลุงสินไว้! | Let Prae carry this dish out onstage—she’s the one who kept Uncle Sin’s recipe alive!",
                        R(
                            P,
                            "(น้ำตาคลอรับจานด้วยสองมือ) ขอบคุณมากค่ะ... แพรจะไม่ทำให้ลุงสินผิดหวัง! | (tears shining, cradling the tray) Thank you—I won’t let Uncle Sin down!",
                            "roast-laugh",
                        ),
                        "plate-walk",
                        tone="kind",
                        recipe=4,
                    ),
                ],
            ),
            things=[
                thing(
                    "garlic-pan",
                    "bowl" if False else "noodle-cup",
                    "ถ้วยกระเทียมเจียวสีทอง | Bowl of golden fried garlic",
                    "หอมกรุ่นจนคนทั้งสตูดิโอชะโงกหน้ามาดูจากขอบเวที | So fragrant half the studio audience cranes their necks from the stage edge",
                    80,
                    93,
                    9,
                    act="smell",
                ),
            ],
        ),
        scene(
            "fork-hong-call",
            "สายด่วนถึงลุงสิน | Quick call to Uncle Sin",
            "mall-food-court",
            [
                L(
                    None,
                    "เจ๊หงส์กดเปิดลำโพงมือถือ เสียงหัวเราะใจดีของชายชราดังลอดสายมาพร้อมเสียงฉ่าของกระทะเหล็กในร้านเล็กๆ | Jae Hong puts her phone on speaker. A warm, weathered chuckle echoes over the sizzle of a small street-side wok.",
                    "cut:wipe music:lullaby shot:closer sfx:ring",
                ),
                L(
                    H,
                    "ลุงสิน! ไอ้ก้องมันยืนถือช้อนพลาสติกตาแดงอยู่ตรงหน้าเจ๊แล้วเนี่ย มันอยากคุยกับลุง! | Uncle Sin! Krong is standing right here misty-eyed holding a plastic spoon—talk to him!",
                    "voice:warm stand:owner-jae-hong=left",
                    "roast-laugh",
                ),
                L(
                    K,
                    "(เสียงสั่นเล็กน้อยรับโทรศัพท์) ...ลุงครับ ผมขอโทษนะที่ไม่กล้าปกป้องสูตรลุงวันนั้น แต่วันนี้มีคนชิมปิดตาแล้วบอกว่าเป็นจานที่ดีที่สุดบนโต๊ะเลยครับ | (voice trembling slightly on the phone) ...Uncle, I’m sorry I didn’t stand up for you back then. Today a blindfolded taster called your rice the finest dish on the table.",
                    "voice:soft stand:chef-krong=centre,owner-jae-hong=left gap:long",
                    "facepalm-done",
                ),
                L(
                    G,
                    "(ยิ้มตาแดงกระซิบข้างคุณ) ลุงสินหัวเราะบอกให้เชฟก้องไม่ต้องร้องไห้ เดี๋ยวข้าวผัดเค็มหมด! | (whispers smiling through tears) Uncle Sin told Krong not to cry into the fried rice or it’ll turn salty!",
                    "voice:warm stand:praew-girlfriend=right",
                    "roast-laugh",
                ),
            ],
            ask(
                "เหลือสองนาทีก่อนไฟแดงรอบตัดสินติด เชฟก้องยืดตัวขึ้นอย่างมั่นใจอีกครั้ง | Two minutes to the final live segment. Chef Krong stands tall again.",
                [
                    opt(
                        "blindfold-ton-now",
                        "จัดเลย! ปิดตานักวิจารณ์ต้นให้ชิมเทียบข้าวผัด 39 บาทกับจานเชฟก้องกลางเวที! | Roll it! Blindfold Critic Ton for a live face-off between 39-baht rice and Krong’s wok!",
                        R(
                            T,
                            "(ยิ้มรับผ้าปิดตาสีดำ) แฟร์ครับ! มาดูกันว่าความทรงจำสมัยนักศึกษาจะชนะไหม! | (takes the black silk blindfold) Fair! Let’s test my student-night memory!",
                            "roast-laugh",
                        ),
                        "plate-walk",
                        tone="bold",
                        palate=4,
                        recipe=2,
                    ),
                    opt(
                        "keep-sin-on-line",
                        "ให้ลุงสินฟังเสียงถ่ายทอดสดผ่านสายเจ๊หงส์ไปด้วยตอนพวกเราประกาศชื่อเจ้าของสูตรกลางรายการ! | Keep Uncle Sin on speaker with Jae Hong while we announce his name live onstage!",
                        R(
                            H,
                            "แบตมือถือเจ๊เต็มร้อยค่ะ ลุงสินจะได้ยินเสียงปรบมือทั้งฮอลล์เลย! | Phone at 100%—Uncle Sin’s going to hear the whole hall applaud!",
                            "roast-laugh",
                        ),
                        "plate-walk",
                        tone="sweet",
                        recipe=4,
                    ),
                    opt(
                        "plate-for-praew",
                        "ตักอีกกล่องเผื่อให้แพรวกับเจ๊หงส์ชิมด้วย กองเชียร์แถวหน้าห้ามอด! | Pack an extra tray for Praew and Jae Hong—front-row cheerleaders eat too!",
                        R(
                            G,
                            "รู้ใจที่สุดเลย! ตั้งแต่คืนหมูกระทะมาก็หิวทุกทีเวลาได้กลิ่นกระเทียมเจียว! | You know me best—garlic oil makes me hungry every single time!",
                            "roast-laugh",
                        ),
                        "plate-walk",
                        tone="playful",
                        palate=2,
                        recipe=2,
                    ),
                ],
            ),
            things=[
                thing(
                    "hong-phone",
                    "phone-ringing",
                    "มือถือเจ๊หงส์ที่ต่อสายลุงสิน | Jae Hong’s phone with Uncle Sin",
                    "หน้าจอขึ้นชื่อ 'ลุงสิน ข้าวผัดกระเทียม' กับเวลาสนทนาที่เดินต่อไม่ยอมวาง | Caller ID reads 'Uncle Sin Garlic Rice', call timer happily ticking on",
                    80,
                    93,
                    9,
                    act="listen",
                ),
            ],
        ),
        scene(
            "plate-walk",
            "เดินกลับสู่แสงไฟเวที | Back under studio lights",
            "game-show-stage",
            [
                L(
                    None,
                    "กลิ่นข้าวผัดกระเทียมหอมกรุ่นลอยนำหน้าคุณ แพร และเชฟก้องกลับเข้าสู่สตูดิโอ กล้องทุกตัวหมุนตามถาดจานชิมรอบตัดสิน | Fresh garlic fried-rice aroma drifts ahead as you, Prae, and Chef Krong walk back onstage under tracking cameras.",
                    "cut:none mood:clear music:tense shot:pan",
                ),
                L(
                    G,
                    "(ชูป้ายเชียร์จากแถวหน้า) หอมมาถึงแถวหน้าเลย! รอบนี้ชนะใจคนทั้งห้องแน่! | (waves from row one) Smells heavenly all the way here—you’ve won the room!",
                    "voice:excited stand:praew-girlfriend=left",
                    "roast-laugh",
                ),
                L(
                    P,
                    "(วางกล่องข้าวผัดพร้อมช้อนพลาสติกลงกลางโต๊ะอย่างภาคภูมิใจ) จานตัดสินพร้อมแล้วค่ะทุกคน! | (sets the tray and plastic spoon centre-stage proudly) Final dish served!",
                    "voice:happy stand:sous-prae=right,praew-girlfriend=left",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(ยิ้มให้เชฟก้องกับแพร) คราวนี้ไม่ต้องปิดตาแล้ว ให้ทั้งประเทศได้เห็นชัดๆ ไปเลย | (smiles at Krong and Prae) No blindfolds needed—let the whole country see.",
                    "voice:warm gap:quick",
                ),
            ],
            go("spoon-set"),
        ),
        scene(
            "spoon-set",
            "ช้อนพลาสติกกลางสปอตไลต์ | Plastic spoon under lights",
            "game-show-stage",
            [
                L(
                    None,
                    "ช่างไฟสาดแสงลงบนกล่องข้าวผัดสามสิบเก้าบาทและช้อนพลาสติกสีขาวที่วางเด่นกลางโต๊ะ นักวิจารณ์ต้นเดินมาหยิบช้อนด้วยมือที่นิ่งกว่าทุกเทป | Lighting locks onto the 39-baht tray and white plastic spoon centre-stage. Critic Ton approaches with uncharacteristically gentle hands.",
                    "cut:none music:tense shot:closer",
                ),
                L(
                    T,
                    "(มองช้อนพลาสติกแล้วอมยิ้มมุมปาก) ผมไม่เคยคิดเลยว่าจะได้ถือช้อนแบบนี้ตัดสินอาหารออกอากาศสดทั่วประเทศ | (smirks softly at the white spoon) Never pictured myself judging primetime cuisine with a plastic spoon.",
                    "voice:warm stand:critic-ton=right",
                    "roast-laugh",
                ),
                L(
                    K,
                    "ชิมให้เต็มคำเลยครับคุณต้น นี่คือข้าวผัดที่สร้างผมขึ้นมาเป็นเชฟวันนี้ | Take a proper bite, Ton—that’s the rice that made me a chef.",
                    "voice:warm stand:chef-krong=left,critic-ton=right",
                    "roast-laugh",
                ),
                L(
                    H,
                    "(พยักหน้าให้กล้องจากข้างโต๊ะ) เอาเลยลูก ชิมแล้วจะรู้ว่าทำไมลุงสินถึงเป็นตำนาน! | (nods from the wing) Taste it and see why Uncle Sin’s a legend!",
                    "voice:happy stand:owner-jae-hong=centre",
                    "roast-laugh",
                ),
            ],
            go("final-verdict"),
        ),
        scene(
            "final-verdict",
            "คำตัดสินช้อนพลาสติก | Verdict of the Plastic Spoon",
            "game-show-stage",
            [
                L(
                    None,
                    "ไฟสปอตไลต์สาดลงกลางโต๊ะชิม นักวิจารณ์ต้นหยิบช้อนพลาสติกสีขาวตักข้าวผัดเข้าปากหนึ่งคำใหญ่ ทั่วทั้งฮอลล์เงียบกริบรอฟังคะแนนตัดสิน | Spotlights lock onto the tasting table. Critic Ton raises a white plastic spoon for one decisive bite as the studio holds its breath.",
                    "cut:doors mood:neon music:tense shot:rise sfx:drumroll+",
                    card="รอบตัดสิน · คะแนนเต็ม 10 | Finale · Out of Ten",
                ),
                L(
                    T,
                    "(วางช้อนพลาสติกลง ชูป้ายคะแนน '10 / 10' เป็นครั้งแรกในชีวิตการทำงาน) ไม่ใช่แค่กลิ่นกระทะ... แต่มันคือรสชาติที่ทำให้คนเหนื่อยๆ อยากมีแรงเดินต่อ | (sets the spoon down and raises '10 / 10'—his first ever) Not just wok heat... it’s the taste that keeps tired folks going.",
                    "voice:warm stand:critic-ton=right gap:long",
                    "roast-laugh",
                ),
                L(
                    K,
                    "(ยิ้มกว้างหันไปทางกล้องหลัก) ขอบคุณคุณที่กล้าชมข้าวผัดสามสิบเก้าบาทกลางรายการ... พูดปิดท้ายให้เจ้าของสูตรตัวจริงฟังหน่อยครับ! | (beams at Camera One) Thank you for standing up for thirty-nine-baht rice... close the show for its true creator!",
                    "voice:happy stand:chef-krong=left,critic-ton=right",
                    "roast-laugh",
                ),
                L(
                    H,
                    "(ชูมือถือที่ต่อสายลุงสินขึ้นใกล้ไมค์) ลุงสินฟังอยู่จ้า พูดดังๆ เลยลูก! | (holds Uncle Sin’s live call near the mic) Uncle Sin’s listening—speak loud!",
                    "voice:excited stand:owner-jae-hong=centre",
                    "roast-laugh",
                ),
            ],
            ask(
                "ช้อนพลาสติกสีขาวอยู่ในมือคุณ ทั้งสตูดิโอและลุงสินปลายสายรอฟังคำปิดท้าย | Plastic spoon in hand—the whole studio and Uncle Sin on the line are listening.",
                [
                    opt(
                        "honour-uncle-sin",
                        "ขอยกสิบเต็มสิบให้ 'ลุงสิน' พ่อครัวกะดึกผู้พิสูจน์ว่าจาน 39 บาทก็ยิ่งใหญ่เท่ามิชลิน! | This ten out of ten belongs to Uncle Sin—proving 39-baht cooking equals Michelin!",
                        R(
                            K,
                            "(โค้งคำนับต่ำให้โทรศัพท์ในมือเจ๊หงส์) พรุ่งนี้ผมจะไปรับลุงกลับมาเปิดเมนู 'ข้าวผัดลุงสิน' ที่ร้านเองครับ! | (bows deeply toward Jae Hong’s phone) Tomorrow I’m bringing Uncle Sin back to put his fried rice on our menu!",
                            "roast-laugh",
                        ),
                        "after-tasting",
                        tone="sweet",
                        recipe=4,
                        needs=when(recipe=(4, None)),
                    ),
                    opt(
                        "toast-cheap-food",
                        "อาหารอร่อยไม่ได้วัดกันที่ราคาจาน แต่วัดกันที่คนกินนึกถึงใครตอนตักเข้าปาก! | Great food isn’t measured by the bill—it’s measured by who you remember on the first bite!",
                        R(
                            T,
                            "(ปรบมือให้จากใจจริง) ประโยคนี้ผมขอเอาไปขึ้นปกหนังสือวิจารณ์อาหารเล่มใหม่ของผมเลยครับ! | (genuinely applauds) Putting that quote straight onto the cover of my next book!",
                            "roast-laugh",
                        ),
                        "after-tasting",
                        tone="honest",
                        palate=4,
                    ),
                    opt(
                        "sell-spoon-theory",
                        "และอย่าลืมหลักวิทยาศาสตร์—ข้าวผัดจะอร่อยขึ้นอีกสิบเปอร์เซ็นต์ถ้ากินด้วยช้อนพลาสติกสีขาว! | Never forget the science—fried rice tastes ten percent warmer off a white plastic spoon!",
                        R(
                            G,
                            "(หัวเราะลั่นปรบมือรัว) เดี๋ยวพรุ่งนี้ร้านหรูทั้งกรุงเทพฯ แห่เปลี่ยนเป็นช้อนพลาสติกหมดแน่! | (laughs clapping wildly) Tomorrow every fine-dining spot in Bangkok switches to plastic spoons!",
                            "roast-laugh",
                        ),
                        "after-tasting",
                        tone="playful",
                        palate=4,
                    ),
                    opt(
                        "admit-blind-guess",
                        "ความจริงตอนปิดตานึกว่าเป็นข้าวผัดปูราคาห้าร้อย เลยชมเผื่อไว้ก่อนเฉยๆ แฮะๆ | Truth be told, blindfolded I thought it was 500-baht crab rice so I praised it early, hehe",
                        R(
                            T,
                            "(ทำป้าย 10/10 เกือบหลุดมือ) ...อ้าว เฮ้ย! กลับมาถอนคะแนนตอนนี้ทันไหมครับเนี่ย! | (nearly drops his 10/10 sign) ...Hey! Too late to retract my perfect score?!",
                            "shocked-rage",
                        ),
                        "after-tasting",
                        tone="dodge",
                        palate=-3,
                        recipe=-3,
                    ),
                ],
                to=T,
                believed=out(
                    "after-tasting",
                    R(
                        T,
                        "ปิดรายการชิมปิดตาด้วยคะแนนเต็มสิบครั้งแรกในประวัติศาสตร์รายการครับ! | Closing Blind Taste with the very first ten-out-of-ten in show history!",
                        "roast-laugh",
                    ),
                    recipe=2,
                    palate=2,
                ),
                doubted=out(
                    "after-tasting",
                    R(
                        T,
                        "ไม่ว่าจะทายถูกหรือมั่วมา แต่ข้าวผัดจานนี้ชนะใจทั้งสตูดิโอไปแล้วครับ! | Lucky guess or golden palate, this fried rice just won the whole studio!",
                        "roast-laugh",
                    ),
                    palate=1,
                ),
            ),
            things=[
                thing(
                    "ten-card",
                    "trophy",
                    "ป้ายคะแนน 10/10 ของต้น | Critic Ton’s 10/10 paddle",
                    "ป้ายเลขสิบที่ยังใหม่เอี่ยมไม่เคยถูกชูมาก่อนในห้าปี มีรอยลายเซ็นเชฟก้องกับแพรอยู่ข้างหลัง | Mint-condition '10' paddle untouched for five years, freshly signed by Krong and Prae",
                    80,
                    93,
                    10,
                    act="look",
                ),
            ],
        ),
        scene(
            "after-tasting",
            "หลังไฟสตูดิโอดับ | After studio wrap",
            "mall-food-court",
            [
                L(
                    None,
                    "ไฟสปอตไลต์ดับลง ทุกคนล้อมวงตักข้าวผัดกระเทียมจากกระทะใบโตของเชฟก้องด้วยช้อนพลาสติกสีขาวคนละคันอย่างเอร็ดอร่อย | Spotlights dim. Everyone clusters round Chef Krong’s giant iron wok with white plastic spoons, tucking into steaming garlic fried rice.",
                    "cut:wipe mood:clear music:chill shot:pan sfx:applause-",
                ),
                L(
                    P,
                    "ขอบคุณนะคะที่ช่วยปกป้องสูตรลุงสิน วันนี้แพรดีใจยิ่งกว่าได้เลื่อนขั้นอีกค่ะ! | Thank you for standing up for Uncle Sin’s recipe—happier today than any promotion!",
                    "voice:happy stand:sous-prae=left",
                    "roast-laugh",
                ),
                L(
                    G,
                    "(ยิ้มป้อนข้าวผัดให้คุณหนึ่งช้อน) อร่อยขนาดนี้ คืนนี้ไม่ต้องแอบไปกินโอทีหมูกระทะแล้วเนอะ | (feeds you a spoonful smiling) This good, we won’t need to sneak out for overtime mookata!",
                    "voice:warm stand:praew-girlfriend=right,sous-prae=left",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(ยิ้มกว้าง) ช้อนพลาสติกสามสิบเก้าบาทคืนนี้... คุ้มกว่ามิชลินสามดาวอีก | (grins wide) Tonight’s 39-baht plastic spoon... beat three Michelin stars.",
                    "voice:happy gap:quick",
                ),
            ],
            go("late-supper"),
        ),
        scene(
            "late-supper",
            "ข้าวผัดรอบดึกหลังปิดไฟ | Late-night wok supper",
            "mall-food-court",
            [
                L(
                    None,
                    "หลังทีมงานเก็บกล้องหมดแล้ว เจ๊หงส์ตักพริกน้ำปลาสูตรดาดฟ้ามาวางกลางวง เชฟก้องกับนักวิจารณ์ต้นนั่งกินข้าวผัดกระเทียมจากกล่องพลาสติกข้างกันเหมือนเพื่อนเก่า | Once cameras pack out, Jae Hong sets rooftop chilli-fish-sauce centre-table. Chef Krong and Critic Ton eat from plastic trays side by side like old pals.",
                    "cut:none mood:night music:lullaby shot:pull",
                ),
                L(
                    K,
                    "พรุ่งนี้เชิญทุกคนไปกินข้าวผัดลุงสินเปิดเมนูใหม่ที่ร้านผมฟรีทั้งโต๊ะนะครับ | Everyone at this table eats free tomorrow when Uncle Sin’s rice hits page one.",
                    "voice:warm stand:chef-krong=left",
                    "roast-laugh",
                ),
                L(
                    T,
                    "ผมจองเก้าอี้หน้าครัวไว้เลยครับ ขอช้อนพลาสติกสีขาวเหมือนคืนนี้นะครับเชฟ! | Claiming the chef’s-counter seat—white plastic spoon mandatory!",
                    "voice:happy stand:critic-ton=right,chef-krong=left",
                    "roast-laugh",
                ),
                L(
                    H,
                    "อิ่มใจอิ่มท้องกันครบทุกคน กลับบ้านนอนหลับฝันดีนะลูกๆ! | Full bellies and full hearts—head home and sleep tight, kids!",
                    "voice:warm stand:owner-jae-hong=centre",
                    "roast-laugh",
                ),
            ],
            go("finish"),
        ),
    ],
    endings=[
        ending(
            "uncle-sin-menu",
            "secret",
            "ข้าวผัดลุงสินหน้าแรกของเมนู | Uncle Sin’s Fried Rice on Page One",
            "สัปดาห์ต่อมา เชฟก้องขับรถไปรับลุงสินกลับมาเปิดเมนูพิเศษ 'ข้าวผัดกระเทียมลุงสิน 39 บาท' ไว้หน้าแรกของร้านหรูโดยเสิร์ฟพร้อมช้อนพลาสติกสีขาววันละร้อยกล่อง แพรได้เลื่อนตำแหน่งเป็นเชฟร่วม นักวิจารณ์ต้นมานั่งจองโต๊ะกินทุกวันศุกร์ และคุณกับแพรวได้บัตรกินฟรีตลอดชีวิตจากทั้งร้านเชฟก้องและร้านเจ๊หงส์ | Next week Chef Krong brings Uncle Sin back to put 'Uncle Sin’s 39-Baht Garlic Fried Rice' on page one of his fine-dining menu—served with a white plastic spoon. Prae becomes co-chef, Critic Ton books a Friday table every week, and you and Praew hold lifetime VIP cards.",
            "ช่วยเชฟก้องกับแพรคืนศักดิ์ศรีให้ลุงสินและประกาศชื่อลุงกลางรายการ | Help Krong and Prae restore Uncle Sin’s honour live onstage",
            [
                L(
                    K,
                    "(ยืนยิ้มข้างแพรหน้าร้านใหม่) คิวข้าวผัดสามสิบเก้าบาทวันนี้ยาวไปถึงปากซอยแล้วครับ ลุงสินยิ้มไม่หุบเลย! | (beams beside Prae at the door) Queue for 39-baht fried rice stretches to the corner—Uncle Sin hasn’t stopped smiling!",
                    "mood:clear music:romantic voice:happy shot:closer stand:chef-krong=centre fx:stars-",
                    "roast-laugh",
                ),
                L(
                    P,
                    "เก็บช้อนพลาสติกไว้ให้คุณกับคุณแพรวสองคันพิเศษเลยค่ะ! | Saved two lucky plastic spoons for you and Praew!",
                    "voice:warm stand:sous-prae=right",
                    "roast-laugh",
                ),
            ],
            when(picked=["honour-uncle-sin"]),
            "mall-food-court",
        ),
        ending(
            "memory-not-price",
            "good",
            "รสชาติที่ไม่ได้วัดด้วยราคา | Priceless Taste",
            "คำพูดของคุณที่ว่า 'อาหารอร่อยวัดกันที่คนกินนึกถึงใคร' ถูกแชร์ต่อนับแสนครั้ง หนังสือวิจารณ์อาหารเล่มใหม่ของต้นอุทิศบทแรกให้ร้านข้างทางและข้าวผัดสามสิบเก้าบาท เจ๊หงส์ขายหมูกระทะดีขึ้นสองเท่า และเชฟก้องหันมาทำเมนูราคาจับต้องได้ให้คนทั่วไปกินทุกวันอาทิตย์ | Your line about food being measured by memory gets shared hundreds of thousands of times. Ton dedicates his new book’s opening chapter to street cooks, Jae Hong’s tables double, and Krong launches an affordable Sunday menu.",
            "ปิดท้ายด้วยมุมมองจริงใจเรื่องคุณค่าของอาหารที่ไม่ได้ขึ้นกับราคา | Close with an honest tribute to food that tastes of people, not price tags",
            [
                L(
                    T,
                    "(ยื่นหนังสือเล่มใหม่ที่พิมพ์ประโยคคุณบนหน้าปก) ขอบคุณที่เตือนให้นักวิจารณ์อย่างผมนึกถึงข้าวผัดตอนปีสองครับ | (hands you his new book with your quote on the cover) Thanks for reminding a critic of sophomore-year fried rice.",
                    "mood:clear music:triumph voice:warm shot:pan stand:critic-ton=left,chef-krong=right fx:confetti",
                    "roast-laugh",
                ),
                L(
                    H,
                    "อาทิตย์นี้มาซ้ำหมูกระทะดาดฟ้าฟรีทั้งโต๊ะเลยนะทุกคน! | Free rooftop mookata this Sunday for the whole crew!",
                    "voice:excited stand:owner-jae-hong=centre",
                    "roast-laugh",
                ),
            ],
            when(picked=["toast-cheap-food"]),
            "game-show-stage",
        ),
        ending(
            "plastic-spoon-trend",
            "funny",
            "ทฤษฎีช้อนพลาสติกแห่งชาติ | National Plastic-Spoon Theory",
            "ทฤษฎีการนำความร้อนต่ำของช้อนพลาสติกสีขาวฮิตระเบิดจนร้านอาหารดังทั่วกรุงเทพฯ แห่เสิร์ฟข้าวผัดคู่ช้อนพลาสติกเป็นการล้อเลียนแบบน่ารัก รายการชิมปิดตาเชิญคุณมาเป็นกรรมการประจำซีซันหน้า แพรวทำคอนเทนต์รีวิวช้อนพลาสติกยอดวิวทะลุสี่ล้าน | Your plastic-spoon thermodynamics gag catches fire across Bangkok eateries serving gourmet fried rice with white plastic spoons. Blind Taste signs you as guest judge next season, and Praew’s spoon-review video hits four million views.",
            "ยึดมั่นทฤษฎีช้อนพลาสติกจนทั้งวงการอาหารต้องยอมจำนน | Double down on plastic-spoon science until Bangkok dining plays along",
            [
                L(
                    G,
                    "ดูสิ! แม้แต่ร้านสเต๊กห้าดาวยังวางช้อนพลาสติกคู่ส้อมเงินแล้วตอนนี้! | Look! Even five-star steakhouses are setting plastic spoons beside silver forks!",
                    "mood:clear music:festival voice:excited shot:rise stand:praew-girlfriend=centre fx:confetti",
                    "roast-laugh",
                ),
                L(
                    T,
                    "ผมลองวัดอุณหภูมิข้าวผัดด้วยเทอร์โมมิเตอร์แล้ว... มันอุ่นนานกว่าจริงๆ ครับ | Tested it with a food thermometer... it really DOES stay warmer.",
                    "voice:deadpan stand:critic-ton=right",
                    "facepalm-done",
                ),
            ],
            when(picked=["sell-spoon-theory"]),
            "game-show-stage",
        ),
        ending(
            "golden-bluff-tongue",
            "funny",
            "ลิ้นทองคำสายมั่วระดับโปร | Pro-Level Golden Palate",
            "คุณเอาตัวรอดจากรายการซ่อนกล้องได้เนียนกริบจนไม่มีใครรู้เลยว่าตอนแรกเกือบหน้าแตก เจ๊หงส์กับแพรวพากันตั้งฉายาให้คุณว่า 'นักชิมไร้พ่าย' และเชฟก้องส่งข้าวผัดกระเทียมสูตรลุงสินมาฝากถึงบ้านทุกสัปดาห์ | You pivot out of the hidden-camera prank so seamlessly nobody suspects you nearly blushed crimson. Jae Hong and Praew dub you the Undefeated Taster, and Chef Krong sends weekly trays of Uncle Sin’s rice.",
            "พลิกสถานการณ์กลางรายการซ่อนกล้องด้วยไหวพริบสุดเนียน | Spin your way out of the blindfold trap with razor-sharp culinary wit",
            [
                L(
                    H,
                    "คราวหน้าถ้ามีรายการซ่อนกล้องชวนไปอีก อย่าลืมชวนเจ๊ไปช่วยกินฟรีนะลูก! | Next hidden-camera food show, drag me along for the free samples!",
                    "mood:clear music:playful voice:happy shot:pan stand:owner-jae-hong=left,praew-girlfriend=right",
                    "roast-laugh",
                ),
                L(
                    P,
                    "สูตรลุงสินตอนนี้ขายดีจนร้านสะดวกซื้อผลิตไม่ทันแล้วค่ะ! | Uncle Sin’s 39-baht tray is selling out nationwide now!",
                    "voice:excited",
                    "roast-laugh",
                ),
            ],
            when(palate=(5, None)),
            "game-show-stage",
        ),
        ending(
            "lucky-guess-clip",
            "bad",
            "คลิปสารภาพว่านึกว่าจานห้าร้อย | The 500-Baht Confession Clip",
            "พอคุณหลุดปากว่าตอนปิดตานึกว่าเป็นข้าวผัดปูจานละห้าร้อย ทั้งฮอลล์ก็ระเบิดเสียงหัวเราะจนเชฟก้องกับนักวิจารณ์ต้นแทบตกเก้าอี้ คลิปนั้นติดอันดับมีมอาหารแห่งปี—แต่ลุงสินก็ยังได้เครดิตคืนและแพรวก็ยังรักความซื่อตรงสุดเปิ่นของคุณอยู่ดี | Confessing you thought it was 500-baht crab rice sends Krong and Ton howling off their chairs. The clip becomes Food Meme of the Year—yet Uncle Sin still gets his credit, and Praew adores your goofy honesty.",
            "เผลอสารภาพกลางเวทีว่าตอนปิดตานึกว่าเป็นข้าวผัดจานละห้าร้อย | Blurts out onscreen that you thought it was a 500-baht crab dish",
            [
                L(
                    T,
                    "(กุมขมับหัวเราะทั้งน้ำตา) สิบเต็มสิบครั้งแรกในชีวิตผม... มอบให้คนที่นึกว่ากินข้าวผัดปูห้าร้อย! | (laughing with head in hands) My first perfect ten... handed to someone picturing 500-baht crab!",
                    "mood:evening music:sad voice:playful shot:pull stand:critic-ton=centre gap:long",
                    "roast-laugh",
                ),
                L(
                    "you",
                    "(ยิ้มเจื่อนถือช้อนพลาสติก) อย่างน้อยความอร่อยสามสิบเก้าบาทก็ของจริงร้อยเปอร์เซ็นต์นะ! | (sheepish grin with plastic spoon) Hey—that 39-baht taste was 100% real!",
                    "voice:soft gap:long",
                ),
            ],
            None,
            "game-show-stage",
        ),
    ],
    words=words(
        "ข้าวผัด,สามสิบเก้าบาท,ช้อนพลาสติก,เตาถ่าน,ลุงสิน,ชิมปิดตา",
        "fried rice,39 baht,plastic spoon,charcoal,Uncle Sin,blind taste",
        "ห่วย,ขยะ,บูด,โกง",
        "awful,trash,spoiled,cheat",
    ),
    leads_to=(
        "s01-chopstick-wand-exam",
        "วางช้อนพลาสติกลงได้ไม่นาน โชคชะตาก็พาคุณไปสอบวิชาเวทมนตร์ด้วยตะเกียบไม่เท่ากันหนึ่งคู่จากร้านก๋วยเตี๋ยวคุณตา | Barely putting down the plastic spoon, you walk into a magic exam armed only with Grandpa’s mismatched noodle chopsticks",
    ),
    cover={"who": K, "backdrop": "backdrop.game-show-stage"},
)
