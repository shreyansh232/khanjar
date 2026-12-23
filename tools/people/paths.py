"""Where the downloads lie and where results go. Both come from the command line (see build.py); nothing here is one machine's."""

from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
_given = {}


def use(sources, out_folder):
    _given.update(sources=Path(sources), out=Path(out_folder))


def source(name):
    """A download."""
    return _given["sources"] / name


def makehuman_data(name):
    return source("makehuman/makehuman/data") / name


def asset(name):
    """One of Makehuman's system assets."""
    return source("system_assets") / name


def rig_file(name):
    return source("mpfb2/src/mpfb/data/rigs/standard") / name


def result(name):
    return _given["out"] / name


def shipped(name):
    """A file the game already has."""
    return PROJECT / "public/assets" / name
