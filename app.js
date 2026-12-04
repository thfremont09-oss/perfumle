const SECONDS = 25;
const SQUARES = { 0: "⬛", 10: "⬜", 15: "🟥", 30: "🟩", 60: "🟦", 85: "🟪", 100: "🟨" }; // matches the pour colours
const strength = (ml) => (ml >= 700 ? "Extrait de Parfum" : ml >= 560 ? "Parfum" : ml >= 430 ? "Eau de Parfum" : ml >= 300 ? "Eau de Toilette" : ml >= 150 ? "Eau de Cologne" : "Eau Fraîche");
const $ = (id) => document.getElementById(id);
const main = $("main");
/** h("p.say", {…props}, …children): children go in as text, so catalogue names are never parsed as HTML. */
function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split(".");
  const el = Object.assign(document.createElement(name), props);
  if (cls.length) el.className = cls.join(" ");
  el.append(...kids.filter((k) => k != null));
  return el;
}
function show(...kids) {
  for (const k of kids) [...k.children].forEach((c, i) => c.style.setProperty("--i", i));
  main.replaceChildren(...kids);
  scrollTo(0, 0);
}
function drop(points) {
  const d = h(`span.drop.t${points}`, { ariaHidden: "true" });
  d.style.setProperty("--tier", Scene.COLORS[points] || "#6b5a55");
  return d;
}
function countUp(el, to, text, ms, delay = 0) { // a timer sets the final value even if the tab is hidden
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = text(to); return; }
  const t0 = performance.now() + delay;
  const step = (t) => {
    const k = Math.max(0, Math.min(1, (t - t0) / ms));
    el.textContent = text(Math.round(to * k * k * (3 - 2 * k)));
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  el.textContent = text(0);
  requestAnimationFrame(step);
  setTimeout(() => (el.textContent = text(to)), ms + delay + 80);
}

// ---------- saved games ----------
const KEY = "perfumle-2"; // raise the number to start everyone fresh; older saves stay put, unread
const save = (() => {
  let mem;
  try { mem = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (!mem || typeof mem.days !== "object" || !mem.days) mem = { days: {} };
  return { days: mem.days, write() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} } };
})();

// ---------- game ----------
let E, game, tick;
const labelFor = (n, ml) => ({ ml, name: n ? `No. ${n}` : "Practice batch", strength: strength(ml) });
const total = (res) => res.reduce((s, r) => s + r.points, 0);

function home() {
  clearInterval(tick);
  game = null;
  const n = E.dayNumber(), saved = save.days[n], done = saved?.res.length === 7;
  Scene.stage("home");
  Scene.setLevel(done ? total(saved.res) : saved?.res.length ? total(saved.res) : 60);
  Scene.sealed(done ? labelFor(n, total(saved.res)) : null);
  show(h("div.home", {},
    h("h1", { textContent: "Perfumle" }),
    h("p.tag", { textContent: "The daily cologne game. Rarer answers pour more into the bottle." }),
    h("div.panel", {},
      h("ul.rules", {},
        h("li", { textContent: "Seven prompts a day, the same for everyone." }),
        h("li", { textContent: `${SECONDS} seconds to name one thing. Typos are fine.` }),
        h("li", { textContent: "Obvious answers barely pour. Rare ones pour up to 100 ml." }),
        h("li", { textContent: "Fill all 700 ml, then bottle your fragrance." })),
      h("div.row", {},
        h("button.btn", { textContent: done ? `See bottle #${n}` : saved ? `Resume bottle #${n}` : `Start bottle #${n}`, onclick: () => (done ? results(n, saved.res, E.daily(n)) : startDaily(n)) }),
        h("button.btn.ghost", { textContent: "Practice", onclick: startPractice })),
      h("ul.tiers", {}, ...[10, 15, 30, 60, 85, 100].map((t) => h("li", {}, drop(t), h("span", { textContent: TIERS[t] }), h("b", { textContent: t })))),
      h("p.fine", {}, "Fragrantica data via ", h("a", { href: "https://codeberg.org/decant/pages", textContent: "Decant" }),
        " (CC BY-NC-SA 4.0). A fan project inspired by Krillion, not affiliated with either."))));
}

