"""Short way to write a play. `th | en` in one string: both languages, split at the first ' | '."""

import json
import os
import re
import subprocess

OUT = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog/plays/"
)
SHOTS = {
    "pan",
    "pull",
    "closer",
    "rise",
    "cuts",
    "blur",
    "hand",
    "manga",
    "shade",
    "whip",
    "drop",
    "sway",
}
CUTS = {
    "none",
    "black",
    "curtain",
    "wipe",
    "iris",
    "blinds",
    "doors",
    "page",
    "white",
    "static",
}
MUSIC = {
    "playful",
    "tense",
    "romantic",
    "chill",
    "epic",
    "spooky",
    "quiet",
    "sad",
    "mystery",
    "action",
    "triumph",
    "festival",
    "lullaby",
    "jazz",
    "detective",
    "dreamy",
    "chase",
}
MOODS = {
    "clear",
    "evening",
    "night",
    "dark",
    "rain",
    "fog",
    "memory",
    "dream",
    "dawn",
    "snow",
    "storm",
    "neon",
    "alarm",
}
SPOTS = {
    "far-left",
    "left",
    "centre",
    "right",
    "far-right",
    "back-left",
    "back",
    "back-right",
    "near",
    "away",
}
SFX = {
    "ring",
    "message",
    "shutter",
    "typing",
    "static",
    "knock",
    "door",
    "slam",
    "steps",
    "clock",
    "bell",
    "gong",
    "glass",
    "crash",
    "punch",
    "sword",
    "magic",
    "boom",
    "thunder",
    "wind",
    "splash",
    "bubbles",
    "sizzle",
    "crickets",
    "train",
    "horn",
    "siren",
    "whistle",
    "coin",
    "cash",
    "correct",
    "buzzer",
    "drumroll",
    "rimshot",
    "scratch",
    "trombone",
    "fanfare",
    "applause",
}
ACTS = {"look", "read", "listen", "smell", "touch", "open", "watch", "dig"}
TONES = {
    "calm",
    "warm",
    "happy",
    "excited",
    "playful",
    "sarcastic",
    "deadpan",
    "stern",
    "serious",
    "dramatic",
    "flirty",
    "angry",
    "annoyed",
    "sad",
    "nervous",
    "scared",
    "surprised",
    "curious",
    "relieved",
    "whisper",
    "soft",
    "loud",
    "shout",
    "mutter",
    "low",
    "shaky",
    "slow",
    "fast",
    "hesitant",
}
SOUNDS = {
    "laugh",
    "chuckle",
    "giggle",
    "sigh",
    "gasp",
    "sob",
    "sniffle",
    "groan",
    "throat",
    "cough",
    "yawn",
}
FX = {
    "pop",
    "wave",
    "tremble",
    "whisper",
    "hop",
    "lunge",
    "fear",
    "knock",
    "aura",
    "push",
    "snap",
    "shake",
    "tilt",
    "spot",
    "flicker",
    "flash",
    "lines",
    "bars",
    "bang",
    "ask",
    "sweat",
    "anger",
    "love",
    "stars",
    "laugh",
    "comments",
    "storm",
    "combo",
    "confetti",
    "petals",
    "sparks",
    "smoke",
    "crack",
    "glitch",
}
FX |= {
    "pulse",
    "freeze",
    "rewind",
    "fireworks",
    "beams",
    "coins",
    "notes",
    "dizzy",
    "sleepy",
    "idea",
    "embers",
}
SFX |= {
    "paper",
    "stamp",
    "plop",
    "chime",
    "gasp",
    "rewind",
    "fireworks",
    "zip",
    "heartbeat",
    "camera",
    "snore",
    "cough",
    "meow",
    "dog",
    "typewriter",
    "cheer",
}
ANSWERS = {
    "sweet",
    "playful",
    "risky",
    "bold",
    "honest",
    "kind",
    "dodge",
    "blame",
    "bluff",
    "sneaky",
    "silent",
}
POSES = {"neutral", "roast-laugh", "shocked-rage", "facepalm-done"}


def t(s):
    if " | " not in s:
        raise ValueError('needs "th | en": ' + s[:60])
    th, en = s.split(" | ", 1)
    return {"th": th.strip(), "en": en.strip()}


