# Typeface attribution

| Files | Source | Author | Licence |
|---|---|---|---|
| `cormorant-garamond.woff2` (weights 500 to 700), `cormorant-garamond-italic.woff2` (500) | https://github.com/google/fonts/tree/main/ofl/cormorantgaramond | the Cormorant Project Authors (Christian Thalmann, Catharsis Fonts) | [SIL Open Font License 1.1](OFL.txt) |
| `cormorant-sc-600.woff2`, `cormorant-sc-700.woff2` | https://github.com/google/fonts/tree/main/ofl/cormorantsc | the same | the same |

Changes: cut down to Latin letters (with the long vowels of transliterated names), digits, punctuation and the arrows the
interface uses, the variable roman to its weights 500 to 700, and packed as WOFF2 with
`fonttools varLib.instancer` and `pyftsubset`:

`U+0020-007E, U+00A0-00FF, U+0100-0101, U+012A-012B, U+016A-016B, U+2013-2014, U+2018-2019, U+201C-201D, U+2022, U+2026, U+2190-2194, U+2212, U+25C6`

A letter outside this set falls back to Georgia: add it here and cut the files again. The licence names no reserved font
name, so the cut files keep theirs.
