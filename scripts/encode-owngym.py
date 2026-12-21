"""Package the selected male GIFs as independently seekable WebP frames."""
import hashlib
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

from PIL import Image, ImageSequence

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "qa" / "owngym"
BASE = "https://assets.owngym.app/gifs/male/"


def encode(item):
    key = item["sourceId"]
    if not re.fullmatch(r"[A-Za-z0-9_-]+", key):
        raise ValueError(key)
    gif = CACHE / "male" / (key + ".gif")
    if not gif.is_file():
        if "--fetch" not in sys.argv:
            raise FileNotFoundError(f"{gif} missing. Run import-animations.cjs --fetch")
        with urlopen(BASE + gif.name + "?v=" + item["version"], timeout=40) as response:
            data = response.read()
        if hashlib.sha256(data).hexdigest() != item["sha256"]:
            raise ValueError(f"Upstream content changed: {key}")
        gif.write_bytes(data)
    if hashlib.sha256(gif.read_bytes()).hexdigest() != item["sha256"]:
        raise ValueError(f"Unexpected source file: {key}")
    out = CACHE / "encoded" / key
    out.mkdir(parents=True, exist_ok=True)
    with Image.open(gif) as source:
        if source.format != "GIF" or max(source.size) > 1024 or not 2 <= source.n_frames <= 120:
            raise ValueError(f"Unexpected GIF: {key}")
        frames = [frame.convert("RGB") for frame in ImageSequence.Iterator(source)]
    timings = [frame.info["duration"] for frame in frames]
    # kmax=1 keeps every frame independently decodable by the offline player.
    frames[0].save(out / "animation.webp", save_all=True, append_images=frames[1:],
                   duration=timings, loop=0, kmin=1, kmax=1, quality=91, method=4)
    frames[0].save(out / "poster.webp", quality=92, method=4)
    thumb = frames[item["thumbFrame"]].copy()
    thumb.thumbnail((160, 160), Image.Resampling.LANCZOS)
    thumb.save(out / "thumb.webp", quality=90, method=4)
    with Image.open(out / "animation.webp") as result:
        if result.size != frames[0].size or result.n_frames != len(timings):
            raise ValueError(f"Unexpected WebP: {key}")
        for i, frame in enumerate(ImageSequence.Iterator(result)):
            frame.load()
            if frame.info["duration"] != timings[i]:
                raise ValueError(f"Timing changed in {key} frame {i}")
    return key, dict(width=result.width, height=result.height,
                     frames=len(frames), durationMs=sum(timings))


if __name__ == "__main__":
    (CACHE / "male").mkdir(exist_ok=True, parents=True)
    selected = json.loads((ROOT / "scripts" / "owngym.json").read_bytes())
    with ThreadPoolExecutor(max_workers=4) as workers:
        print(json.dumps(dict(workers.map(encode, selected))))
