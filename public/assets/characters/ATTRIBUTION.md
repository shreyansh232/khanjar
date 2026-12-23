# Character assets

All character models, and all animations except the walking and side-stepping gaits credited below to
**100STYLE** (CC BY 4.0), are by **Quaternius** (https://quaternius.com) and released under
**CC0 1.0 Universal** (public domain, https://creativecommons.org/publicdomain/zero/1.0/).
Attribution is not required for those; it is given here gladly. Support the author: https://www.patreon.com/quaternius

| File | Source pack | Source file(s) | Changes |
|---|---|---|---|
| `male_peasant.glb` | Modular Character Outfits – Fantasy [Standard] (https://quaternius.itch.io/modular-character-outfits-fantasy) | `Exports/glTF (Godot-Unreal)/Outfits/Male_Peasant.gltf` | Packed to GLB; only base colour kept; cloth texture desaturated (greyscale, levels) and downscaled to 1024 px JPEG so it can be dyed in code; skin to 512 px. |
| `male_ranger.glb` | same | `Outfits/Male_Ranger.gltf` | same (hood and bracer meshes are hidden at runtime) |
| `female_peasant.glb` | same | `Outfits/Female_Peasant.gltf` | same |
| `male_body.glb` | Universal Base Characters [Standard] (https://quaternius.itch.io/universal-base-characters) | `Base Characters/Godot - UE/Superhero_Male_FullBody.gltf` + `Textures/` | Packed to GLB, textures downscaled to JPEG. Only the head is drawn (cut out at runtime). |
| `female_body.glb` | same | `Superhero_Female_FullBody.gltf` | same |
| `hair_beard.glb`, `hair_parted.glb`, `hair_long.glb` | same | `Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Beard, Hair_SimpleParted, Hair_Long` | Packed to GLB, 256 px textures; hair is darkened in code. |
| `animations.glb` | Universal Animation Library [Standard] (https://quaternius.itch.io/universal-animation-library, mirror: https://opengameart.org/content/universal-animation-library) | `Unreal Engine/AL_Standard.fbx`: Idle_Loop, Idle_Talking_Loop, Walk_Formal_Loop, Jog_Fwd_Loop, Sprint_Loop, Crouch loops, Jump_*, Roll, Hit_Chest, Hit_Head, Death01, Punch_*, Sword_Idle, Sword_Attack | Converted FBX → glTF; kept bone rotations + hip translation only (no root motion, no scale keys). `Cut_Overhead` is Sword_Attack with its lunge shortened. |
| `animations.glb` | Universal Animation Library 2 [Standard] (https://quaternius.itch.io/universal-animation-library-2, mirror: https://opengameart.org/content/universal-animation-library-2) | `Unreal-Godot/UAL2_Standard.glb`: ClimbUp_1m_RM, Idle_FoldArms_Loop, Idle_Shield_Break, Hit_Knockback, Sword_Block, Sword_Regular_A/B/C and their recoveries, Melee_Hook and its recovery | Same track filtering; root motion removed. `Cut_A`, `Cut_B`, `Cut_C` and `Stab_Hook` are the strikes with shorter lunges (legs re-solved) joined to their recoveries; `Counter_Cut` joins the end of Sword_Block to Cut_B. |
| `animations.glb` | **100STYLE** by Ian Mason, Sebastian Starke and Taku Komura (https://zenodo.org/records/8127870, paper: *Real-Time Style Modelling of Human Locomotion via Feature-Wise Transformations and Local Motion Phases*, DOI 10.1145/3522618), licensed **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/) | `Neutral_FW, FR, BW, BR, SW, SR.bvh` | Changed: one cycle cut from each capture, made to loop, retargeted to this skeleton, strides lengthened and speed adjusted: `Walk_Fwd`, `Jog_Slow_Fwd`, `Walk_Back`, `Jog_Back`, `Walk_Left`, `Walk_Right`, `Jog_Left`, `Jog_Right`. |

All packs share the same Unreal-style 65-bone skeleton, so every clip plays on every model.
Turbans, helmet, spear, khanjar and talwar are procedural geometry in `src/characters/props.ts`.

Total size: ~6.6 MB.
