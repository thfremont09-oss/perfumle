# Perfumle

A daily cologne game, inspired by [Krillion](https://krillion.io). Seven prompts a day, 25 seconds each. Name a fragrance, a note or a house: the rarer your answer, the more you pour into a 700 ml bottle. Each rarity pours in its own colour, and at the end you bottle your fragrance.

| Tier | Points |
|---|---|
| Duty Free | 10 |
| FragTok Darling (well loved, so not as rare as it feels) | 15 |
| Crowd Pleaser | 30 |
| Niche | 60 |
| Deep Cut | 85 |
| Unicorn | 100 |

Rarity is how much of a prompt's total popularity sits above your answer. Popularity is Fragrantica's community interest score. For note prompts it is how strongly members vote that note.

## Run it

Static files, no build step:

```bash
python3 -m http.server 8123
```

Test the rules (macOS):

```bash
osascript -l JavaScript tests/test.js
```

Rebuild `data.json` from [Decant's `perfumes.db`](https://codeberg.org/decant/pages):

```bash
python3 tools/build_data.py perfumes.db
```

Before committing any change to the site, stamp it so browsers don't mix old and new files:

```bash
python3 tools/stamp.py
```

Prompts are picked by day number from `data.json`, so rebuilding the prompt pool changes past and future days.

## Data

`data.json` covers 16,139 fragrances: those Fragrantica lists as men's (at least 20 votes each) plus unisex ones with at least 200 votes. It is adapted from [Fragrantica Perfumes by Le Decanteur](https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes), licensed [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Changes: filtered to men's and popular unisex fragrances, merged duplicate listings, trimmed fields, added prompts. `data.json` is shared under the same licence: credit it, keep it non-commercial, share alike.

A fan project, not affiliated with Fragrantica, Decant or Krillion.
