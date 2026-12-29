#set document(
  title: "Excuse Podium V3 — 240-229 SDA Presentation (10 Min + 5 Min Q&A)",
  author: "กลุ่ม 4 แฮกกาตุ๋ยเทมเพลส (6810110498, 6810110275, 6810110318)",
)

// Exact 16:9 Widescreen (29.7cm x 16.706cm)
#set page(
  width: 29.7cm,
  height: 16.706cm,
  margin: 0pt,
  fill: rgb("#FFFFFF"),
)

#set text(
  font: ("IBM Plex Sans Thai", "Helvetica", "Arial"),
  size: 16pt,
  fill: rgb("#0F172A"),
  lang: "th",
)

#show math.equation: set text(size: 14pt, weight: "regular")
#show raw: set text(font: ("Menlo", "IBM Plex Sans Thai"), size: 11.5pt)

// Cohesive Style B Staff SWE Palette (matching Official Full-Color Brand Cards)
#let c_ink     = rgb("#0F172A")
#let c_slate   = rgb("#1E293B")
#let c_blue    = rgb("#2563EB")
#let c_red     = rgb("#DC2626")
#let c_gold    = rgb("#FACC15")
#let c_surface = rgb("#F8FAFC")
#let c_border  = rgb("#CBD5E1")
#let c_muted   = rgb("#475569")

#let hfont(size: 24pt, weight: "bold", fill: c_ink, body) = text(
  font: ("Kanit", "IBM Plex Sans Thai"),
  size: size,
  weight: weight,
  fill: fill,
  body,
)

#let tag(bg: c_ink, fg: rgb("#FFFFFF"), size: 10pt, body) = box(
  fill: bg,
  inset: (x: 9pt, y: 3pt),
  radius: 10pt,
)[#text(size: size, weight: "bold", fill: fg)[#body]]

#let qr_dock() = box(
  fill: c_surface,
  stroke: 1.2pt + c_blue,
  radius: 8pt,
  inset: (x: 8pt, y: 5pt),
)[
  #grid(
    columns: (auto, auto),
    gutter: 7pt,
    align: horizon,
    box(
      width: 30pt,
      height: 30pt,
      fill: rgb("#FFFFFF"),
      stroke: (paint: c_blue, thickness: 1pt, dash: "dashed"),
      radius: 5pt,
    )[#align(center + horizon)[#text(size: 7.5pt, weight: "bold", fill: c_blue)[QR\ R301]]],
    [
      #text(size: 9.5pt, weight: "bold", fill: c_ink)[สแกนเข้า Lobby] \
      #text(size: 8.5pt, fill: c_muted)[พร้อมเล่นนาที 3:00]
    ]
  )
]

// Assertion-Evidence Light Slide Frame (Generous Whitespace · Readable at 10m!)
#let slide(
  kicker: "",
  assertion: "",
  slot: "",
  num: "",
  show_qr: false,
  body,
) = page(fill: rgb("#FFFFFF"), margin: 0pt)[
  #set block(spacing: 0pt)
  #rect(width: 100%, height: 4pt, fill: c_ink)
  #place(top + left)[#rect(width: 24%, height: 4pt, fill: c_blue)]

  // Header: Single concise assertion headline (18.5pt Kanit Bold · crisp at 10m)
  #pad(left: 1.1cm, right: 1.1cm, top: 0.34cm, bottom: 0.12cm)[
    #grid(
      columns: if show_qr { (1fr, auto) } else { (1fr,) },
      align: horizon,
      gutter: 12pt,
      [
        #text(size: 9.5pt, weight: "bold", fill: c_blue, tracking: 0.06em)[#kicker]
        #v(2pt)
        #hfont(size: 18.5pt, fill: c_ink)[#assertion]
      ],
      ..if show_qr { (qr_dock(),) } else { () }
    )
  ]

  // Body (Visual Evidence Area · ~13.7cm clear height above bottom bar)
  #pad(left: 1.1cm, right: 1.1cm, top: 0.1cm, bottom: 0.85cm)[
    #body
  ]

  // Minimal Bottom Bar
  #place(bottom + left)[
    #rect(width: 100%, height: 0.72cm, fill: c_surface, stroke: (top: 0.7pt + c_border))[
      #pad(x: 1.1cm, y: 0pt)[
        #align(horizon)[
          #grid(
            columns: (1fr, auto, auto),
            align: (left + horizon, center + horizon, right + horizon),
            gutter: 14pt,
            [#text(size: 9.5pt, weight: "semibold", fill: c_muted)[Excuse Podium V3 · 240-229 Software Defined Architecture · กลุ่ม 4]],
            [#text(size: 9.5pt, weight: "semibold", fill: c_ink)[#slot]],
            [#tag(bg: c_ink, fg: rgb("#FFFFFF"), size: 9pt)[#num]],
          )
        ]
      ]
    ]
  ]
]

#let appendix_table(columns: auto, align: left + horizon, ..args) = text(size: 11.5pt)[
  #table(
    columns: columns,
    align: align,
    stroke: (x, y) => (
      top: if y == 0 { 1.3pt + c_ink } else { none },
      bottom: if y == 0 { 0.8pt + c_muted } else { 0.4pt + c_border },
    ),
    fill: (x, y) => if y == 0 { c_surface } else { rgb("#FFFFFF") },
    inset: 6.5pt,
    ..args
  )
]

