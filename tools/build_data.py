"""Build data.json from Decant's perfumes.db (a Fragrantica-derived dataset).

    python3 tools/build_data.py path/to/perfumes.db
"""
import json, random, re, sqlite3, sys
from collections import Counter, defaultdict
from pathlib import Path

db = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
q = lambda sql: db.execute(sql).fetchall()

# Every men's fragrance, plus the well-known unisex ones (most niche houses label everything unisex).
KEEP = "(gender='male' OR (gender='unisex' AND vote_count >= 200))"
IDS = f"perfume_id IN (SELECT id FROM perfumes WHERE {KEEP})"

rows, seen = [], set()
for r in q(f"""SELECT p.id, p.name, b.name, p.year, p.magnitude, p.rating_avg, p.vote_count,
                      winter, spring, summer, autumn, day, night
               FROM perfumes p JOIN brands b ON b.id = p.brand_id
               WHERE {KEEP} AND p.name IS NOT NULL ORDER BY p.magnitude DESC"""):
    if (r[1].lower(), r[2]) not in seen:  # re-listed under the same name: keep the best known
        seen.add((r[1].lower(), r[2]))
        rows.append(r)

notes, accords = defaultdict(dict), defaultdict(list)
for pid, n, w in q(f"SELECT perfume_id, n.name, weight FROM perfume_notes JOIN notes n ON n.id=note_id WHERE {IDS}"):
    notes[pid][n] = max(w, notes[pid].get(n, 0))
for pid, a in q(f"SELECT perfume_id, a.name FROM perfume_accords JOIN accords a ON a.id=accord_id WHERE {IDS} AND strength >= 25 ORDER BY strength DESC"):
    accords[pid].append(a)


class Table(dict):
    def __missing__(self, k):
        self[k] = len(self)
        return self[k]


B, N, A = Table(), Table(), Table()
out, flat = [], []
for pid, name, brand, year, mag, rating, votes, w, sp, su, au, day, night in rows:
    ns = sorted(notes[pid].items(), key=lambda x: -x[1])
    seasons = {"w": w or 0, "p": sp or 0, "s": su or 0, "a": au or 0}
    best = max(seasons, key=seasons.get)
    tags = (best if seasons[best] >= 100 else "") + ("n" if (night or 0) > 1.5 * (day or 1) and (night or 0) >= 100 else "")
    f = dict(name=name, brand=brand, year=year or 0, mag=mag, notes=[n for n, _ in ns], weights=[x for _, x in ns],
             accords=accords[pid], tags=tags)
    flat.append(f)
    out.append([name, B[brand], f["year"], mag, round(rating if rating and votes >= 100 else 0, 2),
                [N[n] for n in f["notes"]], f["weights"] if len(flat) <= 400 else 0,
                [A[a] for a in f["accords"]], tags])

# ---------- prompt pool: famous houses, notes you can picture, names you've heard ----------
def ok(hits, least=15, fame=8000):
    return len(hits) >= least and max(f["mag"] for f in hits) >= fame

def where(test):
    return [f for f in flat if test(f)]

an = lambda s: ("an " if s[0] in "AEIO" or s.lower().startswith("aqua") else "a ") + s
SHORT = {"Lattafa Perfumes": "Lattafa", "Lacoste Fragrances": "Lacoste", "Maison Martin Margiela": "Maison Margiela",
         "Initio Parfums Prives": "Initio", "Frederic Malle Editions de Parfums": "Frederic Malle", "Jo Malone London": "Jo Malone",
         "Dolce&Gabbana": "Dolce & Gabbana", "Viktor&Rolf": "Viktor & Rolf", "By Kilian": "Kilian"}
DESIGNER = ["Dior", "Giorgio Armani", "Yves Saint Laurent", "Jean Paul Gaultier", "Chanel", "Versace", "Dolce&Gabbana", "Rabanne",
            "Hugo Boss", "Calvin Klein", "Gucci", "Prada", "Givenchy", "Azzaro", "Bvlgari", "Carolina Herrera", "Montblanc",
            "Valentino", "Ralph Lauren", "Mugler", "Viktor&Rolf", "Burberry", "Davidoff", "Issey Miyake", "Hermès", "Guerlain",
            "Lacoste Fragrances", "Kenzo", "Nautica", "Tommy Hilfiger", "Abercrombie & Fitch", "Zara", "Diesel", "Cartier", "Coach"]
NICHE = ["Mancera", "Montale", "Creed", "Tom Ford", "Parfums de Marly", "Maison Francis Kurkdjian", "Lattafa Perfumes", "Armaf",
         "Afnan", "Rasasi", "Xerjoff", "Amouage", "Initio Parfums Prives", "Nishane", "Byredo", "Le Labo", "Jo Malone London",
         "Maison Martin Margiela", "By Kilian", "Louis Vuitton", "Diptyque", "Maison Alhambra", "French Avenue", "Roja Dove",
         "Acqua di Parma", "Penhaligon's", "Frederic Malle Editions de Parfums", "Al Haramain Perfumes", "Memo Paris", "Bond No 9"]