def stage(s):
    """'mood:fog music:quiet cut:black shot:pan,closer fx:push@.4,flicker+ voice:soft,sigh gap:long via:phone show:prop.x ms:3000 sfx:knock@.3,door- stand:mom=left,boss=back'  (fx and sfx: + strong, - soft, @ when)"""
    out, voice = {}, {}
    for part in s.split():
        k, v = part.split(":", 1)
        if k == "mood":
            assert v in MOODS, v
            out["mood"] = v
        elif k == "music":
            assert v in MUSIC, v
            out["music"] = v
        elif k == "cut":
            assert v in CUTS, v
            out["cut"] = v
        elif k == "shot":
            out["shots"] = v.split(",")
            assert set(out["shots"]) <= SHOTS, v
        elif k == "fx":
            out["effects"] = []
            for f in [x for x in v.split(",") if x]:
                m = re.fullmatch(r"([a-z]+)([+-]?)(?:@([.\d]+))?", f)
                assert m and m[1] in FX, f
                e = {"id": m[1]}
                if m[2]:
                    e["power"] = {"+": "strong", "-": "soft"}[m[2]]
                if m[3]:
                    e["at"] = float(m[3])
                out["effects"].append(e)
        elif k == "sfx":
            out["sounds"] = []
            for f in v.split(","):
                m = re.fullmatch(r"([a-z]+)([+-]?)(?:@([.\d]+))?", f)
                assert m and m[1] in SFX, f
                e = {"id": m[1]}
                if m[2]:
                    e["power"] = {"+": "strong", "-": "soft"}[m[2]]
                if m[3]:
                    e["at"] = float(m[3])
                out["sounds"].append(e)
        elif k == "stand":
            out["stand"] = []
            for f in v.split(","):
                who, spot = f.split("=")
                assert spot in SPOTS, spot
                out["stand"].append({"who": who, "spot": spot})
        elif k == "voice":
            for x in v.split(","):
                if x in TONES:
                    voice["tone"] = x
                elif x in SOUNDS:
                    voice["sound"] = x
                else:
                    raise ValueError("voice " + x)
        elif k == "gap":
            voice["gap"] = v
        elif k == "via":
            voice["through"] = v
        elif k == "show":
            out["show"] = v
        elif k == "ms":
            out["ms"] = int(v)
        else:
            raise ValueError(part)
    if voice:
        out["voice"] = voice
    return out


def L(who, text, st="", pose=None, card=None, moves=None):
    """One line. who: cast id, 'you', or None for the storyteller. moves: [move('id', (at,x,y,size,tilt,pose), ...)]"""
    line = {"say": t(text)}
    if who:
        line["who"] = who
    if pose:
        assert pose in POSES, pose
        line["pose"] = pose
    s = stage(st)
    if card:
        s["card"] = t(card)
    if moves:
        s["moves"] = moves
    if s:
        line["stage"] = s
    return line


def move(who, *keys, jerky=False):
    names = ("at", "x", "y", "size", "tilt", "pose")
    m = {"who": who, "keys": [dict(zip(names, k)) for k in keys]}
    if jerky:
        m["jerky"] = True
    return m


def R(who, text, pose=None):
    r = {"say": t(text)}
    if who:
        r["who"] = who
    if pose:
        assert pose in POSES, pose
        r["pose"] = pose
    return r


def when(found=(), picked=(), **meters):
    """meters: trust=(3,None) means at least 3"""
    w = {"meters": [], "picked": list(picked)}
    for k, (lo, hi) in meters.items():
        m = {"id": k}
        if lo is not None:
            m["min"] = lo
        if hi is not None:
            m["max"] = hi
        w["meters"].append(m)
    if found:
        w["found"] = list(found)
    return w


def opt(id, label, reply, next, needs=None, tone=None, **change):
    o = {"id": id, "label": t(label), "next": next}
    if reply:
        o["reply"] = reply
    if change:
        o["change"] = change
    if needs:
        o["needs"] = needs
    if tone:
        assert tone in ANSWERS, tone
        o["tone"] = tone
    return o


def out(next, reply=None, **change):
    o = {"next": next}
    if reply:
        o["reply"] = reply
    if change:
        o["change"] = change
    return o


def ask(prompt, options=(), to=None, believed=None, doubted=None):
    a = {"kind": "ask", "prompt": t(prompt), "options": list(options)}
    if to:
        a["say"] = {"to": to, "believed": believed, "doubted": doubted}
    return a


def go(next):
    return {"kind": "go", "next": next}


def thing(
    id,
    asset,
    name,
    note,
    x,
    y=93,
    size=9,
    as_=None,
    flat=False,
    hidden=None,
    phone=None,
    tool=None,
    act=None,
    door=None,
    turns_on=None,
):
    """turns_on: {} or {'lights': True} (lamps, radios, fans). door: {'to': scene id, 'with': item id, 'code': '1234', 'hint': 'th | en'}"""
    o = {
        "id": id,
        "asset": "prop." + asset,
        "name": t(name),
        "x": x,
        "y": y,
        "size": size,
    }
    if note:
        o["note"] = t(note)
    if as_:
        assert as_ in ("look", "paper", "phone"), (
            f"as_ is look, paper or phone, not {as_}"
        )
        o["as"] = as_
    if flat:
        o["flat"] = True
    if hidden:
        o["hidden"] = hidden
    if phone:
        o["phone"] = phone
    if tool:
        o["tool"] = tool
    if turns_on is not None:
        o["turnsOn"] = turns_on
    if act:
        assert act in ACTS, act
        o["act"] = act
    if door:
        o["door"] = {**door, **({"hint": t(door["hint"])} if "hint" in door else {})}
    return o


