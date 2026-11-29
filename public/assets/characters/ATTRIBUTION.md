# Character assets

All character models and animations are by **Quaternius** (https://quaternius.com) and released
under **CC0 1.0 Universal** (public domain, https://creativecommons.org/publicdomain/zero/1.0/).
Attribution is not required; it is given here gladly. Support the author: https://www.patreon.com/quaternius

| File | Source pack | Source file(s) | Changes |
|---|---|---|---|
| `male_peasant.glb` | Modular Character Outfits – Fantasy [Standard] (https://quaternius.itch.io/modular-character-outfits-fantasy) | `Exports/glTF (Godot-Unreal)/Outfits/Male_Peasant.gltf` | Packed to GLB; only base colour kept; cloth texture desaturated (greyscale, levels) and downscaled to 1024 px JPEG so it can be dyed in code; skin to 512 px. |
| `male_ranger.glb` | same | `Outfits/Male_Ranger.gltf` | same (hood and bracer meshes are hidden at runtime) |
| `female_peasant.glb` | same | `Outfits/Female_Peasant.gltf` | same |
| `male_body.glb` | Universal Base Characters [Standard] (https://quaternius.itch.io/universal-base-characters) | `Base Characters/Godot - UE/Superhero_Male_FullBody.gltf` + `Textures/` | Packed to GLB, textures downscaled to JPEG. Only the head is drawn (cut out at runtime). |
| `female_body.glb` | same | `Superhero_Female_FullBody.gltf` | same |
| `hair_beard.glb`, `hair_parted.glb`, `hair_long.glb` | same | `Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/Hair_Beard, Hair_SimpleParted, Hair_Long` | Packed to GLB, 256 px textures; hair is darkened in code. |
| `animations.glb` | Universal Animation Library [Standard] (https://quaternius.itch.io/universal-animation-library, mirror: https://opengameart.org/content/universal-animation-library) | `Unreal Engine/AL_Standard.fbx`: Idle_Loop, Idle_Talking_Loop, Walk_Loop, Walk_Formal_Loop, Jog_Fwd_Loop, Sprint_Loop, Jump_Start, Jump_Loop, Jump_Land, Death01, Punch_Cross, Sword_Attack | Converted FBX → glTF; kept bone rotations + hip translation only (no root motion, no scale keys). |
| `animations.glb` | Universal Animation Library 2 [Standard] (https://quaternius.itch.io/universal-animation-library-2, mirror: https://opengameart.org/content/universal-animation-library-2) | `Unreal-Godot/UAL2_Standard.glb`: ClimbUp_1m_RM, Idle_FoldArms_Loop, Melee_Hook | Same track filtering; root motion removed. |

All packs share the same Unreal-style 65-bone skeleton, so every clip plays on every model.
Turbans, helmet, spear, khanjar and talwar are procedural geometry in `src/characters/props.ts`.

Total size: ~6.6 MB.