NOTES = {"Vanilla": "vanilla", "Lavender Extract": "lavender", "Bergamot": "bergamot", "Cedar": "cedarwood", "Sandalwood": "sandalwood",
         "Vetiver": "vetiver", "Patchouli": "patchouli", "Musk": "musk", "Amber": "amber", "Leather": "leather", "Tobacco": "tobacco",
         "Agarwood (Oud)": "oud", "Cinnamon": "cinnamon", "Cardamom": "cardamom", "Mint": "mint", "Apple": "apple",
         "Pineapple": "pineapple", "Lemon": "lemon", "Grapefruit": "grapefruit", "Orange": "orange", "Lime": "lime", "Ginger": "ginger",
         "Pepper": "pepper", "Pink Pepper": "pink pepper", "Rose": "rose", "Jasmine": "jasmine", "Iris": "iris", "Coffee": "coffee",
         "Honey": "honey", "Rum": "rum", "Coconut": "coconut", "Tonka Bean": "tonka bean", "Incense": "incense", "Sage": "sage",
         "Saffron": "saffron", "Nutmeg": "nutmeg", "Almond": "almond", "Caramel": "caramel", "Cacao": "cacao", "Pear": "pear",
         "Fig": "fig", "Tea": "tea", "Sea Notes": "sea notes", "Rosemary": "rosemary", "Basil": "basil", "Mandarin Orange": "mandarin",
         "Plum": "plum", "Oakmoss": "oakmoss", "Suede": "suede", "Black Currant": "black currant", "Ambroxan": "ambroxan",
         "Violet": "violet", "Cloves": "cloves", "Sea Salt": "sea salt", "Watermelon": "watermelon", "Melon": "melon", "Praline": "praline",
         "Whiskey": "whiskey", "Cherry": "cherry"}
SEA = ["Sea Notes", "Water Notes", "Sea Salt", "Calone"]  # an aquatic can be listed by note instead of accord
ACCORDS = {"woody": "a woody", "citrus": "a citrus", "sweet": "a sweet", "fruity": "a fruity",
           "vanilla": "a vanilla", "leather": "a leathery", "warm spicy": "a warm, spicy", "fresh spicy": "a fresh, spicy",
           "smoky": "a smoky", "powdery": "a powdery", "green": "a green", "aromatic": "an aromatic", "amber": "an amber", "oud": "an oud",
           "tobacco": "a tobacco", "floral": "a floral", "rose": "a rose", "lavender": "a lavender", "musky": "a musky",
           "coffee": "a coffee", "coconut": "a coconut", "tropical": "a tropical",
           "caramel": "a caramel", "cinnamon": "a cinnamon", "rum": "a rum", "whiskey": "a whiskey", "honey": "a honey"}
LINES = [("Dior", "Sauvage"), ("Dior", "Homme"), ("Dior", "Fahrenheit"), ("Giorgio Armani", "Acqua di Gi"), ("Giorgio Armani", "Code"),
         ("Giorgio Armani", "Stronger With You"), ("Jean Paul Gaultier", "Le Male"), ("Jean Paul Gaultier", "Le Beau"),
         ("Versace", "Eros"), ("Versace", "Pour Homme"), ("Rabanne", "1 Million"), ("Rabanne", "Invictus"), ("Rabanne", "Phantom"),
         ("Rabanne", "Black XS"), ("Chanel", "Allure Homme"), ("Yves Saint Laurent", "Nuit de l'Homme"), ("Yves Saint Laurent", "L'Homme"),
         ("Yves Saint Laurent", "Y"), ("Viktor&Rolf", "Spicebomb"), ("Dolce&Gabbana", "The One"), ("Dolce&Gabbana", "Light Blue"),
         ("Dolce&Gabbana", "K"), ("Hugo Boss", "Bottled"), ("Hugo Boss", "The Scent"), ("Hugo Boss", "Hugo"), ("Calvin Klein", "CK One"),
         ("Calvin Klein", "Eternity"), ("Calvin Klein", "Euphoria"), ("Davidoff", "Cool Water"), ("Ralph Lauren", "Polo"),
         ("Montblanc", "Legend"), ("Montblanc", "Explorer"), ("Azzaro", "Wanted"), ("Azzaro", "Chrome"), ("Hermès", "Terre d'Hermès"),
         ("Prada", "L'Homme"), ("Prada", "Luna Rossa"), ("Givenchy", "Gentleman"), ("Gucci", "Guilty"), ("Mugler", "A*Men"),
         ("Valentino", "Uomo"), ("Carolina Herrera", "212"), ("Carolina Herrera", "Bad Boy"), ("Bvlgari", "Man"), ("Burberry", "Hero"),
         ("Issey Miyake", "L'Eau d'Issey"), ("Armaf", "Club de Nuit"), ("Afnan", "9"), ("Afnan", "Supremacy"), ("Rasasi", "Hawas"),
         ("Lattafa Perfumes", "Khamrah"), ("Lattafa Perfumes", "Asad"), ("Creed", "Aventus"), ("Guerlain", "Habit Rouge"), ("Guerlain", "L'Homme")]