function startDaily(n) {
  const state = (save.days[n] ||= { res: [], startedAt: 0 });
  game = { n, prompts: E.daily(n), res: state.res, state };
  ask();
}
function startPractice() {
  game = { n: null, prompts: E.practice(), res: [], state: { startedAt: 0 } };
  ask();
}

function ask() {
  const i = game.res.length, p = E.load(game.prompts[i]);
  // The clock is saved with the bottle, so reloading the page can't buy more time.
  if (!game.state.startedAt) game.state.startedAt = Date.now();
  if (game.n) save.write();
  const left = () => Math.max(0, SECONDS - (Date.now() - game.state.startedAt) / 1000);
  Scene.stage("play");
  Scene.sealed(null);
  Scene.setLevel(total(game.res));

  const bar = h("i"), clock = h("span.clock"), say = h("p.say", { role: "status" });
  const input = h("input", { type: "text", placeholder: `Name a ${p.noun}`, ariaLabel: p.text, autocomplete: "off", autocapitalize: "words", spellcheck: false, enterKeyHint: "go", maxLength: 80 });
  const used = new Set(game.res.map((r) => r.id));
  const form = h("form", {
    onsubmit(e) {
      e.preventDefault();
      if (!left()) return;
      const g = E.guess(p, input.value, used);
      if (g.ok) return reveal(p, g.answer);
      say.textContent = g.reason;
      form.classList.remove("nope"); void form.offsetWidth; form.classList.add("nope");
      input.select();
    },
  }, input, h("button.btn", { textContent: "Pour" }));
  show(h("section.panel", {},
    h("div.status", {}, h("span", { textContent: `Prompt ${i + 1} of 7` }), clock),
    h("div.timer", {}, bar),
    h("h2", { textContent: p.text }), form, say,
    h("button.pass", { textContent: "Pass", onclick: () => reveal(p, null) })));
  input.focus({ preventScroll: true });

  bar.animate([{ transform: `scaleX(${left() / SECONDS})` }, { transform: "scaleX(0)" }], { duration: left() * 1000, fill: "forwards" });
  const paint = () => {
    const s = left();
    clock.textContent = Math.ceil(s) + "s";
    clock.classList.toggle("low", s <= 5); bar.classList.toggle("low", s <= 5);
    if (!s) {
      const g = E.guess(p, input.value, used); // what's typed at the bell still counts
      reveal(p, g.ok ? g.answer : null);
    }
  };
  clearInterval(tick);
  tick = setInterval(paint, 100);
  paint();
}

const obvious = (p) => p.answers[0];
function rarest(p) { // best known of the 100s, so it's one you might recognise
  return p.answers.find((a) => a.points === 100) || p.answers[p.answers.length - 1];
}

function reveal(p, answer) {
  clearInterval(tick);
  const points = answer ? answer.points : 0;
  game.res.push({ id: answer ? answer.id : null, label: answer ? answer.label : "", points });
  game.state.startedAt = 0;
  if (game.n) save.write();
  Scene.pour(points, total(game.res));
  const last = game.res.length === 7, rare = points === 100;
  const next = h("button.btn", { textContent: last ? "Bottle fragrance" : "Next prompt", onclick: () => (last ? bottleUp() : ask()) });
  const banner = rare ? h("div.jackpot", { ariaHidden: "true", onanimationend: () => banner.remove() }, "Bespoke", h("small", { textContent: "One of one" }), h("span", { textContent: answer.label })) : null;
  const ml = h("span"), verdict = h("div.verdict", {}, drop(points), h("b", { textContent: TIERS[points] }), ml);
  verdict.style.setProperty("--tier", Scene.COLORS[points] || "#8d7b74");
  countUp(ml, points, (v) => `${v} ml`, 750 + points * 19, 720);
  show(h(rare ? "section.panel.late" : "section.panel", {},
    h("div.status", {}, h("span", { textContent: p.text })),
    h("h2", { textContent: answer ? answer.label : "No answer" }),
    verdict,
    h("p.sr", { role: "status", textContent: `${TIERS[points]}, ${points} ml` }),
    h("div.compare", {},
      h("p", {}, "Most obvious: ", h("b", { textContent: obvious(p).label })),
      points < 100 ? h("p", {}, "Worth 100: ", h("b", { textContent: rarest(p).label })) : h("p", { textContent: "Made for one person. It doesn't get rarer than that." })),
    h("div.row", {}, next)), ...(banner ? [banner] : []));
  next.focus({ preventScroll: true });
}