def item(id, asset, name, note, as_=None, phone=None, tool=None):
    o = thing(id, asset, name, note, 0, 0, 5, as_, False, None, phone, tool)
    for k in ("x", "y", "size"):
        del o[k]
    return o


def hide(gives, hint, with_=None, code=None):
    h = {"gives": gives, "hint": t(hint)}
    if with_:
        h["with"] = with_
    if code:
        h["code"] = code
    return h


def tool(kind, how):
    return {"kind": kind, "how": t(how)}


def deal(
    id,
    who,
    reply,
    wants=None,
    gives=None,
    price=None,
    talk=False,
    needs=None,
    next=None,
    **change,
):
    d = {"id": id, "who": who, "reply": reply}
    if wants:
        d["wants"] = wants
    if gives:
        d["gives"] = gives
    if price:
        d["price"] = {"meter": price[0], "amount": price[1]}
    if talk:
        d["byTalk"] = True
    if needs:
        d["needs"] = needs
    if next:
        d["next"] = next
    if change:
        d["change"] = change
    return d


def scene(id, name, backdrop, lines, after, things=None, deals=None, dark=False):
    s = {
        "id": id,
        "name": t(name),
        "backdrop": "backdrop." + backdrop,
        "lines": lines,
        "after": after,
    }
    if things:
        s["things"] = things
    if deals:
        s["deals"] = deals
    if dark:
        s["dark"] = True
    return s


def cast(id, name, portrait, about, secret, voice=None):
    """voice: another character whose voice they borrow"""
    return {
        "id": id,
        "name": t(name),
        "portrait": portrait,
        "about": t(about),
        "secret": t(secret),
        **({"voice": voice} if voice else {}),
    }


def meter(id, label, start, goal, look, about):
    """look: heart trust laugh calm anger fear secret rumour crowd money time clue courage team skill. about: what makes it rise, max 90"""
    return {
        "id": id,
        "label": t(label),
        "start": start,
        "goal": goal,
        "look": look,
        "about": t(about),
    }


def ending(id, tone, title, text, hint, lines=(), when=None, backdrop=None):
    e = {
        "id": id,
        "title": t(title),
        "text": t(text),
        "tone": tone,
        "lines": list(lines),
        "_hint": t(hint),
    }
    if when:
        e["when"] = when
    if backdrop:
        e["backdrop"] = "backdrop." + backdrop
    return e


def words(th_must, en_must, th_ban, en_ban):
    f = lambda a, b: [
        {"th": x.strip(), "en": y.strip()}
        for x, y in zip(a.split(","), b.split(","), strict=True)
    ]
    return {"must": f(th_must, en_must), "banned": f(th_ban, en_ban)}


def after(story, title, part, *openings):
    """This play is a later part. openings: (id of the ending before, its title, [lines]) and one [lines] for everybody else."""
    ways = [
        {"ending": o[0], "title": t(o[1]), "lines": o[2]}
        if isinstance(o, tuple)
        else {"lines": o}
        for o in openings
    ]
    return {"story": story, "title": t(title), "part": part, "openings": ways}


def play(
    id,
    title,
    tagline,
    synopsis,
    mood,
    genre,
    cast,
    meters,
    scenes,
    endings,
    words,
    leads_to,
    items=None,
    map=None,
    strictness="normal",
    cover=None,
    follows=None,
    helper=None,
):
    hints = {e["id"]: e.pop("_hint") for e in endings}
    p = {
        "title": t(title),
        "tagline": t(tagline),
        "synopsis": t(synopsis),
        "mood": mood,
        "cast": cast,
        "meters": meters,
        "scenes": scenes,
    }
    if genre:
        p["genre"] = genre
    if items:
        p["items"] = items
    if map:
        p["map"] = [
            {"scene": m} if isinstance(m, str) else {"scene": m[0], "needs": m[1]}
            for m in map
        ]
    if cover:
        p["cover"] = cover
    if follows:
        p["follows"] = follows
    if helper:
        p["helper"] = helper
    p.update(
        endings=endings,
        words=words,
        rules={"judge": "ai", "rounds": 3, "strictness": strictness},
        remix=True,
        hints=hints,
        leadsTo={"id": leads_to[0], "line": t(leads_to[1])},
    )
    from lies import with_lies

    p = with_lies(p, id, t, L)
    os.makedirs(OUT, exist_ok=True)
    # Others read this folder all the time, so nothing broken may ever lie in it.
    draft = os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "draft-" + id + ".json"
    )
    with open(draft, "w") as f:
        json.dump(p, f, ensure_ascii=False, indent=2)
        f.write("\n")
    ok = (
        subprocess.run(
            ["node", os.path.join(os.path.dirname(draft), "parse.mts"), draft],
            check=False,
        ).returncode
        == 0
    )
    if ok:
        os.replace(draft, OUT + id + ".json")
    else:
        raise SystemExit(
            "NOT WRITTEN: fix the problems above; the last good version is still in place"
        )