WORDS = ["Intense", "Sport", "Noir", "Black", "Blue", "Night", "Nuit", "Oud", "Club", "Elixir", "Extreme", "Royal", "Gold", "Homme", "Man",
         "Leather", "Tobacco", "Vanilla", "Wood", "Red", "Water", "Cologne", "White", "Amber", "Vetiver", "Absolu", "Summer", "Love", "King", "Legend"]

plain = lambda s: f" {re.sub(r'[^a-z0-9]+', ' ', s.lower().replace(chr(39), '').replace('ò', 'o').replace('è', 'e'))} "
pool = {}
fam = lambda b: f"Name {an(SHORT.get(b, b))} fragrance"
pool["designer"] = [["brand", B[b], fam(b)] for b in DESIGNER if ok(where(lambda f: f["brand"] == b), 7, 5000)]
pool["niche"] = [["brand", B[b], fam(b)] for b in NICHE if ok(where(lambda f: f["brand"] == b), 10, 5000)]
pool["note"] = [["note", N[n], f"Name a fragrance with {t} in it"] for n, t in NOTES.items() if ok(where(lambda f: n in f["notes"]), 40)]
pool["accord"] = [["accord", [[A[a]], []], f"Name {t} fragrance"] for a, t in ACCORDS.items() if ok(where(lambda f: a in f["accords"]), 40)]
pool["accord"].append(["accord", [[A["aquatic"], A["marine"]], [N[n] for n in SEA]], "Name an aquatic fragrance"])
pool["name"] = [["word", w, f"Name a fragrance with “{w}” in its name"] for w in WORDS if ok(where(lambda f: plain(w) in plain(f["name"])), 25, 20000)]
for b, line in LINES:
    key = plain(line).rstrip() if line == "Acqua di Gi" else plain(line)
    if ok(where(lambda f: f["brand"] == b and key in plain(f["name"])), 7, 5000):
        shown = "Acqua di Giò" if line == "Acqua di Gi" else line
        pool["name"].append(["line", [B[b], shown], f"Name any {SHORT.get(b, b)} {shown} fragrance" if not line.startswith("Terre") else "Name any Terre d'Hermès fragrance"])
vibe = [["year", [lo, hi], f"Name a fragrance released {t}"] for lo, hi, t in [
    (1900, 1979, "before 1980"), (1980, 1989, "in the 1980s"), (1990, 1999, "in the 1990s"), (2000, 2009, "in the 2000s"),
    (2010, 2014, "from 2010 to 2014"), (2015, 2019, "from 2015 to 2019"), (2020, 2022, "from 2020 to 2022"), (2023, 2030, "in 2023 or later")]]
vibe += [["tag", t, f"Name a fragrance people wear most {s}"] for t, s in [("w", "in winter"), ("s", "in summer"), ("p", "in spring"), ("a", "in autumn")]]
vibe += [["tag", "n", "Name a night-out fragrance"], ["rating", [4.4, 5], "Name a fragrance rated 4.4 or higher on Fragrantica"],
         ["rating", [0.1, 3.4], "Name a fragrance rated 3.4 or lower on Fragrantica"], ["digit", 0, "Name a fragrance with a number in its name"]]
vibe += [["letter", c, f"Name a fragrance whose name starts with {c}"] for c in "ABCDEHLMNOPST"]
pool["vibe"] = vibe
full = lambda f: f["name"] if f["brand"].lower() in f["name"].lower() else f"{SHORT.get(f['brand'], f['brand'])} {f['name']}"
famous = [i for i, f in enumerate(flat[:90]) if len(f["notes"]) >= 7 and sum(w > 0 for w in f["weights"]) >= 6]
quiz = [["anatomy", i, f"Name a note in {full(flat[i])}"] for i in famous[:60]]
quiz += [["houseLetter", c, f"Name a fragrance house starting with {c}"] for c in "ABCDEFGHJKLMNPRSTVZ"
         if len({f["brand"] for f in flat if f["brand"][0].upper() == c}) >= 12]
quiz += [["houseNote", N[n], f"Name a house that makes {t} fragrance"] for n, t in
         [("Vanilla", "a vanilla"), ("Agarwood (Oud)", "an oud"), ("Leather", "a leather"), ("Tobacco", "a tobacco"), ("Coffee", "a coffee"),
          ("Coconut", "a coconut"), ("Mint", "a mint"), ("Rose", "a rose"), ("Lavender Extract", "a lavender"), ("Pineapple", "a pineapple")]]
pool["quiz"] = quiz

# Order is fixed by seed, so day N always gets the same seven prompts until the pool changes.
for k in pool:
    random.Random(k).shuffle(pool[k])

Path(__file__).parents[1].joinpath("data.json").write_text(json.dumps(
    dict(brands=list(B), notes=list(N), accords=list(A), frags=out, pool=pool),
    ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(len(out), "fragrances;", {k: len(v) for k, v in pool.items()})
