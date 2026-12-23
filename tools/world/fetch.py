"""Downloads what world/build.py needs, all CC0, into a folder. See tools/README.md."""

import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # `python -I` leaves the script's own folder out

from textures import SETS

SKY = "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/kloppenheim_06_puresky_4k.hdr"
MARBLE = "https://ambientcg.com/get?file=Marble012_1K-JPG.zip"
#: Our name of each picture, and Poly Haven's.
KINDS = {"diff": "Diffuse", "nor": "nor_gl", "arm": "arm"}


def get(url):
    request = urllib.request.Request(url, headers={"User-Agent": "asset-fetch"})
    return urllib.request.urlopen(request, timeout=60).read()


def keep(path, url):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(get(url))
        print(path)


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: fetch.py <folder for the downloads>")
    folder = Path(sys.argv[1])
    for theirs, resolution, _, _ in SETS.values():
        files = json.loads(get(f"https://api.polyhaven.com/files/{theirs}"))
        for kind, name in KINDS.items():
            keep(folder / "textures" / theirs / f"{kind}_{resolution}.jpg", files[name][resolution]["jpg"]["url"])
    keep(folder / Path(SKY).name, SKY)
    if not (folder / "Marble012").exists():
        zipfile.ZipFile(io.BytesIO(get(MARBLE))).extractall(folder / "Marble012")


if __name__ == "__main__":
    main()
