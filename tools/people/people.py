"""Everyone but Arman: who they are and what they wear."""

from looks import SA, porter, skin, soldier, townsman, woman
from makehuman import macro

#: What MakeHuman leaves too hard in a woman's face.
SOFT = {
    "neck/neck-scale-horiz-decr": 0.5,
    "neck/neck-double-decr": 0.4,
    "chin/chin-width-decr": 0.35,
    "chin/chin-prominent-decr": 0.3,
    "mouth/mouth-angles-up": 0.35,
    "mouth/mouth-scale-vert-incr": 0.2,
    "eyebrows/eyebrows-trans-up": 0.3,
}

PEOPLE = dict(
    guard_mail=lambda: soldier(
        "guard_mail",
        macro("male", 0.42, 0.78, 0.55, 0.56, SA, 0.6),
        skin("middleage_male", 0.56),
        mail=True,
        helm=True,
        faces={"nose/nose-hump-incr": 0.4, "chin/chin-bones-incr": 0.3},
    ),
    guard_quilt=lambda: soldier(
        "guard_quilt",
        macro("male", 0.22, 0.72, 0.52, 0.55, SA, 0.6),
        skin("young_male", 0.66),
        quilted=True,
        tail=0.26,
        beardy=(0.010, 0.016),
        faces={"head/head-square": 0.4, "nose/nose-scale-horiz-incr": 0.4},
    ),
    brute=lambda: soldier(
        "brute",
        macro("male", 0.35, 1.0, 0.78, 0.70, SA, 0.5),
        skin("middleage_male", 0.62),
        mail=True,
        plate=True,
        helm=True,
        beardy=(0.040, 0.018),
        length=0.55,
        faces={"head/head-square": 0.7, "chin/chin-width-incr": 0.5},
    ),
    agile=lambda: soldier(
        "agile",
        macro("male", 0.05, 0.66, 0.36, 0.50, SA, 0.7),
        skin("young_male", 0.58),
        length=0.40,
        flare=0.17,
        tail=0.52,
        turns=5,
        height=0.09,
        beardy=(0.004, 0.010),
        faces={"head/head-oval": 0.5, "cheek/l-cheek-bones-incr": 0.4, "cheek/r-cheek-bones-incr": 0.4},
    ),
    archer=lambda: soldier(
        "archer",
        macro("male", 0.28, 0.68, 0.42, 0.54, SA, 0.65),
        skin("young_male", 0.72),
        length=0.46,
        tail=0.30,
        turns=4,
        height=0.08,
        beardy=(0.012, 0.012),
        faces={"head/head-rectangular": 0.4, "nose/nose-hump-incr": 0.5},
    ),
    mukund=lambda: townsman(
        "mukund",
        macro("male", 0.45, 0.45, 0.80, 0.50, SA, 0.5),
        skin("middleage_male", 0.40),
        length=0.86,
        flare=0.24,
        shawled=(0.12, 0.30),
        jew=True,
        turns=7,
        height=0.125,
        beardy=(0.012, 0.015),
        faces={"head/head-round": 0.5, "head/head-fat-incr": 0.5, "nose/nose-scale-vert-incr": 0.3},
        seed=4,
    ),
    man_jama=lambda: townsman(
        "man_jama",
        macro("male", 0.36, 0.42, 0.42, 0.50, SA, 0.55),
        skin("young_male", 0.52),
        tail=0.18,
        beardy=(0.007, 0.017),
        faces={
            "head/head-oval": 0.6,
            "head/head-scale-horiz-decr": 0.5,
            "nose/nose-hump-incr": 0.9,
            "nose/nose-scale-vert-incr": 0.5,
            "nose/nose-scale-horiz-decr": 0.4,
            "chin/chin-height-incr": 0.6,
            "chin/chin-width-decr": 0.5,
            "mouth/mouth-scale-horiz-decr": 0.3,
        },
    ),
    man_old=lambda: townsman(
        "man_old",
        macro("male", 0.85, 0.40, 0.46, 0.44, SA, 0.5),
        skin("old_male", 0.52),
        length=0.72,
        shawled=(0.26, 0.46),
        beardy=(0.060, 0.018),
        grey=True,
        turns=5,
        height=0.10,
        faces={
            "head/head-rectangular": 0.4,
            "head/head-age-incr": 1.0,
            "cheek/l-cheek-volume-decr": 1.0,
            "cheek/r-cheek-volume-decr": 1.0,
            "cheek/l-cheek-inner-decr": 0.6,
            "cheek/r-cheek-inner-decr": 0.6,
            "eyes/l-eye-bag-incr": 0.7,
            "eyes/r-eye-bag-incr": 0.7,
            "nose/nose-scale-vert-incr": 0.6,
            "nose/nose-hump-incr": 0.6,
            "nose/nose-point-down": 0.5,
        },
        seed=6,
    ),
    man_dhoti=lambda: porter(
        "man_dhoti",
        macro("male", 0.25, 0.74, 0.34, 0.46, SA, 0.6),
        skin("young_male", 0.78),
        faces={
            "head/head-square": 0.6,
            "head/head-scale-horiz-incr": 0.4,
            "head/head-scale-vert-decr": 0.3,
            "cheek/l-cheek-bones-incr": 0.6,
            "cheek/r-cheek-bones-incr": 0.6,
            "nose/nose-scale-horiz-incr": 0.9,
            "nose/nose-flaring-incr": 0.6,
            "chin/chin-width-incr": 0.6,
            "mouth/mouth-scale-horiz-incr": 0.4,
        },
    ),
    woman_ghagra=lambda: woman(
        "woman_ghagra",
        macro("female", 0.10, 0.30, 0.46, 0.42, SA, 0.85),
        skin("young_female", 0.62),
        faces={
            **SOFT,
            "head/head-oval": 0.4,
            "eyes/l-eye-scale-incr": 0.2,
            "eyes/r-eye-scale-incr": 0.2,
            "nose/nose-scale-horiz-incr": 0.5,
            "cheek/l-cheek-volume-incr": 0.4,
            "cheek/r-cheek-volume-incr": 0.4,
        },
    ),
    woman_peshwaz=lambda: woman(
        "woman_peshwaz",
        macro("female", 0.28, 0.30, 0.50, 0.44, SA, 0.85),
        skin("young_female", 0.54),
        peshwaz=True,
        faces={
            **SOFT,
            "head/head-oval": 0.6,
            "nose/nose-hump-incr": 0.5,
            "chin/chin-height-incr": 0.3,
            "eyes/l-eye-scale-incr": 0.2,
            "eyes/r-eye-scale-incr": 0.2,
        },
    ),
)


#: Dyes for the preview; the game dyes them itself.
PREVIEW_DYES = dict(
    guard_mail=dict(
        main=(0.21, 0.022, 0.014), second=(0.04, 0.024, 0.02), sash=(0.38, 0.2, 0.03), turban=(0.43, 0.21, 0.035)
    ),
    mukund=dict(
        main=(0.81, 0.76, 0.62), second=(0.19, 0.013, 0.02), sash=(0.48, 0.25, 0.04), turban=(0.86, 0.79, 0.63)
    ),
    woman_ghagra=dict(main=(0.05, 0.2, 0.18), second=(0.45, 0.2, 0.03), sash=(0.42, 0.03, 0.06)),
    woman_peshwaz=dict(main=(0.40, 0.12, 0.1), sash=(0.1, 0.03, 0.08)),
)
