// Game rules: prompts, answer matching and rarity scoring. No DOM in here, so tests/test.js can run it.
const LAUNCH = [2026, 11, 3]; // 3 Dec 2026 is bottle #1
const SLOTS = ["designer", "note", "niche", "accord", "name", "vibe", "quiz"];
const TIERS = {
  10: "Duty Free", 15: "FragTok Darling", 30: "Crowd Pleaser", 60: "Niche", 85: "Deep Cut", 100: "Unicorn", 0: "Evaporated",
};
const BRAND_ALIASES = {
  "Giorgio Armani": ["emporio armani", "armani"],
  "Yves Saint Laurent": ["ysl", "saint laurent"],
  "Jean Paul Gaultier": ["jpg", "gaultier"],
  "Dolce&Gabbana": ["dolce gabbana", "d and g", "dg"],
  "Rabanne": ["paco rabanne"],
  "Dior": ["christian dior"],
  "Maison Martin Margiela": ["maison margiela", "margiela", "replica", "mmm"],
  "Calvin Klein": ["ck"],
  "Hugo Boss": ["boss", "hugo"],
  "Parfums de Marly": ["pdm", "marly"],
  "Viktor&Rolf": ["viktor rolf", "v and r"],
  "Louis Vuitton": ["lv"],
  "Carolina Herrera": ["ch", "herrera"],
  "Mugler": ["thierry mugler"],
  "Frederic Malle": ["editions de parfums frederic malle", "malle"],
  "Maison Francis Kurkdjian": ["mfk", "kurkdjian"],
  "Salvatore Ferragamo": ["ferragamo"],
  "Narciso Rodriguez": ["narciso"],
  "Ralph Lauren": ["polo ralph lauren", "lauren"],
  "Zegna": ["ermenegildo zegna"],
  "Alfred Dunhill": ["dunhill"],
  "Abercrombie & Fitch": ["abercrombie"],
  "Bath & Body Works": ["bbw"],
  "Victoria's Secret": ["vs"],
  "Bvlgari": ["bulgari"],
  "Al Haramain Perfumes": ["al haramain"],
  "By Kilian": ["kilian"],
  "Lattafa Perfumes": ["lattafa"],
  "Initio Parfums Prives": ["initio"],
  "Jo Malone London": ["jo malone"],
  "Lacoste Fragrances": ["lacoste"],
  "Bond No 9": ["bond no9", "bond"],
  "Roja Dove": ["roja", "roja parfums"],
};
const NOTE_ALIASES = {
  "Agarwood (Oud)": ["oud", "agarwood", "oudh"], "Lavender Extract": ["lavender"], "Olibanum": ["frankincense"],
  "Cypriol Oil or Nagarmotha": ["cypriol", "nagarmotha"], "Cedar": ["cedarwood"], "Sea Notes": ["marine", "sea water", "marine notes"],
  "Water Notes": ["aquatic", "aquatic notes"], "Orange Leaf": ["petitgrain"], "Pink Pepper": ["pink peppercorn"],
  "Labdanum": ["cistus"], "Orris Root": ["orris"], "Mandarin Orange": ["mandarin"], "Ambergris": ["grey amber"],
  "Pepper": ["black pepper"], "Black Currant": ["blackcurrant", "cassis"], "Cacao": ["cocoa"], "Ambroxan": ["ambrox", "ambroxide"],
  "Pine Tree Needles": ["pine", "pine needles"], "Juniper Berries": ["juniper"], "Lily-of-the-Valley": ["muguet"],
};

const SHORTHAND = {
  "one million": "1 million", cdnim: "club de nuit intense man", cdni: "club de nuit intense man", adg: "acqua di gio", bdc: "bleu de chanel",
  swy: "stronger with you", tdh: "terre dhermes", git: "green irish tweed", dhi: "dior homme intense", smw: "silver mountain water",
  "nine pm": "9pm", "9 pm": "9pm", vph: "versace pour homme", br540: "baccarat rouge 540", "ck 1": "ck one",
};
const expand = (t) => Object.entries(SHORTHAND).reduce((s, [k, v]) => ` ${s} `.replace(` ${k} `, ` ${v} `).trim(), t);

const norm = (s) => ` ${s} `.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ø/g, "o")
  .replace(/&/g, " and ").replace(/['’.]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ")
  .replace(/ edp(?= )/g, " eau de parfum").replace(/ edt(?= )/g, " eau de toilette").replace(/ edc(?= )/g, " eau de cologne")
  .trim();

// Edit distance, with swapped neighbours counted as one slip. Stops caring past `max`.
function slips(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = [], prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], prev2[j - 2] + 1);
    }
    prev2 = prev; prev = row;
  }
  return prev[b.length];
}
const allowance = (s) => (s.length < 5 ? 0 : s.length < 9 ? 1 : 2);
const digits = (s) => s.replace(/\D/g, "");

