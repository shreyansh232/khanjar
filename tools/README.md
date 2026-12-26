# Tools

Scripts that build the shipped assets. The game does not need them to run; they are here so that an asset can be changed again.

## clips

Builds `public/assets/characters/animations.glb`: the skeleton every person shares and all 61 clips. It keeps most clips of
the base file, cuts eight gaits out of motion captures, gives the walk, both runs and the sprint the arms and trunk of
captured people, makes six fighting moves out of library clips with shorter lunges, makes eight climbing clips out of
captures of a man on a climbing frame (two hangs, a reach up with either hand, and a step sideways each way, on the wall and
hanging free), seven clips out of captures of a man setting off and pulling up, four out of one of a man jumping over
something at a run, the roll he comes down in off a height, a creep and a crouched stand out of takes of a man
sneaking, and three of a man standing to fight out of one of a boxer.

```sh
python3 -I tools/clips/build.py <folder with the sources> public/assets/characters/animations.glb
```

Python 3.12.4, numpy 2.3.5. No other package.

The sources are not in the project. Put these twenty-two files into one folder; the tool checks that they are the right ones.

| File | From | Licence |
|---|---|---|
| `animations.base.glb` | This project's history: `git show 885f7b3:public/assets/characters/animations.glb > animations.base.glb`. It holds clips of Quaternius's Universal Animation Library and Universal Animation Library 2, converted to glTF without root motion. | CC0 1.0 |
| `UAL2_Standard.glb` | Universal Animation Library 2 [Standard] by Quaternius, https://quaternius.itch.io/universal-animation-library-2, in the folder `Unreal-Godot/`. Used: `Sword_Regular_A_Rec`, `Sword_Regular_B_Rec`. | CC0 1.0 |
| `Neutral_FW.bvh`, `Neutral_FR.bvh`, `Neutral_BW.bvh`, `Neutral_BR.bvh`, `Neutral_SW.bvh`, `Neutral_SR.bvh` | 100STYLE by Ian Mason, Sebastian Starke and Taku Komura, https://zenodo.org/records/8127870, in `100STYLE.zip`, folder `100STYLE/Neutral/` | CC BY 4.0 |
| `01_02.bvh`, `01_06.bvh`, `01_12.bvh`, `01_14.bvh` | CMU Graphics Lab Motion Capture Database, http://mocap.cs.cmu.edu, subject 1 ("playground"), in Bruce Hahne's BVH conversion (120 frames a second), https://sites.google.com/a/cgspeed.com/cgspeed/motion-capture | Free to use, also commercially; acknowledgement asked for (see `ATTRIBUTION.md`) |
| `104_54.bvh`, `16_57.bvh`, `127_20.bvh`, `127_24.bvh`, `127_28.bvh`, `139_33.bvh`, `139_34.bvh`, `16_33.bvh`, `08_01.bvh`, `104_57.bvh`, `15_13.bvh` | The same database, subjects 08, 15, 16, 104, 127 and 139 (the same files at https://github.com/una-dinosauria/cmu-mocap, under `data/`) | The same |

Which source each clip comes from is in `GAITS` and `CUTS` at the top of `build.py` and, for the climbing clips, at the
top of `climb.py` and `top.py` and, for the starts and stops, of `ground.py`, for the vaults of `over.py`, for the roll of `roll.py`,
for the creeping of `sneak.py`, for the arms of the forward gaits, of `swing.py` and, for the fighting stance, of
`fight.py`,
with the span cut out of each take; credits for the shipped file are in
`public/assets/characters/ATTRIBUTION.md`.

The climbing clips are fitted to the hero's arms and legs, read from `public/assets/characters/arman.glb`, and to the holds
of the game, in `holds.py`: rebuild them when either changes. The two hangs are the captured man's poses, with his hands
and feet put on the game's holds. The reach is only partly his: the rise, and when and where each hand and foot goes, are
planned in `push.py`; from the capture come the turning of trunk and head, its time stretched to that plan, and a share of
the sway of his hips. The step sideways is planned in `shimmy.py`: there is no recording of a man going along a ledge,
so its travel, hands and feet are ours, and from one swing of the captured man, played faster and smaller, come the
movement of his hips and the turns of trunk, head and hanging legs. A reach down is the reach up taken backwards with
the head turned to look down. The way over the top (`top.py`) is planned on the game's parapet, hips, hands and feet; from
the capture comes only how a man's trunk lies as he presses himself up on straight arms; letting himself down over the
edge is the same backwards. The vaults are a captured running jump with its rise
taken out (the game lifts him as high as the thing stands); for a high one the leap is banked onto one side in `over.py`,
which is planned: there is no recording of a man going over something with a hand on it.

The three fighting clips (`fight.py`) move the hips, legs, trunk, head and off arm: the sword arm belongs to the blade,
and keeps whatever the game is playing. `Fight_Stance` is a boxer shifting from foot to foot, made to loop, turned so that
his left side leads, with trunk and head calmed, and standing 2 cm taller than he did. `Fight_Gather` and
`Fight_Gather_Back` are planned on top of that stance with the timing of one captured punch: where the weight goes, how far
the hips and shoulders turn and when, and how far he leans; the feet stay where the stance has them. The off arm, which
holds nothing, is posed by hand against his ribs: on the upright trunk the library's arm stuck out. The game shows it on
guard and through the gathering.

To check the tool, write to another file and compare: from these sources the result is the shipped file, byte for byte
(`cmp new.glb public/assets/characters/animations.glb`).

A changed clip needs its numbers changed in the game too: a gait's speed and the moments its feet land in
`src/characters/motion/gaits.ts`, a cut's start and speed in `src/characters/motion/clipTable.ts`, and what the tool
prints: the timing of the reach and of the step in `src/characters/motion/climbClips.ts`, the travel of each start and stop in
`src/characters/motion/groundClips.ts`, the moments and places of each vault in `src/characters/motion/vaultClips.ts`, and
the creep's line of the gait table in `src/characters/motion/gaits.ts`.

## people

Builds, into `public/assets/characters/`: a `.glb` and a `_skin.webp` for each of the twelve people, `arms.glb` (weapons),
`hair.webp` (brows, lashes, strands) and `weave.webp` (threads). A person is a Makehuman body dressed by script: garments are
cut from the body's own measurements and fall over it in Blender's cloth simulation, which is why it needs `bpy`.

```sh
python3 -I tools/people/build.py <folder with the sources> public/assets/characters arman
python3 -I tools/people/build.py <folder with the sources> <another folder> guard_mail woman_ghagra --look <folder for pictures>
```

Any names out of `arman`, `mukund`, `guard_mail`, `guard_quilt`, `brute`, `agile`, `archer`, `man_jama`, `man_dhoti`, `man_old`,
`woman_ghagra`, `woman_peshwaz`, `arms`, `hair`, `weave`, or `all`. `--look` also draws each person from three sides.

Python 3.11.14 with bpy 5.0.1, numpy 1.26.4, scipy 1.17.1, Pillow 13.0.0. No Blender is needed besides the `bpy` package.

The sources are not in the project. Put them into one folder under these names:

| Name in the folder | From | Licence |
|---|---|---|
| `makehuman/` | `git clone https://github.com/makehumancommunity/makehuman.git`, commit `a8bc2d5`. Used: `makehuman/data/3dobjs/base.obj` and `makehuman/data/targets/` (body and face shapes). | assets CC0 1.0 |
| `mpfb2/` | `git clone https://github.com/makehumancommunity/mpfb2.git`, commit `30c159e`. Used: the `game_engine` rig and its weights in `src/mpfb/data/rigs/standard/`. | assets CC0 1.0 |
| `system_assets/` | Unpack https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip into it (281 MB, SHA-256 `b542127a…28a0107`). Used: skins, eyes, brows, lashes. | CC0 1.0 |
| `male_body.glb` | This project's history: `git show 35989de:public/assets/characters/male_body.glb > male_body.glb`. Universal Base Characters [Standard] by Quaternius, https://quaternius.itch.io/universal-base-characters. Used: only the names, parents and rest pose of its bones, which all clips are made for. | CC0 1.0 |

Who wears what is in `people.py` and `arman.py`; how soldiers, townsmen and women are dressed in `looks.py`; one module for each
kind of garment. Dyes are not in these files: a vertex carries the number of its material (`SLOTS` in `assemble.py`, the same
order as in `src/characters/dye.ts`), and the game colours it.

To check the tool, build into another folder and compare: from these sources every file is the shipped one, byte for byte. A
person takes about a minute.

## world

Builds, into `public/assets/world/`: the surfaces (`<name>_c.webp`, `<name>_n.webp`), `leaves.webp`, `plants.glb`, `sky_4k.webp`
and `ripples.webp`. Leaves, plants and ripples are drawn and grown by script and need no download.

```sh
python3 -I tools/world/fetch.py <folder for the sources>
python3 -I tools/world/build.py <folder with the sources> public/assets/world textures sky
```

Any of `textures`, `leaves`, `plants`, `sky`, `ripples`, or `all`. Python 3.11.14 with numpy 1.26.4 and Pillow 13.0.0.

`fetch.py` downloads these (about 100 MB):

| What | From | Licence |
|---|---|---|
| Seventeen surfaces, colour, normal and `arm` picture of each in 1K or 2K | https://polyhaven.com/a/ and the name in `SETS` in `textures.py`; authors in `public/assets/world/ATTRIBUTION.md` | CC0 1.0 |
| Marble | https://ambientcg.com/a/Marble012, 1K-JPG | CC0 1.0 |
| Sky | https://polyhaven.com/a/kloppenheim_06_puresky, 4K HDR | CC0 1.0 |

`textures` prints the mean colour of each surface. A changed surface needs that number in `src/world/surfaces.ts`, or it is drawn
too light or too dark. `plants.py` cuts its cards out of `leaves.webp` by `CELLS` in `leaves.py`: change both together.

To check it, build into another folder and compare, as above: these files come out byte for byte as well.
