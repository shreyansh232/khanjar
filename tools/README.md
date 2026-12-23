# Tools

Scripts that build the shipped assets. The game does not need them to run; they are here so that an asset can be changed again.

## clips

Builds `public/assets/characters/animations.glb`: the skeleton every person shares and all 36 clips. It keeps most clips of
the base file, cuts eight gaits out of motion captures, and makes six fighting moves out of library clips with shorter lunges.

```sh
python3 -I tools/clips/build.py <folder with the sources> public/assets/characters/animations.glb
```

Python 3.12.4, numpy 2.3.5. No other package.

The sources are not in the project. Put these eight files into one folder; the tool checks that they are the right ones.

| File | From | Licence |
|---|---|---|
| `animations.base.glb` | This project's history: `git show 885f7b3:public/assets/characters/animations.glb > animations.base.glb`. It holds clips of Quaternius's Universal Animation Library and Universal Animation Library 2, converted to glTF without root motion. | CC0 1.0 |
| `UAL2_Standard.glb` | Universal Animation Library 2 [Standard] by Quaternius, https://quaternius.itch.io/universal-animation-library-2, in the folder `Unreal-Godot/`. Used: `Sword_Regular_A_Rec`, `Sword_Regular_B_Rec`. | CC0 1.0 |
| `Neutral_FW.bvh`, `Neutral_FR.bvh`, `Neutral_BW.bvh`, `Neutral_BR.bvh`, `Neutral_SW.bvh`, `Neutral_SR.bvh` | 100STYLE by Ian Mason, Sebastian Starke and Taku Komura, https://zenodo.org/records/8127870, in `100STYLE.zip`, folder `100STYLE/Neutral/` | CC BY 4.0 |

Which source each clip comes from is in `GAITS` and `CUTS` at the top of `build.py`; credits for the shipped file are in
`public/assets/characters/ATTRIBUTION.md`.

To check the tool, write to another file and compare: from these sources the result is the shipped file, byte for byte
(`cmp new.glb public/assets/characters/animations.glb`).

A changed clip needs its numbers changed in the game too: a gait's speed and the moments its feet land in
`src/characters/motion/gaits.ts`, a cut's start and speed in `src/characters/motion/clipTable.ts`.