// ==================== SLIDE 1: DARK COVER ====================
#page(fill: c_ink, margin: 0pt)[
  #rect(width: 100%, height: 5pt, fill: c_blue)
  #pad(left: 1.4cm, right: 1.4cm, top: 1.1cm, bottom: 0.9cm)[
    #grid(
      columns: (1.3fr, 0.95fr),
      gutter: 1.0cm,
      align: horizon,
      [
        #tag(bg: c_blue, fg: rgb("#FFFFFF"), size: 10.5pt)[240-229 SOFTWARE DEFINED ARCHITECTURE · SECTION 02]
        #v(0.4cm)
        #hfont(size: 40pt, fill: rgb("#F8FAFC"))[EXCUSE PODIUM V3]
        #v(0.15cm)
        #hfont(size: 20pt, weight: "medium", fill: c_gold)[
          สถาปัตยกรรมเกมปาร์ตี้บทบาทสมมติด้วย AI\
          บนคลาวด์แบบผสมผสานและไปป์ไลน์ซ้อนทับ
        ]
        #v(0.65cm)
        #block(
          fill: c_slate,
          stroke: 1pt + rgb("#334155"),
          radius: 10pt,
          inset: 14pt,
          width: 100%,
        )[
          #text(size: 12pt, weight: "bold", fill: c_gold)[กลุ่ม 4 แฮกกาตุ๋ยเทมเพลส · ภาควิชาวิศวกรรมคอมพิวเตอร์ ม.อ.]
          #v(8pt)
          #grid(
            columns: (1fr, 1fr, 1fr),
            gutter: 10pt,
            [#text(size: 12pt, fill: rgb("#F8FAFC"))[*มูฮัมหมัดฟาอีฟ ยามา*\ #text(size: 10.5pt, fill: rgb("#94A3B8"))[6810110498]]],
            [#text(size: 12pt, fill: rgb("#F8FAFC"))[*Manattee Vilairat*\ #text(size: 10.5pt, fill: rgb("#94A3B8"))[6810110275]]],
            [#text(size: 12pt, fill: rgb("#F8FAFC"))[*Warit Phetkaeo*\ #text(size: 10.5pt, fill: rgb("#94A3B8"))[6810110318]]],
          )
        ]
      ],
      [
        #block(
          fill: c_slate,
          stroke: 1.5pt + rgb("#334155"),
          radius: 12pt,
          inset: 7pt,
        )[
          #image("../report/assets/classroom-r301.jpg", width: 100%)
          #v(7pt)
          #grid(
            columns: (1fr, auto),
            align: horizon,
            [#text(size: 11pt, weight: "bold", fill: rgb("#F8FAFC"))[ห้อง R301 · 5 มกราคม 2570]],
            [#tag(bg: c_blue, fg: rgb("#FFFFFF"), size: 9.5pt)[10 MIN + 5 MIN Q&A]],
          )
        ]
        #v(0.35cm)
        #text(size: 10.5pt, fill: rgb("#94A3B8"))[
          เสนอต่อ: #box[ผศ.ดร.พิชญา ตัณฑัยย์] · #box[รศ.ดร.แสงสุรีย์ วสุพงศ์อัยยะ] · #box[ผศ.ดร.ปัญญยศ ฉายกาญจน์]
        ]
      ]
    )
  ]
]

// ==================== SLIDE 2: CONSTRAINTS, CONCEPT & ALL PLAY MODES (0:00 - 0:50) ====================
#slide(
  kicker: "01 · PROBLEM, CONSTRAINTS & ALL PLAY MODES",
  assertion: "แพลตฟอร์ม AI Roleplay ครบทุกโหมดบนเครื่องยนต์เดียว — แก้ความหน่วง, โหลดพร้อมกัน และงบ",
  slot: "0:00–0:50 · Problem & Modes",
  num: "2 / 10",
  show_qr: true,
)[
  #v(0.22cm)
  #grid(
    columns: (1.05fr, 1.15fr),
    gutter: 0.75cm,
    align: horizon,
    [
      #block(fill: c_surface, stroke: (left: 4pt + c_blue), radius: (right: 10pt), inset: 11pt, width: 100%)[
        #hfont(size: 15.5pt, fill: c_ink)[1. ความหน่วงสะสม (8–15 วินาที)] \
        #v(2pt)
        #text(size: 13pt, fill: c_muted)[แก้ด้วย Overlapped Pipeline + 3x LLM & 3x TTS ขนานกัน]
      ]
      #v(0.25cm)
      #block(fill: c_surface, stroke: (left: 4pt + c_red), radius: (right: 10pt), inset: 11pt, width: 100%)[
        #hfont(size: 15.5pt, fill: c_ink)[2. Race Condition & Public Input] \
        #v(2pt)
        #text(size: 13pt, fill: c_muted)[ผู้ชมกดพร้อมกันหลายร้อยคน + ป้องกัน Prompt Injection 5 ชั้น]
      ]
      #v(0.25cm)
      #block(fill: c_surface, stroke: (left: 4pt + c_slate), radius: (right: 10pt), inset: 11pt, width: 100%)[
        #hfont(size: 15.5pt, fill: c_ink)[3. Auto-Scale + คุมงบ ($<=$ ฿1,000)] \
        #v(2pt)
        #text(size: 13pt, fill: c_muted)[Edge 0..20 + Worker OIDC Push 0..20 (฿0 Idle · ตัดงบอัตโนมัติ)]
      ]
    ],
    [
      #grid(
        columns: (1.55fr, 0.78fr),
        gutter: 10pt,
        box(stroke: 1pt + c_border, radius: 10pt, inset: 6pt, fill: rgb("#FFFFFF"))[
          #image("../report/assets/screen-showtime.jpg", width: 100%, height: 6.5cm, fit: "contain")
          #v(3pt)
          #align(center)[#text(size: 11pt, weight: "bold", fill: c_ink)[Host Projector · เวทีและลำโพงเดียว]]
        ],
        box(stroke: 1pt + c_border, radius: 10pt, inset: 6pt, fill: rgb("#FFFFFF"))[
          #image("../report/assets/screen-join.jpg", width: 100%, height: 6.5cm, fit: "contain")
          #v(3pt)
          #align(center)[#text(size: 11pt, weight: "bold", fill: c_ink)[Mobile Controller]]
        ],
      )
    ]
  )
  #v(0.28cm)
  #block(fill: c_ink, radius: 10pt, inset: 10pt, width: 100%)[
    #grid(
      columns: (1fr, 1fr, 1fr, 1fr, 1fr),
      gutter: 8pt,
      [#text(size: 11pt, weight: "bold", fill: c_gold)[1. Party Classroom]\ #text(size: 10pt, fill: rgb("#CBD5E1"))[1 จอ + 3 จำเลย + 64 ลูกขุน]],
      [#text(size: 11pt, weight: "bold", fill: c_gold)[2. Online / Duo-Duel]\ #text(size: 10pt, fill: rgb("#CBD5E1"))[เล่นข้ามจอ + กรรมการสายปั่น]],
      [#text(size: 11pt, weight: "bold", fill: c_gold)[3. Solo Interactive]\ #text(size: 10pt, fill: rgb("#CBD5E1"))[100+ ตอน · GCS Cache \$0]],
      [#text(size: 11pt, weight: "bold", fill: c_gold)[4. Creator Studio]\ #text(size: 10pt, fill: rgb("#CBD5E1"))[แต่งเรื่อง + วาด + โคลนเสียง]],
      [#text(size: 11pt, weight: "bold", fill: c_gold)[5. Live Talk (EXT)]\ #text(size: 10pt, fill: rgb("#CBD5E1"))[WebRTC $<=$50 / LL-HLS $>$50]],
    )
  ]
]

// ==================== SLIDE 3: COMPLETE PRODUCTION SYSTEM ARCHITECTURE (0:50 - 1:40) ====================
#slide(
  kicker: "02 · COMPLETE PRODUCTION SYSTEM ARCHITECTURE (v1.3.0)",
  assertion: "สถาปัตยกรรม 6 ชั้น Serverless Auto-Scale: Edge 0..20 + AI Worker 0..20",
  slot: "0:50–1:40 · Master Arch",
  num: "3 / 10",
  show_qr: true,
)[
  #v(0.15cm)
  #align(center)[
    #image("../diagrams/arch-master-architecture.svg", width: 100%, height: 12.8cm, fit: "contain")
  ]
]

