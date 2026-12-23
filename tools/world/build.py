"""Builds the world's surfaces, plants, sky and water for public/assets/world. See tools/README.md."""

import argparse
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]  # `python -I` leaves the script's own folder out

from leaves import leaves
from plants import plants
from ripples import ripples
from sky import sky
from textures import textures

MAKE = {"textures": textures, "leaves": leaves, "plants": plants, "sky": sky, "ripples": ripples}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path, help="folder with the downloads (only textures and sky read it)")
    parser.add_argument("out", type=Path, help="folder the files go to")
    parser.add_argument("names", nargs="+", choices=["all", *MAKE])
    given = parser.parse_args()
    for name, make in MAKE.items():
        if name in given.names or "all" in given.names:
            make(given.sources, given.out)
            print(name, "done", flush=True)


if __name__ == "__main__":
    main()