async function bottleUp() {
  const { n, res, prompts } = game, skip = h("button.btn.ghost.skip", { textContent: "Skip", onclick: Scene.skip });
  show(skip);
  skip.focus({ preventScroll: true });
  await Scene.bottle(labelFor(n, total(res)));
  results(n, res, prompts);
}

function stats() {
  const done = Object.entries(save.days).filter(([, d]) => d.res.length === 7).map(([n, d]) => [+n, total(d.res)]);
  const days = new Set(done.map(([n]) => n));
  let streak = 0, n = E.dayNumber();
  if (!days.has(n)) n--;
  while (days.has(n--)) streak++;
  return { played: done.length, best: Math.max(0, ...done.map(([, s]) => s)), streak };
}

function results(n, res, prompts) {
  clearInterval(tick);
  const score = total(res), big = h("span");
  Scene.stage("results");
  Scene.sealed(labelFor(n, score));
  countUp(big, score, String, 900, 250);
  const share = `Perfumle ${n ? "#" + n : "practice"}\n${score}/700 ml, ${strength(score)}\n${res.map((r) => SQUARES[r.points]).join("")}\n${location.origin + location.pathname}`;
  const s = stats();
  const copy = h("button.btn", {
    textContent: "Copy result",
    async onclick() {
      try { await navigator.clipboard.writeText(share); copy.textContent = "Copied"; }
      catch { prompt("Copy your result:", share); }
      setTimeout(() => (copy.textContent = "Copy result"), 2000);
    },
  });
  const stat = (v, label) => h("div", {}, h("b", { textContent: v }), h("span", { textContent: label }));
  show(h("section.panel", {},
    h("h2", { textContent: n ? `${strength(score)} No. ${n}` : `Practice ${strength(score)}` }),
    h("p.final", {}, big, h("small", { textContent: " of 700 ml" })),
    h("div.row", {}, copy, h("button.btn.ghost", { textContent: n ? "Practice" : "Practice again", onclick: startPractice }), h("button.btn.ghost", { textContent: "Home", onclick: home })),
    n ? h("div.stats", {}, stat(s.played, "bottles"), stat(s.streak, "day streak"), stat(s.best, "best")) : null,
    h("ol.log", {}, ...res.map((r, i) => {
      const p = E.load(prompts[i]);
      return h("li", {}, h("q", { textContent: p.text }), drop(r.points),
        h("b", { textContent: r.label || "No answer" }), h("em", { textContent: `${TIERS[r.points]}, ${r.points} ml` }),
        r.points < 100 ? h("span.alt", { textContent: `Worth 100: ${rarest(p).label}` }) : null);
    })),
    n ? h("p.fine", { textContent: "A new bottle opens at midnight your time." }) : null));
}

const notice = (text) => show(h("div.home", {}, h("h1", { textContent: "Perfumle" }), h("p.tag", { textContent: text, role: "status" })));
function start(data) {
  try {
    E = createEngine(data);
    home();
  } catch (err) { // most likely files from two different updates, so fetch a fresh page once
    console.error(err);
    if (new URLSearchParams(location.search).has("fresh")) notice("Perfumle couldn't start. Wait a few minutes, then reload the page.");
    else location.replace("?fresh=" + Date.now());
  }
}
notice("Filling the bottle…");
fetch("data.json" + new URL(document.currentScript.src).search) // same version stamp as this file
  .then((r) => { if (!r.ok) throw r; return r.json(); })
  .then(start, () => notice("The fragrance catalogue didn't load. Check your connection and reload."));
