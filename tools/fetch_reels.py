"""Download the reels used by the bomb game's phone feed into game/reels/.

Why: Instagram's embed iframe cannot be played, paused or autoplayed from our page, so the feed
plays plain <video> files instead. The files are signed CDN links found on each reel's public embed page.

Usage: python tools/fetch_reels.py            (downloads any reel not already in game/reels/)
       python tools/fetch_reels.py --force    (re-download everything)
Keep REEL_IDS in sync with REEL_IDS in game/bomb.js. For personal/local use; do not publish the videos.
"""
import re
import sys
import urllib.request
from pathlib import Path

REEL_IDS = ["CkPy6OgKLAF", "CLcmeqAF8f3", "CkK7rDLgSvG", "CLcrv6Oli5G", "ChT2O93qWPm"]
OUT = Path(__file__).resolve().parent.parent / "game" / "reels"
UA = {"User-Agent": "Mozilla/5.0"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read()


def mp4_url(reel_id):
    html = get(f"https://www.instagram.com/reel/{reel_id}/embed/").decode("utf-8", "replace")
    m = re.search(r"https:[^\"' ]*?\.mp4[^\"' ]*", html)
    if not m:
        raise RuntimeError("no mp4 link on the embed page (private, removed, or Instagram changed the page)")
    u = m.group(0)
    for a, b in (("\\\\\\/", "/"), ("\\/", "/"), ("\\\\u0026", "&"), ("\\u0026", "&"), ("&amp;", "&")):
        u = u.replace(a, b)
    return u.replace("\\", "")


def main():
    force = "--force" in sys.argv
    OUT.mkdir(parents=True, exist_ok=True)
    bad = 0
    for rid in REEL_IDS:
        dest = OUT / f"{rid}.mp4"
        if dest.exists() and dest.stat().st_size > 10000 and not force:
            print("have", rid)
            continue
        try:
            data = get(mp4_url(rid))
            if len(data) < 10000 or data[4:8] != b"ftyp":
                raise RuntimeError(f"not an mp4 ({len(data)} bytes)")
            dest.write_bytes(data)
            print("ok  ", rid, f"{len(data) / 1e6:.1f} MB")
        except Exception as e:  # keep going so one dead reel does not block the rest
            bad += 1
            print("FAIL", rid, e)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