// ==================== SLIDE 4: VIEW 2 — HYBRID CLOUD DEPLOYMENT & SCALING (1:40 - 2:20) ====================
#slide(
  kicker: "03 · HYBRID CLOUD DEPLOYMENT & SERVERLESS AUTO-SCALING",
  assertion: "Edge 0..20 (5,000 conn) + Worker OIDC Push 0..20 (80 เทิร์นพร้อมกัน)",
  slot: "1:40–2:20 · Cloud & Scale",
  num: "4 / 10",
  show_qr: true,
)[
  #v(0.45cm)
  #align(center)[
    #image("../diagrams/arch-cloud-deployment.svg", width: 100%, height: 11.8cm, fit: "contain")
  ]
]

// ==================== SLIDE 5: OVERLAPPED PIPELINE & CONCURRENCY (2:20 - 3:00) ====================
#slide(
  kicker: "04 · CONCURRENCY & LATENCY HIDING",
  assertion: "ซ่อนเวลา AI (~3.9s) ใต้คลิป 15s และแยก ThreadPool ออกจาก ProcessPool",
  slot: "2:20–3:00 · Concurrency",
  num: "5 / 10",
  show_qr: true,
)[
  #v(0.45cm)
  #align(center)[
    #image("../diagrams/arch-concurrency-pipeline.svg", width: 100%, height: 11.8cm, fit: "contain")
  ]
]

// ==================== SLIDE 6: LIVE DEMO TRANSITION (3:00 - 6:00) ====================
#page(fill: c_ink, margin: 0pt)[
  #rect(width: 100%, height: 5pt, fill: c_blue)
  #pad(left: 1.4cm, right: 1.4cm, top: 1.0cm, bottom: 0.85cm)[
    #grid(
      columns: (1.3fr, 0.9fr),
      gutter: 1.0cm,
      align: horizon,
      [
        #tag(bg: c_blue, fg: rgb("#FFFFFF"), size: 11pt)[LIVE DEMO · 3:00 – 6:00 (1 FULL ROUND · \~2:50 MIN)]
        #v(0.35cm)
        #hfont(size: 38pt, fill: rgb("#F8FAFC"))[สาธิตระบบจริง ห้อง R301]
        #v(0.15cm)
        #hfont(size: 19pt, weight: "medium", fill: c_gold)[
          โจทย์: "ไฟล์งานกลุ่มหายก่อนพรีเซนต์ 1 ชั่วโมง"
        ]
        #v(0.5cm)
        #text(size: 16.5pt, fill: rgb("#F8FAFC"))[
          1. *Lobby:* จำเลย 3 คน (อาสา 2 + สด 1) · ทั้งห้องเป็นลูกขุน \
          #v(4pt)
          2. *Sabotage (15s):* ลูกขุนโยนการ์ดผ่าน Redis Lua Lock \
          #v(4pt)
          3. *Record (15s):* จำเลยอัดเสียงหรือพิมพ์แก้ตัว \
          #v(4pt)
          4. *Showtime:* Replay เสียงจริง + AI 3 ตัวตัดสินทันที
        ]
        #v(0.55cm)
        #block(fill: c_slate, stroke: (left: 3.5pt + c_blue), radius: (right: 8pt), inset: 10pt, width: 100%)[
          #text(size: 12.5pt, fill: rgb("#E2E8F0"))[
            *แผนรองรับการทำงานแบบลดระดับ:* ไมค์ขัดข้อง $->$ พิมพ์แทน · เครือข่ายช้า $->$ Hotkey `S / F / M / K` · Wi-Fi ล่ม $->$ Hotspot 5G / วิดีโอสำรอง
          ]
        ]
      ],
      [
        #align(center)[
          #block(
            width: 90%,
            fill: rgb("#FFFFFF"),
            stroke: 3pt + c_gold,
            radius: 16pt,
            inset: 16pt,
          )[
            #box(
              width: 100%,
              height: 6.8cm,
              stroke: (paint: c_ink, thickness: 1.5pt, dash: "dashed"),
              radius: 10pt,
              fill: c_surface,
            )[
              #align(center + horizon)[
                #hfont(size: 21pt, fill: c_ink)[LIVE ROOM QR] \
                #v(6pt)
                #text(size: 13pt, fill: c_muted)[ใส่ QR ของ URL จริง\ ก่อนขึ้นพรีเซนต์]
              ]
            ]
            #v(9pt)
            #text(size: 13.5pt, weight: "bold", fill: c_ink)[เปิดด้วย Safari หรือ Chrome]
          ]
        ]
      ]
    )
  ]
]

