"""Builds the people, their weapons and what they share for public/assets/characters. See tools/README.md."""

import argparse
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]  # `python -I` leaves the script's own folder out

import paths
from arman import arman
from arms import arms
from cloth import empty_scene
from hair import hair_atlas
from people import PEOPLE, PREVIEW_DYES
from preview import preview
from weave import weave

SHARED = {"arms": arms, "hair": hair_atlas, "weave": weave}
FIGURES = {"arman": arman, **{name: (lambda make=make: make().P) for name, make in PEOPLE.items()}}


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", help="folder with the downloads")
    parser.add_argument("out", help="folder the files go to")
    parser.add_argument("names", nargs="+", metavar="name", help="all, or any of: " + ", ".join([*SHARED, *FIGURES]))
    parser.add_argument("--look", metavar="FOLDER", help="also draw each person, for a look before the game")
    given = parser.parse_args()
    unknown = set(given.names) - {"all", *SHARED, *FIGURES}
    if unknown:
        parser.error(f"nothing here is called {', '.join(sorted(unknown))}")
    return given


def main():
    given = arguments()
    paths.use(given.sources, given.out)
    for name, make in {**SHARED, **FIGURES}.items():
        if name not in given.names and "all" not in given.names:
            continue
        start = time.time()
        empty_scene()
        parts = make()
        print(name, "made in", round(time.time() - start), "s", flush=True)
        if given.look and name in FIGURES:
            dyes = {} if name == "arman" else {**PREVIEW_DYES["guard_mail"], **PREVIEW_DYES.get(name, {})}
            preview(str(Path(given.look) / f"{name}.png"), parts, paths.result(f"{name}_skin.webp"), pal=dyes)


if __name__ == "__main__":
    main()