function createEngine(data) {
  const { brands, notes, pool } = data;
  const uniq = (list) => [...new Set(list.filter(Boolean))];
  const brandForms = brands.map((b) => uniq([
    norm(b), ...(BRAND_ALIASES[b] || []), norm(b).replace(/ (parfums|perfumes|fragrances|parfum|paris|london)$/, ""),
  ]));
  const noteKeys = notes.map((n) => uniq([norm(n), ...(NOTE_ALIASES[n] || []), norm(n.replace(/\(.*\)/, ""))]));
  const full = (f) => (norm(f.name).includes(norm(brands[f.brand])) ? f.name : `${brands[f.brand]} ${f.name}`);

  const frags = data.frags.map(([name, brand, year, mag, rating, ns, weights, accords, tags], id) =>
    ({ id, name, brand, year, mag, rating, notes: ns, weights, accords, tags }));
  for (const f of frags) {
    f.label = full(f);
    f.letter = norm(f.name)[0];
    // Strict keys are the real name with or without the house; loose ones drop year, "pour homme", and so on.
    const base = norm(f.name);
    const strict = [base];
    for (const b of brandForms[f.brand]) {
      if (base.startsWith(b + " ")) strict.push(base.slice(b.length + 1));
      if (base.includes(` by ${b}`)) strict.push(base.replace(` by ${b}`, "")); // "K by Dolce & Gabbana"
    }
    const noYear = strict.map((k) => k.replace(/ (19|20)\d\d$/, ""));
    const bare = [...strict, ...noYear].flatMap((k) => [
      k.replace(/ ?\b(for men|for him|pour homme|for man|man|men|homme|uomo)\b/, "").trim(),
      k.replace(/ eau de toilette$/, ""), k.replace(/ eau de parfum$/, (m) => (/\b(parfum|elixir|extrait)\b/.test(k.replace(m, "")) ? "" : m)),
    ]);
    f.strict = uniq(strict);
    f.keys = uniq([...strict, ...noYear, ...bare]);
  }

  const index = new Map();
  for (const f of frags) for (const k of f.keys) index.has(k) ? index.get(k).push(f) : index.set(k, [f]);

  // Every way to read what was typed: as is, and with the house peeled off either end.
  function readings(text) {
    const whole = expand(norm(text)), out = [];
    if (!whole) return out;
    const add = (t, brand) => {
      out.push({ t, brand });
      const noEdt = t.replace(/ eau de toilette$/, "");
      if (noEdt !== t) out.push({ t: noEdt, brand });
    };
    add(whole, null);
    brandForms.forEach((forms, b) => forms.forEach((form) => {
      if (whole.startsWith(form + " ")) add(whole.slice(form.length + 1), b);
      if (whole.endsWith(" by " + form)) add(whole.slice(0, -form.length - 4), b);
      else if (whole.endsWith(" " + form)) add(whole.slice(0, -form.length - 1), b);
    }));
    return out;
  }
  const fits = (f, r) => r.brand === null || f.brand === r.brand;

  function exact(rs, allow) {
    for (const level of ["strict", "keys"]) {
      let best = null;
      for (const r of rs) for (const f of index.get(r.t) || [])
        if (fits(f, r) && allow(f) && f[level].includes(r.t) && (!best || f.id < best.id)) best = f;
      if (best) return best;
    }
    return null;
  }
  function near(rs, list) {
    let best = null, bestD = 99;
    for (const r of rs) {
      const max = allowance(r.t);
      if (!max) continue;
      for (const f of list) if (fits(f, r)) for (const k of f.keys) {
        if (k.length < 4 || digits(k) !== digits(r.t)) continue;
        const d = slips(r.t, k, max);
        if (d <= max && d < bestD) { best = f; bestD = d; }
      }
    }
    return best;
  }
  const prefix = (rs, list) => list.find((f) => rs.some((r) => r.t.length >= 4 && fits(f, r) && f.keys.some((k) => k.startsWith(r.t + " ")))) || null;

  function matchSimple(text, answers) { // notes and houses
    const t = norm(text);
    const hit = answers.find((a) => a.keys.includes(t));
    if (hit) return hit;
    let best = null, bestD = 99;
    for (const a of answers) for (const k of a.keys) {
      const d = slips(t, k, allowance(t));
      if (d <= allowance(t) && d < bestD) { best = a; bestD = d; }
    }
    return best;
  }

  const inYears = ([lo, hi]) => (f) => f.year >= lo && f.year <= hi;
  const TESTS = {
    brand: (v) => (f) => f.brand === v,
    note: (v) => (f) => f.notes.includes(v),
    year: inYears,
    word: (v) => { const w = norm(v); return (f) => ` ${norm(f.name)} `.includes(` ${w} `); },
    letter: (v) => (f) => f.letter === v.toLowerCase(),
    digit: () => (f) => /\d/.test(f.name),
    accord: ([as, ns]) => (f) => as.some((a) => f.accords.includes(a)) || ns.some((n) => f.notes.includes(n)),
    line: ([b, v]) => { const w = norm(v); return (f) => f.brand === b && ` ${norm(f.name)} `.includes(` ${w} `); },
    tag: (v) => (f) => f.tags.includes(v),
    rating: ([lo, hi]) => (f) => f.rating >= lo && f.rating <= hi,
    houseNote: (v) => (f) => f.notes.includes(v),
    houseLetter: (v) => (f) => norm(brands[f.brand])[0] === v.toLowerCase(),
  };

  // Rarity = where an answer sits in the prompt's total popularity. The famous half is worth little.
  function score(answers) {
    const total = answers.reduce((s, a) => s + a.mass, 0);
    let seen = 0;
    answers.sort((a, b) => b.mass - a.mass);
    for (const a of answers) {
      const at = (seen + a.mass / 2) / total;
      seen += a.mass;
      a.points = a === answers[0] || at < 0.4 ? 10 : at < 0.7 ? 30 : at < 0.88 ? 60 : at < 0.97 ? 85 : 100;
      if (a !== answers[0] && a.rating >= 4.4 && at > 0.12 && at < 0.6) a.points = 15; // clever, but everyone on the forums says it
    }
    return answers;
  }

  const cache = new Map();
  function load(prompt) {
    const id = JSON.stringify(prompt);
    if (cache.has(id)) return cache.get(id);
    const [kind, value, text] = prompt;
    let answers;
    if (kind === "anatomy") {
      const f = frags[value];
      answers = f.notes.map((n, i) => ({ id: "n" + n, label: notes[n], keys: noteKeys[n], mass: (f.weights[i] || 0) + 1 }));
    } else if (kind.startsWith("house")) {
      const test = TESTS[kind](value), mass = new Map();
      for (const f of frags) if (test(f)) mass.set(f.brand, (mass.get(f.brand) || 0) + f.mag);
      answers = [...mass].map(([b, m]) => ({ id: "b" + b, label: brands[b], keys: brandForms[b], mass: m }));
    } else {
      answers = frags.filter(TESTS[kind](value)).map((f) => ({ id: f.id, label: f.label, frag: f, mass: f.mag, rating: f.rating }));
    }
    const p = { kind, text, answers: score(answers), noun: kind === "anatomy" ? "note" : kind.startsWith("house") ? "house" : "fragrance" };
    cache.set(id, p);
    return p;
  }

  /** @returns {{ok:true, answer}|{ok:false, reason:string}} */
  function guess(p, text, used = new Set()) {
    if (!norm(text)) return { ok: false, reason: "Type something first." };
    let answer, known = null;
    if (p.noun === "fragrance") {
      const byFrag = new Map(p.answers.map((a) => [a.frag, a]));
      const valid = [...byFrag.keys()];
      const rs = readings(text);
      let f = exact(rs, (x) => byFrag.has(x));
      if (!f && !(known = exact(rs, () => true))) {
        f = near(rs, valid) || prefix(rs, valid);
        if (!f) known = near(rs, frags);
      }
      answer = f && byFrag.get(f);
      if (!answer) return { ok: false, reason: known ? `${known.label} doesn't fit this one.` : "No fragrance by that name in the catalogue." };
    } else {
      answer = matchSimple(text, p.answers);
      if (!answer) {
        const all = p.noun === "note" ? notes.map((label, i) => ({ label, keys: noteKeys[i] })) : brands.map((label, i) => ({ label, keys: brandForms[i] }));
        known = matchSimple(text, all);
        return { ok: false, reason: known ? `${known.label} doesn't fit this one.` : `That ${p.noun} isn't in the catalogue.` };
      }
    }
    if (used.has(answer.id)) return { ok: false, reason: `You already used ${answer.label}.` };
    return { ok: true, answer };
  }

  function random(seed) { // mulberry32
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rnd) {
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  }
  const at = (k, i) => pool[k][((i % pool[k].length) + pool[k].length) % pool[k].length];
  function daily(n) {
    const day = SLOTS.map((k) => at(k, n - 1));
    const note = day[SLOTS.indexOf("note")], last = SLOTS.length - 1;
    if (day[last][0] === "houseNote" && day[last][1] === note[1]) day[last] = at("quiz", n + 40); // never the same note twice
    return shuffle(day, random(n));
  }
  const practice = () => shuffle(SLOTS.map((k) => pool[k][Math.floor(Math.random() * pool[k].length)]), Math.random);

  // Counted in calendar days so clock changes never skip or repeat a day.
  const dayNumber = (d = new Date()) =>
    Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(...LAUNCH)) / 864e5) + 1;

  return { load, guess, daily, practice, dayNumber, frags, pool };
}