// ==================== SLIDE 7: EMPIRICAL CLOUD BENCHMARK (6:00 - 6:50) ====================
#slide(
  kicker: "05 · EMPIRICAL CLOUD EXPERIMENT & ARCHITECTURE PIVOT",
  assertion: "ผลวัดจริงบน Cloud Run เผยปัญหา gVisor MTU 1360 — สลับฐานข้อมูลผ่าน env โดยไม่แก้โค้ด",
  slot: "6:00–6:50 · Benchmark",
  num: "7 / 10",
)[
  #v(0.55cm)
  #align(center)[
    #image("../diagrams/arch-tailscale-experiment.svg", width: 100%, height: 11.4cm, fit: "contain")
  ]
]

// ==================== SLIDE 8: SECURITY & LOAD VERIFICATION (6:50 - 7:40) ====================
#slide(
  kicker: "06 · PUBLIC-ROOM SECURITY & SCALE VERIFICATION",
  assertion: "ป้องกันอินพุตสาธารณะ 5 ชั้น ยืนยันจริง 534 VU (0% 5xx), Trivy 0/0 และ Web Push Live",
  slot: "6:50–7:40 · Security",
  num: "8 / 10",
)[
  #v(0.15cm)
  #align(center)[
    #image("../diagrams/arch-security-flow.svg", width: 100%, height: 5.9cm, fit: "contain")
  ]
  #v(0.32cm)
  #grid(
    columns: (1.52fr, 0.95fr),
    gutter: 0.55cm,
    align: horizon,
    [
      #block(
        width: 100%,
        fill: c_surface,
        stroke: 1.2pt + c_border,
        radius: 10pt,
        inset: 10pt,
      )[
        #text(size: 10.5pt, weight: "bold", fill: c_blue)[EMPIRICAL CLOUD VERIFICATION · v1.3.0 (GCP asia-southeast1)]
        #v(5pt)
        #table(
          columns: (1.05fr, 2.05fr),
          align: left + horizon,
          stroke: (x, y) => (bottom: if y < 4 { 0.4pt + c_border } else { none }),
          inset: (x: 4pt, y: 4.5pt),
          [#text(size: 11pt, weight: "bold", fill: c_ink)[Auto-Scale 0→20]],
          [#text(size: 11pt, fill: c_muted)[`ep-worker-http` สเกล *0→7 เครื่องใน $<$9s* (16/16 204 · GCS 200 OK · ฿0 Idle)]],
          [#text(size: 11pt, weight: "bold", fill: c_ink)[Load & Burst]],
          [#text(size: 11pt, fill: c_muted)[k6 534 VU (*0.00% 5xx*) · 30 VU p95 *186.9 ms* · Prod Burst p95 *368.6 ms*]],
          [#text(size: 11pt, weight: "bold", fill: c_ink)[Security & RLS]],
          [#text(size: 11pt, fill: c_muted)[Private OIDC (*403* Unauth) · Trivy *0/0* · FORCE RLS CI Gate (*26* migrations)]],
          [#text(size: 11pt, weight: "bold", fill: c_ink)[Live CD & Ops]],
          [#text(size: 11pt, fill: c_muted)[Auto-Migrate · Stripe Live · Web Push *VAPID ON* · `ops-fn` Dedupe *0.48 s*]],
        )
      ]
    ],
    [
      #grid(
        columns: (1fr,),
        row-gutter: 9pt,
        block(fill: c_ink, radius: 10pt, inset: 11pt, width: 100%)[
          #grid(columns: (auto, 1fr), gutter: 11pt, align: horizon,
            [#hfont(size: 21pt, fill: c_gold)[0 → 7]],
            [#text(size: 12.5pt, fill: rgb("#F8FAFC"))[Auto-Scale Worker ใน $<$9s (เพดาน 20 = 80 เทิร์นพร้อมกัน)]]
          )
        ],
        block(fill: c_ink, radius: 10pt, inset: 11pt, width: 100%)[
          #grid(columns: (auto, 1fr), gutter: 11pt, align: horizon,
            [#hfont(size: 21pt, fill: c_gold)[0.00%]],
            [#text(size: 12.5pt, fill: rgb("#F8FAFC"))[Error Rate @ 534 VU · p95 186.9 ms · Trivy 0/0]]
          )
        ],
        block(fill: c_ink, radius: 10pt, inset: 11pt, width: 100%)[
          #grid(columns: (auto, 1fr), gutter: 11pt, align: horizon,
            [#hfont(size: 21pt, fill: c_gold)[1,268]],
            [#text(size: 12.5pt, fill: rgb("#F8FAFC"))[Automated Tests (Vitest + 125 Pytest + RLS Gate)]]
          )
        ],
      )
    ]
  )
]

// ==================== SLIDE 9: COST BREAK-EVEN & BUDGET CONTROLS (7:40 - 8:35) ====================
#slide(
  kicker: "07 · COST ANALYSIS & BREAK-EVEN TRADE-OFF",
  assertion: "Serverless ถูกสุดช่วงเริ่ม ส่วน Proxmox คุ้มเมื่อเกิน 300–500 ห้อง/วัน พร้อมตัดงบ ฿1,000",
  slot: "7:40–8:35 · Cost",
  num: "9 / 10",
)[
  #v(0.4cm)
  #align(center)[
    #image("../diagrams/arch-cost-breakeven.svg", width: 100%, height: 10.6cm, fit: "contain")
  ]
  #v(0.35cm)
  #align(center)[
    #text(size: 11.5pt, fill: c_muted)[
      *หมายเหตุความโปร่งใส:* Proxmox บน GCE Nested VM มีค่าเครดิตรายชั่วโมง (คุมด้วย Auto-Stop 22:00 น.) · ปิด External Cloud LB (\~฿630/ด.) และใช้ Built-in GFE แทน
    ]
  ]
]

// ==================== SLIDE 10: 3-LENS SUMMARY & Q&A (8:35 - 9:30) ====================
#slide(
  kicker: "08 · ARCHITECTURE SUMMARY · 240-229 SDA",
  assertion: "บูรณาการครบ 3 แกน: Cloud Architecture, Operating Systems และ Computer Architecture",
  slot: "8:35–9:30 · Summary",
  num: "10 / 10",
)[
  #v(0.45cm)
  #grid(
    columns: (1fr, 1fr, 1fr),
    gutter: 0.6cm,
    block(fill: c_surface, stroke: (top: 4pt + c_blue, rest: 1pt + c_border), radius: 12pt, inset: 16pt, height: 8.6cm)[
      #hfont(size: 20pt, fill: c_ink)[Cloud Technology]
      #v(0.25cm)
      #text(size: 14pt, fill: c_muted)[
        • Serverless Auto-Scale `0..20` (Edge + Worker)\
        #v(6pt)
        • Terraform IaC & Least-Privilege IAM (4 SAs)\
        #v(6pt)
        • Pub/Sub OIDC Push + Managed Failover\
        #v(6pt)
        • 4-Tier FinOps & ฿1,000 (\$0 Idle)
      ]
    ],
    block(fill: c_surface, stroke: (top: 4pt + c_slate, rest: 1pt + c_border), radius: 12pt, inset: 16pt, height: 8.6cm)[
      #hfont(size: 20pt, fill: c_ink)[Operating Systems]
      #v(0.3cm)
      #text(size: 14.5pt, fill: c_muted)[
        • Distributed ZSET FSM Timer\
        #v(8pt)
        • 1-RTT Atomic Redis Lua Locks\
        #v(8pt)
        • ThreadPool vs ProcessPool (GIL)\
        #v(8pt)
        • gVisor MTU 1360 Root-Cause
      ]
    ],
    block(fill: c_surface, stroke: (top: 4pt + c_red, rest: 1pt + c_border), radius: 12pt, inset: 16pt, height: 8.6cm)[
      #hfont(size: 20pt, fill: c_ink)[Computer Architecture]
      #v(0.3cm)
      #text(size: 14.5pt, fill: c_muted)[
        • Overlapped Replay-Scoring Pipeline\
        #v(8pt)
        • 3x Parallel LLM Speedup (2.5–3x)\
        #v(8pt)
        • 3x Parallel TTS ครบทุกกรรมการ\
        #v(8pt)
        • Shared 4.5s Circuit Breaker
      ]
    ],
  )
  #v(0.55cm)
  #block(fill: c_ink, radius: 10pt, inset: 13pt, width: 100%)[
    #grid(
      columns: (auto, 1fr),
      gutter: 14pt,
      align: horizon,
      [#hfont(size: 17.5pt, fill: c_gold)[ขอบคุณครับ · พร้อมรับคำถาม (Q&A 5 นาที)]],
      [#align(right)[#text(size: 11.5pt, fill: rgb("#CBD5E1"))[Appendix A1–A8: ADRs · GIL · Eval · Ext · SDA · Modes/Scale · CI/CD · C4 L2]]],
    )
  ]
]

