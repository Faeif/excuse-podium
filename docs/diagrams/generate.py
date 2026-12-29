#!/usr/bin/env python3
"""Diagram-as-Code generator for Excuse Podium V3 (240-229 SDA).

Style B — Official Full-Color Cloud Architecture Cards (Google Cloud / Stripe / AWS Whitepaper):
- Pure white elevated cards (#FFFFFF, crisp #E2E8F0 border, pure-vector subtle shadow)
- Official full-color brand vector logos (React, Hono, GCP Cloud Run/GCS/PubSub/Fn,
  Upstash Redis, Neon Postgres, Kubernetes, Proxmox, Python, OpenRouter, Stripe, Discord, Terraform)
- Restrained semantic zone tints (GCP ice-blue, Proxmox warm-amber, neutral slate)
- Rounded orthogonal connectors (8px Q-curve corners) with ZERO crossed lines
- Automatic SVG gradient/clipPath ID namespacing + <title> a11y compliance for Biome
"""

from __future__ import annotations

import html
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent
ICONS_COLOR = ROOT / "icons-color"

# Restrained Staff SWE Palette (Style B: White Cards + Full-Color Brand Marks)
BG_CANVAS = "#FFFFFF"
TEXT_INK = "#0F172A"
TEXT_BODY = "#334155"
TEXT_MUTED = "#64748B"

# Semantic Zone Themes (only 3 subtle tints — never rainbow!)
Z_SLATE = ("#F8FAFC", "#CBD5E1", "#334155")  # Clients, State, External, Generic
Z_GCP = ("#F4F8FF", "#BFDBFE", "#1D4ED8")  # Google Cloud Platform
Z_PROX = ("#FFFBF5", "#FCD9B6", "#C2410C")  # Proxmox VE / Python Worker

# Semantic Edges
EDGE_SYNC = "#64748B"  # Standard sync request/data flow
EDGE_CRIT = "#2563EB"  # Real-time critical / hot path (Google Blue)
EDGE_SAFETY = "#DC2626"  # Safety / Guard / Budget Alert (Crimson)
EDGE_ASYNC = "#94A3B8"  # Async / PubSub / Fallback (Dashed)

BASE_CSS = """
  .f-zone   { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; }
  .f-loc    { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 10px; font-weight: 500; fill: #64748B; }
  .f-title  { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 12px; font-weight: 700; fill: #0F172A; }
  .f-sub    { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 9.8px; font-weight: 500; fill: #475569; }
  .f-sub2   { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 9px; font-weight: 400; fill: #64748B; }
  .f-pill   { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 9.2px; font-weight: 700; fill: #FFFFFF; }
  .f-pill-d { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 9.2px; font-weight: 700; fill: #334155; }
  .f-ext    { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 8.2px; font-weight: 700; fill: #64748B; letter-spacing: 0.05em; }
  .f-leg    { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 10.2px; font-weight: 500; fill: #334155; }
  .f-leg-b  { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 10.2px; font-weight: 700; fill: #0F172A; }
  .f-hdr    { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 14px; font-weight: 700; fill: #0F172A; }
  .f-bar-w  { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 10.8px; font-weight: 700; fill: #FFFFFF; }
  .f-bar-d  { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 10.8px; font-weight: 700; fill: #0F172A; }
  .f-sub-w  { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 9.5px; font-weight: 400; fill: #CBD5E1; }
  .f-sec    { font-family: "IBM Plex Sans Thai", Helvetica, Arial, sans-serif; font-size: 9px; font-weight: 700; fill: #64748B; letter-spacing: 0.07em; }
"""

MARKERS = f"""
  <marker id="arr-s" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 1.4 L 8.8 5 L 0 8.6 z" fill="{EDGE_SYNC}"/>
  </marker>
  <marker id="arr-c" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.2" markerHeight="6.2" orient="auto-start-reverse">
    <path d="M 0 1.4 L 8.8 5 L 0 8.6 z" fill="{EDGE_CRIT}"/>
  </marker>
  <marker id="arr-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.2" markerHeight="6.2" orient="auto-start-reverse">
    <path d="M 0 1.4 L 8.8 5 L 0 8.6 z" fill="{EDGE_SAFETY}"/>
  </marker>
  <marker id="arr-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.8" markerHeight="5.8" orient="auto-start-reverse">
    <path d="M 0 1.4 L 8.8 5 L 0 8.6 z" fill="{EDGE_ASYNC}"/>
  </marker>
"""

_ICON_INSTANCE = 0


def embed_color_icon(
    name: str, x: float, y: float, size: float, opacity: float = 1.0
) -> str:
    """Embed full-color official SVG with unique ID namespacing to prevent gradient collisions."""
    global _ICON_INSTANCE
    _ICON_INSTANCE += 1
    prefix = f"ic{_ICON_INSTANCE}_"

    raw = (ICONS_COLOR / f"{name}.svg").read_text(encoding="utf-8")
    vb_m = re.search(r'viewBox="([^"]+)"', raw)
    vb = vb_m.group(1) if vb_m else "0 0 24 24"
    inner = re.sub(r"^<svg[^>]*>", "", raw).strip()
    inner = re.sub(r"</svg>\s*$", "", inner).strip()

    # Namespace all internal id="...", url(#...), and xlink:href/href="#..."
    ids = set(re.findall(r'\bid="([^"]+)"', inner))
    for old_id in sorted(ids, key=len, reverse=True):
        new_id = f"{prefix}{old_id}"
        inner = inner.replace(f'id="{old_id}"', f'id="{new_id}"')
        inner = inner.replace(f"url(#{old_id})", f"url(#{new_id})")
        inner = inner.replace(f'href="#{old_id}"', f'href="#{new_id}"')

    if "<title>" not in inner:
        inner = f"<title>{html.escape(name)}</title>{inner}"

    op_attr = f' opacity="{opacity:.2f}"' if opacity < 0.99 else ""
    return (
        f'<svg x="{x:.1f}" y="{y:.1f}" width="{size:.1f}" height="{size:.1f}" '
        f'viewBox="{vb}" preserveAspectRatio="xMidYMid meet"{op_attr}>{inner}</svg>'
    )


def ortho_path(points: list[tuple[float, float]], radius: float = 8.0) -> str:
    """Build a crisp rounded orthogonal SVG path using quadratic Bezier corners."""
    if len(points) < 2:
        return ""
    if len(points) == 2:
        (x0, y0), (x1, y1) = points
        return f"M {x0:.1f} {y0:.1f} L {x1:.1f} {y1:.1f}"

    cmds = [f"M {points[0][0]:.1f} {points[0][1]:.1f}"]
    for i in range(1, len(points) - 1):
        px, py = points[i - 1]
        cx, cy = points[i]
        nx, ny = points[i + 1]
        d1 = ((cx - px) ** 2 + (cy - py) ** 2) ** 0.5
        d2 = ((nx - cx) ** 2 + (ny - cy) ** 2) ** 0.5
        r = min(radius, d1 / 2.2, d2 / 2.2)
        if r < 1.0:
            cmds.append(f"L {cx:.1f} {cy:.1f}")
            continue
        ux1, uy1 = (cx - px) / d1, (cy - py) / d1
        ux2, uy2 = (nx - cx) / d2, (ny - cy) / d2
        sx, sy = cx - ux1 * r, cy - uy1 * r
        ex, ey = cx + ux2 * r, cy + uy2 * r
        cmds.append(f"L {sx:.1f} {sy:.1f} Q {cx:.1f} {cy:.1f} {ex:.1f} {ey:.1f}")
    cmds.append(f"L {points[-1][0]:.1f} {points[-1][1]:.1f}")
    return " ".join(cmds)


def edge(
    points: list[tuple[float, float]],
    color: str = EDGE_SYNC,
    width: float = 1.6,
    dashed: bool = False,
    start_marker: str = "",
    end_marker: str = "arr-s",
    radius: float = 8.0,
) -> str:
    d = ortho_path(points, radius)
    dash = ' stroke-dasharray="5,4"' if dashed else ""
    ms = f' marker-start="url(#{start_marker})"' if start_marker else ""
    me = f' marker-end="url(#{end_marker})"' if end_marker else ""
    return f'<path d="{d}" stroke="{color}" stroke-width="{width}" fill="none" stroke-linecap="round"{dash}{ms}{me}/>'


def zone(
    x: float,
    y: float,
    w: float,
    h: float,
    title: str,
    location: str = "",
    theme: tuple[str, str, str] = Z_SLATE,
    icon: str | None = None,
    dashed: bool = False,
) -> str:
    fill, stroke, hdr_col = theme
    dash = ' stroke-dasharray="5,4"' if dashed else ""
    parts = [
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{fill}" stroke="{stroke}" stroke-width="1.2"{dash}/>',
    ]
    tx = x + 16
    if icon:
        parts.append(embed_color_icon(icon, x + 14, y + 12, 16))
        tx = x + 36
    parts.append(
        f'<text x="{tx}" y="{y + 24}" class="f-zone" fill="{hdr_col}">{html.escape(title)}</text>'
    )
    if location:
        parts.append(
            f'<text x="{x + w - 16}" y="{y + 24}" text-anchor="end" class="f-loc">{html.escape(location)}</text>'
        )
    parts.append(
        f'<line x1="{x + 14}" y1="{y + 36}" x2="{x + w - 14}" y2="{y + 36}" stroke="{stroke}" stroke-width="0.9"/>'
    )
    return "\n  ".join(parts)


def card(
    x: float,
    y: float,
    w: float,
    h: float,
    icon: str,
    title: str,
    sub1: str = "",
    sub2: str = "",
    accent: str | None = None,
    dashed: bool = False,
    badge: str = "",
    muted: bool = False,
) -> str:
    """Style B Official Full-Color Brand Card (Google/Stripe/AWS white elevated card)."""
    parts: list[str] = []
    if not dashed and not muted:
        # Pure-vector soft elevation shadow (crisp in Typst PDF!)
        parts.append(
            f'<rect x="{x}" y="{y + 2.5}" width="{w}" height="{h}" rx="10" fill="#0F172A" fill-opacity="0.055"/>'
        )

    bg = "#F8FAFC" if muted else "#FFFFFF"
    st = "#CBD5E1" if (dashed or muted) else "#E2E8F0"
    dash_attr = ' stroke-dasharray="4,3"' if dashed else ""
    parts.append(
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{bg}" stroke="{st}" stroke-width="1.15"{dash_attr}/>'
    )

    # Optional crisp left semantic accent strip (e.g., Crimson for Safety/Guard, Blue for Hot Path)
    if accent and not muted:
        parts.append(
            f'<rect x="{x}" y="{y + 8}" width="3.5" height="{h - 16}" rx="1.75" fill="{accent}"/>'
        )

    # Left Icon Well holding Official Full-Color Brand SVG
    well_sz = 36 if h >= 68 else 32
    wx = x + (12 if accent else 11)
    wy = y + (h - well_sz) / 2
    well_bg = "#F1F5F9" if not muted else "#E2E8F0"
    parts.append(
        f'<rect x="{wx:.1f}" y="{wy:.1f}" width="{well_sz}" height="{well_sz}" rx="8" fill="{well_bg}"/>'
    )
    ic_sz = 22 if h >= 68 else 20
    parts.append(
        embed_color_icon(
            icon,
            wx + (well_sz - ic_sz) / 2,
            wy + (well_sz - ic_sz) / 2,
            ic_sz,
            opacity=0.55 if muted else 1.0,
        )
    )

    # Text block on right of icon well
    tx = wx + well_sz + 10
    lines = [title] + ([sub1] if sub1 else []) + ([sub2] if sub2 else [])
    if len(lines) == 3:
        ty0 = y + h / 2 - 11
    elif len(lines) == 2:
        ty0 = y + h / 2 - 3
    else:
        ty0 = y + h / 2 + 4

    title_fill = ' fill="#64748B"' if muted else ""
    parts.append(
        f'<text x="{tx:.1f}" y="{ty0:.1f}" class="f-title"{title_fill}>{html.escape(title)}</text>'
    )
    if sub1:
        parts.append(
            f'<text x="{tx:.1f}" y="{ty0 + 14.5:.1f}" class="f-sub">{html.escape(sub1)}</text>'
        )
    if sub2:
        parts.append(
            f'<text x="{tx:.1f}" y="{ty0 + 27.5:.1f}" class="f-sub2">{html.escape(sub2)}</text>'
        )

    if badge:
        bw = max(36, len(badge) * 5.6 + 12)
        bx = x + w - bw - 8
        by = y + 7
        b_fill = "#FEF2F2" if badge in ("SAFETY", "CAP ฿1K") else "#F1F5F9"
        b_stroke = "#FECACA" if badge in ("SAFETY", "CAP ฿1K") else "#CBD5E1"
        b_txt = "#DC2626" if badge in ("SAFETY", "CAP ฿1K") else "#475569"
        parts.append(
            f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bw:.1f}" height="15" rx="7.5" fill="{b_fill}" stroke="{b_stroke}" stroke-width="0.9"/>'
        )
        parts.append(
            f'<text x="{bx + bw / 2:.1f}" y="{by + 10.3:.1f}" text-anchor="middle" class="f-ext" fill="{b_txt}">{html.escape(badge)}</text>'
        )

    return "\n  ".join(parts)


def edge_pill(
    cx: float,
    cy: float,
    label: str,
    bg: str = "#FFFFFF",
    fg: str = "#334155",
    border: str = "#CBD5E1",
) -> str:
    w = max(46, len(label) * 5.8 + 16)
    cls = "f-pill" if fg == "#FFFFFF" else "f-pill-d"
    stroke_attr = f' stroke="{border}" stroke-width="1"' if border else ""
    return (
        f'<rect x="{cx - w / 2:.1f}" y="{cy - 9.5:.1f}" width="{w:.1f}" height="19" rx="9.5" fill="{bg}"{stroke_attr}/>'
        f'<text x="{cx:.1f}" y="{cy + 3.2:.1f}" text-anchor="middle" class="{cls}">{html.escape(label)}</text>'
    )


def wrap_svg(w: int, h: int, title: str, body: str) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">\n'
        f"  <title>{html.escape(title)}</title>\n"
        f"  <defs>\n"
        f"    <style>{BASE_CSS}</style>\n"
        f"    {MARKERS}\n"
        f"  </defs>\n"
        f'  <rect width="{w}" height="{h}" fill="{BG_CANVAS}"/>\n'
        f"  {body}\n"
        f"</svg>\n"
    )


