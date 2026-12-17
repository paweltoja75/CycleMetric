#!/usr/bin/env python3
"""Zmienia docs/cowen/kanaly.json na podstawie tytułu zgłoszenia z aplikacji:
  "[kanał+] UCxxxxxxxxxxxxxxxxxxxxxx Nazwa kanału"  -> dopisuje
  "[kanał-] UCxxxxxxxxxxxxxxxxxxxxxx Nazwa kanału"  -> usuwa
"""
import json, re, sys
from pathlib import Path

MAX = 15
P = Path(__file__).resolve().parents[2] / "docs" / "cowen" / "kanaly.json"


def apply(title, lst):
    m = re.match(r"\s*\[kana[łl]([+-])\]\s+(UC[\w-]{22})\s*(.*)$", title)
    if not m:
        raise ValueError("Nie rozumiem tytułu: " + title)
    op, cid, name = m.group(1), m.group(2), (m.group(3).strip() or m.group(2))[:80]
    lst = [c for c in lst if c.get("id") != cid]
    if op == "+":
        if len(lst) >= MAX:
            raise ValueError(f"Limit {MAX} kanałów")
        lst.append({"id": cid, "name": name})
    return lst


if __name__ == "__main__":
    cur = json.loads(P.read_text()) if P.exists() else []
    new = apply(sys.argv[1], cur)
    P.write_text(json.dumps(new, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps(new, ensure_ascii=False))