// ==================== APPENDIX A1: KEY DESIGN DECISIONS & TRADE-OFFS ====================
#slide(
  kicker: "APPENDIX A1 · Q&A REFERENCE",
  assertion: "การตัดสินใจออกแบบหลัก ทางเลือกที่ตัดออก และข้อแลกเปลี่ยน (ADRs)",
  slot: "Q&A · Cloud Architecture",
  num: "A1",
)[
  #v(0.15cm)
  #appendix_table(
    columns: (1.1fr, 1.55fr, 1.35fr, 1.5fr),
    [*ประเด็น*], [*แนวทางที่เลือก*], [*ทางเลือกที่ตัดออก*], [*เหตุผลและข้อแลกเปลี่ยน*],
    [Hybrid Placement], [Cloud Run + Neon/Upstash Free Tier + Outbound Proxmox Worker], [Cloud SQL + Memorystore + VPC (\~฿2,100+/ด.) หรือ Tailscale Sidecar], [ประหยัดค่าฐานข้อมูลคงที่กว่า ฿2,100/ด. (โปรโตคอลมาตรฐานไม่ผูกติดค่าย) และหนีปัญหา gVisor MTU 1360],
    [Load Balancer], [Built-in GFE ฟรี + Terraform flag `enable_cloud_lb`], [เปิด External Cloud LB ตลอดช่วงพัฒนา], [ประหยัดค่าคงที่ \~฿630/เดือน เปิดใช้เฉพาะเมื่อต้องการ Same-Origin/WAF],
    [Queue Tiering], [Redis Queue (Hot Path `<10ms`) + Pub/Sub (Ops)], [ส่งทุกเทิร์นเกมผ่าน Cloud Pub/Sub], [ลด RTT ระหว่างรอบเกม แต่ยังแยกสิทธิ์ IAM งานสั่งหยุด VM ได้],
    [Authentication], [Better Auth เฉพาะ Host · ผู้เล่นใช้ HMAC Token], [บังคับ OAuth ทุกคน], [นศ. 30 คนเข้าเล่นทันที ไม่สร้างบัญชีขยะ + เตะออกได้ผ่าน Redis set],
    [Audio Topology], [MediaRecorder 15s + ลำโพงเฉพาะจอโฮสต์], [WebRTC 2 ทาง 30 เครื่องในห้อง], [กันเสียงหอนในห้องเรียนและกันไฟร์วอลล์ UDP ของมหาวิทยาลัย],
  )
]

