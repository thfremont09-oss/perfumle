// Run on any Mac:  osascript -l JavaScript tests/test.js   (from the repo folder)
ObjC.import("Foundation");
const read = (p) => $.NSString.stringWithContentsOfFileEncodingError(p, $.NSUTF8StringEncoding, null).js;

function run() {
  const E = new Function(read("engine.js") + "; return createEngine;")()(JSON.parse(read("data.json")));
  let n = 0;
  const check = (what, pass) => { n++; if (!pass) throw new Error("FAILED: " + what); };
  const prompt = (text) => {
    const raw = Object.values(E.pool).flat().find((p) => p[2] === text);
    if (!raw) throw new Error("no such prompt: " + text);
    return E.load(raw);
  };
  const said = (p, t, used) => { const r = E.guess(p, t, used); return r.ok ? r.answer.label : "x " + r.reason; };

  // Every prompt can be answered, by its own labels, at both ends of the scale.
  for (const raw of Object.values(E.pool).flat()) {
    const p = E.load(raw);
    check(raw[2] + " has answers", p.answers.length >= 7);
    check(raw[2] + " has an easy answer", p.answers[0].points === 10);
    check(raw[2] + " has a rare answer", p.answers[p.answers.length - 1].points >= 85);
    for (const a of [p.answers[0], p.answers[p.answers.length - 1]]) check(`${raw[2]}: "${a.label}" accepted, got ${said(p, a.label)}`, E.guess(p, a.label).ok);
  }

  const dior = prompt("Name a Dior fragrance");
  for (const [typed, want] of [
    ["sauvage", "Dior Sauvage"], ["Dior Sauvage", "Dior Sauvage"], ["sauvage by dior", "Dior Sauvage"], ["SAUVGAE", "Dior Sauvage"],
    ["sauvage edt", "Dior Sauvage"], ["sauvage edp", "Dior Sauvage Eau de Parfum"], ["dior homme intense", "Dior Homme Intense 2011"],
    ["homme intense", "Dior Homme Intense 2011"], ["farenheit", "Dior Fahrenheit"], ["fahrenheit 32", "Dior Fahrenheit 32"], ["eau sauvage", "Dior Eau Sauvage"],
  ]) check(`${typed} -> ${said(dior, typed)}`, said(dior, typed) === want);
  check("wrong house is named: " + said(dior, "aventus"), said(dior, "aventus") === "x Creed Aventus doesn't fit this one.");
  check("nonsense", said(dior, "qqqqqq").startsWith("x No fragrance"));
  check("empty", said(dior, "  ").startsWith("x Type"));
  check("no repeats", said(dior, "sauvage", new Set([E.guess(dior, "sauvage").answer.id])).startsWith("x You already"));
  const pts = (t) => E.guess(dior, t).answer.points;
  check("sauvage is obvious, jules is rare", pts("sauvage") === 10 && pts("jules") >= 85);

  const armani = prompt("Name a Giorgio Armani fragrance");
  for (const [typed, want] of [["acqua di gio", "Giorgio Armani Acqua di Gio"], ["armani code", "Giorgio Armani Armani Code"], ["stronger with you intensely", "Giorgio Armani Emporio Armani Stronger With You Intensely"]])
    check(`${typed} -> ${said(armani, typed)}`, E.guess(armani, typed).ok);
  const ysl = prompt("Name a Yves Saint Laurent fragrance");
  check("ysl y -> " + said(ysl, "ysl y"), E.guess(ysl, "ysl y").ok && E.guess(ysl, "y").ok && E.guess(ysl, "la nuit de lhomme").ok);

  const oneM = E.load(["brand", E.frags.find((f) => f.name === "1 Million").brand, "x"]);
  check("shorthand -> " + said(oneM, "one million"), said(oneM, "one million") === "Rabanne 1 Million" && said(armani, "adg profondo").includes("Profondo"));
  check("no note twice in a day", [...Array(400).keys()].every((d) => { const v = E.daily(d + 1).filter((p) => p[0] === "note" || p[0] === "houseNote").map((p) => p[1]); return new Set(v).size === v.length; }));
  const mancera = prompt("Name a Mancera fragrance"), gabbana = prompt("Name a Dolce & Gabbana fragrance");
  check("easy houses", E.guess(mancera, "cedrat boise").ok && E.guess(mancera, "red tobacco").ok && E.guess(gabbana, "the one").ok && E.guess(gabbana, "d&g light blue").ok && said(gabbana, "k") === "K by Dolce & Gabbana");
  check("easy notes", E.guess(prompt("Name a fragrance with vanilla in it"), "tobacco vanille").ok && E.guess(prompt("Name an aquatic fragrance"), "cool water").ok);
  check("same day, same dive", JSON.stringify(E.daily(5)) === JSON.stringify(E.daily(5)) && JSON.stringify(E.daily(5)) !== JSON.stringify(E.daily(6)));
  check("seven prompts", E.daily(1).length === 7 && E.daily(-3).every(Boolean) && E.practice().length === 7);
  check("launch day is 1", E.dayNumber(new Date(2026, 11, 3, 23, 59)) === 1 && E.dayNumber(new Date(2026, 11, 4, 0, 1)) === 2);
  const t = Date.now(); E.guess(prompt("Name a fragrance with bergamot in it"), "zzz unknown thing entirely");
  check("slowest guess under 400ms: " + (Date.now() - t), Date.now() - t < 400);
  return n + " checks passed";
}
