// The bottle: everything you see behind the panel is drawn here, no image files.
// The bottle has its own coordinates: x=0 is its middle, y=0 its base, up is negative.
const Scene = (() => {
  const cv = document.getElementById("scene"), cx = cv.getContext("2d");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const COLORS = { 10: "#d6f1fb", 15: "#ff7a6b", 30: "#59d08a", 60: "#4f8dff", 85: "#b35cff", 100: "#ffd24d" };
  const FULL = 700, FLOOR = -28, DEPTH = 222, HALF = 92, MOUTH = -336;
  const FILL_LINES = [[50, "travel size"], [100, "carry-on limit"], [200, "jumbo bottle"], [350, "half full"], [500, "collector size"], [700, "the whole bottle"]];
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const span = (t, from, to) => clamp((t - from) / (to - from));
  const soft = (t) => t * t * (3 - 2 * t);
  const out = (t) => 1 - Math.pow(1 - t, 4);
  const bounce = (t) => { // lands, hops twice, settles
    if (t < 0.5) return 4 * t * t;
    if (t < 0.8) { const u = (t - 0.65) / 0.15; return 1 - 0.1 * (1 - u * u); }
    const u = (t - 0.9) / 0.1; return 1 - 0.025 * (1 - u * u);
  };
  const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
  const tierColor = (pts, t = 0, seed = 0) => (pts === 100 ? `hsl(${(t * 200 + seed * 360) % 360} 95% 68%)` : COLORS[pts]);
  const yFor = (ml) => FLOOR - DEPTH * (ml / FULL);

  let W = 0, H = 0, small = false, stage = "home", now = 0, last = 0;
  let level = 0, target = 0, sway = 0;
  const pose = { x: 0, y: 0, s: 1, ready: false };

  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight; small = W < 860;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pose.ready = false;
  }
  function wanted() {
    if (stage === "bottling") { const s = Math.min((H * 0.72) / 440, (W * 0.8) / 260, 1.5); return { x: W / 2, y: H * 0.5 + 215 * s, s }; }
    if (small) { const s = clamp(H * 0.31, 170, 270) / 450; return { x: W * 0.5, y: 450 * s + 6, s }; }
    const s = Math.min((H * 0.84) / 500, (W * 0.4) / 330, 1.5);
    return { x: W * 0.27, y: H * 0.5 + 240 * s, s };
  }

  // ---------- liquid surface: a row of little springs ----------
  const N = 64, hgt = new Float32Array(N), vel = new Float32Array(N);
  function poke(x, push, width = 3) {
    const c = Math.round(((x + HALF) / (HALF * 2)) * (N - 1));
    for (let i = Math.max(0, c - width); i <= Math.min(N - 1, c + width); i++) vel[i] -= push * (1 - Math.abs(i - c) / (width + 1));
  }
  function ripple(dt) {
    for (let n = 0; n < 4; n++) {
      const d = dt / 4;
      for (let i = 0; i < N; i++) {
        const l = hgt[Math.max(0, i - 1)], r = hgt[Math.min(N - 1, i + 1)];
        vel[i] += (-26 * hgt[i] - 1.5 * vel[i] + 2600 * (l + r - 2 * hgt[i])) * d;
      }
      for (let i = 0; i < N; i++) hgt[i] = clamp(hgt[i] + vel[i] * d, -16, 16);
    }
  }
  const surfaceAt = (i) => { const t = calm.matches ? 0 : now; return yFor(level) - hgt[i] * clamp(level / 25) - (Math.sin(i / 7 + t * 1.7) * 1.1 + Math.sin(i / 13 - t * 1.1)) * clamp(level / 25) - sway * ((i / (N - 1)) * 2 - 1); };

  // ---------- particles ----------
  let drops = [], plumes = [], fizz = [], mist = [], confetti = [], sparks = [];
  const blobs = new Map();
  function blob(color) { // soft round stamp, one per colour
    if (!blobs.has(color)) {
      const c = document.createElement("canvas"), g = c.getContext("2d");
      c.width = c.height = 64;
      const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      f.addColorStop(0, color); f.addColorStop(1, color.replace("hsl(", "hsla(").replace(")", " / 0)").replace(/^#(......)$/, "#$100"));
      g.fillStyle = f; g.fillRect(0, 0, 64, 64);
      blobs.set(color, c);
    }
    return blobs.get(color);
  }
  const hueStep = (pts, seed) => (pts === 100 ? `hsl(${Math.floor(((now * 200 + seed * 120) % 360) / 15) * 15} 95% 66%)` : COLORS[pts]);

  // ---------- pours ----------
  let pour = null, tint = { pts: 0, a: 0, from: 0 }, party = 0;
  function startPour(pts, totalAfter) {
    target = totalAfter;
    if (calm.matches) { level = target; return; }
    if (!pts) { for (let i = 0; i < 26; i++) mist.push({ x: rnd(-14, 14), y: MOUTH + 12, vx: rnd(-10, 10), vy: rnd(-60, -22), r: rnd(10, 20), life: 0, max: rnd(1, 2), c: "#cfc4b8" }); return; }
    const t0 = performance.now() / 1000;
    pour = { pts, t0, flow: 0.5, len: 0.75 + pts * 0.019, from: level, to: totalAfter };
    if (pts === 100) { party = t0; for (let i = 0; i < 150; i++) { const a = rnd(0, 6.283), v = rnd(120, 620); confetti.push({ x: 0, y: MOUTH, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 260, w: rnd(5, 11), h: rnd(3, 7), a: rnd(0, 6), va: rnd(-9, 9), c: `hsl(${rnd(0, 360)} 90% 68%)`, life: 0 }); } }
  }
  function flowPour(dt) {
    if (!pour) return;
    const t = now - pour.t0, streaming = t > pour.flow && t < pour.flow + pour.len, landed = span(t, pour.flow + 0.22, pour.flow + pour.len + 0.22);
    level = mix(pour.from, pour.to, soft(landed));
    if (landed > 0 && landed < 1) {
      tint = { pts: pour.pts, a: Math.min(0.8, tint.a + dt * 2.2), from: pour.from };
      poke(rnd(-5, 5), rnd(40, 150), 2);
      const y = yFor(level);
      if (Math.random() < dt * 70) plumes.push({ x: rnd(-9, 9), y: y + 4, vx: rnd(-34, 34), vy: rnd(40, 130), r: rnd(9, 17), life: 0, max: rnd(1.5, 2.7), c: hueStep(pour.pts, Math.random()) });
      if (Math.random() < dt * 34) drops.push({ x: rnd(-4, 4), y: y - 3, vx: rnd(-85, 85), vy: rnd(-150, -50), r: rnd(1.4, 3.2), c: hueStep(pour.pts, Math.random()) });
      if (Math.random() < dt * 26) fizz.push({ x: rnd(-30, 30), y: y + rnd(14, 60), r: rnd(1, 3), v: rnd(22, 50), w: rnd(0, 6) });
    }
    pour.streaming = streaming;
    if (t > pour.flow + pour.len + 0.95) { level = pour.to; pour = null; }
  }

  // ---------- the finale: pump, spritz, cap, label ----------
  let seal = null; // { t0, info, done }
  const SEAL_TIME = 4.6;
  let finish = null;
  function bottle(info) {
    stage = "bottling";
    pour = null; target = info.ml;
    if (calm.matches) { seal = { t0: -99, info }; return Promise.resolve(); }
    seal = { t0: performance.now() / 1000, info, fx: {} };
    return new Promise((res) => {
      const timer = setTimeout(() => finish?.(), SEAL_TIME * 1000);
      finish = () => { clearTimeout(timer); seal.t0 = -99; finish = null; res(); };
    });
  }
  function sealEffects(t) {
    if (!seal?.fx) return;
    const once = (name, at, fn) => { if (t > at && !seal.fx[name]) { seal.fx[name] = 1; fn(); } };
    once("plunge", 1.0, () => poke(0, 420, 4));
    if (t > 1.5 && t < 2.05) for (let i = 0; i < 3; i++) mist.push({ x: -16, y: MOUTH - 26, vx: rnd(-260, -120), vy: rnd(-46, 40), r: rnd(5, 12), life: 0, max: rnd(0.9, 1.9), c: i ? "#fff3d6" : "#ffd98a" });
    once("cap", 2.45, () => { poke(-60, 260, 5); poke(60, -260, 5); for (let i = 0; i < 16; i++) sparks.push({ x: rnd(-34, 34), y: MOUTH + 2, vx: rnd(-130, 130), vy: rnd(-90, 20), life: 0, max: rnd(0.4, 0.8), r: rnd(1, 2.4) }); });
    once("shine", 3.75, () => { for (let i = 0; i < 26; i++) sparks.push({ x: rnd(-120, 120), y: rnd(-380, -10), vx: 0, vy: rnd(-26, -8), life: -rnd(0, 0.5), max: rnd(0.7, 1.2), r: rnd(1.2, 3.2) }); });
  }

  // ---------- drawing ----------
  const rr = (x, y, w, h, r) => { cx.beginPath(); cx.roundRect(x, y, w, h, r); };
  function outerPath() {
    cx.beginPath();
    cx.moveTo(-30, -318); cx.lineTo(-30, -300); cx.bezierCurveTo(-30, -276, -112, -290, -112, -244); cx.lineTo(-112, -24);
    cx.quadraticCurveTo(-112, 0, -88, 0); cx.lineTo(88, 0); cx.quadraticCurveTo(112, 0, 112, -24); cx.lineTo(112, -244);
    cx.bezierCurveTo(112, -290, 30, -276, 30, -300); cx.lineTo(30, -318); cx.closePath();
  }
  function cavityPath() {
    cx.beginPath();
    cx.moveTo(-18, -322); cx.lineTo(-18, -292); cx.bezierCurveTo(-18, -264, -HALF, -280, -HALF, -238); cx.lineTo(-HALF, FLOOR - 16);
    cx.quadraticCurveTo(-HALF, FLOOR, -HALF + 18, FLOOR); cx.lineTo(HALF - 18, FLOOR); cx.quadraticCurveTo(HALF, FLOOR, HALF, FLOOR - 16); cx.lineTo(HALF, -238);
    cx.bezierCurveTo(HALF, -280, 18, -264, 18, -292); cx.lineTo(18, -322); cx.closePath();
  }
  function surfacePath(lift = 0, mirror = false) {
    cx.beginPath();
    cx.moveTo(-HALF - 4, 10);
    for (let i = 0; i < N; i++) cx.lineTo(-HALF + (i / (N - 1)) * HALF * 2, surfaceAt(mirror ? N - 1 - i : i) - lift);
    cx.lineTo(HALF + 4, 10); cx.closePath();
  }
  const metal = (x0, x1) => { const g = cx.createLinearGradient(x0, 0, x1, 0); [[0, "#8a5a17"], [0.18, "#f7d98a"], [0.36, "#c98f2c"], [0.62, "#ffe9b0"], [0.82, "#b5781f"], [1, "#74470f"]].forEach((s) => g.addColorStop(...s)); return g; };

  function backdrop() {
    const gx = pose.x, gy = pose.y - 200 * pose.s;
    const g = cx.createRadialGradient(gx, gy, 20, gx, gy, Math.max(W, H) * 0.85);
    [[0, "#7c4f3a"], [0.28, "#4b2c24"], [0.62, "#24141a"], [1, "#120a10"]].forEach((s) => g.addColorStop(...s));
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    const f = cx.createLinearGradient(0, pose.y - 14 * pose.s, 0, pose.y + 120); // the shelf
    f.addColorStop(0, "#0c060a00"); f.addColorStop(0.12, "#0c060a66"); f.addColorStop(1, "#0c060a00");
    cx.fillStyle = f; cx.fillRect(0, pose.y - 14 * pose.s, W, 140);
  }
  function rays() {
    const t = now - party;
    if (!party || t > 4) return;
    cx.save(); cx.translate(0, -170); cx.globalCompositeOperation = "lighter";
    cx.globalAlpha = 0.2 * Math.min(1, t * 3) * (1 - span(t, 2.2, 4));
    for (let i = 0; i < 14; i++) { cx.rotate(6.283 / 14); cx.fillStyle = `hsl(${i * 26 + t * 60} 90% 70%)`; cx.save(); cx.rotate(t * 0.35); cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(-90, -1200); cx.lineTo(90, -1200); cx.fill(); cx.restore(); }
    cx.restore();
  }
  function liquid(dt) {
    cx.save(); cavityPath(); cx.clip();
    const y = yFor(level);
    if (level > 0.4) {
      surfacePath(3.5, true); cx.fillStyle = "#ffe3a0aa"; cx.fill(); // far edge of the surface
      surfacePath(); cx.save(); cx.clip();
      const g = cx.createLinearGradient(0, y - 10, 0, FLOOR); // what it settles into, whatever was poured
      g.addColorStop(0, "#ffce73"); g.addColorStop(0.45, "#eea03c"); g.addColorStop(1, "#b8601a");
      cx.fillStyle = g; cx.fillRect(-HALF, y - 40, HALF * 2, 340);
      if (tint.a > 0.003) { // fresh pour sits on top, then blends away
        const c = tierColor(tint.pts, now), depth = Math.max(46, (level - tint.from) * (DEPTH / FULL) + 46), t = cx.createLinearGradient(0, y - 12, 0, y + depth);
        if (tint.pts === 100) [0, 0.25, 0.5, 0.75].forEach((s) => t.addColorStop(s, `hsla(${(now * 160 + s * 360) % 360}, 95%, 66%, ${1 - s})`)); else t.addColorStop(0, c);
        t.addColorStop(1, tint.pts === 100 ? "hsla(0, 95%, 66%, 0)" : c + "00");
        cx.globalAlpha = tint.a; cx.fillStyle = t; cx.fillRect(-HALF, y - 40, HALF * 2, 340); cx.globalAlpha = 1;
      }
      for (const p of plumes) { const k = p.life / p.max, r = p.r * (1 + k * 2.6); cx.globalAlpha = 0.62 * (1 - k) * Math.min(1, p.life * 9); cx.drawImage(blob(p.c), p.x - r, p.y - r, r * 2, r * 2); }
      cx.globalAlpha = 1; cx.strokeStyle = "#fff4d090"; cx.lineWidth = 0.9;
      for (const b of fizz) { cx.beginPath(); cx.arc(b.x + Math.sin(now * 3 + b.w) * 2, b.y, b.r, 0, 6.283); cx.stroke(); }
      const l = cx.createLinearGradient(-HALF, 0, HALF, 0);
      l.addColorStop(0, "#5a220855"); l.addColorStop(0.16, "#fff6d830"); l.addColorStop(0.4, "#fff6d800"); l.addColorStop(0.85, "#5a220800"); l.addColorStop(1, "#5a220866");
      cx.fillStyle = l; cx.fillRect(-HALF, y - 40, HALF * 2, 340);
      cx.restore();
      cx.beginPath(); for (let i = 0; i < N; i++) cx.lineTo(-HALF + (i / (N - 1)) * HALF * 2, surfaceAt(i)); cx.strokeStyle = "#fff6d8cc"; cx.lineWidth = 1.6; cx.stroke();
    }
    for (const d of drops) { cx.fillStyle = d.c; cx.beginPath(); cx.arc(d.x, d.y, d.r, 0, 6.283); cx.fill(); }
    if (seal) { // dip tube
      const t = now - seal.t0, k = out(span(t, 0.65, 1.15));
      cx.globalAlpha = k; cx.fillStyle = "#ffffff44"; cx.fillRect(-2.5, MOUTH, 5, k * 296); cx.fillStyle = "#ffffff66"; cx.fillRect(-2.5, MOUTH, 1.2, k * 296); cx.globalAlpha = 1;
    }
    cx.restore();
  }
  function stream() { // falls from the vial's lip, through the neck, to the surface
    if (!pour) return;
    const t = now - pour.t0 - pour.flow;
    if (t < 0) return;
    const top = MOUTH - 40, bottom = yFor(level), fall = (s) => top + 420 * s * s + 900 * s;
    const head = Math.min(bottom + 4, fall(t)), tail = t > pour.len ? fall(t - pour.len) : top;
    if (tail >= bottom) return;
    const g = cx.createLinearGradient(0, top, 0, bottom);
    if (pour.pts === 100) for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(((i * 60 - now * 420) % 360) + 360) % 360} 95% 68%)`); else { g.addColorStop(0, COLORS[pour.pts]); g.addColorStop(1, COLORS[pour.pts]); }
    const w = (y) => (3.1 + pour.pts / 55) * (1 - 0.35 * span(y, top, top + 160)) * Math.min(1, t * 6) + Math.sin(y / 13 - now * 26) * 0.45;
    cx.save(); cx.shadowColor = tierColor(pour.pts, now); cx.shadowBlur = 16;
    cx.beginPath();
    for (let y = tail; y <= head; y += 5) cx.lineTo(-w(y), y);
    for (let y = head; y >= tail; y -= 5) cx.lineTo(w(y), y);
    cx.closePath(); cx.fillStyle = g; cx.fill();
    cx.shadowBlur = 0; cx.globalAlpha = 0.55; cx.fillStyle = "#fff"; cx.fillRect(-w(tail) * 0.45, tail, 1.1, Math.max(0, head - tail));
    cx.restore();
  }
  function vial() {
    if (!pour) return;
    const t = now - pour.t0, end = pour.flow + pour.len, come = out(span(t, 0, 0.45)), go = soft(span(t, end + 0.1, end + 0.85));
    const tip = soft(span(t, 0.12, 0.55)) * (1 - soft(span(t, end, end + 0.4))), k = come * (1 - go);
    cx.save(); cx.globalAlpha = Math.min(1, k * 1.6);
    cx.translate(mix(150, 3, k) , MOUTH - 42 + mix(-30, 0, k)); cx.rotate(mix(-0.35, -2.08, tip));
    rr(-15, -2, 30, 116, [5, 5, 15, 15]); cx.fillStyle = "#ffffff1c"; cx.fill();
    cx.save(); cx.clip();
    const left = 1 - span(t, pour.flow, end), len = 84 * left, y = mix(114 - len, 0, tip);
    const g = cx.createLinearGradient(0, 0, 0, 114);
    if (pour.pts === 100) for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(i * 60 + now * 240) % 360} 95% 68%)`); else { g.addColorStop(0, COLORS[pour.pts]); g.addColorStop(1, COLORS[pour.pts]); }
    cx.fillStyle = g; cx.fillRect(-15, y, 30, len); cx.restore();
    cx.strokeStyle = "#ffffffaa"; cx.lineWidth = 1.6; rr(-15, -2, 30, 116, [5, 5, 15, 15]); cx.stroke();
    cx.fillStyle = "#ffffff77"; rr(-10, 10, 4, 82, 2); cx.fill();
    rr(-18, -5, 36, 8, 4); cx.fillStyle = "#ffffff55"; cx.fill();
    cx.restore();
  }
  function glass() {
    outerPath();
    const g = cx.createLinearGradient(-112, 0, 112, 0);
    [[0, "#ffffff3d"], [0.1, "#ffffff10"], [0.5, "#ffffff05"], [0.9, "#ffffff10"], [1, "#ffffff33"]].forEach((s) => g.addColorStop(...s));
    cx.fillStyle = g; cx.fill();
    cx.save(); cx.clip(); // thick base picks up the liquid's glow
    const b = cx.createLinearGradient(0, FLOOR, 0, 0), warm = clamp(level / 60);
    b.addColorStop(0, `rgba(255,190,90,${0.42 * warm})`); b.addColorStop(1, "#ffffff26");
    cx.fillStyle = b; cx.fillRect(-112, FLOOR, 224, 30); cx.restore();
    cx.lineWidth = 2; cx.strokeStyle = "#ffffffa6"; outerPath(); cx.stroke();
    cx.lineWidth = 1; cx.strokeStyle = "#ffffff3d"; cavityPath(); cx.stroke();
    cx.fillStyle = "#ffffff52"; rr(-103, -232, 7, 176, 4); cx.fill(); rr(-103, -46, 7, 16, 4); cx.fill();
    cx.fillStyle = "#ffffff2e"; rr(97, -214, 4, 150, 2); cx.fill();
  }
  function ticks() {
    const faded = seal ? 1 - span(now - seal.t0, 0, 0.5) : 1;
    if (!faded) return;
    cx.save(); cx.globalAlpha = faded; cx.lineCap = "round";
    for (let ml = 50; ml <= FULL; ml += 50) {
      const y = yFor(ml), big = ml % 100 === 0;
      cx.strokeStyle = "#ffffff80"; cx.lineWidth = big ? 1.6 : 1;
      cx.beginPath(); cx.moveTo(HALF - (big ? 20 : 11), y); cx.lineTo(HALF - 3, y); cx.stroke();
      if (big) { cx.font = "600 10px 'Schibsted Grotesk', sans-serif"; cx.textAlign = "right"; cx.textBaseline = "middle"; cx.fillStyle = "#ffffffc9"; cx.fillText(ml, HALF - 25, y); }
    }
    if (!small && stage !== "bottling") for (const [ml, text] of FILL_LINES) { // lines light up as you pass them
      const on = clamp((level - ml + 6) / 12), y = yFor(ml);
      cx.globalAlpha = faded * mix(0.42, 1, on); cx.fillStyle = cx.strokeStyle = on > 0.5 ? "#ffd98a" : "#f3e2cc"; cx.lineWidth = 1.2;
      cx.beginPath(); cx.moveTo(-122, y); cx.lineTo(-136, y); cx.stroke();
      cx.font = "500 11.5px 'Schibsted Grotesk', sans-serif"; cx.textAlign = "right"; cx.textBaseline = "middle"; cx.fillText(text, -143, y);
    }
    cx.restore();
  }
  function collar() { cx.fillStyle = metal(-34, 34); rr(-34, MOUTH, 68, 20, 4); cx.fill(); cx.fillStyle = "#ffffff55"; cx.fillRect(-34, MOUTH + 4, 68, 1); cx.fillStyle = "#00000033"; cx.fillRect(-34, MOUTH + 15, 68, 1.4); }
  function hardware() { // pump, cap and label
    if (!seal) return;
    const t = now - seal.t0, p = out(span(t, 0.55, 1.1)), press = Math.sin(span(t, 1.4, 1.75) * Math.PI) * 7;
    cx.save(); cx.globalAlpha = Math.min(1, p * 2);
    const py = MOUTH - 6 - (1 - p) * 150 + press;
    cx.fillStyle = metal(-12, 12); rr(-9, py - 12, 18, 18, 2); cx.fill();
    cx.fillStyle = metal(-19, 19); rr(-18, py - 34, 36, 24, 6); cx.fill(); cx.fillStyle = "#3a1d08"; cx.beginPath(); cx.arc(-12, py - 22, 2, 0, 6.283); cx.fill();
    cx.restore();
    const c = span(t, 2.0, 2.75);
    if (c > 0) {
      const cy = MOUTH + 3 - (1 - bounce(c)) * 260;
      cx.save(); cx.globalAlpha = Math.min(1, c * 5);
      const g = cx.createLinearGradient(-46, 0, 46, 0);
      [[0, "#140b0d"], [0.2, "#5d4143"], [0.34, "#2c1a1d"], [0.75, "#20120f"], [0.9, "#4b3233"], [1, "#120809"]].forEach((s) => g.addColorStop(...s));
      cx.fillStyle = g; rr(-46, cy - 76, 92, 78, [12, 12, 4, 4]); cx.fill();
      cx.fillStyle = metal(-46, 46); cx.fillRect(-46, cy - 10, 92, 4);
      cx.fillStyle = "#ffffff22"; rr(-38, cy - 70, 76, 5, 3); cx.fill(); cx.restore();
    }
    const L = out(span(t, 2.75, 3.4));
    if (L > 0) {
      cx.save(); cx.beginPath(); cx.rect(-74, -216, 148 * L, 156); cx.clip();
      cx.shadowColor = "#00000055"; cx.shadowBlur = 8; cx.shadowOffsetY = 2;
      cx.fillStyle = "#fbf4e4"; rr(-72, -212, 144, 148, 4); cx.fill(); cx.shadowColor = "transparent";
      cx.strokeStyle = "#b98a3a"; cx.lineWidth = 1.2; rr(-66, -206, 132, 136, 2); cx.stroke();
      cx.fillStyle = "#2a1710"; cx.textAlign = "center"; cx.textBaseline = "alphabetic";
      cx.font = "400 22px Gloock, serif"; cx.fillText("Perfumle", 0, -172);
      cx.font = "500 10px 'Schibsted Grotesk', sans-serif"; cx.fillText(seal.info.name, 0, -155);
      cx.font = "400 38px Gloock, serif"; cx.fillText(seal.info.ml, 0, -112);
      cx.font = "500 10px 'Schibsted Grotesk', sans-serif"; cx.fillText("of 700 ml", 0, -97);
      cx.font = "400 13px Gloock, serif"; cx.fillText(seal.info.strength, 0, -78);
      cx.restore();
    }
    const s = span(t, 3.4, 4.2); // light sweeps across the glass
    if (s > 0 && s < 1) { cx.save(); outerPath(); cx.clip(); cx.translate(mix(-260, 260, soft(s)), 0); cx.transform(1, 0, -0.35, 1, 0, 0); const g = cx.createLinearGradient(-50, 0, 50, 0); g.addColorStop(0, "#ffffff00"); g.addColorStop(0.5, "#ffffffa0"); g.addColorStop(1, "#ffffff00"); cx.fillStyle = g; cx.fillRect(-50 - 160, -340, 100 + 160, 350); cx.restore(); }
  }
  function readout() {
    if (stage === "bottling" || seal) return;
    cx.fillStyle = "#fff3d6"; cx.textBaseline = "alphabetic";
    const n = Math.round(level);
    if (small) { cx.textAlign = "left"; cx.font = "400 52px Gloock, serif"; cx.fillText(n, 138, -64); cx.font = "500 24px 'Schibsted Grotesk', sans-serif"; cx.globalAlpha = 0.75; cx.fillText("of 700 ml", 138, -30); cx.globalAlpha = 1; return; }
    cx.textAlign = "center"; cx.font = "400 30px Gloock, serif"; cx.fillText(`${n} ml`, 0, 40);
  }

  // ---------- unicorn: a tiny drawing, upscaled three times until its edges are smooth ----------
  const PAL = { k: "#3a2030", w: "#fffaf0", a: "#f0a63a", A: "#ffd27a", V: "#b49aea", R: "#f27d9c" };
  let uni = ["...............a....", "..............aA....", ".............kAk....", "...........kkwwk....", "..........kVwwwwk...", ".........kVRwwkwwk..", ".........kRVwwwwwwk.", ".........kVRwwkkkk..", ".VkkkkkkkkRVwwk.....", "VRkwwwwwwwwwwwk.....", "RVkwwwwwwwwwwwk.....", "VRkwwwwwwwwwwk......", "R.kwwkkkkkwwk.......", "..kwk....kwwk.......", "..kwk....kwk........", "..kkk....kkk........"];
  for (let n = 0; n < 3; n++) {
    const src = uni, at = (x, y) => src[y]?.[x] ?? ".", next = [];
    src.forEach((row, y) => {
      let top = "", low = "";
      for (let x = 0; x < row.length; x++) {
        const p = row[x], u = at(x, y - 1), r = at(x + 1, y), l = at(x - 1, y), d = at(x, y + 1);
        top += (l === u && l !== d && u !== r ? u : p) + (u === r && u !== l && r !== d ? r : p);
        low += (d === l && d !== r && l !== u ? l : p) + (r === d && r !== u && d !== l ? d : p);
      }
      next.push(top, low);
    });
    uni = next;
  }
  const unicorn = document.createElement("canvas");
  unicorn.width = uni[0].length; unicorn.height = uni.length;
  { const g = unicorn.getContext("2d"); uni.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) { g.fillStyle = PAL[ch]; g.fillRect(x, y, 1, 1); } })); }
  function gallop() {
    const t = now - party;
    if (!party || t > 3.4) return;
    const size = small ? 92 : 150, hop = (k) => Math.abs(Math.sin(k * 6.5)) * size * 0.16, x = mix(-size * 1.4, W + size * 2.6, t / 3.4), y = small ? H * 0.04 : H * 0.07;
    cx.save(); cx.lineCap = cx.lineJoin = "round"; cx.lineWidth = size * 0.055;
    ["#f2708c", "#f5a23c", "#f7d84a", "#6fd08a", "#5fa8f5", "#b07cf0"].forEach((c, i) => {
      const g = cx.createLinearGradient(x - size * 2.6, 0, x, 0);
      g.addColorStop(0, c + "00"); g.addColorStop(1, c);
      cx.strokeStyle = g; cx.beginPath();
      for (let k = 0; k <= 40; k++) cx.lineTo(x - size * 2.6 * (1 - k / 40) + size * 0.1, y + size * (0.44 + i * 0.052) - hop(t - (1 - k / 40) * 0.55));
      cx.stroke();
    });
    cx.imageSmoothingQuality = "high";
    cx.translate(x + size * 0.5, y + size * 0.4 - hop(t)); cx.rotate(Math.cos(t * 13) * 0.07);
    cx.drawImage(unicorn, -size * 0.5, -size * 0.4, size, size * 0.8);
    cx.restore();
  }

  function moveParticles(dt) {
    const y = yFor(level);
    for (const d of drops) { d.vy += 620 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (Math.abs(d.x) > HALF - 4) d.vx *= -0.5; if (d.vy > 0 && d.y > y) { d.dead = 1; poke(d.x, 26, 1); } }
    for (const p of plumes) { p.life += dt; p.vx += Math.sin(p.y / 17 + now * 2.2) * 60 * dt; p.vx *= 1 - 0.8 * dt; p.vy *= 1 - 1.5 * dt; p.x += p.vx * dt; p.y = clamp(p.y + p.vy * dt, y, FLOOR - 6); if (Math.abs(p.x) > HALF - 12) p.vx *= -0.8; }
    for (const b of fizz) { b.y -= b.v * dt; if (b.y < y + 3) b.dead = 1; }
    for (const m of mist) { m.life += dt; m.x += m.vx * dt; m.y += m.vy * dt; m.vx *= 1 - 1.5 * dt; m.vy *= 1 - 0.8 * dt; }
    for (const c of confetti) { c.life += dt; c.vy += 520 * dt; c.vx *= 1 - 1.4 * dt; c.vy *= 1 - 1.1 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.va * dt; }
    for (const s of sparks) { s.life += dt; s.x += s.vx * dt; s.y += s.vy * dt; }
    drops = drops.filter((d) => !d.dead); plumes = plumes.filter((p) => p.life < p.max); fizz = fizz.filter((b) => !b.dead);
    mist = mist.filter((m) => m.life < m.max); confetti = confetti.filter((c) => c.life < 4); sparks = sparks.filter((s) => s.life < s.max);
    if (level > 20 && fizz.length < 10 && Math.random() < dt * 1.2) fizz.push({ x: rnd(-70, 70), y: FLOOR - 6, r: rnd(0.8, 2), v: rnd(14, 30), w: rnd(0, 6) });
  }
  function particlesOver() {
    for (const m of mist) { const k = m.life / m.max, r = m.r * (1 + k * 2.4); cx.globalAlpha = 0.34 * (1 - k); cx.drawImage(blob(m.c), m.x - r, m.y - r, r * 2, r * 2); }
    for (const c of confetti) { cx.save(); cx.globalAlpha = clamp(4 - c.life); cx.translate(c.x, c.y); cx.rotate(c.a); cx.scale(1, Math.cos(c.life * 7 + c.w)); cx.fillStyle = c.c; rr(-c.w / 2, -c.h / 2, c.w, c.h, 2); cx.fill(); cx.restore(); }
    cx.fillStyle = "#fff3c4";
    for (const s of sparks) if (s.life > 0) { const k = Math.sin((s.life / s.max) * Math.PI), r = s.r * 2.6 * k; cx.globalAlpha = k; cx.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, q = i % 2 ? r * 0.28 : r; cx.lineTo(s.x + Math.cos(a) * q, s.y + Math.sin(a) * q); } cx.fill(); }
    cx.globalAlpha = 1;
  }

  // ---------- idle drips on the home screen ----------
  let nextDrip = 1, drip = null, dripN = 0;
  function dripping(dt) {
    if (stage !== "home" || seal || calm.matches) { drip = null; return; }
    if (!drip && now > nextDrip) { const pts = [10, 15, 30, 60, 85, 100][dripN++ % 6]; drip = { y: MOUTH - 60, v: 0, pts }; }
    if (!drip) return;
    drip.v += 720 * dt; drip.y += drip.v * dt;
    const c = hueStep(drip.pts, 0.5), y = yFor(level);
    cx.fillStyle = c; cx.beginPath(); cx.moveTo(0, drip.y - 13); cx.bezierCurveTo(1.5, drip.y - 5, 6, drip.y - 2, 6, drip.y + 3); cx.arc(0, drip.y + 3, 6, 0, Math.PI); cx.bezierCurveTo(-6, drip.y - 2, -1.5, drip.y - 5, 0, drip.y - 13); cx.fill();
    if (drip.y > y) {
      poke(0, 420, 2);
      tint = { pts: drip.pts, a: 0.55, from: level };
      for (let i = 0; i < 9; i++) drops.push({ x: rnd(-4, 4), y: y - 3, vx: rnd(-90, 90), vy: rnd(-160, -70), r: rnd(1.2, 2.8), c });
      for (let i = 0; i < 6; i++) plumes.push({ x: rnd(-8, 8), y: y + 3, vx: rnd(-40, 40), vy: rnd(30, 90), r: rnd(8, 14), life: 0, max: rnd(1.2, 2), c });
      drip = null; nextDrip = now + 1.3;
    }
  }

  function frame(ms) {
    requestAnimationFrame(frame);
    now = ms / 1000;
    const dt = clamp(now - last, 0.001, 0.034);
    last = now;
    const w = wanted(), k = pose.ready && !calm.matches ? 1 - Math.exp(-dt * 4.2) : 1, px = pose.x;
    pose.x = mix(pose.x, w.x, k); pose.y = mix(pose.y, w.y, k); pose.s = mix(pose.s, w.s, k);
    if (pose.ready) sway = mix(sway, clamp((pose.x - px) / dt / 60, -14, 14), 1 - Math.exp(-dt * 5)); // liquid leans when the bottle moves
    pose.ready = true;
    if (pour) flowPour(dt); else if (Math.abs(target - level) > 0.01) level = calm.matches ? target : mix(level, target, 1 - Math.exp(-dt * 5));
    if (!pour) tint.a *= Math.exp(-dt * 1.15);
    ripple(dt); moveParticles(dt);
    if (seal) sealEffects(now - seal.t0);

    backdrop();
    cx.save(); cx.translate(pose.x, pose.y); cx.scale(pose.s, pose.s);
    rays();
    const glow = clamp(level / 500), g = cx.createRadialGradient(0, 4, 0, 0, 4, 190); // light through the liquid onto the shelf
    cx.save(); cx.scale(1, 0.17); g.addColorStop(0, `rgba(255,176,74,${0.12 + 0.4 * glow})`); g.addColorStop(1, "rgba(255,176,74,0)"); cx.fillStyle = g; cx.fillRect(-200, -200, 400, 420); cx.restore();
    if (pour) { const a = 0.34 * Math.sin(span(now - pour.t0, 0.2, pour.flow + pour.len + 0.9) * Math.PI); cx.globalAlpha = a; const b = blob(hueStep(pour.pts, 0)); cx.drawImage(b, -330, -500, 660, 660); cx.globalAlpha = 1; }
    stream(); liquid(dt); ticks(); dripping(dt); glass(); collar(); vial(); hardware(); particlesOver(); readout();
    cx.restore();
    gallop();
  }
  addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);

  return {
    COLORS,
    /** home | play | results: where the bottle stands. */
    stage(name) { stage = name; document.body.dataset.stage = name; },
    setLevel(ml) { if (!pour || pour.to !== ml) { pour = null; target = ml; } },
    pour: startPour,
    bottle,
    skip: () => finish?.(),
    /** Show an already-bottled fragrance, or null for an open bottle. */
    sealed(info) { seal = info ? { t0: -99, info } : null; if (info) { pour = null; target = info.ml; } },
  };
})();
