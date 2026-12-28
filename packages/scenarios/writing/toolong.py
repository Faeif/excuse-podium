"""toolong.py <id>: every text in the draft that is over its limit, all at once."""

import json
import os
import sys

q = f"{os.path.dirname(os.path.abspath(__file__))}/draft-{sys.argv[1]}.json"
if not os.path.exists(q):
    sys.exit()
M = {
    "label": 90,
    "text": 320,
    "say": 230,
    "note": 200,
    "tagline": 140,
    "synopsis": 200,
    "prompt": 160,
    "title": 80,
    "line": 160,
    "card": 60,
}


def walk(o, p=""):
    if isinstance(o, dict):
        if set(o) == {"th", "en"}:
            k = p.split(".")[-1]
            m = M.get(k, 999)
            if k == "name" and "things" in p:
                m = 40
            if k == "say":
                m = {"th": 190, "en": 230}
            for l in o:
                lim = m[l] if isinstance(m, dict) else m
                if len(o[l]) > lim:
                    print(f"  {p} {l} {len(o[l])}>{lim}: {o[l]}")
        else:
            for k in o:
                walk(o[k], p + "." + k)
    elif isinstance(o, list):
        for i, x in enumerate(o):
            walk(x, f"{p}.{i}")


with open(q) as f:
    walk(json.load(f))