// ==================== APPENDIX A2: DISTRIBUTED CONCURRENCY & GIL TRADE-OFF ====================
#slide(
  kicker: "APPENDIX A2 · Q&A REFERENCE",
  assertion: "กลไก Distributed Timer, 1-RTT Lua Lock และข้อแลกเปลี่ยนเรื่อง Python GIL",
  slot: "Q&A · Operating Systems",
  num: "A2",
)[
  #v(0.2cm)
  #grid(
    columns: (1fr, 1fr),
    gutter: 0.7cm,
    block(fill: c_surface, stroke: 1pt + c_border, radius: 12pt, inset: 16pt)[
      #hfont(size: 17pt, fill: c_ink)[1. Distributed State & SSE Fan-out]
      #v(0.25cm)
      #text(size: 13.5pt, fill: c_muted)[
        • *เหตุผลที่ไม่ใช้ `setTimeout()`* บน Cloud Run: คอนเทนเนอร์ถูก scale-down ได้ตลอด $->$ ย้ายเวลาหมดเขตลง Redis `ZSET` + Worker จองสิทธิ์ด้วย `SET NX PX`\
        #v(6pt)
        • *1-RTT Atomic Lua:* สร้างรหัสห้อง, โควตาการ์ดป่วน 2/2, กันโหวตซ้ำ และปล่อยล็อกเวิร์กเกอร์แบบตรวจสอบเจ้าของ\
        #v(6pt)
        • *1 Shared Pub/Sub Subscriber:* ลดการเชื่อมต่อ Redis จาก $O(N)$ เหลือ $O(1)$ ต่ออินสแตนซ์ + ส่ง `room.snapshot` พร้อม `seq` ตอนเชื่อมต่อใหม่
      ]
    ],
    block(fill: c_surface, stroke: 1pt + c_border, radius: 12pt, inset: 16pt)[
      #hfont(size: 17pt, fill: c_ink)[2. Honest OS Trade-Off: ProcessPool vs GIL]
      #v(0.25cm)
      #text(size: 13.5pt, fill: c_muted)[
        • *ThreadPool (I/O):* ยิง 3 LLM พร้อมกันปล่อย GIL ลดเวลาจาก \~6s เหลือ \~2s (deadline ร่วม 4.5s)\
        #v(6pt)
        • *ProcessPool (CPU):* แยกการตัดคำไทย `M_det` และ Bayesian 85/15 ออกอีกโพรเซส (+ Auto-Reset เมื่อ `BrokenProcessPool`)\
        #v(6pt)
        • *ยอมรับข้อจำกัดตรงๆ:* สำหรับ 1 ห้องเดี่ยว IPC (\~1–2ms) ใกล้เคียงรันตรง แต่ถูกซ่อนหลังเวลา LLM 2s และคุ้มค่าจริงเมื่อหลายสิบห้องจบพร้อมกัน
      ]
    ],
  )
]

// ==================== APPENDIX A3: MULTI-PROVIDER LLM & 5-AXIS EVAL ====================
#slide(
  kicker: "APPENDIX A3 · Q&A REFERENCE",
  assertion: "สายโซ่สลับผู้ให้บริการ LLM 4 ชั้น และชุดทดสอบเปรียบเทียบ 5 แกน",
  slot: "Q&A · Computer Architecture & AI",
  num: "A3",
)[
  #v(0.2cm)
  #grid(
    columns: (0.95fr, 1.25fr),
    gutter: 0.7cm,
    [
      #block(fill: c_surface, stroke: 1pt + c_border, radius: 12pt, inset: 13pt, width: 100%)[
        #hfont(size: 16pt, fill: c_ink)[4-Level Failover Chain]
        #v(0.2cm)
        #text(size: 13pt, fill: c_muted)[
          1. *Primary:* OpenRouter `gemini-3.1-flash-lite`\
          #v(4pt)
          2. *Cross-Vendor:* OpenRouter `claude-haiku-5.5`\
          #v(4pt)
          3. *Direct Backup:* Google `gemini-3.5-flash-lite`\
          #v(4pt)
          4. *Local Fallback:* บทพูดสำรองในเครื่อง (4.5s timeout)
        ]
      ]
      #v(0.35cm)
      #block(fill: c_ink, radius: 12pt, inset: 13pt, width: 100%)[
        #hfont(size: 15.5pt, fill: c_gold)[การคำนวณความเร่งไปป์ไลน์]
        #v(5pt)
        #text(size: 12.5pt, fill: rgb("#F8FAFC"))[
          • Sequential: $3 times 2.0"s" + 3 times 1.2"s" = 9.6"s"$\
          #v(3pt)
          • Overlapped: $approx 3.9"s"$ ใต้คลิป 15s (เหลือ margin $> 10"s"$)\
          #v(3pt)
          • LLM & TTS Parallel Speedup: $approx 2.5$--$3.0times$ (ครบ 3 กรรมการ)
        ]
      ]
    ],
    [
      #appendix_table(
        columns: (0.9fr, 1.8fr),
        [*แกนประเมิน*], [*ชุดทดสอบจริงผ่าน Nonce Pipeline*],
        [1. Security], [Prompt injection ไทย/อังกฤษ, XML breakout, System-prompt leak],
        [2. Latency], [p50 / p90 เทียบงบ `2.5s` และความถูกต้องของ JSON Schema],
        [3. Multilingual], [ไทยกลาง, ภาษาถิ่นใต้, ไทย-อังกฤษผสม, อังกฤษ, ญี่ปุ่น],
        [4. TTS Clean], [ไร้อีโมจิ/สัญลักษณ์มาร์กดาวน์ และความยาว $<=$ 120 ตัวอักษร],
        [5. Unit Cost], [คำนวณต้นทุนจริงจากฟิลด์ `usage.cost` ต่อเกม 9 เทิร์น],
      )
    ]
  )
]

