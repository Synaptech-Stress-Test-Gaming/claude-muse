"""Download the reels used by the bomb game's phone feed into game/reels/ and refresh REEL_IDS in game/bomb.js.

Why: Instagram's embed iframe cannot be played, paused or autoplayed from our page, so the feed plays plain
<video> files instead. The files are signed CDN links found on each reel's public embed page.

Input:  tools/reel_ids.txt   (one `<reel id>  <category>/<account>` per line, # comments allowed)
Output: game/reels/<id>.mp4  and the REEL_IDS list in game/bomb.js (between the /*REELS:BEGIN*/ and /*REELS:END*/ markers)

Usage:  python tools/fetch_reels.py              download anything missing, then refresh REEL_IDS
        python tools/fetch_reels.py --force      re-download everything
        python tools/fetch_reels.py --max-mb 6   skip reels bigger than this (default 6) to keep the game light
Only reels whose mp4 is on disk are listed in REEL_IDS, so dead, private, photo-only or oversize reels drop out.
For personal/local use; do not publish the videos.
"""
import json
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IDS_FILE = ROOT / "tools" / "reel_ids.txt"
OUT = ROOT / "game" / "reels"
BOMB_JS = ROOT / "game" / "bomb.js"
UA = {"User-Agent": "Mozilla/5.0"}
MARK = re.compile(r"/\*REELS:BEGIN\*/.*?/\*REELS:END\*/", re.S)


def get(url, limit=None):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        if limit and int(r.headers.get("Content-Length") or 0) > limit:
            raise RuntimeError(f"too big ({int(r.headers['Content-Length']) / 1e6:.1f} MB)")
        data = r.read(limit + 1) if limit else r.read()
        if limit and len(data) > limit:
            raise RuntimeError("too big")
        return data


def mp4_url(reel_id):
    html = get(f"https://www.instagram.com/reel/{reel_id}/embed/").decode("utf-8", "replace")
    m = re.search(r"https:[^\"' ]*?\.mp4[^\"' ]*", html)
    if not m:
        raise RuntimeError("no mp4 on the embed page (photo, private, removed, or Instagram changed the page)")
    u = m.group(0)
    for a, b in (("\\\\\\/", "/"), ("\\/", "/"), ("\\\\u0026", "&"), ("\\u0026", "&"), ("&amp;", "&")):
        u = u.replace(a, b)
    return u.replace("\\", "")


def read_ids():
    ids = []
    for line in IDS_FILE.read_text(encoding="utf-8").splitlines():
        line = line.split("#", 1)[0].strip()
        if line and line.split()[0] not in ids:
            ids.append(line.split()[0])
    return ids


def fetch_one(args):
    rid, force, limit = args
    dest = OUT / f"{rid}.mp4"
    if dest.exists() and dest.stat().st_size > 10000 and not force:
        return rid, "have", None
    try:
        data = get(mp4_url(rid), limit)
        if len(data) < 10000 or data[4:8] != b"ftyp":
            raise RuntimeError(f"not an mp4 ({len(data)} bytes)")
        dest.write_bytes(data)
        time.sleep(0.3)  # be polite
        return rid, "ok", f"{len(data) / 1e6:.1f} MB"
    except Exception as e:  # keep going so one dead reel does not block the rest
        return rid, "FAIL", str(e)


def write_ids(ids):
    have = [r for r in ids if (OUT / f"{r}.mp4").exists()]
    rows = ",\n    ".join(", ".join(json.dumps(r) for r in have[i:i + 6]) for i in range(0, len(have), 6))
    block = "/*REELS:BEGIN*/[\n    " + rows + "\n  ]/*REELS:END*/"
    js = BOMB_JS.read_text(encoding="utf-8")
    if not MARK.search(js):
        sys.exit("REELS:BEGIN/END markers not found in game/bomb.js")
    BOMB_JS.write_text(MARK.sub(lambda _: block, js, count=1), encoding="utf-8")
    return len(have)


def main():
    force = "--force" in sys.argv
    limit = int(float(sys.argv[sys.argv.index("--max-mb") + 1]) * 1e6) if "--max-mb" in sys.argv else 6_000_000
    OUT.mkdir(parents=True, exist_ok=True)
    ids = read_ids()
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(fetch_one, [(r, force, limit) for r in ids]))
    for rid, st, info in results:
        if st != "have":
            print(f"{st:4}", rid, info or "")
    n = write_ids(ids)
    bad = sum(1 for _, st, _ in results if st == "FAIL")
    size = sum(f.stat().st_size for f in OUT.glob("*.mp4")) / 1e6
    print(f"{n} reels in the feed ({size:.0f} MB on disk), {bad} failed")


if __name__ == "__main__":
    main()