# ==============================================================================
# 1. VIEW 1: FULL-REPO SOFTWARE & ENGINE ARCHITECTURE (C4 Container · Zero Crossing)
# ==============================================================================
def build_software_engines() -> str:
    parts: list[str] = []

    # --- TOP REAL-TIME RETURN RAIL (SSE Push back to Clients — ZERO CROSSINGS!) ---
    parts.append(
        edge(
            [(434, 62), (434, 24), (144, 24), (144, 62)],
            color=EDGE_CRIT,
            width=1.8,
            end_marker="arr-c",
        )
    )
    parts.append(
        edge_pill(
            289,
            24,
            "SSE Real-Time Push (State · Audio Verdict · Votes)",
            bg=EDGE_CRIT,
            fg="#FFFFFF",
            border="",
        )
    )

    # --- 4 CLEAN LEFT-TO-RIGHT SWIMLANES (y = 62 .. 528, h = 466) ---
    # Zone 1: CLIENTS (x=20..268, w=248)
    parts.append(
        zone(
            20, 62, 248, 466, "1. CLIENTS", "apps/web · React 19", Z_SLATE, icon="react"
        )
    )
    parts.append(
        card(
            34,
            114,
            220,
            78,
            "monitor",
            "Host Projector Stage",
            "ShowtimeStage · CastRig",
            "WebAudio BGM & SFX Mixer",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            34,
            210,
            220,
            78,
            "smartphone",
            "Mobile Controller",
            "Join · 15s Recorder · Cards",
            "Soniox Live STT · Fallback Text",
        )
    )
    parts.append(
        card(
            34,
            316,
            220,
            78,
            "audio-lines",
            "Voice Studio & Shop",
            "VoiceClone · CoinShop",
            "VIP Club · LiveTalk UI",
            dashed=True,
            badge="EXT",
        )
    )
    # Stack pill strip inside Zone 1
    parts.append(
        '<rect x="34" y="422" width="220" height="86" rx="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>'
    )
    parts.append('<text x="46" y="441" class="f-sec">FRONTEND STACK</text>')
    parts.append(embed_color_icon("react", 46, 452, 20))
    parts.append(embed_color_icon("vitejs", 74, 452, 20))
    parts.append(embed_color_icon("typescript", 102, 452, 20))
    parts.append('<text x="132" y="466" class="f-sub">React 19 + Vite</text>')
    parts.append(
        '<text x="46" y="492" class="f-sub2">Tailwind v4 · Dual-Screen 1440×900 &amp; Mobile</text>'
    )

    # Zone 2: API CONTROL PLANE (x=308..560, w=252)
    parts.append(
        zone(
            308, 62, 252, 466, "2. API EDGE", "services/api · Hono", Z_GCP, icon="hono"
        )
    )
    parts.append(
        card(
            322,
            114,
            224,
            78,
            "hono",
            "Room & SSE Engine",
            "Atomic Lua · Pure FSM",
            "1-Sub Redis Pub/Sub Fan-out",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            322,
            210,
            224,
            78,
            "lock",
            "Auth & Media Gate",
            "Better Auth (Host) · HMAC",
            "GCS Signed PUT URL (1 MB)",
        )
    )
    parts.append(
        card(
            322,
            316,
            224,
            78,
            "stripe",
            "Voice, Clone & Billing",
            "LiveKit / Stage · Clone CRUD",
            "Stripe Live · Idempotent",
            dashed=True,
            badge="EXT",
        )
    )
    # Stack pill strip inside Zone 2
    parts.append(
        '<rect x="322" y="422" width="224" height="86" rx="10" fill="#FFFFFF" stroke="#BFDBFE" stroke-width="1"/>'
    )
    parts.append('<text x="334" y="441" class="f-sec">RUNTIME &amp; EDGE</text>')
    parts.append(embed_color_icon("gcp-run", 334, 452, 20))
    parts.append(embed_color_icon("nodejs", 362, 452, 20))
    parts.append(embed_color_icon("zod", 390, 452, 20))
    parts.append('<text x="420" y="466" class="f-sub">Cloud Run (0..20)</text>')
    parts.append(
        '<text x="334" y="492" class="f-sub2">Stateless Node 24 · GFE HTTPS · VAPID</text>'
    )

    # Zone 3: AI & VOICE ENGINE (x=600..1004, w=404)
    parts.append(
        zone(
            600,
            62,
            404,
            466,
            "3. AI & VOICE ENGINE",
            "services/worker · Python 3.12",
            Z_PROX,
            icon="python",
        )
    )
    parts.append(
        '<text x="616" y="116" class="f-sec">CORE PARTY TURN PIPELINE (OVERLAPPED INSIDE 15s REPLAY)</text>'
    )

    # Row 1 inside Zone 3 (y=126)
    parts.append(
        card(
            616,
            126,
            178,
            72,
            "clock",
            "FSM & Queue",
            "ZSET Deadline Ticker",
            "Lua Owner Lock",
        )
    )
    parts.append(
        card(
            814,
            126,
            174,
            72,
            "workflow",
            "Director & Memory",
            "Cast Memory · Meters",
            "Scenarios + Rules",
        )
    )
    # Row 2 inside Zone 3 (y=222)
    parts.append(
        card(
            616,
            222,
            178,
            72,
            "openrouter",
            "3x Parallel LLM",
            "ThreadPool · 4-Tier",
            "Gemini → Claude → Local",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            814,
            222,
            174,
            72,
            "shield",
            "Guard & Score",
            "Nonce · ProcessPool",
            "Thai M_det · [-30,+30]",
            accent=EDGE_SAFETY,
        )
    )
    # Row 3 inside Zone 3 (y=318)
    parts.append(
        card(
            616,
            318,
            178,
            72,
            "volume",
            "3x Parallel TTS",
            "Soniox tts-rt-v2 (All 3)",
            "ThreadPool · GCS Offload",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            814,
            318,
            174,
            72,
            "languages",
            "Translate & Filter",
            "Multilingual · Sanitizer",
            "PG Moderation",
        )
    )
    # Row 4 inside Zone 3 (y=424, Full-width EXT card)
    parts.append(
        card(
            616,
            424,
            372,
            84,
            "radio",
            "LiveKit & Discord-Stage Voice Router (Realtime)",
            "Outbound WSS (≤50 WebRTC / >50 LL-HLS) · Soniox STT/TTS",
            "Controlled via LIVE_MODE Feature Flag · Zero Inbound Ports",
            dashed=True,
            badge="EXT",
        )
    )

    # Clean internal pipeline connectors inside Zone 3 (strictly in 24px row gaps — ZERO crossings!)
    parts.append(
        edge([(794, 162), (812, 162)], color=EDGE_SYNC, width=1.5, end_marker="arr-s")
    )
    # Row 1 Right -> Row 2 Left (routed cleanly through horizontal gap y=210!)
    parts.append(
        edge(
            [(901, 198), (901, 210), (705, 210), (705, 220)],
            color=EDGE_CRIT,
            width=1.6,
            end_marker="arr-c",
            radius=6,
        )
    )
    parts.append(
        edge([(794, 258), (812, 258)], color=EDGE_CRIT, width=1.6, end_marker="arr-c")
    )
    # Row 2 Right -> Row 3 Left (routed cleanly through horizontal gap y=306!)
    parts.append(
        edge(
            [(901, 294), (901, 306), (705, 306), (705, 316)],
            color=EDGE_SYNC,
            width=1.5,
            end_marker="arr-s",
            radius=6,
        )
    )
    parts.append(
        edge([(794, 354), (812, 354)], color=EDGE_SYNC, width=1.5, end_marker="arr-s")
    )

    # Zone 4: DATA, EXTERNAL & FINOPS (x=1044..1280, w=236)
    parts.append(
        zone(
            1044,
            62,
            236,
            466,
            "4. DATA & OPS",
            "State · AI · FinOps",
            Z_SLATE,
            icon="database",
        )
    )
    parts.append(
        card(
            1058,
            114,
            208,
            76,
            "upstash",
            "Upstash Redis",
            "FSM · Locks · Queue · SSE",
            "Singapore · TLS <10ms",
        )
    )
    parts.append(
        card(
            1058,
            208,
            208,
            76,
            "neon",
            "Neon PostgreSQL 16",
            "Auth · Matches · Coins",
            "Pooled + Unpooled TLS",
        )
    )
    parts.append(
        card(
            1058,
            302,
            208,
            92,
            "gcs",
            "GCS & External APIs",
            "24h Audio + TTS Offload",
            "OpenRouter · Soniox · VAPID",
        )
    )
    parts.append(
        card(
            1058,
            416,
            208,
            92,
            "gcp-fn",
            "Ops & Budget Guard",
            "Cloud Fn Gen 2 v3 (3-Ch)",
            "฿1,000 VM Stop · Dedupe",
            accent=EDGE_SAFETY,
            badge="CAP ฿1K",
        )
    )

    # --- INTER-ZONE HORIZONTAL ARROWS (strictly inside 40px column gutters — ZERO crossings!) ---
    # Zone 1 -> Zone 2
    parts.append(
        edge([(254, 153), (320, 153)], color=EDGE_CRIT, width=1.7, end_marker="arr-c")
    )
    parts.append(
        edge([(254, 249), (320, 249)], color=EDGE_SYNC, width=1.6, end_marker="arr-s")
    )
    parts.append(
        edge(
            [(254, 355), (320, 355)],
            color=EDGE_ASYNC,
            width=1.4,
            dashed=True,
            end_marker="arr-a",
        )
    )

    # Zone 2 <-> Zone 3 (Turn Queue & Result via Redis)
    parts.append(
        edge(
            [(546, 153), (614, 153)],
            color=EDGE_CRIT,
            width=1.7,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )
    parts.append(
        edge(
            [(546, 355), (580, 355), (580, 466), (614, 466)],
            color=EDGE_ASYNC,
            width=1.4,
            dashed=True,
            end_marker="arr-a",
        )
    )

    # Zone 3 <-> Zone 4 (State + AI APIs)
    parts.append(
        edge(
            [(988, 153), (1056, 153)],
            color=EDGE_CRIT,
            width=1.7,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )
    parts.append(
        edge(
            [(988, 258), (1024, 258), (1024, 348), (1056, 348)],
            color=EDGE_SYNC,
            width=1.5,
            end_marker="arr-s",
        )
    )

    # Async Ops rail cleanly BELOW all 4 zones (y=544) from Zone 2 -> Zone 4 Ops Card (ZERO crossings!)
    parts.append(
        edge(
            [(434, 528), (434, 544), (1162, 544), (1162, 510)],
            color=EDGE_ASYNC,
            width=1.5,
            dashed=True,
            end_marker="arr-a",
        )
    )
    parts.append(
        edge_pill(
            798,
            544,
            "Async Cloud Pub/Sub (game.ended · billing-alerts) → Ops Function",
            bg="#FFFFFF",
            fg="#475569",
            border="#CBD5E1",
        )
    )

    # --- SHARED MONOREPO FOUNDATION STRIP (packages/* + CI + Terraform) ---
    parts.append(
        '<rect x="20" y="564" width="1260" height="46" rx="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.1"/>'
    )
    parts.append(embed_color_icon("zod", 34, 577, 20))
    parts.append(embed_color_icon("pydantic", 58, 577, 20))
    parts.append(
        '<text x="88" y="591" class="f-leg">'
        '<tspan class="f-leg-b">Shared Monorepo Foundation (packages/*):</tspan> '
        "Zod ↔ Pydantic v2 · Lazy i18n · RLS CI Gate (26 migrations) · W3C traceparent · Terraform IaC · 11-Gate CI + k6 534 VU"
        "</text>"
    )

    # --- SEMANTIC LEGEND BAR (y = 622) ---
    parts.append(
        '<rect x="20" y="620" width="1260" height="34" rx="8" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>'
    )
    # Legend items
    parts.append(
        '<rect x="36" y="631" width="16" height="12" rx="3" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>'
    )
    parts.append('<text x="58" y="641" class="f-leg">Core Demo Engine</text>')

    parts.append(
        '<rect x="184" y="631" width="16" height="12" rx="3" fill="#FFFFFF" stroke="#DC2626" stroke-width="1.5"/>'
    )
    parts.append('<text x="206" y="641" class="f-leg">Safety / Budget Guard</text>')

    parts.append(
        '<rect x="352" y="631" width="16" height="12" rx="3" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="3,2"/>'
    )
    parts.append(
        '<text x="374" y="641" class="f-leg">EXT (Feature-Flagged Extension)</text>'
    )

    parts.append(
        f'<line x1="582" y1="637" x2="612" y2="637" stroke="{EDGE_CRIT}" stroke-width="2"/>'
    )
    parts.append('<text x="618" y="641" class="f-leg">Real-Time / Hot Path</text>')

    parts.append(
        f'<line x1="762" y1="637" x2="792" y2="637" stroke="{EDGE_ASYNC}" stroke-width="1.6" stroke-dasharray="4,3"/>'
    )
    parts.append('<text x="798" y="641" class="f-leg">Async / Extension Path</text>')

    parts.append(
        '<text x="1264" y="641" text-anchor="end" class="f-loc">C4 Level 2 · Container Architecture (v1.3.0)</text>'
    )

    return wrap_svg(
        1300,
        670,
        "Excuse Podium V3 Full-Repo Software and Engine Architecture",
        "\n  ".join(parts),
    )


# ==============================================================================
# 2. VIEW 2: HYBRID CLOUD DEPLOYMENT & NETWORK BOUNDARIES (C4 Deployment · 0 Crossings)
# ==============================================================================
def build_cloud_deployment() -> str:
    parts: list[str] = []

    # --- COL 1: CLASSROOM CLIENTS (x=20..226, w=206) ---
    parts.append(zone(20, 22, 206, 404, "ROOM R301", "Clients", Z_SLATE, icon="react"))
    parts.append(
        card(
            32,
            82,
            182,
            82,
            "monitor",
            "Host Projector",
            "1440×900 · Audio Stage",
            "SSE Listener",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            32,
            186,
            182,
            82,
            "smartphone",
            "Mobile Players",
            "3 Defendants + 30 Jury",
            "Mic / Text Fallback",
        )
    )
    parts.append(
        '<rect x="32" y="294" width="182" height="114" rx="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>'
    )
    parts.append('<text x="44" y="314" class="f-sec">EDGE CONSTRAINTS</text>')
    parts.append('<text x="44" y="336" class="f-sub">• No account for players</text>')
    parts.append('<text x="44" y="355" class="f-sub">• Single speaker on Host</text>')
    parts.append('<text x="44" y="374" class="f-sub">• Direct upload bypasses</text>')
    parts.append('<text x="52" y="389" class="f-sub">API memory (1 MB max)</text>')

    # --- COL 2: GOOGLE CLOUD PLATFORM (x=282..556, w=274) ---
    parts.append(
        zone(282, 22, 274, 404, "GOOGLE CLOUD", "asia-southeast1", Z_GCP, icon="gcp")
    )
    parts.append(
        card(
            296,
            82,
            234,
            82,
            "gcp-run",
            "Cloud Run API & Web",
            "Hono Node 24 · Prod 0..20",
            "Auto-Migrate · Secret Mgr · AR",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            296,
            186,
            234,
            82,
            "gcs",
            "Cloud Storage (GCS)",
            "Audio Clips & 3x TTS Offload",
            "24h Auto-Delete · Ops State",
        )
    )
    parts.append(
        card(
            296,
            300,
            234,
            108,
            "gcp-fn",
            "Pub/Sub + Ops Function v3",
            "Cloud Fn Gen 2 · Cloud Build CD",
            "฿1K Stop · 3-Ch Discord Dedupe",
            accent=EDGE_SAFETY,
            badge="CAP ฿1K",
        )
    )
    # Clean internal dashed route inside GCP (x=543, right of GCS — ZERO crossing!)
    parts.append(
        edge(
            [(530, 146), (544, 146), (544, 344), (532, 344)],
            color=EDGE_ASYNC,
            width=1.4,
            dashed=True,
            end_marker="arr-a",
            radius=6,
        )
    )

    # --- COL 3: MANAGED STATE & EXTERNAL APIS (x=612..874, w=262) ---
    parts.append(
        zone(
            612,
            22,
            262,
            264,
            "MANAGED STATE",
            "Singapore · TLS",
            Z_SLATE,
            icon="database",
        )
    )
    parts.append(
        card(
            626,
            82,
            234,
            82,
            "upstash",
            "Upstash Redis",
            "FSM · Lua Locks · Queue",
            "SSE Pub/Sub · No Eviction",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            626,
            186,
            234,
            82,
            "neon",
            "Neon PostgreSQL 16",
            "Pooled Runtime · Unpooled",
            "Auth · History · Coins · VIP",
        )
    )

    # External AI & Ops mini-zone cleanly below Managed State (y=302..426)
    parts.append(
        zone(
            612,
            300,
            262,
            126,
            "EXTERNAL AI & OPS",
            "Outbound HTTPS",
            Z_SLATE,
            icon="openrouter",
        )
    )
    parts.append(
        card(
            626,
            348,
            234,
            64,
            "claude",
            "OpenRouter · Soniox · Stripe",
            "Gemini/Claude · Live · Discord",
        )
    )

    # --- COL 4: PROXMOX VE PRIVATE CLOUD (x=930..1200, w=270) ---
    parts.append(
        zone(
            930,
            22,
            270,
            404,
            "PROXMOX VE",
            "Outbound-Only · 0 Port",
            Z_PROX,
            icon="proxmox",
        )
    )
    parts.append(
        card(
            944,
            82,
            242,
            82,
            "kubernetes",
            "K3s / Cloud Run Worker",
            "ep-worker-http 0..20 (OIDC Push)",
            "3x Parallel TTS · Circuit Breaker",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            944,
            186,
            242,
            82,
            "proxmox",
            "Local PG + vzdump DR",
            "Backup & Restore Drill",
            "Break-Even (>300–500/d)",
            dashed=True,
            badge="DR / PREM",
        )
    )
    parts.append(
        card(
            944,
            300,
            242,
            108,
            "terraform",
            "Terraform & FinOps",
            "4 Least-Privilege IAM SAs",
            "22:00 Nightly Stop · CDN/LB Flags",
            dashed=True,
            badge="IaC",
        )
    )

    # --- INTER-COLUMN CONNECTORS (MATHEMATICALLY ZERO CROSSINGS!) ---
    # 1. Host Projector <-> Cloud Run (straight y=118)
    parts.append(
        edge(
            [(214, 118), (294, 118)],
            color=EDGE_CRIT,
            width=1.8,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )
    parts.append(
        edge_pill(254, 101, "HTTPS · SSE", bg=EDGE_CRIT, fg="#FFFFFF", border="")
    )

    # 2. Mobile -> Cloud Run (exits upper-right of Mobile y=206 -> elbows UP in gutter x=254 -> enters Cloud Run y=142)
    parts.append(
        edge(
            [(214, 206), (254, 206), (254, 142), (294, 142)],
            color=EDGE_SYNC,
            width=1.6,
            end_marker="arr-s",
        )
    )

    # 3. Mobile -> Cloud Storage (straight y=238 — never touches #2!)
    parts.append(
        edge(
            [(214, 238), (294, 238)],
            color=EDGE_SAFETY,
            width=1.6,
            dashed=True,
            end_marker="arr-r",
        )
    )
    parts.append(
        edge_pill(254, 257, "Signed PUT", bg="#FEF2F2", fg="#DC2626", border="#FECACA")
    )

    # 4. Cloud Run <-> Upstash Redis (straight y=118)
    parts.append(
        edge(
            [(530, 118), (624, 118)],
            color=EDGE_CRIT,
            width=1.8,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )
    parts.append(
        edge_pill(584, 101, "TLS <10ms", bg=EDGE_CRIT, fg="#FFFFFF", border="")
    )

    # 5. Cloud Run -> Neon Postgres (exits Cloud Run y=136 -> elbows in Col 2-3 gutter x=584 -> enters Neon y=227)
    parts.append(
        edge(
            [(530, 136), (584, 136), (584, 227), (624, 227)],
            color=EDGE_SYNC,
            width=1.6,
            end_marker="arr-s",
        )
    )

    # 6. Pub/Sub Ops Fn -> External Discord (straight horizontal dashed y=378)
    parts.append(
        edge(
            [(530, 378), (624, 378)],
            color=EDGE_ASYNC,
            width=1.5,
            dashed=True,
            end_marker="arr-a",
        )
    )
    parts.append(
        edge_pill(584, 396, "Alerts", bg="#FFFFFF", fg="#475569", border="#CBD5E1")
    )

    # 7. Upstash Redis <-> K3s Worker (straight y=123 · Outbound Pull!)
    parts.append(
        edge(
            [(860, 123), (942, 123)],
            color=EDGE_CRIT,
            width=1.8,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )
    parts.append(edge_pill(902, 104, "Outbound", bg="#0F172A", fg="#FFFFFF", border=""))

    # 8. K3s Worker -> External AI (exits left of K3s y=144 -> drops in Col 3-4 gutter x=902 -> enters right of External y=378!)
    parts.append(
        edge(
            [(944, 144), (902, 144), (902, 378), (862, 378)],
            color=EDGE_SYNC,
            width=1.6,
            end_marker="arr-s",
        )
    )

    # --- TRUST BOUNDARY & SECURITY FOOTER BAR ---
    parts.append(
        '<rect x="20" y="446" width="1180" height="52" rx="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.1"/>'
    )
    parts.append(embed_color_icon("shield", 34, 462, 20))
    parts.append(
        '<text x="62" y="468" class="f-leg">'
        '<tspan class="f-leg-b">Network &amp; Security Boundaries:</tspan> '
        "Inbound HTTPS only on Cloud Run GFE · Zero Inbound Ports on Proxmox · Direct Signed PUT to GCS (24h PDPA Auto-Delete)"
        "</text>"
    )
    parts.append(
        '<text x="62" y="485" class="f-sub2">'
        "4 Least-Privilege IAM SAs (API / Worker / Ops / CloudBuild) · Auto-Migrate Job · Env-Configured Datastore Failover · Optional CDN/LB Flags"
        "</text>"
    )
    parts.append(
        '<text x="1184" y="476" text-anchor="end" class="f-loc">C4 Deployment View · Hybrid Topology</text>'
    )

    return wrap_svg(
        1220,
        514,
        "Excuse Podium V3 Hybrid Cloud Deployment and Network Topology",
        "\n  ".join(parts),
    )


# ==============================================================================
# 3. OVERLAPPED PIPELINE TIMELINE + STYLE B CONCURRENCY CARDS
# ==============================================================================
def build_concurrency_pipeline() -> str:
    parts: list[str] = []

    # --- TOP PANEL: OVERLAPPED TIMELINE ---
    parts.append(
        zone(
            20,
            18,
            1160,
            198,
            "A. OVERLAPPED AUDIO-REPLAY & SCORING PIPELINE (LATENCY HIDING)",
            "Showtime Stage",
            Z_SLATE,
            icon="clock",
        )
    )

    parts.append('<text x="42" y="98" class="f-title">Host Projector</text>')
    parts.append('<text x="42" y="113" class="f-sub">Audio &amp; Verdict</text>')
    parts.append('<text x="42" y="158" class="f-title">Python Worker</text>')
    parts.append('<text x="42" y="173" class="f-sub">Hidden Compute</text>')

    # Time Guides
    for x, lbl, is_crit in [
        (196, "0s", False),
        (304, "5s", False),
        (522, "15s (No Wait)", True),
        (654, "21s", False),
        (982, "36s (No Wait)", True),
        (1114, "42s", False),
    ]:
        col = EDGE_SAFETY if is_crit else "#CBD5E1"
        sw = "1.7" if is_crit else "1"
        parts.append(
            f'<line x1="{x}" y1="74" x2="{x}" y2="202" stroke="{col}" stroke-width="{sw}" stroke-dasharray="3,3"/>'
        )
        cls = "f-bar-d" if is_crit else "f-sub2"
        parts.append(
            f'<text x="{x}" y="70" text-anchor="middle" class="{cls}">{lbl}</text>'
        )

    # Host Track
    parts.append('<rect x="196" y="84" width="324" height="36" rx="8" fill="#0F172A"/>')
    parts.append(
        '<text x="358" y="106" text-anchor="middle" class="f-bar-w">D1 Voice Replay (15s) + Live CAP! Votes</text>'
    )

    parts.append(
        f'<rect x="524" y="84" width="128" height="36" rx="8" fill="{EDGE_CRIT}"/>'
    )
    parts.append(
        '<text x="588" y="106" text-anchor="middle" class="f-bar-w">D1 Verdict (6s)</text>'
    )

    parts.append('<rect x="656" y="84" width="324" height="36" rx="8" fill="#0F172A"/>')
    parts.append(
        '<text x="818" y="106" text-anchor="middle" class="f-bar-w">D2 Voice Replay (15s)</text>'
    )

    parts.append(
        f'<rect x="984" y="84" width="128" height="36" rx="8" fill="{EDGE_CRIT}"/>'
    )
    parts.append(
        '<text x="1048" y="106" text-anchor="middle" class="f-bar-w">D2 Verdict (6s)</text>'
    )

    # Worker Track
    parts.append('<rect x="196" y="136" width="38" height="28" rx="6" fill="#475569"/>')
    parts.append('<text x="215" y="154" text-anchor="middle" class="f-pill">STT</text>')

    parts.append(
        f'<rect x="238" y="136" width="108" height="28" rx="6" fill="{EDGE_CRIT}"/>'
    )
    parts.append(
        '<text x="292" y="154" text-anchor="middle" class="f-pill">3x LLM (~2.0s)</text>'
    )

    parts.append(
        '<rect x="238" y="168" width="108" height="21" rx="5" fill="#7C3AED"/>'
    )
    parts.append(
        '<text x="292" y="182" text-anchor="middle" class="f-pill">M_det (&lt;5ms)</text>'
    )

    parts.append('<rect x="350" y="136" width="76" height="28" rx="6" fill="#0F172A"/>')
    parts.append(
        '<text x="388" y="154" text-anchor="middle" class="f-pill">3x TTS (~1.4s)</text>'
    )

    parts.append(
        '<rect x="430" y="136" width="88" height="53" rx="8" fill="#FFFFFF" stroke="#64748B" stroke-width="1.3" stroke-dasharray="4,3"/>'
    )
    parts.append(
        '<text x="474" y="159" text-anchor="middle" class="f-bar-d">Cached Ready</text>'
    )
    parts.append(
        '<text x="474" y="175" text-anchor="middle" class="f-sub2">~10.0s Margin</text>'
    )

    parts.append(
        '<rect x="534" y="140" width="214" height="36" rx="8" fill="#334155"/>'
    )
    parts.append(
        '<text x="641" y="162" text-anchor="middle" class="f-bar-w">Pre-Score D2 (Ready Early)</text>'
    )
    parts.append(
        '<rect x="760" y="140" width="214" height="36" rx="8" fill="#475569"/>'
    )
    parts.append(
        '<text x="867" y="162" text-anchor="middle" class="f-bar-w">Pre-Score D3 (Ready Early)</text>'
    )

    # --- BOTTOM PANEL: STYLE B FORK-JOIN WORKER CONCURRENCY ---
    parts.append(
        zone(
            20,
            232,
            1160,
            260,
            "B. WORKER CONCURRENCY MODEL (I/O THREADPOOL VS CPU PROCESSPOOL)",
            "Python 3.12 · GIL Isolation",
            Z_PROX,
            icon="python",
        )
    )

    parts.append(
        card(42, 344, 174, 76, "upstash", "Redis Queue", "Lua Owner Lock", "Idempotent")
    )
    parts.append(
        card(
            294,
            286,
            206,
            76,
            "openrouter",
            "ThreadPool (x3)",
            "I/O-Bound 3x LLM",
            "4.5s Shared Deadline",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            294,
            396,
            206,
            76,
            "cpu",
            "ProcessPool (x2)",
            "CPU Thai M_det + Score",
            "Bypasses Python GIL",
            accent="#7C3AED",
        )
    )
    parts.append(
        card(
            580,
            344,
            182,
            76,
            "shield",
            "Schema & Clamp",
            "[-30,+30] · -3.0 Pen",
            "PG Moderation",
            accent=EDGE_SAFETY,
        )
    )
    parts.append(
        card(
            788,
            344,
            176,
            76,
            "volume",
            "3x Parallel TTS",
            "ThreadPool · Soniox v2",
            "All 3 Judges · GCS",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            990,
            344,
            170,
            76,
            "radio",
            "SSE Broadcast",
            "1 Sub / Instance",
            "Snapshot + seq",
            accent=EDGE_CRIT,
        )
    )

    # Rounded Orthogonal Fork-Join Edges (ZERO crossings!)
    parts.append(
        edge(
            [(216, 382), (254, 382), (254, 324), (292, 324)],
            color=EDGE_CRIT,
            width=1.8,
            end_marker="arr-c",
        )
    )
    parts.append(
        edge(
            [(254, 382), (254, 434), (292, 434)],
            color="#7C3AED",
            width=1.8,
            end_marker="arr-s",
        )
    )
    parts.append(edge_pill(254, 382, "Fork", bg="#0F172A", fg="#FFFFFF", border=""))

    parts.append(
        edge(
            [(500, 324), (540, 324), (540, 382), (578, 382)],
            color=EDGE_CRIT,
            width=1.8,
            end_marker="arr-c",
        )
    )
    parts.append(
        edge(
            [(500, 434), (540, 434), (540, 382)],
            color="#7C3AED",
            width=1.8,
            end_marker="",
        )
    )
    parts.append(edge_pill(540, 382, "Join", bg="#0F172A", fg="#FFFFFF", border=""))

    parts.append(
        edge([(762, 382), (786, 382)], color=EDGE_SYNC, width=1.6, end_marker="arr-s")
    )
    parts.append(
        edge([(964, 382), (988, 382)], color=EDGE_CRIT, width=1.8, end_marker="arr-c")
    )

    return wrap_svg(
        1200,
        510,
        "Overlapped Audio-Replay Pipeline and Python Worker Concurrency Model",
        "\n  ".join(parts),
    )


# ==============================================================================
# 4. EMPIRICAL EXPERIMENT: TAILSCALE GVISOR SIDECAR VS MANAGED FAILOVER (Style B)
# ==============================================================================
def build_tailscale_experiment() -> str:
    parts: list[str] = []

    # Left: Empirical Bar Chart
    parts.append(
        zone(
            20,
            20,
            540,
            412,
            "MEASURED BENCHMARK (20x /readyz ON GCP CLOUD RUN)",
            "asia-southeast1",
            Z_SLATE,
            icon="gcp-run",
        )
    )
    parts.append(
        '<text x="42" y="84" class="f-hdr">Success Rate by Payload Size over gVisor Tailscale</text>'
    )

    # Bar 1: Postgres < 200 B (20/20 = 100%)
    parts.append(
        '<text x="42" y="128" class="f-title">PostgreSQL SELECT 1  (&lt; 200 B · Single Packet)</text>'
    )
    parts.append('<rect x="42" y="138" width="494" height="38" rx="8" fill="#E2E8F0"/>')
    parts.append('<rect x="42" y="138" width="494" height="38" rx="8" fill="#0F172A"/>')
    parts.append('<text x="58" y="161" class="f-bar-w">20 / 20 Passed (100%)</text>')
    parts.append(
        '<text x="520" y="161" text-anchor="end" class="f-bar-w">p95 = 83–103 ms</text>'
    )

    # Bar 2: Redis INFO 5,726 B (0/20 = 0%)
    parts.append(
        '<text x="42" y="216" class="f-title">Redis INFO  (5,726 B · Multi-Packet Burst)</text>'
    )
    parts.append(
        '<rect x="42" y="226" width="494" height="38" rx="8" fill="#FEF2F2" stroke="#DC2626" stroke-width="1.2"/>'
    )
    parts.append(
        f'<rect x="42" y="226" width="22" height="38" rx="6" fill="{EDGE_SAFETY}"/>'
    )
    parts.append(
        '<text x="76" y="249" class="f-title" fill="#DC2626">0 / 20 Passed (HTTP 503 · ioredis 3s Timeout)</text>'
    )

    # Root Cause Summary Card
    parts.append(
        '<rect x="42" y="290" width="494" height="122" rx="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.2"/>'
    )
    parts.append(
        f'<rect x="42" y="298" width="3.5" height="106" rx="1.75" fill="{EDGE_SAFETY}"/>'
    )
    parts.append(
        '<text x="60" y="316" class="f-title">Root Cause (gVisor Userspace Netstack)</text>'
    )
    parts.append(
        '<text x="60" y="340" class="f-sub">• tailscaled rebinding every ~22s (magicsock netcheck send error)</text>'
    )
    parts.append(
        '<text x="60" y="361" class="f-sub">• IPv6 MTU 1360 retransmission asymmetry: tx 391,432 / rx 42,808</text>'
    )
    parts.append(
        '<text x="60" y="382" class="f-sub">• Real room snapshots (~5 KB) match INFO size → unsafe for live demo</text>'
    )

    # Right: Style B Architectural Decision
    parts.append(
        zone(
            584,
            20,
            576,
            412,
            "ARCHITECTURAL DECISION: ENV-CONFIGURED FAILOVER",
            "No Code Changes",
            Z_GCP,
            icon="gcp",
        )
    )

    # Top: Rejected Path (Muted Dashed Cards)
    parts.append(
        card(
            604,
            78,
            162,
            66,
            "gcp-run",
            "Cloud Run",
            "Sidecar Setup",
            dashed=True,
            muted=True,
        )
    )
    parts.append(
        card(
            792,
            78,
            162,
            66,
            "tailscale",
            "Tailscale",
            "gVisor MTU Drop",
            dashed=True,
            muted=True,
            badge="REPLACED",
        )
    )
    parts.append(
        card(
            980,
            78,
            162,
            66,
            "proxmox",
            "Local DB/Redis",
            "Inbound Tunnel",
            dashed=True,
            muted=True,
        )
    )
    parts.append(
        edge(
            [(766, 111), (790, 111)],
            color=EDGE_ASYNC,
            width=1.5,
            dashed=True,
            end_marker="arr-a",
        )
    )
    parts.append(
        edge(
            [(954, 111), (978, 111)],
            color=EDGE_ASYNC,
            width=1.5,
            dashed=True,
            end_marker="arr-a",
        )
    )

    # Clean Divider
    parts.append(
        '<line x1="604" y1="184" x2="1142" y2="184" stroke="#BFDBFE" stroke-width="1.2"/>'
    )
    parts.append(
        edge_pill(
            873,
            184,
            "Active Production Topology (Env Switch Only)",
            bg=EDGE_CRIT,
            fg="#FFFFFF",
            border="",
        )
    )

    # Bottom: Active Full-Color Production Cards (Zero crossings!)
    parts.append(
        card(
            604,
            272,
            164,
            74,
            "gcp-run",
            "Cloud Run",
            "Single Container",
            "Built-in GFE",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            800,
            218,
            168,
            70,
            "upstash",
            "Upstash Redis",
            "Singapore · TLS",
            "Hot Path <10ms",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(800, 326, 168, 70, "neon", "Neon Postgres", "PostgreSQL 16", "Pooled TLS")
    )
    parts.append(
        card(
            996,
            272,
            148,
            74,
            "proxmox",
            "Proxmox K3s",
            "Worker Only",
            "Outbound Pull",
            accent="#EA580C",
        )
    )

    parts.append(
        edge(
            [(768, 298), (784, 298), (784, 253), (798, 253)],
            color=EDGE_CRIT,
            width=1.8,
            end_marker="arr-c",
            radius=6,
        )
    )
    parts.append(
        edge(
            [(768, 320), (784, 320), (784, 361), (798, 361)],
            color=EDGE_SYNC,
            width=1.6,
            end_marker="arr-s",
            radius=6,
        )
    )
    parts.append(
        edge(
            [(968, 253), (982, 253), (982, 309), (994, 309)],
            color=EDGE_CRIT,
            width=1.8,
            start_marker="arr-c",
            end_marker="arr-c",
            radius=6,
        )
    )

    return wrap_svg(
        1180,
        452,
        "Empirical Cloud Run Tailscale Benchmark and Failover Decision",
        "\n  ".join(parts),
    )


# ==============================================================================
# 5. HORIZONTAL 5-STEP SECURITY PIPELINE (Style B Elevated Cards)
# ==============================================================================
def build_security_flow() -> str:
    parts: list[str] = []
    parts.append(
        zone(
            20,
            16,
            1160,
            174,
            "DEFENSE-IN-DEPTH PIPELINE FOR PUBLIC ROOM INPUTS",
            "Untrusted Mic / Text → Stage",
            Z_SLATE,
            icon="shield",
        )
    )

    steps = [
        ("lock", "1. Edge Auth", "HMAC · Rate Limit", "Redis Revocation", EDGE_CRIT),
        ("shield", "2. Nonce Guard", "Data != Prompt", "600ch + NFKC", EDGE_SAFETY),
        ("cpu", "3. Score Clamp", "[-30,+30] · No Tools", "Code Runs M_det", "#7C3AED"),
        ("bell", "4. Output Filter", "PG Blocklist", "Host Mute (M/K)", "#D97706"),
        ("trash", "5. 24h Delete", "GCS Lifecycle TTL", "PDPA Compliance", "#475569"),
    ]
    labels = ["Validate", "XML Tag", "-3.0 Pen", "Cleanup"]

    xs = [36, 272, 508, 744, 980]
    cw = 182
    for i, (ic, t, s1, s2, acc) in enumerate(steps):
        parts.append(card(xs[i], 76, cw, 88, ic, t, s1, s2, accent=acc))
    for i in range(len(steps) - 1):
        x1 = xs[i] + cw
        x2 = xs[i + 1] - 2
        parts.append(
            edge([(x1, 124), (x2, 124)], color=EDGE_SYNC, width=1.7, end_marker="arr-s")
        )
        parts.append(
            edge_pill(
                (x1 + x2) / 2,
                102,
                labels[i],
                bg="#FFFFFF",
                fg="#334155",
                border="#CBD5E1",
            )
        )

    # Infrastructure Hygiene Footer Strip
    parts.append(
        '<rect x="20" y="204" width="1160" height="44" rx="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.1"/>'
    )
    parts.append(embed_color_icon("terraform", 34, 216, 20))
    parts.append(embed_color_icon("gcp", 60, 216, 20))
    parts.append(
        '<text x="90" y="230" class="f-leg">'
        '<tspan class="f-leg-b">Infrastructure Hygiene:</tspan> '
        "4 Least-Privilege IAM Service Accounts · FORCE RLS CI Gate (26 migrations) · Secret Manager (VAPID) · Strict CSP · Trivy 0/0"
        "</text>"
    )

    return wrap_svg(
        1200, 264, "Five-Layer Defense-in-Depth Security Pipeline", "\n  ".join(parts)
    )


# ==============================================================================
# 6. COST BREAK-EVEN CURVE + 4-TIER FINOPS GUARDRAILS (Style B)
# ==============================================================================
def build_cost_breakeven() -> str:
    parts: list[str] = []

    # Left: Clean Break-Even Line Chart
    parts.append(
        zone(
            20,
            20,
            560,
            404,
            "INFRASTRUCTURE COST BREAK-EVEN ANALYSIS",
            "THB / Month",
            Z_SLATE,
            icon="coins",
        )
    )

    ox, oy, gw, gh = 86, 344, 454, 250
    for val, lbl in [(0, "0"), (5, "5k"), (10, "10k"), (15, "15k"), (20, "20k")]:
        y = oy - (val / 21.0) * gh
        if val > 0:
            parts.append(
                f'<line x1="{ox}" y1="{y:.1f}" x2="{ox + gw}" y2="{y:.1f}" stroke="#E2E8F0" stroke-width="1" stroke-dasharray="3,3"/>'
            )
        parts.append(
            f'<text x="{ox - 10}" y="{y + 4:.1f}" text-anchor="end" class="f-sub2">{lbl}</text>'
        )

    for rooms, lbl in [
        (0, "0"),
        (500, "500"),
        (1000, "1,000"),
        (1500, "1,500"),
        (2000, "2,000"),
    ]:
        x = ox + (rooms / 2000.0) * gw
        parts.append(
            f'<text x="{x:.1f}" y="{oy + 18}" text-anchor="middle" class="f-sub2">{lbl}</text>'
        )
    parts.append(
        f'<text x="{ox + gw / 2:.1f}" y="{oy + 40}" text-anchor="middle" class="f-sub">Daily Active Rooms (rooms / day)</text>'
    )

    parts.append(
        f'<line x1="{ox}" y1="{oy - gh - 6}" x2="{ox}" y2="{oy}" stroke="#334155" stroke-width="1.4"/>'
    )
    parts.append(
        f'<line x1="{ox}" y1="{oy}" x2="{ox + gw}" y2="{oy}" stroke="#334155" stroke-width="1.4"/>'
    )

    # Curves
    parts.append(
        f'<path d="M {ox} {oy - 2} C {ox + 56} {oy - 4}, {ox + 100} {oy - 44}, {ox + 172} {oy - 104} '
        f'S {ox + 335} {oy - 196}, {ox + 444} {oy - 230}" '
        f'stroke="{EDGE_SAFETY}" stroke-width="3" fill="none" stroke-linecap="round"/>'
    )
    parts.append(
        f'<path d="M {ox} {oy - 30} L {ox + 444} {oy - 48}" '
        f'stroke="{EDGE_CRIT}" stroke-width="2.8" fill="none" stroke-linecap="round"/>'
    )

    bx, by = ox + 88, oy - 34
    parts.append(
        f'<line x1="{bx}" y1="{by - 8}" x2="{bx}" y2="{by - 104}" stroke="#64748B" stroke-width="1.2" stroke-dasharray="3,3"/>'
    )
    parts.append(
        f'<circle cx="{bx}" cy="{by}" r="6" fill="{EDGE_SAFETY}" stroke="#FFFFFF" stroke-width="2.2"/>'
    )
    parts.append(
        f'<rect x="{bx - 64}" y="{by - 150}" width="184" height="46" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.1"/>'
    )
    parts.append(
        f'<text x="{bx + 28}" y="{by - 130}" text-anchor="middle" class="f-title">Break-Even (~300–500/d)</text>'
    )
    parts.append(
        f'<text x="{bx + 28}" y="{by - 114}" text-anchor="middle" class="f-sub2">Left: Serverless · Right: Hybrid</text>'
    )

    parts.append(
        f'<text x="{ox + 232}" y="{oy - 226}" class="f-title" fill="{EDGE_SAFETY}">Managed Cloud</text>'
    )
    parts.append(
        f'<text x="{ox + 232}" y="{oy - 211}" class="f-sub2">Cloud SQL + Redis + NAT</text>'
    )
    parts.append(
        f'<text x="{ox + 322}" y="{oy - 72}" class="f-title" fill="{EDGE_CRIT}">Hybrid On-Premises</text>'
    )
    parts.append(
        f'<text x="{ox + 322}" y="{oy - 57}" class="f-sub2">Fixed Bare-Metal / VM</text>'
    )

    # Right: 4-Tier Cost Optimization (Style B Elevated Cards)
    parts.append(
        zone(
            604,
            20,
            556,
            404,
            "4-TIER COST OPTIMIZATION & BUDGET CONTROLS",
            "Hard Cap <= ฿1,000",
            Z_GCP,
            icon="terraform",
        )
    )

    tiers = [
        (
            "python",
            "T0 · Local Deterministic Logic",
            "FSM · Thai M_det · Stock Fallbacks",
            "฿0",
            "#0F172A",
        ),
        (
            "upstash",
            "T1 · Datastore Tier (Env Switch)",
            "Free Serverless / On-Premises PG",
            "฿0 Idle",
            "#047857",
        ),
        (
            "gcp-run",
            "T2 · Stateless Edge Compute",
            "Cloud Run 0..20 · Built-in GFE (No GLB)",
            "-฿630/mo",
            EDGE_CRIT,
        ),
        (
            "openrouter",
            "T3 · Targeted AI & Voice Calls",
            "3x Flash-Lite · 3x Parallel TTS + Solo Cache",
            "$0 Solo TTS",
            EDGE_SAFETY,
        ),
    ]
    for i, (ic, t, s, metric, badge_col) in enumerate(tiers):
        cy = 72 + i * 68
        parts.append(card(622, cy, 520, 58, ic, t, s, accent=badge_col))
        # Right metric pill
        pw = 86
        px = 622 + 520 - pw - 12
        parts.append(
            f'<rect x="{px}" y="{cy + 18}" width="{pw}" height="22" rx="11" fill="{badge_col}"/>'
        )
        parts.append(
            f'<text x="{px + pw / 2}" y="{cy + 32.5}" text-anchor="middle" class="f-pill">{html.escape(metric)}</text>'
        )

    # Bottom Dark Automated Guardrails Card
    parts.append(
        '<rect x="622" y="352" width="520" height="56" rx="10" fill="#0F172A"/>'
    )
    parts.append(embed_color_icon("gcp-fn", 638, 369, 22))
    parts.append(
        '<text x="670" y="376" class="f-bar-w">Automated Budget Guardrails (Terraform + Cloud Function + CI)</text>'
    )
    parts.append(
        '<text x="670" y="394" class="f-sub-w">22:00 Nightly Stop · ฿1,000 Kill-Switch · GCS Dedupe · Mock AI in CI</text>'
    )

    return wrap_svg(
        1180,
        444,
        "Infrastructure Cost Break-Even Curve and Four-Tier Budget Controls",
        "\n  ".join(parts),
    )


# ==============================================================================
# 7. C4 LEVEL 1: SYSTEM CONTEXT & HIGH-LEVEL SYSTEM DESIGN OVERVIEW (0 Crossings)
# ==============================================================================
def build_system_context() -> str:
    parts: list[str] = []

    # --- LEFT COLUMN: USERS & ACTORS (x=20..274, w=254, y=20..412) ---
    parts.append(
        zone(
            20,
            20,
            254,
            392,
            "ACTORS",
            "Zero-Install Web",
            Z_SLATE,
            icon="react",
        )
    )
    parts.append(
        card(
            34,
            78,
            226,
            88,
            "monitor",
            "Host / Lecturer",
            "1440×900 Stage · Google OAuth",
            "Room Control · Single Audio Mixer",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            34,
            190,
            226,
            88,
            "smartphone",
            "Defendants & Audience",
            "3 Speakers + 30–5,000+ Jury",
            "4-Char Code · 15s Mic · Vote & Cards",
        )
    )
    parts.append(
        card(
            34,
            302,
            226,
            88,
            "discord",
            "Operators & On-Call",
            "3-Channel Discord · Web Push",
            "Alerts · Deploys · Trust & Safety",
            accent=EDGE_SAFETY,
        )
    )

    # --- CENTER HERO ZONE: EXCUSE PODIUM V3 PLATFORM (x=358..862, w=504, y=20..412) ---
    parts.append(
        zone(
            358,
            20,
            504,
            392,
            "EXCUSE PODIUM V3 PLATFORM",
            "Hybrid Cloud · v1.3.0",
            Z_GCP,
            icon="gcp",
        )
    )
    # 2x2 Core Capability Grid inside Platform
    parts.append(
        card(
            374,
            78,
            224,
            96,
            "gcp-run",
            "Edge Web & API Plane",
            "React 19 · Hono Node 24 (0..20)",
            "1-Sub SSE · Lua Locks · Canonical URL",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            622,
            78,
            224,
            96,
            "python",
            "Parallel AI & Voice Engine",
            "3x LLM · 3x Parallel TTS · M_det",
            "HTTP Push 0..20 · Circuit Breaker",
            accent="#EA580C",
        )
    )
    parts.append(
        card(
            374,
            210,
            224,
            96,
            "database",
            "State, Data & Media",
            "Upstash Redis · Neon PG 16",
            "FORCE RLS · GCS 24h Offload",
        )
    )
    parts.append(
        card(
            622,
            210,
            224,
            96,
            "gcp-fn",
            "CI/CD & Ops Automation",
            "Cloud Build · Migrate · Canary",
            "Pub/Sub + Ops Fn v3 · ฿1K Stop",
            accent=EDGE_SAFETY,
        )
    )

    # Clean internal Platform connectors (strictly in 24px / 36px internal gutters — ZERO crossings!)
    parts.append(
        edge(
            [(598, 126), (620, 126)],
            color=EDGE_CRIT,
            width=1.7,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )
    parts.append(
        edge(
            [(486, 174), (486, 208)],
            color=EDGE_SYNC,
            width=1.6,
            start_marker="arr-s",
            end_marker="arr-s",
        )
    )
    parts.append(
        edge(
            [(734, 174), (734, 192), (566, 192), (566, 208)],
            color=EDGE_SYNC,
            width=1.5,
            end_marker="arr-s",
            radius=6,
        )
    )
    parts.append(
        edge(
            [(598, 258), (620, 258)],
            color=EDGE_ASYNC,
            width=1.5,
            dashed=True,
            end_marker="arr-a",
        )
    )

    # Platform bottom summary strip
    parts.append(
        '<rect x="374" y="328" width="472" height="62" rx="10" fill="#FFFFFF" stroke="#BFDBFE" stroke-width="1.1"/>'
    )
    parts.append(embed_color_icon("shield", 388, 349, 20))
    parts.append(
        '<text x="416" y="354" class="f-title">Server-Authoritative Design · Zero-Trust Boundaries</text>'
    )
    parts.append(
        '<text x="416" y="372" class="f-sub2">4 Least-Privilege SAs · Nonce AI Guard · 26-Migration RLS Gate · W3C traceparent</text>'
    )

    # --- RIGHT COLUMN: EXTERNAL SYSTEMS (x=946..1200, w=254, y=20..412) ---
    parts.append(
        zone(
            946,
            20,
            254,
            392,
            "EXTERNAL APIS",
            "Managed SaaS",
            Z_SLATE,
            icon="openrouter",
        )
    )
    parts.append(
        card(
            960,
            78,
            226,
            88,
            "openrouter",
            "AI & Voice Providers",
            "OpenRouter · Google · Soniox",
            "4-Tier LLM Failover · STT & TTS",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            960,
            190,
            226,
            88,
            "stripe",
            "Payments & Identity",
            "Stripe Live (PromptPay · USD)",
            "Google OAuth 2.0 · Web Push VAPID",
        )
    )
    parts.append(
        card(
            960,
            302,
            226,
            88,
            "radio",
            "Live Audio & Delivery",
            "LiveKit Cloud SFU · LL-HLS Stage",
            "Outbound WSS · Feature-Flagged",
            dashed=True,
            badge="EXT",
        )
    )

    # --- INTER-COLUMN CONNECTORS (84px gutters — MATHEMATICALLY ZERO CROSSINGS!) ---
    # Left <-> Center
    parts.append(
        edge(
            [(260, 122), (372, 122)],
            color=EDGE_CRIT,
            width=1.8,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )
    parts.append(
        edge_pill(316, 102, "HTTPS · SSE", bg=EDGE_CRIT, fg="#FFFFFF", border="")
    )

    parts.append(
        edge(
            [(260, 234), (316, 234), (316, 150), (372, 150)],
            color=EDGE_SYNC,
            width=1.6,
            end_marker="arr-s",
        )
    )
    parts.append(
        edge(
            [(260, 254), (372, 254)],
            color=EDGE_SAFETY,
            width=1.5,
            dashed=True,
            end_marker="arr-r",
        )
    )
    parts.append(
        edge_pill(316, 272, "Signed PUT", bg="#FEF2F2", fg="#DC2626", border="#FECACA")
    )

    # Ops Alerts cleanly from Platform Zone Boundary -> Left Operators
    parts.append(
        edge(
            [(358, 346), (262, 346)],
            color=EDGE_ASYNC,
            width=1.6,
            dashed=True,
            end_marker="arr-a",
        )
    )
    parts.append(
        edge_pill(310, 368, "Webhooks", bg="#FFFFFF", fg="#475569", border="#CBD5E1")
    )

    # Center <-> Right (connected cleanly to Platform Zone Boundary / AI Engine)
    parts.append(
        edge(
            [(846, 122), (958, 122)],
            color=EDGE_CRIT,
            width=1.8,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )
    parts.append(
        edge_pill(904, 102, "4-Tier AI", bg=EDGE_CRIT, fg="#FFFFFF", border="")
    )

    parts.append(
        edge(
            [(862, 234), (958, 234)],
            color=EDGE_SYNC,
            width=1.6,
            start_marker="arr-s",
            end_marker="arr-s",
        )
    )
    parts.append(
        edge_pill(
            910, 212, "Stripe · Auth", bg="#FFFFFF", fg="#334155", border="#CBD5E1"
        )
    )

    parts.append(
        edge(
            [(862, 346), (958, 346)],
            color=EDGE_ASYNC,
            width=1.5,
            dashed=True,
            end_marker="arr-a",
        )
    )
    parts.append(
        edge_pill(
            910, 368, "Outbound WSS", bg="#FFFFFF", fg="#475569", border="#CBD5E1"
        )
    )

    # --- FOOTER VERIFICATION BAR ---
    parts.append(
        '<rect x="20" y="428" width="1180" height="38" rx="9" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>'
    )
    parts.append(embed_color_icon("k6", 34, 437, 20))
    parts.append(
        '<text x="62" y="451" class="f-leg">'
        '<tspan class="f-leg-b">Verified Production Benchmarks (v1.3.0):</tspan> '
        "k6 534 VU (0.00% 5xx) · 30 VU p95 186.9 ms · Worker Push 0→7 Auto-Scale · Trivy 0/0"
        "</text>"
    )
    parts.append(
        '<text x="1184" y="451" text-anchor="end" class="f-loc">C4 Level 1 · System Context</text>'
    )

    return wrap_svg(
        1220,
        482,
        "Excuse Podium V3 C4 Level 1 System Context and High-Level Architecture Overview",
        "\n  ".join(parts),
    )


# ==============================================================================
# 8. ZERO-DOWNTIME CI/CD, AUTO-MIGRATE & 3-CHANNEL OPS PIPELINE (0 Crossings)
# ==============================================================================
def build_cicd_ops_pipeline() -> str:
    parts: list[str] = []

    # --- TOP LANE: ZERO-DOWNTIME CI/CD RELEASE PIPELINE (y=18..236, h=218, w=1280) ---
    parts.append(
        zone(
            20,
            18,
            1280,
            218,
            "A. ZERO-DOWNTIME CI/CD & RELEASE PIPELINE (STAGING ON DEV · PRODUCTION ON TAG v*)",
            "Cloud Build 2nd-Gen · Artifact Registry",
            Z_GCP,
            icon="docker",
        )
    )

    ci_steps = [
        (
            "shield",
            "1. Local CI (11 Gates)",
            "Biome · TSC · Vitest · Pytest",
            "FORCE RLS Gate · Gitleaks",
            "#0F172A",
        ),
        (
            "docker",
            "2. Cloud Build & AR",
            "Multi-Stage Alpine Non-Root",
            "Trivy 0/0 · AR Cleanup",
            EDGE_CRIT,
        ),
        (
            "neon",
            "3. Auto-Migrate Job",
            "Cloud Run Job (sa-ep-api)",
            "26 SQL Migrations · Safe",
            "#047857",
        ),
        (
            "gcp-run",
            "4. Canary Smoke Gate",
            "No-Traffic Revision Tag",
            "/readyz · API · Web Check",
            "#D97706",
        ),
        (
            "gcp",
            "5. Live Traffic Shift",
            "Stg (0..6) · Prod (0..20)",
            "Worker 0..20 · Stripe Live · 100%",
            EDGE_CRIT,
        ),
    ]
    ci_pills = ["Push", "Images", "Migrate", "Promote"]
    # 5 cards of width 196px with wide 66px gutters -> pills fit cleanly with ZERO border overlap!
    xs = [38, 300, 562, 824, 1086]
    cw = 196
    for i, (ic, t, s1, s2, acc) in enumerate(ci_steps):
        parts.append(card(xs[i], 82, cw, 92, ic, t, s1, s2, accent=acc))
    for i in range(len(ci_steps) - 1):
        x1 = xs[i] + cw
        x2 = xs[i + 1] - 2
        parts.append(
            edge(
                [(x1, 134), (x2, 134)],
                color=EDGE_CRIT if i >= 2 else EDGE_SYNC,
                width=1.7,
                end_marker="arr-c" if i >= 2 else "arr-s",
            )
        )
        parts.append(
            edge_pill(
                (x1 + x2) / 2,
                110,
                ci_pills[i],
                bg="#FFFFFF",
                fg="#334155",
                border="#CBD5E1",
            )
        )

    # Secrets & IAM Foundation inside Top Lane
    parts.append(
        '<rect x="38" y="188" width="1244" height="34" rx="8" fill="#FFFFFF" stroke="#BFDBFE" stroke-width="1"/>'
    )
    parts.append(embed_color_icon("lock", 50, 196, 18))
    parts.append(
        '<text x="76" y="209" class="f-leg">'
        '<tspan class="f-leg-b">Secret Manager &amp; IAM Isolation:</tspan> '
        "STRIPE_LIVE_* (Prod) vs STRIPE_TEST_* (Stg) · VAPID Keys · 4 Least-Privilege SAs · Terraform Drift-Free"
        "</text>"
    )

    # --- BOTTOM LANE: RUNTIME OBSERVABILITY & 3-CHANNEL DISCORD OPS (y=256..474, h=218) ---
    parts.append(
        zone(
            20,
            256,
            1280,
            218,
            "B. RUNTIME OBSERVABILITY, BILLING DEDUPE & 3-CHANNEL DISCORD OPS",
            "Event-Driven FinOps · Cap <= ฿1,000",
            Z_SLATE,
            icon="pubsub",
        )
    )

    parts.append(
        card(
            38,
            320,
            256,
            92,
            "pubsub",
            "Event Bus (Pub/Sub)",
            "game.ended · billing-alerts",
            "Cloud Run 429 & Error Metrics",
        )
    )
    parts.append(
        card(
            368,
            320,
            262,
            92,
            "gcp-fn",
            "Ops Function Gen 2 v3",
            "Lazy Imports (0 OOM · 0.48s)",
            "300s Cooldown · W3C traceparent",
            accent=EDGE_SAFETY,
            badge="CAP ฿1K",
        )
    )
    parts.append(
        card(
            704,
            320,
            256,
            92,
            "gcs",
            "GCS Milestone Store",
            "Monthly Budget State JSON",
            "Suppresses 25m Re-Alert Spam",
        )
    )
    parts.append(
        card(
            1034,
            320,
            248,
            92,
            "discord",
            "3-Channel Discord Ops",
            "#critical · #deploys · #trust",
            "Daily Margin · ฿1K VM Stop",
            accent=EDGE_CRIT,
        )
    )

    # Clean Horizontal Edges in Bottom Lane (74px gutters — ZERO crossings!)
    parts.append(
        edge(
            [(294, 366), (366, 366)],
            color=EDGE_SYNC,
            width=1.7,
            end_marker="arr-s",
        )
    )
    parts.append(
        edge_pill(330, 344, "Eventarc", bg="#FFFFFF", fg="#334155", border="#CBD5E1")
    )

    parts.append(
        edge(
            [(630, 366), (702, 366)],
            color=EDGE_SYNC,
            width=1.7,
            start_marker="arr-s",
            end_marker="arr-s",
        )
    )
    parts.append(
        edge_pill(666, 344, "Dedupe", bg="#FFFFFF", fg="#334155", border="#CBD5E1")
    )

    parts.append(
        edge(
            [(960, 366), (1032, 366)],
            color=EDGE_CRIT,
            width=1.8,
            end_marker="arr-c",
        )
    )
    parts.append(edge_pill(996, 344, "Webhook", bg=EDGE_CRIT, fg="#FFFFFF", border=""))

    # Bottom Ops Summary Strip
    parts.append(
        '<rect x="38" y="426" width="1244" height="34" rx="8" fill="#0F172A"/>'
    )
    parts.append(embed_color_icon("terraform", 50, 434, 18))
    parts.append(
        '<text x="76" y="447" class="f-bar-w">'
        "Verified Live Ops: Worker 0→7 Pub/Sub OIDC Push Auto-Scale · Duplicate Billing Suppressed 0.48s · Release v1.3.0 · VMs Stopped"
        "</text>"
    )

    return wrap_svg(
        1320,
        492,
        "Zero-Downtime CI/CD, Auto-Migrate Job, and Three-Channel Discord Ops Pipeline",
        "\n  ".join(parts),
    )


# ==============================================================================
# 9. COMPLETE MASTER SYSTEM ARCHITECTURE (TOP-TO-BOTTOM FULL BLUEPRINT · v1.3.0)
# ==============================================================================
def build_master_architecture() -> str:
    parts: list[str] = []
    connectors: list[str] = []

    # --- HEADER STRIP (y=12..50) ---
    parts.append('<rect x="24" y="12" width="1312" height="38" rx="9" fill="#0F172A"/>')
    parts.append(embed_color_icon("gcp", 36, 21, 20))
    parts.append(
        '<text x="64" y="35" class="f-bar-w">'
        "EXCUSE PODIUM V3 — COMPLETE PRODUCTION SYSTEM ARCHITECTURE (v1.3.0 · HYBRID SERVERLESS)"
        "</text>"
    )
    parts.append(
        '<text x="1320" y="35" text-anchor="end" class="f-sub-w">'
        "asia-southeast1 · Edge 0..20 · Worker 0..20 (OIDC Push) · $0 Idle"
        "</text>"
    )

    # --- LAYER 1: USERS & ACTORS (y=62..172, h=110) ---
    parts.append(
        zone(
            24,
            62,
            1312,
            110,
            "1. USERS, CLIENTS & OPERATORS",
            "Zero-Install Dual-Screen Web · PWA",
            Z_SLATE,
            icon="react",
        )
    )
    parts.append(
        card(
            40,
            106,
            302,
            56,
            "monitor",
            "Host Projector (1440×900)",
            "Showtime Stage · 3x Voice Audio Mixer · OAuth",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            366,
            106,
            302,
            56,
            "smartphone",
            "Party Players (3 + 64 / Mega)",
            "15s Mic · Soniox STT · Cards · Signed PUT",
        )
    )
    parts.append(
        card(
            692,
            106,
            302,
            56,
            "audio-lines",
            "Solo, Online & Creator Studio",
            "Stories · Voice Clone · Coin Shop · Web Push",
        )
    )
    parts.append(
        card(
            1018,
            106,
            302,
            56,
            "discord",
            "Operators & On-Call",
            "3-Ch Discord Ops · Margin Digest · ฿1K Stop",
            accent=EDGE_SAFETY,
        )
    )

    # --- LAYER 2: EDGE & INGRESS LAYER (y=208..314, h=106) ---
    parts.append(
        zone(
            24,
            208,
            1312,
            106,
            "2. EDGE & INGRESS LAYER",
            "Built-in GFE HTTPS · Gated Cloud CDN / LB / WAF (Terraform Flags)",
            Z_GCP,
            icon="gcp-run",
        )
    )
    parts.append(
        card(
            40,
            250,
            1280,
            54,
            "gcp-run",
            "Cloud Run Web & Edge Proxy (ep-web · 0..20 · Nginx)",
            "React 19 SPA (19 KB gzip Lazy i18n) · Canonical Host 301 Redirect · Strict CSP / HSTS · Proxy Secret Header · Optional Cloud CDN / Cloudflare",
            accent=EDGE_CRIT,
            badge="0..20",
        )
    )

    # --- LAYER 3: APPLICATION & REALTIME CONTROL PLANE (y=356..492, h=136) ---
    parts.append(
        zone(
            24,
            356,
            1312,
            136,
            "3. APPLICATION & REALTIME CONTROL PLANE",
            "Stateless Cloud Run (5,000 Concurrent Connections · API_ROLE Bulkhead)",
            Z_GCP,
            icon="hono",
        )
    )
    parts.append(
        card(
            40,
            398,
            308,
            82,
            "gcs",
            "Cloud Storage (GCS)",
            "24h PDPA Clips · 3x TTS MP3 Offload",
            "Solo Voice Cache ($0) · Billing Dedupe State",
        )
    )
    parts.append(
        card(
            378,
            398,
            508,
            82,
            "hono",
            "Cloud Run API · Realtime (ep-api · 0..20)",
            "Hono Node 24 · 1-Sub Redis SSE · MAX_SSE_PER_IP=300 · 250ms Coalesce",
            "1-RTT EVALSHA Lua (-85–95%) · Distributed Rate Limit · Stage vs Audience",
            accent=EDGE_CRIT,
            badge="0..20",
        )
    )
    parts.append(
        card(
            916,
            398,
            404,
            82,
            "stripe",
            "Studio, Auth, Billing & Push (API_ROLE)",
            "Better Auth (Google OAuth) · Stripe Live (PromptPay · USD)",
            "RFC 8292 Web Push VAPID · Outbox (026) · StoryChat · Clone",
        )
    )

    # --- LAYER 4: STATE, EVENT BUS & PERSISTENCE (y=534..664, h=130) ---
    parts.append(
        zone(
            24,
            534,
            1312,
            130,
            "4. STATE, EVENT BUS & PERSISTENT DATA",
            "Managed Singapore TLS · 1-Day Pub/Sub TTL · 26 Auto-Migrated SQL Schemas",
            Z_SLATE,
            icon="database",
        )
    )
    parts.append(
        card(
            40,
            576,
            408,
            76,
            "upstash",
            "Upstash Redis (Singapore · No Eviction)",
            "Room FSM · EVALSHA Locks · ZSET Deadlines · SSE Pub/Sub",
            "Redis Queue Fallback · Mega-Room HLL & Shard Router Ready",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            478,
            576,
            408,
            76,
            "pubsub",
            "Cloud Pub/Sub + Eventarc (1-Day TTL)",
            "excuse-turns → OIDC Push (DLQ 5x) · excuse-turns-stg",
            "game-ended · billing-alerts · push-notifications",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            916,
            576,
            404,
            76,
            "neon",
            "Neon PostgreSQL 16 (Pooled + Unpooled)",
            "26 SQL Migrations · ENABLE + FORCE RLS CI Gate",
            "Auth · Matches · Coins · VIP · story_metrics · outbox_events",
        )
    )

    # --- LAYER 5: SERVERLESS AI WORKER FLEET & EXTERNAL SAAS (y=706..850, h=144) ---
    parts.append(
        zone(
            24,
            706,
            1312,
            144,
            "5. SERVERLESS AI WORKER FLEET & EXTERNAL PROVIDERS",
            "Private OIDC Push (0..20 · 80 Concurrent Turns) · Zero Inbound Ports",
            Z_PROX,
            icon="python",
        )
    )
    parts.append(
        card(
            40,
            750,
            618,
            88,
            "python",
            "Serverless AI Worker Fleet (ep-worker-http · 0..20 · sa-ep-worker)",
            "80 Concurrent Turns (20×4 · $0 Idle) · Verified 0→7 Live Auto-Scale · TTS GCS 200 OK",
            "ThreadPool (3x LLM + 3x Parallel TTS) + ProcessPool (Thai M_det) · Circuit Breaker (L0→L2) · KEDA Ready",
            accent=EDGE_CRIT,
            badge="0..20",
        )
    )
    parts.append(
        card(
            688,
            750,
            312,
            88,
            "openrouter",
            "AI & Voice SaaS Providers",
            "OpenRouter (Gemini / Claude) · Google",
            "Soniox stt-rt-v6 + tts-rt-v2 · 4-Tier",
        )
    )
    parts.append(
        card(
            1030,
            750,
            290,
            88,
            "radio",
            "LiveKit & Discord-Stage",
            "≤50 WebRTC SFU · >50 LL-HLS",
            "Outbound WSS · LIVE_MODE Flag",
            dashed=True,
            badge="EXT",
        )
    )

    # --- LAYER 6: CI/CD, OBSERVABILITY, SECURITY & FINOPS FOUNDATION (y=868..958, h=90) ---
    parts.append(
        '<rect x="24" y="868" width="1312" height="90" rx="12" fill="#0F172A"/>'
    )
    parts.append(embed_color_icon("docker", 40, 882, 18))
    parts.append(
        '<text x="66" y="895" class="f-bar-w">CI/CD &amp; SECURITY HYGIENE</text>'
    )
    parts.append(
        '<text x="40" y="916" class="f-sub-w">• Cloud Build 2nd-Gen · Auto-Migrate Job · Canary Gate</text>'
    )
    parts.append(
        '<text x="40" y="936" class="f-sub-w">• Trivy 0/0 Alpine · 4 Least-Privilege SAs · Secret Manager</text>'
    )

    parts.append(
        '<line x1="464" y1="882" x2="464" y2="944" stroke="#334155" stroke-width="1"/>'
    )
    parts.append(embed_color_icon("gcp-fn", 482, 882, 18))
    parts.append(
        '<text x="508" y="895" class="f-bar-w">OBSERVABILITY &amp; 3-CHANNEL OPS</text>'
    )
    parts.append(
        '<text x="482" y="916" class="f-sub-w">• W3C traceparent (Browser → Edge → API → Redis → Worker)</text>'
    )
    parts.append(
        '<text x="482" y="936" class="f-sub-w">• Cloud Fn Gen 2 ops-fn v3 · GCS Monthly Billing Dedupe</text>'
    )

    parts.append(
        '<line x1="924" y1="882" x2="924" y2="944" stroke="#334155" stroke-width="1"/>'
    )
    parts.append(embed_color_icon("k6", 942, 882, 18))
    parts.append(
        '<text x="968" y="895" class="f-bar-w">FINOPS &amp; VERIFIED PRODUCTION SLOs</text>'
    )
    parts.append(
        '<text x="942" y="916" class="f-sub-w">• ฿1,000 Auto-Stop Guard · GCE VMs Stopped (฿0/hr)</text>'
    )
    parts.append(
        '<text x="942" y="936" class="f-sub-w">• k6 534 VU (0% 5xx) · Live Burst p95 368.6 ms · 0→7 Scale</text>'
    )

    # ==========================================================================
    # ALL CONNECTORS & PILLS DRAWN LAST (TOP Z-ORDER -> 100% CRISP ARROWHEADS!)
    # ==========================================================================
    # Left Outer TTS Upload Rail (Worker Row 5 -> GCS Row 3 · ZERO CROSSINGS!)
    connectors.append(
        edge(
            [(40, 794), (12, 794), (12, 439), (38, 439)],
            color=EDGE_SAFETY,
            width=1.7,
            dashed=True,
            end_marker="arr-r",
            radius=6,
        )
    )
    connectors.append(
        edge_pill(88, 513, "3x TTS → GCS", bg="#FEF2F2", fg="#DC2626", border="#FECACA")
    )

    # Layer 1 <-> Layer 2 (cleanly into Zone 2 top border y=206)
    connectors.append(
        edge(
            [(191, 164), (191, 206)],
            color=EDGE_CRIT,
            width=1.7,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )
    connectors.append(
        edge_pill(191, 188, "HTTPS · SSE", bg=EDGE_CRIT, fg="#FFFFFF", border="")
    )
    connectors.append(
        edge([(517, 162), (517, 206)], color=EDGE_SYNC, width=1.6, end_marker="arr-s")
    )
    connectors.append(
        edge_pill(
            517, 188, "Mic · Vote · PUT", bg="#FFFFFF", fg="#334155", border="#CBD5E1"
        )
    )
    connectors.append(
        edge([(843, 162), (843, 206)], color=EDGE_SYNC, width=1.6, end_marker="arr-s")
    )
    connectors.append(
        edge_pill(
            843, 188, "Solo · Stripe", bg="#FFFFFF", fg="#334155", border="#CBD5E1"
        )
    )
    connectors.append(
        edge(
            [(1169, 208), (1169, 164)],
            color=EDGE_ASYNC,
            width=1.5,
            dashed=True,
            end_marker="arr-a",
        )
    )
    connectors.append(
        edge_pill(
            1169, 188, "Push · Alerts", bg="#FFFFFF", fg="#475569", border="#CBD5E1"
        )
    )

    # Layer 2 -> Layer 3 (3-Way Route Split cleanly into Zone 3 top border y=354)
    connectors.append(
        edge(
            [(194, 304), (194, 354)],
            color=EDGE_SAFETY,
            width=1.6,
            dashed=True,
            end_marker="arr-r",
        )
    )
    connectors.append(
        edge_pill(
            194,
            333,
            "/assets/* · /tts/* · Signed PUT",
            bg="#FEF2F2",
            fg="#DC2626",
            border="#FECACA",
        )
    )
    connectors.append(
        edge([(632, 304), (632, 354)], color=EDGE_CRIT, width=1.8, end_marker="arr-c")
    )
    connectors.append(
        edge_pill(
            632,
            333,
            "/api/rooms/* · /sse · /votes · /livekit",
            bg=EDGE_CRIT,
            fg="#FFFFFF",
            border="",
        )
    )
    connectors.append(
        edge([(1118, 304), (1118, 354)], color=EDGE_SYNC, width=1.6, end_marker="arr-s")
    )
    connectors.append(
        edge_pill(
            1118,
            333,
            "/api/solo/* · /create · /clone · /billing",
            bg="#FFFFFF",
            fg="#334155",
            border="#CBD5E1",
        )
    )

    # Layer 3 -> Layer 4 (cleanly into Zone 4 top border y=532)
    connectors.append(
        edge(
            [(416, 482), (416, 513), (244, 513), (244, 532)],
            color=EDGE_CRIT,
            width=1.7,
            start_marker="arr-c",
            end_marker="arr-c",
            radius=6,
        )
    )
    connectors.append(
        edge_pill(318, 513, "TLS <10ms · Lua", bg=EDGE_CRIT, fg="#FFFFFF", border="")
    )
    connectors.append(
        edge(
            [(682, 480), (682, 532)],
            color=EDGE_CRIT,
            width=1.7,
            end_marker="arr-c",
        )
    )
    connectors.append(
        edge_pill(
            682,
            513,
            "Publish Turns · Ops",
            bg="#FFFFFF",
            fg="#334155",
            border="#CBD5E1",
        )
    )
    connectors.append(
        edge(
            [(1118, 482), (1118, 532)],
            color=EDGE_SYNC,
            width=1.6,
            start_marker="arr-s",
            end_marker="arr-s",
        )
    )
    connectors.append(
        edge_pill(
            1118,
            513,
            "PgBouncer · FORCE RLS",
            bg="#FFFFFF",
            fg="#334155",
            border="#CBD5E1",
        )
    )

    # Layer 4 -> Layer 5 (cleanly into Zone 5 top border y=704)
    connectors.append(
        edge(
            [(244, 654), (244, 704)],
            color=EDGE_SYNC,
            width=1.6,
            start_marker="arr-s",
            end_marker="arr-s",
        )
    )
    connectors.append(
        edge_pill(
            244,
            683,
            "State · Locks · Fallback",
            bg="#FFFFFF",
            fg="#334155",
            border="#CBD5E1",
        )
    )
    connectors.append(
        edge(
            [(560, 652), (560, 704)],
            color=EDGE_CRIT,
            width=1.8,
            end_marker="arr-c",
        )
    )
    connectors.append(
        edge_pill(
            560,
            683,
            "OIDC Push · 0→20 Auto-Scale",
            bg=EDGE_CRIT,
            fg="#FFFFFF",
            border="",
        )
    )
    # Pub/Sub -> Ops Foundation (routed cleanly down the 30px gutter x=1015 between AI SaaS & LiveKit!)
    connectors.append(
        edge(
            [(840, 652), (840, 683), (1015, 683), (1015, 866)],
            color=EDGE_ASYNC,
            width=1.5,
            dashed=True,
            end_marker="arr-a",
            radius=6,
        )
    )
    connectors.append(
        edge_pill(
            926, 683, "Eventarc → Ops Fn", bg="#FFFFFF", fg="#475569", border="#CBD5E1"
        )
    )

    # Worker <-> External AI horizontal arrow
    connectors.append(
        edge(
            [(658, 794), (686, 794)],
            color=EDGE_CRIT,
            width=1.7,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )

    return wrap_svg(
        1360,
        974,
        "Excuse Podium V3 Complete Production System Architecture Blueprint (v1.3.0)",
        "\n  ".join(parts + connectors),
    )


# ==============================================================================
# 10. SIMPLE ALL-IN-ONE CLOUD OVERVIEW (10 BIG CARDS · GOOGLE CLOUD HERO · v1.3.0)
# ==============================================================================
def build_cloud_overview() -> str:
    parts: list[str] = []
    connectors: list[str] = []

    # --- COL 1: CLIENTS & 6 PLAY MODES (x=20..248, w=228, y=18..496) ---
    parts.append(
        zone(
            20,
            18,
            228,
            478,
            "1. CLIENTS",
            "6 Modes PWA",
            Z_SLATE,
            icon="monitor",
        )
    )
    parts.append(
        card(
            34,
            74,
            200,
            80,
            "react",
            "Multi-Mode Web PWA",
            "Party · Online · Solo 100+",
            "Lazy i18n 19 KB · Web Push",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            34,
            184,
            200,
            82,
            "sparkles",
            "Creator Studio & Live",
            "AI Story · Draw · Voice Clone",
            "LiveKit Talk · Mega-Room",
        )
    )
    parts.append(
        card(
            34,
            404,
            200,
            74,
            "discord",
            "Discord Ops (3 Ch.)",
            "#critical · #deploys · #trust",
            "FinOps Guardrail · Daily Margin",
            accent=EDGE_SAFETY,
        )
    )
    # Compact mode summary in mid-left slot (y=288..384)
    parts.append(
        '<rect x="34" y="288" width="200" height="96" rx="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1"/>'
    )
    parts.append('<text x="46" y="307" class="f-sec">6 MODES · 1 CLOUD ENGINE</text>')
    parts.append(
        '<text x="46" y="326" class="f-sub">• Party (3–64+) · Online/Duo</text>'
    )
    parts.append(
        '<text x="46" y="343" class="f-sub">• Solo 100+ Ep (GCS $0 Cache)</text>'
    )
    parts.append(
        '<text x="46" y="360" class="f-sub">• Creator Studio · Live Talk</text>'
    )
    parts.append('<text x="46" y="377" class="f-sub">• Mega-Room (5,000+ HLL)</text>')

    # --- COL 2: GOOGLE CLOUD PLATFORM HERO ZONE (x=328..882, w=554, y=18..496) ---
    parts.append(
        zone(
            328,
            18,
            554,
            478,
            "2. GOOGLE CLOUD PLATFORM (CORE)",
            "asia-southeast1 · $300 Credit · $0 Idle",
            Z_GCP,
            icon="gcp",
        )
    )
    # Box 1: Cloud Run Web & API
    parts.append(
        card(
            344,
            74,
            522,
            80,
            "gcp-run",
            "Cloud Run · Web & API (ep-web / ep-api)",
            "React 19 + Hono Node 24 · Built-in GFE HTTPS · API_ROLE=realtime|studio",
            "5,000 conn · 1-Sub SSE · Outbox · MetricsBuffer · Web Push VAPID · 300/IP",
            accent=EDGE_CRIT,
            badge="0..20",
        )
    )
    # Box 2 & 3: GCS + Pub/Sub side by side
    parts.append(
        card(
            344,
            184,
            248,
            82,
            "gcs",
            "Cloud Storage (GCS)",
            "Signed PUT (1 MB) · DB Snapshots",
            "story-voices Versioned · audio 24h",
        )
    )
    parts.append(
        card(
            618,
            184,
            248,
            82,
            "pubsub",
            "Cloud Pub/Sub (OIDC)",
            "Async AI & Event Bus",
            "Push 0→20 + DLQ 5× + Eventarc",
            accent=EDGE_CRIT,
        )
    )
    # Box 4: Cloud Run AI Worker
    parts.append(
        card(
            344,
            302,
            522,
            80,
            "python",
            "Cloud Run · Serverless AI Worker (ep-worker-http)",
            "ThreadPool (3× LLM + 3× Parallel TTS) + ProcessPool (Thai NLP GIL Bypass)",
            "80 Concurrent Turns (20×4) · Verified 0→7 Scale in <9s · Private OIDC (403)",
            accent="#EA580C",
            badge="0..20 · $0 IDLE",
        )
    )
    # Box 5: CI/CD + Migrate Job + Secret Manager + Ops Function
    parts.append(
        card(
            344,
            404,
            522,
            74,
            "gcp-fn",
            "Cloud Build · Migrate · Snapshot · Cloud Fn Gen 2",
            "Pre-Migrate & Nightly DB Snapshot (Write-Only GCS) · Canary Gate · Trivy 0/0",
            "ops-fn v3: Dedupe 0.48s · Budget Guardrail · 5 Least-Privilege SAs · Terraform 100+",
            accent=EDGE_SAFETY,
            badge="FINOPS",
        )
    )

    # --- COL 3: MANAGED STATE + EXTERNAL AI & SAAS (x=962..1240, w=278) ---
    parts.append(
        zone(
            962,
            18,
            278,
            244,
            "3. DATA TIER",
            "Singapore TLS · Portable",
            Z_SLATE,
            icon="database",
        )
    )
    parts.append(
        card(
            976,
            74,
            250,
            78,
            "upstash",
            "Upstash Redis",
            "1-RTT Lua (-85–95%) · 1-Sub SSE",
            "roomShardRouter + HLL · Lease",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            976,
            170,
            250,
            78,
            "neon",
            "Neon PostgreSQL 16",
            "PgBouncer · FORCE RLS (26)",
            "Outbox (026) · MetricsBuffer",
        )
    )

    parts.append(
        zone(
            962,
            280,
            278,
            216,
            "4. AI, MEDIA & SAAS",
            "Outbound HTTPS",
            Z_SLATE,
            icon="openrouter",
        )
    )
    parts.append(
        card(
            976,
            330,
            250,
            70,
            "openrouter",
            "OpenRouter · Soniox",
            "4-Tier LLM + CB · STT/TTS/Clone",
            accent=EDGE_CRIT,
        )
    )
    parts.append(
        card(
            976,
            412,
            250,
            68,
            "stripe",
            "LiveKit · Stripe Live",
            "Discord-Stage · PromptPay/PPP",
            dashed=True,
            badge="EXT",
        )
    )

    # --- BOTTOM VERIFIED SLO & INFRA BAR (y=512..562) ---
    parts.append(
        '<rect x="20" y="512" width="1220" height="48" rx="10" fill="#0F172A"/>'
    )
    parts.append(embed_color_icon("terraform", 34, 526, 20))
    parts.append(
        '<text x="64" y="540" class="f-bar-w">'
        "Terraform IaC (100+ Resources · Gated Cloud CDN/Armor) · 5 IAM SAs (Write-Only DR) · k6 534 VU (0% 5xx) · Prod Burst p95 368.6 ms · 0→7 Scale (&lt;9s)"
        "</text>"
    )

    # ==========================================================================
    # CLEAN CONNECTORS (DRAWN LAST -> ZERO CROSSINGS, CRISP ARROWHEADS!)
    # ==========================================================================
    # 1. Web PWA <-> Cloud Run Web & API (straight y=114)
    connectors.append(
        edge(
            [(234, 114), (342, 114)],
            color=EDGE_CRIT,
            width=1.8,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )
    connectors.append(
        edge_pill(288, 95, "HTTPS · SSE", bg=EDGE_CRIT, fg="#FFFFFF", border="")
    )

    # 2. Studio & Live -> Cloud Run Web & API (clean elbow in 80px gutter x=288 -> y=135)
    connectors.append(
        edge(
            [(234, 204), (288, 204), (288, 135), (342, 135)],
            color=EDGE_SYNC,
            width=1.6,
            end_marker="arr-s",
            radius=6,
        )
    )

    # 3. Studio/Players -> GCS (straight y=234, red dashed Signed PUT)
    connectors.append(
        edge(
            [(234, 234), (342, 234)],
            color=EDGE_SAFETY,
            width=1.6,
            dashed=True,
            end_marker="arr-r",
        )
    )
    connectors.append(
        edge_pill(288, 253, "Signed PUT", bg="#FEF2F2", fg="#DC2626", border="#FECACA")
    )

    # 4. Ops Fn -> Discord Ops (straight y=441, dashed)
    connectors.append(
        edge(
            [(344, 441), (236, 441)],
            color=EDGE_ASYNC,
            width=1.6,
            dashed=True,
            end_marker="arr-a",
        )
    )
    connectors.append(
        edge_pill(288, 421, "3-Ch Alerts", bg="#FFFFFF", fg="#475569", border="#CBD5E1")
    )

    # 5. Internal GCP: Cloud Run API -> Pub/Sub (straight down x=742)
    connectors.append(
        edge(
            [(742, 154), (742, 182)],
            color=EDGE_CRIT,
            width=1.7,
            end_marker="arr-c",
        )
    )
    # 6. Internal GCP: Pub/Sub -> AI Worker (straight down x=742, OIDC Push)
    connectors.append(
        edge(
            [(742, 266), (742, 300)],
            color=EDGE_CRIT,
            width=1.8,
            end_marker="arr-c",
        )
    )
    connectors.append(
        edge_pill(742, 283, "OIDC Push 0→20", bg=EDGE_CRIT, fg="#FFFFFF", border="")
    )
    # 7. Internal GCP: AI Worker -> GCS (straight UP x=468, 3x TTS & Cache)
    connectors.append(
        edge(
            [(468, 302), (468, 268)],
            color=EDGE_SAFETY,
            width=1.6,
            dashed=True,
            end_marker="arr-r",
        )
    )
    connectors.append(
        edge_pill(
            468, 285, "3× TTS & Cache", bg="#FEF2F2", fg="#DC2626", border="#FECACA"
        )
    )

    # 8. Cloud Run Web/API <-> Upstash Redis (straight y=112)
    connectors.append(
        edge(
            [(866, 112), (974, 112)],
            color=EDGE_CRIT,
            width=1.8,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )
    connectors.append(
        edge_pill(922, 93, "TLS <10ms", bg=EDGE_CRIT, fg="#FFFFFF", border="")
    )

    # 9. Cloud Run Web/API -> Neon PG (clean elbow in 80px gutter x=922 -> y=208)
    connectors.append(
        edge(
            [(866, 136), (922, 136), (922, 208), (974, 208)],
            color=EDGE_SYNC,
            width=1.6,
            end_marker="arr-s",
            radius=6,
        )
    )

    # 10. Cloud Run AI Worker <-> OpenRouter · Soniox (straight y=354)
    connectors.append(
        edge(
            [(866, 354), (974, 354)],
            color=EDGE_CRIT,
            width=1.8,
            start_marker="arr-c",
            end_marker="arr-c",
        )
    )
    connectors.append(
        edge_pill(922, 334, "4-Tier AI", bg=EDGE_CRIT, fg="#FFFFFF", border="")
    )

    # 11. GCP Boundary <-> LiveKit & Stripe (dashed y=444)
    connectors.append(
        edge(
            [(882, 444), (974, 444)],
            color=EDGE_ASYNC,
            width=1.5,
            dashed=True,
            end_marker="arr-a",
        )
    )
    connectors.append(
        edge_pill(922, 424, "Stage · Pay", bg="#FFFFFF", fg="#475569", border="#CBD5E1")
    )

    return wrap_svg(
        1260,
        578,
        "Excuse Podium V3 Complete All-in-One Cloud Architecture Overview (v1.3.0)",
        "\n  ".join(parts + connectors),
    )


# ==============================================================================
# 11. STAFF-SWE SCALING TECHNIQUES: BEFORE VS AFTER (4 PILLARS)
# ==============================================================================
def build_scale_techniques() -> str:
    parts: list[str] = []

    def pillar_box(
        x: float,
        y: float,
        w: float,
        h: float,
        icon: str,
        title: str,
        tag: str,
        accent: str,
        bg_zone: tuple[str, str, str],
        before: str,
        after_lines: list[tuple[str, str]],
        gain: str,
    ) -> str:
        out: list[str] = []
        out.append(zone(x, y, w, h, title, tag, bg_zone, icon=icon))
        # Before (Naive) strip
        out.append(
            f'<rect x="{x + 14}" y="{y + 52}" width="{w - 28}" height="34" rx="8" fill="#FEF2F2" stroke="#FECACA" stroke-width="1"/>'
        )
        out.append(
            f'<rect x="{x + 22}" y="{y + 60}" width="58" height="18" rx="9" fill="#DC2626"/>'
        )
        out.append(
            f'<text x="{x + 51}" y="{y + 72.5}" text-anchor="middle" class="f-pill">แบบเดิม</text>'
        )
        out.append(
            f'<text x="{x + 88}" y="{y + 73}" class="f-sub">{html.escape(before)}</text>'
        )
        # After (Staff-SWE Techniques) card
        out.append(
            f'<rect x="{x + 14}" y="{y + 94}" width="{w - 28}" height="{h - 144}" rx="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.15"/>'
        )
        out.append(
            f'<rect x="{x + 14}" y="{y + 94}" width="4.5" height="{h - 144}" rx="2.2" fill="{accent}"/>'
        )
        cy = y + 114
        for lead, desc in after_lines:
            out.append(
                f'<text x="{x + 28}" y="{cy}" class="f-title">▸ {html.escape(lead)}</text>'
            )
            out.append(
                f'<text x="{x + 40}" y="{cy + 15}" class="f-sub">{html.escape(desc)}</text>'
            )
            cy += 34
        # Bottom Gain Pill
        out.append(
            f'<rect x="{x + 14}" y="{y + h - 42}" width="{w - 28}" height="30" rx="8" fill="#0F172A"/>'
        )
        out.append(
            f'<text x="{x + w / 2}" y="{y + h - 23}" text-anchor="middle" class="f-bar-w">{html.escape(gain)}</text>'
        )
        return "\n  ".join(out)

    # Top-Left: Compute & Async Worker Auto-Scale
    parts.append(
        pillar_box(
            18,
            14,
            596,
            246,
            "gcp-run",
            "1. COMPUTE & ASYNC WORKER AUTO-SCALE",
            "Cloud Run + Pub/Sub OIDC",
            EDGE_CRIT,
            Z_GCP,
            "VM เดี่ยวรับงาน AI ตรงใน API → ค้างที่ ~5 ห้อง + จ่ายไฟ 24 ชม.",
            [
                (
                    "Stateless Edge 0..20 + API_ROLE Split",
                    "แยกโหลด realtime (Party/SSE) ออกจาก studio (แต่งเรื่อง/วาดรูป/โคลนเสียง)",
                ),
                (
                    "Private Pub/Sub OIDC Push Worker (0..20)",
                    "ThreadPool (3× LLM + 3× TTS) + ProcessPool (Thai NLP หนี GIL) + DLQ 5×",
                ),
            ],
            "ผลลัพธ์: สเกลจริง 0→7 ใน <9s · 5,000 conn · 80 เทิร์นพร้อมกัน · $0 Idle",
        )
    )

    # Top-Right: Redis Real-Time & Mega-Room Scaling
    parts.append(
        pillar_box(
            626,
            14,
            596,
            246,
            "upstash",
            "2. REDIS CONCURRENCY & MEGA-ROOM FAN-OUT",
            "Upstash TLS <10ms",
            "#DC2626",
            Z_PROX,
            "ยิง Redis 6–10 RTT/ครั้ง + เปิด Sub แยกทุก User → แย่งโควตา & คอขวดที่ 100 คน",
            [
                (
                    "1-RTT EVALSHA Lua + 1-Sub-Per-Instance SSE",
                    "ลดคำสั่ง Redis 85–95%, กัน Race Condition 0%, ใช้ Sub แค่ O(เครื่อง) ไม่ใช่ O(คน)",
                ),
                (
                    "roomShardRouter + HyperLogLog Audience Plane",
                    "แยก Stage ออกจาก Audience + นับผู้ชม 5,000+ ด้วย RAM คงที่ O(1) + ZSET Timer",
                ),
            ],
            "ผลลัพธ์: ลดคำสั่ง Redis -95% · k6 534 VU (0% 5xx) · พร้อมรับ 5,000+ ผู้ชม/ห้อง",
        )
    )

    # Bottom-Left: PostgreSQL Integrity & Write Scaling
    parts.append(
        pillar_box(
            18,
            274,
            596,
            246,
            "neon",
            "3. POSTGRESQL WRITE SCALING & INTEGRITY",
            "Neon PG 16 · 26 Migrations",
            "#059669",
            Z_SLATE,
            "เขียน DB ตรงทุกคลิก + ไม่มี Pooling → Connection เต็ม & เหรียญ/Stripe หลุดตอนพัง",
            [
                (
                    "PgBouncer Pooling + Write-Behind metricsBuffer",
                    "รวมยอดสถิติการเล่น/ฟีดเป็น Batch ก่อนลง DB ลด Write IOPS มหาศาล",
                ),
                (
                    "Transactional Outbox (026) + FORCE RLS CI Gate",
                    "รับประกัน Event เหรียญ/Stripe/Push ไม่หาย 100% + แยกสิทธิ์ข้อมูลระดับแถว",
                ),
            ],
            "ผลลัพธ์: เหรียญ/Stripe ปลอดภัย 100% (Auto-Refund) · รองรับ Solo 2,000+ พร้อมกัน",
        )
    )

    # Bottom-Right: Storage, Solo $0 Cache & Multi-Language (i18n) Scale
    parts.append(
        pillar_box(
            626,
            274,
            596,
            246,
            "gcs",
            "4. STORAGE, SOLO $0 CACHE & LAZY i18n SCALE",
            "GCS + Vite Code-Split",
            "#7C3AED",
            Z_SLATE,
            "อัปเสียงผ่าน API RAM + พากย์ซ้ำทุกผู้เล่น + ยัดทุกภาษาลง JS ไฟล์เดียว",
            [
                (
                    "Direct GCS Signed PUT (1 MB) + Content-Addressed Cache",
                    "ไฟล์เสียงเข้า GCS ตรงไม่กิน RAM API · เสียง/รูป Solo 100+ ตอนพากย์ครั้งเดียวใช้ซ้ำฟรี",
                ),
                (
                    "Lazy-Loaded i18n (19 KB gz/ภาษา) + Web Push VAPID",
                    "โหลดภาษาตามจริง (TH/EN/อนาคต) ไม่ทำให้เว็บอืด + แยก Bundle ตามโหมดเกม",
                ),
            ],
            "ผลลัพธ์: Solo เล่นซ้ำจ่าย AI $0 · API RAM เบา · เพิ่มกี่ภาษาเว็บยังโหลดไว 19 KB",
        )
    )

    return wrap_svg(
        1240,
        536,
        "Excuse Podium V3 Staff-SWE Scaling Techniques: Before vs After (4 Pillars)",
        "\n  ".join(parts),
    )


# ==============================================================================
# 12. DISCORD-STAGE HYBRID AUDIO & 4-TIER ALGORITHMIC COST FUNNEL
# ==============================================================================
def build_discord_stage_cost() -> str:
    parts: list[str] = []
    connectors: list[str] = []

    # --- LEFT ZONE: DISCORD-STAGE HYBRID AUDIO (x=18..620, w=602, y=14..468) ---
    parts.append(
        zone(
            18,
            14,
            602,
            454,
            "A. DISCORD-STAGE HYBRID AUDIO ALGORITHM (discordStage.ts)",
            "Cuts Live Bandwidth ~20× (-95%)",
            Z_GCP,
            icon="radio",
        )
    )
    # Input node
    parts.append(
        card(
            36,
            68,
            566,
            64,
            "audio-lines",
            "Live Talk / Mega-Room Participants (1 → 10,000+ Users)",
            "resolveLiveAudioTransport(participantCount, isSpeaker, broadcastMode)",
            accent=EDGE_CRIT,
            badge="ROUTER",
        )
    )
    # Decision pill center
    parts.append(
        '<rect x="174" y="152" width="290" height="32" rx="16" fill="#0F172A"/>'
    )
    parts.append(
        '<text x="319" y="172" text-anchor="middle" class="f-bar-w">Threshold Check: Speaker หรือ คน ≤ 50?</text>'
    )
    # Two branches
    parts.append(
        card(
            36,
            218,
            268,
            116,
            "mic",
            "On-Stage · LiveKit WebRTC",
            "Speakers + AI Agent (≤ 50 คน)",
            "ความหน่วงต่ำ <300ms · คุยโต้ตอบสด 2 ทาง",
            accent=EDGE_CRIT,
            badge="LOW LATENCY",
        )
    )
    parts.append(
        card(
            334,
            218,
            268,
            116,
            "server",
            "Audience · LL-HLS via CDN",
            "Passive Listeners (> 50 → 10,000+)",
            "Sync 2.5–6s · ทะลุเพดาน WebRTC 100 คน",
            accent="#059669",
            badge="~20× CHEAPER",
        )
    )
    # Before vs After Comparison Box (bottom-left)
    parts.append(
        '<rect x="36" y="352" width="566" height="98" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>'
    )
    parts.append(
        '<text x="52" y="374" class="f-title">เทียบแบบเดิม (All-WebRTC) vs Discord-Stage Pattern</text>'
    )
    parts.append(
        '<text x="52" y="395" class="f-sub">• แบบเดิม: ยัดทุกคนเข้า WebRTC SFU → ตันที่ 100 คน/ห้อง + ค่า Egress แพงตามจำนวนผู้ฟัง</text>'
    )
    parts.append(
        '<text x="52" y="414" class="f-sub">• แบบใหม่: เฉพาะคนพูดอยู่บน SFU + ผู้ฟังหลักพันรับ LL-HLS Cache → ลดต้นทุน ~95% (~20×)</text>'
    )
    parts.append(
        '<text x="52" y="434" class="f-title" fill="#059669">✓ มี liveMeterLease + dailySpend กันค้างสายและเผาเครดิตอัตโนมัติ</text>'
    )

    # Connectors inside Left Zone
    connectors.append(
        edge([(319, 132), (319, 150)], color=EDGE_CRIT, width=1.8, end_marker="arr-c")
    )
    connectors.append(
        edge(
            [(240, 184), (240, 200), (170, 200), (170, 216)],
            color=EDGE_CRIT,
            width=1.8,
            end_marker="arr-c",
            radius=6,
        )
    )
    connectors.append(
        edge_pill(170, 200, "YES (≤50)", bg=EDGE_CRIT, fg="#FFFFFF", border="")
    )
    connectors.append(
        edge(
            [(398, 184), (398, 200), (468, 200), (468, 216)],
            color="#059669",
            width=1.8,
            end_marker="arr-s",
            radius=6,
        )
    )
    connectors.append(
        edge_pill(468, 200, "NO (>50)", bg="#059669", fg="#FFFFFF", border="")
    )

    # --- RIGHT ZONE: 4-TIER ALGORITHMIC COST FUNNEL (x=638..1222, w=584, y=14..468) ---
    parts.append(
        zone(
            638,
            14,
            584,
            454,
            "B. 4-TIER ALGORITHMIC COST FUNNEL (T0 → T3)",
            "Stretch $300 GCP Credits",
            Z_PROX,
            icon="coins",
        )
    )
    tiers = [
        (
            "cpu",
            "T0 · Local Deterministic Engine (Zero AI Call)",
            "FSM · กฎการ์ด · Thai NLP M_det · Stock Fallback รันในโค้ดล้วน",
            "$0 / CALL",
            "#0F172A",
        ),
        (
            "gcs",
            "T1 · Content-Addressed GCS Audio & Art Cache",
            "Solo 100+ ตอน & เสียงพากย์สร้างครั้งเดียว คนที่ 2–10,000 โหลดฟรี",
            "$0 REPEAT",
            "#059669",
        ),
        (
            "sparkles",
            "T2 · Targeted Flash-Lite + Circuit Breaker (L0→L2)",
            "Parallel 3× Flash-Lite + Overlapped Pipeline + 4-Tier Failover + Lease Cap",
            "-70% COST",
            EDGE_CRIT,
        ),
        (
            "gcp-run",
            "T3 · Zero-Idle Serverless + Built-in GFE + FinOps Fn",
            "Cloud Run 0..20 + GFE ฟรี (ประหยัด ~฿630/ด.) + หยุด VM อัตโนมัติ + Dedupe 0.48s",
            "$0 IDLE",
            "#DC2626",
        ),
    ]
    ty = 68
    for icon, title, sub, pill_txt, accent in tiers:
        parts.append(
            f'<rect x="656" y="{ty + 2.5}" width="548" height="72" rx="10" fill="#0F172A" fill-opacity="0.05"/>'
        )
        parts.append(
            f'<rect x="656" y="{ty}" width="548" height="72" rx="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.15"/>'
        )
        parts.append(
            f'<rect x="656" y="{ty}" width="4.5" height="72" rx="2.2" fill="{accent}"/>'
        )
        parts.append(
            f'<rect x="670" y="{ty + 18}" width="36" height="36" rx="8" fill="#F1F5F9"/>'
        )
        parts.append(embed_color_icon(icon, 677, ty + 25, 22))
        parts.append(
            f'<text x="716" y="{ty + 30}" class="f-title">{html.escape(title)}</text>'
        )
        parts.append(
            f'<text x="716" y="{ty + 49}" class="f-sub">{html.escape(sub)}</text>'
        )
        parts.append(
            f'<rect x="1104" y="{ty + 23}" width="88" height="24" rx="12" fill="{accent}"/>'
        )
        parts.append(
            f'<text x="1148" y="{ty + 38.5}" text-anchor="middle" class="f-pill">{html.escape(pill_txt)}</text>'
        )
        ty += 82

    # Bottom summary bar inside Right Zone
    parts.append(
        '<rect x="656" y="400" width="548" height="50" rx="10" fill="#0F172A"/>'
    )
    parts.append(
        '<text x="930" y="421" text-anchor="middle" class="f-bar-w">'
        "บริหารเครดิต $300 GCP ให้อยู่ได้หลายเดือน: ไม่เสียค่า Cloud SQL / GLB / VM 24 ชม."
        "</text>"
    )
    parts.append(
        '<text x="930" y="439" text-anchor="middle" class="f-sub-w">'
        "Terraform Budget Guardrail + Cloud Fn v3 Dedupe (0.48s) + 3-Channel Discord Margin Report"
        "</text>"
    )

    return wrap_svg(
        1240,
        482,
        "Excuse Podium V3 Discord-Stage Hybrid Audio & 4-Tier Algorithmic Cost Funnel",
        "\n  ".join(parts + connectors),
    )


# ==============================================================================
# 13. NEXT-STAGE SCALE ROADMAP: LIVE v1.3.0 -> 10K -> 100K+ USERS
# ==============================================================================
def build_future_scale_roadmap() -> str:
    parts: list[str] = []
    connectors: list[str] = []

    stages = [
        (
            18,
            "STAGE 1 · LIVE NOW (v1.3.0)",
            "500 – 2,000+ Concurrent",
            Z_SLATE,
            "#334155",
            [
                (
                    "gcp-run",
                    "Edge & Media",
                    "Built-in GFE HTTPS + GCS Signed PUT",
                    "Terraform flag enable_cloud_lb พร้อมเปิด",
                ),
                (
                    "python",
                    "Compute & Workers",
                    "Cloud Run Edge 0..20 + Worker OIDC 0..20",
                    "20 vCPU Trial Quota · 80 เทิร์นพร้อมกัน",
                ),
                (
                    "database",
                    "Data & Real-Time",
                    "Upstash Redis + Neon PG (PgBouncer/RLS)",
                    "1-RTT Lua · 1-Sub SSE · roomShardRouter พร้อม",
                ),
                (
                    "bell",
                    "Live Audio & Ops",
                    "Discord-Stage Router + W3C traceparent",
                    "Cloud Build Canary + Discord 3-Ch Ops",
                ),
            ],
        ),
        (
            428,
            "STAGE 2 · GROWTH (10K+ USERS)",
            "Zero-Code Config Upgrades",
            Z_GCP,
            EDGE_CRIT,
            [
                (
                    "shield",
                    "Edge CDN + WAF + R2",
                    "เปิด Cloud CDN + Cloud Armor (enable_cloud_lb)",
                    "หรือ Cloudflare Free + R2 ($0 Egress) สำหรับสื่อ",
                ),
                (
                    "kubernetes",
                    "Split API & KEDA Fleet",
                    "แยก Deploy ep-api-realtime vs ep-api-studio",
                    "ขอขยาย 100+ vCPU หรือเปิด Hybrid K3s+KEDA (>300/วัน)",
                ),
                (
                    "upstash",
                    "Sharded Redis + Read Replicas",
                    "Multi-Cell Redis (Shard 0..K) via roomShardRouter",
                    "Neon/PG Read Replicas สำหรับ Catalog/Feed + Partition",
                ),
                (
                    "radio",
                    "LL-HLS Egress + OpenTelemetry",
                    "LiveKit Egress → CDN LL-HLS (10,000+ ผู้ฟัง)",
                    "Full OTel Distributed Traces (Browser→LLM)",
                ),
            ],
        ),
        (
            838,
            "STAGE 3 · GLOBAL (100K+ USERS)",
            "Multi-Region Cloud Platform",
            Z_PROX,
            "#EA580C",
            [
                (
                    "languages",
                    "Global Edge & Multi-Locale",
                    "Anycast Edge CDN + Origin Shield + Multi-i18n",
                    "โหลดภาษาเพิ่มได้ไม่จำกัด (19 KB/Locale)",
                ),
                (
                    "cpu",
                    "Multi-Region Serverless + GPU",
                    "Active-Active Cloud Run (SEA / JP / US)",
                    "Dedicated AI Gateway + Self-Host TTS GPU Pool",
                ),
                (
                    "neon",
                    "Geo-Sharded Cells & Analytics",
                    "Cell-Based Redis + Multi-Region PG Replicas",
                    "BigQuery / ClickHouse Event Warehouse จาก Outbox",
                ),
                (
                    "workflow",
                    "SLO Burn-Rate Auto-Rollback",
                    "Automated Canary Rollback ตาม p95 / 5xx SLO",
                    "Dynamic FinOps Per-Room Unit Economics Guard",
                ),
            ],
        ),
    ]

    for x, title, sub, ztheme, accent, rows in stages:
        parts.append(zone(x, 14, 384, 444, title, sub, ztheme, icon="workflow"))
        ry = 66
        for icon, rtitle, l1, l2 in rows:
            parts.append(
                card(
                    x + 14,
                    ry,
                    356,
                    86,
                    icon,
                    rtitle,
                    l1,
                    l2,
                    accent=accent,
                )
            )
            ry += 96

    # Stage transition arrows in gutters x=402..428 and x=812..838
    for ay in (109, 205, 301, 397):
        connectors.append(
            edge([(402, ay), (426, ay)], color=EDGE_CRIT, width=2.0, end_marker="arr-c")
        )
        connectors.append(
            edge([(812, ay), (836, ay)], color="#EA580C", width=2.0, end_marker="arr-s")
        )

    return wrap_svg(
        1240,
        472,
        "Excuse Podium V3 Next-Stage Scaling Roadmap: Live v1.3.0 to 100K+ Users",
        "\n  ".join(parts + connectors),
    )


def main() -> None:
    # Remove old merged v2 diagram if present
    old = ROOT / "arch-system-topology.svg"
    if old.exists():
        old.unlink()

    outputs = {
        "arch-master-architecture.svg": build_master_architecture(),
        "arch-system-context.svg": build_system_context(),
        "arch-software-engines.svg": build_software_engines(),
        "arch-cloud-deployment.svg": build_cloud_deployment(),
        "arch-concurrency-pipeline.svg": build_concurrency_pipeline(),
        "arch-tailscale-experiment.svg": build_tailscale_experiment(),
        "arch-security-flow.svg": build_security_flow(),
        "arch-cost-breakeven.svg": build_cost_breakeven(),
        "arch-cicd-ops-pipeline.svg": build_cicd_ops_pipeline(),
        "arch-cloud-overview.svg": build_cloud_overview(),
        "arch-scale-techniques.svg": build_scale_techniques(),
        "arch-discord-stage-cost.svg": build_discord_stage_cost(),
        "arch-future-scale-roadmap.svg": build_future_scale_roadmap(),
    }
    for name, content in outputs.items():
        p = ROOT / name
        p.write_text(content, encoding="utf-8")
        print(f"wrote {name} ({len(content):,} bytes)")


if __name__ == "__main__":
    main()