// ==================== APPENDIX A4: PRODUCTION EXTENSIONS ====================
#slide(
  kicker: "APPENDIX A4 · Q&A REFERENCE",
  assertion: "ส่วนขยายที่พัฒนาพร้อมใช้งานจริง: LiveKit, Voice Cloning และ Stripe Billing",
  slot: "Q&A · Production Readiness",
  num: "A4",
)[
  #v(0.25cm)
  #grid(
    columns: (1fr, 1fr, 1fr),
    gutter: 0.6cm,
    block(fill: c_surface, stroke: 1pt + c_border, radius: 12pt, inset: 15pt, height: 9.0cm)[
      #hfont(size: 17pt, fill: c_ink)[1. LiveKit Full-Duplex]
      #v(0.2cm)
      #text(size: 13.5pt, fill: c_muted)[
        • LiveKit Cloud SFU + Discord-Stage Router ($<=$50 WebRTC / $>$50 LL-HLS)\
        #v(5pt)
        • กำหนด `model="stt-rt-v6"` ชัดเจน\
        #v(5pt)
        • เชื่อมต่อขาออกทางเดียว (Outbound WSS)\
        #v(5pt)
        • ควบคุมแยกผ่าน feature flag `LIVE_MODE`
      ]
    ],
    block(fill: c_surface, stroke: 1pt + c_border, radius: 12pt, inset: 15pt, height: 9.0cm)[
      #hfont(size: 17pt, fill: c_ink)[2. Soniox Voice Cloning]
      #v(0.2cm)
      #text(size: 13.5pt, fill: c_muted)[
        • เชื่อม API จริง (Create / Poll / Preview / Delete)\
        #v(5pt)
        • บังคับ Consent Gate ก่อนสร้างเสียงทุกครั้ง\
        #v(5pt)
        • ตัด 50 เหรียญแบบ Atomic และคืนตามสัดส่วน paid/promo หากล้มเหลว
      ]
    ],
    block(fill: c_surface, stroke: 1pt + c_border, radius: 12pt, inset: 15pt, height: 9.0cm)[
      #hfont(size: 17pt, fill: c_ink)[3. Stripe Coin & VIP]
      #v(0.2cm)
      #text(size: 13.5pt, fill: c_muted)[
        • Production รัน *Stripe Live Mode* (`v1.2.3`) + Staging รัน Test Mode\
        #v(5pt)
        • 7 แพ็ก THB+USD + VIP 6 ระดับบน Neon PG พร้อม Webhook Idempotency\
        #v(5pt)
        • แพ็กรายเดือนจ่ายแบบทยอยรายวันเพื่อรักษาเศรษฐศาสตร์ต่อหน่วย
      ]
    ],
  )
]

// ==================== APPENDIX A5: SDA RUBRIC MAPPING & VERIFICATION PLAN ====================
#slide(
  kicker: "APPENDIX A5 · Q&A REFERENCE",
  assertion: "การเชื่อมโยงองค์ประกอบระบบกับเกณฑ์รายวิชา 240-229 SDA และแผนยืนยันผลจริง",
  slot: "Q&A · Course Alignment",
  num: "A5",
)[
  #v(0.1cm)
  #appendix_table(
    columns: (1.05fr, 2.25fr, 1.35fr),
    align: (left, left, center),
    [*หมวดเกณฑ์ SDA*], [*องค์ประกอบที่ส่งมอบจริงในคลังโค้ดและ GCP*], [*สถานะหลักฐาน (29 ธ.ค.)*],
    [Cat I · Cloud & Serverless], [Cloud Run (api/web/worker + migrate Job), Cloud Build CD, GCS TTS Offload, `ops-fn` Gen 2 v3], [Live Stg+Prod (`ops-fn` 1.85s, 0 OOM)],
    [Cat II · IaC & Hybrid], [Terraform (95+ resources + Gated CDN), Alpine Docker, KEDA 1..12 YAML, Tailscale Spike], [Applied จริง + Tailscale 20/20],
    [Cat III · Event-Driven], [1-Sub SSE, Outbox (026), Cloud Pub/Sub + Eventarc, Live Web Push VAPID (`enabled: true`)], [Live + ผ่านโหลด 534 VU (0% 5xx)],
    [Cat IV · Security & Ops], [FORCE RLS CI Gate (26 migrations), 4 SAs, Trivy 198→0, W3C `traceparent`, 3-Channel Discord], [ผ่านครบ (Trivy 0/0, Discord 200)],
    [Cat V · Parallel & Cost], [EVALSHA Lua (-85–95% Redis), AI Circuit Breaker, ThreadPool/ProcessPool, ฿1,000 FinOps], [ผ่าน CI 11/11 + E2E + FinOps จริง],
    [Cat VI · Others & Scale], [Upstash (2ms), Lazy i18n (`index.js` 19KB gz), Mega-Room HLL, LL-HLS Stage, k6 534 VU + LiveKit 60 VU], [ผ่านครบทุกข้อบนระบบจริง (\$0 AI)],
  )
  #v(0.32cm)
  #block(fill: c_surface, stroke: (left: 4pt + c_blue), radius: (right: 10pt), inset: 11pt, width: 100%)[
    #text(size: 13pt, fill: c_ink)[
      *สถานะล่าสุด (`v1.3.0` · 29 ธ.ค.):* Prod (`0..20` Edge + `ep-worker-http` `0..20` OIDC Push, Stripe Live, 3x TTS, VAPID ON) พร้อมใช้ $->$ ซ้อม R301 (`4 ม.ค.`) $->$ นำเสนอจริง (`5 ม.ค.`)
    ]
  ]
]

// ==================== APPENDIX A6: ALL PLAY MODES & AUTO-SCALING CAPACITY MATRIX ====================
#slide(
  kicker: "APPENDIX A6 · Q&A REFERENCE",
  assertion: "รองรับครบทุกโหมดการเล่น พร้อมความสามารถในการ Auto-Scale จริงบน Production v1.3.0",
  slot: "Q&A · Play Modes & Scale",
  num: "A6",
)[
  #v(0.15cm)
  #appendix_table(
    columns: (1.15fr, 1.7fr, 1.25fr, 1.35fr),
    align: (left, left, center, left),
    [*โหมดการเล่น*], [*รูปแบบเกมและฟีเจอร์หลัก*], [*Auto-Scale Path*], [*กำลังรองรับจริง (v1.3.0)*],
    [1. Party Classroom], [จอโปรเจกเตอร์กลาง + มือถือ 3 จำเลย + ลูกขุนป่วน/โหวต + 3x Parallel TTS], [Edge `0..20` + Worker OIDC Push `0..20`], [100–300 ห้องพร้อมกัน (80 เทิร์น/รอบ · สูงสุด 64 คน/ห้อง · 300 จอ/IP)],
    [2. Online / Duo-Duel], [เล่นข้ามจอแบบ 1v1 / 2v2 / 3 คน + โหมดกรรมการสายปั่น + โปสเตอร์มีม 9:16], [Edge `0..20` + Worker OIDC Push `0..20`], [ใช้ไปป์ไลน์เดียวกับ Party · Redis Lua 1-RTT + SSE 1-Sub Fan-out],
    [3. Solo Interactive], [นิยายบทบาทสมมติ 100+ ตอน (มีตัวเลือก/สายเรื่อง/เสียงพากย์)], [`ep-api` `0..20` + GCS Voice Cache], [500–2,000+ คนพร้อมกัน · เสียงพากย์แคชบน GCS (`$0` เมื่อเล่นซ้ำ)],
    [4. Creator Studio], [แต่งเรื่อง AI + วาดภาพประกอบ + โคลนเสียง Soniox + เติมเหรียญ Stripe Live], [`API_ROLE=studio` Bulkhead + Outbox], [แยกโหลดหนักออกจากห้องปาร์ตี้ได้ทันที · คืนเหรียญอัตโนมัติถ้าล้มเหลว],
    [5. Mega-Room (Ready)], [ผู้ชมจำนวนมาก (งานอีเวนต์ / สตรีมเมอร์) แยก Stage ออกจาก Audience], [`roomShardRouter` + `audiencePlane` HLL], [ออกแบบและเทสต์ผ่านแล้วรองรับ 5,000+ ผู้ชม/ห้อง (สลับเปิดเมื่อเกิน 64 คน)],
    [6. Live Talk (EXT)], [โทรคุยโต้ตอบสด 2 ทางกับ AI ผ่าน LiveKit Cloud SFU + Outbound Agent], [Discord-Stage Router (`LIVE_MODE`)], [อัตโนมัติ $<=$50 คนใช้ WebRTC ($<$300ms) / $>$50 คนใช้ LL-HLS],
  )
]

// ==================== APPENDIX A7: ZERO-DOWNTIME CI/CD & 3-CHANNEL DISCORD OPS ====================
#slide(
  kicker: "APPENDIX A7 · Q&A REFERENCE",
  assertion: "ไปป์ไลน์ CI/CD ไร้ช่วงหยุดระบบ (Auto-Migrate + Canary Gate) และ Discord Ops 3 ช่อง",
  slot: "Q&A · DevOps & FinOps",
  num: "A7",
)[
  #v(0.25cm)
  #align(center)[
    #image("../diagrams/arch-cicd-ops-pipeline.svg", width: 100%, height: 11.8cm, fit: "contain")
  ]
]

// ==================== APPENDIX A8: C4 LEVEL 2 SOFTWARE & ENGINE ARCHITECTURE ====================
#slide(
  kicker: "APPENDIX A8 · Q&A REFERENCE",
  assertion: "เจาะลึกโครงสร้าง 4 ชั้นภายใน Monorepo (C4 Level 2 Container View)",
  slot: "Q&A · Software Engines",
  num: "A8",
)[
  #v(0.15cm)
  #align(center)[
    #image("../diagrams/arch-software-engines.svg", width: 100%, height: 12.2cm, fit: "contain")
  ]
]
