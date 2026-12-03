// The bottle: a low-res canvas you sink through. Everything is drawn here, no image files.
const Scene = (() => {
  const PX_PER_ML = 3, FINE = 2; // layout units are coarse, drawing is FINE times sharper
  const PAL = {
    k: "#2a150c", y: "#f7d33c", Y: "#ffe97a", d: "#c99a1c", g: "#5f9b3c", G: "#9ad464", e: "#2f5e2a", r: "#c8324a", R: "#f27d88",
    v: "#6f4fb0", V: "#b49aea", b: "#6b3a1e", B: "#a8642f", o: "#4a2614", O: "#d97b22", a: "#f0a63a", A: "#ffd27a", w: "#fff6dc",
    c: "#dff1f2", C: "#8fb8c4", t: "#8c6b2f", T: "#c39a4c", p: "#e0d0ac",
  };
  const ART = {
    lemon: ["..kkkkk...", ".kyYYyykk.", "kyYwYyyydk", "kyYYyyyydk", "kyyyyyyddk", ".kkyyddkk.", "...kkkk..."],
    lime: ["..kkkkk...", ".kgGGggkk.", "kgGwGgggek", "kgGGggggek", "kggggggeek", ".kkggeekk.", "...kkkk..."],
    mint: ["....kkk.", "..kkgGk.", ".kgGegk.", "kgGegGk.", "kGegGk..", "kegGk...", "kkkk....", "k......."],
    apple: ["....kk...", "...ke....", ".kkkkkkk.", "krRRrrrrk", "krRwrrrrk", "krRrrrrrk", "krrrrrrrk", ".krrrrrk.", "..kkkkk.."],
    lavender: ["..V..", ".VvV.", "..v..", ".VvV.", "VvVvV", ".VvV.", "VvVvV", ".VvV.", "..e..", "..e..", ".ge..", "..e.."],
    rose: ["..kkkkk..", ".krRRrrk.", "krRrrRrrk", "krrRRrrrk", "krRrrrRrk", ".krrrrrk.", "..kkkkk..", "...kek...", "..gke....", "...ke...."],
    cardamom: ["..kk..", ".kGGk.", "kGgGgk", "kGgGgk", "kgGggk", ".kggk.", "..kk.."],
    cinnamon: ["kkkkkkkkkkk.", "kBbBBBbBBkbk", "kBBbBBBbBkok", "kbBBBbBBBkbk", "kkkkkkkkkkk."],
    coffee: [".kkkk..", "kBBbok.", "kBboBbk", "kbobBbk", ".kobbk.", "..kkkk."],
    vanilla: ["...kkk...", ".kkwpwkk.", "kwwpwpwwk", "kwpwAwpwk", ".kwAaAwk.", "kwpwAwpwk", "kwwpopwwk", ".kkkokkk.", "....ok..."],
    tobacco: ["....kk..", "...kTtk.", "..kTtTk.", ".kTTtTTk", ".kTtTTtk", "kTTtTtTk", "kTtTtTTk", "kTTttTk.", ".kTtTk..", "..ktk...", "...k....", "...k...."],
    log: [".kkkkkkkkkk.", "kApkBBbBBBBk", "kpAkBBBbBBBk", "kApkbBBBBbBk", "kpAkBBbBBBBk", ".kkkkkkkkkk."],
    amber: ["..kkk..", ".kAAak.", "kAwAaOk", "kAAaaOk", "kAaaOOk", ".kaOOk.", "..kkk.."],
    oud: [".kkkkkk..", "kBbBBkbk.", "kbBBbBbBk", ".kBkbBBBk", "..kbBBkk.", "...kkk..."],
    ambergris: ["..kkkk...", ".kpppckk.", "kppwpppCk", "kpppCppCk", ".kCppCCk.", "..kkkkk.."],
    boat: ["........kk..........", "........krrk........", "........krrrk.......", "........krrk........", "........k...........", ".kkkkkkkkkkkkkkkkk..", ".kwwwwwwwwwwwwwwk...", "..kwwpwwwwpwwwwk....", "...kkkkkkkkkkkk....."],
    unicorn: ["...............a....", "..............aA....", ".............kAk....", "...........kkwwk....", "..........kVwwwwk...", ".........kVRwwkwwk..", ".........kRVwwwwwwk.", ".........kVRwwkkkk..", ".VkkkkkkkkRVwwk.....", "VRkwwwwwwwwwwwk.....", "RVkwwwwwwwwwwwk.....", "VRkwwwwwwwwwwk......", "R.kwwkkkkkwwk.......", "..kwk....kwwk.......", "..kwk....kwk........", "..kkk....kkk........"],
    you: ["....kkk....", "...kOAOk...", "...kOAOk...", "....kkk....", "..kkkkkkk..", ".kwcccccCk.", ".kwcccccCk.", ".kaAAAAaCk.", ".kaAAAAaOk.", ".kaAAAAaOk.", ".kaAAAAaOk.", ".kaaaaaOOk.", ".kOOOOOOOk.", "..kkkkkkk.."],
  };
  const ZONES = [ // [from ml, what drifts there]
    [0, ["lemon", "lime", "mint", "apple"]], [130, ["mint", "cardamom", "lavender"]], [230, ["lavender", "rose", "cinnamon", "cardamom"]],
    [360, ["vanilla", "coffee", "cinnamon", "tobacco"]], [480, ["tobacco", "log", "vanilla", "amber"]], [600, ["oud", "amber", "ambergris"]],
  ];
  const JUICE = [[0, "#f2e07f"], [70, "#e3cf68"], [140, "#c9bd5e"], [210, "#bba64b"], [290, "#c08e3a"], [390, "#b5651d"], [480, "#8a3f15"], [570, "#5f2612"], [650, "#38150d"], [700, "#1c0b08"]];
  const MARKS = [
    [8, "l zone", "Top notes"], [20, "r", "a travel spray ends here: 10 ml"], [34, "l", "the small bottle: 30 ml"], [62, "r", "50 ml, gone by summer"],
    [100, "l", "airport security stops here: 100 ml"], [128, "r", "citrus has already faded"], [160, "l", "mint and cardamom drift by"],
    [205, "r", "the jumbo bottle: 200 ml"], [236, "l zone", "Heart notes"], [268, "r", "lavender fields"], [305, "l", "roses grow down here"],
    [345, "r", "spice market"], [380, "l", "still on your scarf tomorrow"], [412, "r zone", "Base notes"], [448, "l", "vanilla caves"],
    [488, "r", "tobacco leaves drying"], [525, "l", "sunken cedar"], [560, "r", "nobody resells these"], [602, "l zone", "Extrait"],
    [632, "r", "discontinued, reformulated, missed"], [662, "l", "the oud vault"], [688, "r", "ambergris. a perfect dive ends here"],
  ];

  const cv = document.getElementById("scene"), cx = cv.getContext("2d"), marks = document.getElementById("marks");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const BANDS = 150;
  const bands = Array.from({ length: BANDS }, (_, i) => {
    const ml = (i / (BANDS - 1)) * 700, j = Math.max(1, JUICE.findIndex(([m]) => m >= ml)), [m0, a] = JUICE[j - 1], [m1, b] = JUICE[j];
    const t = (ml - m0) / (m1 - m0), [x, y] = [rgb(a), rgb(b)];
    return `rgb(${x.map((v, k) => Math.round(v + (y[k] - v) * t))})`;
  });
  const BAND = (700 * PX_PER_ML) / BANDS, FLOOR = 700 * PX_PER_ML + 46;

  function scale2x(rows) { // the classic EPX upscale: doubles the detail and rounds the corners
    const at = (x, y) => rows[y]?.[x] ?? ".", out = [];
    rows.forEach((row, y) => {
      let top = "", low = "";
      for (let x = 0; x < row.length; x++) {
        const p = row[x], up = at(x, y - 1), right = at(x + 1, y), left = at(x - 1, y), down = at(x, y + 1);
        top += (left === up && left !== down && up !== right ? up : p) + (up === right && up !== left && right !== down ? right : p);
        low += (down === left && down !== right && left !== up ? left : p) + (right === down && right !== up && down !== left ? down : p);
      }
      out.push(top, low);
    });
    return out;
  }
  const sprites = {};
  for (const [name, art] of Object.entries(ART)) {
    const rows = scale2x(art), c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = rows[0].length; c.height = rows.length;
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) { g.fillStyle = PAL[ch]; g.fillRect(x, y, 1, 1); } }));
    sprites[name] = c;
  }
  { // your face goes on after upscaling, which would skew it
    const g = sprites.you.getContext("2d");
    g.fillStyle = PAL.k;
    for (const r of [[7, 14, 2, 4], [12, 14, 2, 4], [7, 20, 1, 1], [13, 20, 1, 1], [8, 21, 5, 1]]) g.fillRect(...r);
  }
  const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const drifters = [];
  for (let y = 26, i = 0; y < 700 * PX_PER_ML; y += 15, i++) {
    const kinds = ZONES.filter(([m]) => m * PX_PER_ML <= y).pop()[1];
    drifters.push({ y, x: hash(i), kind: kinds[Math.floor(hash(i + 500) * kinds.length)], phase: hash(i + 900) * 6.3 });
  }
  const bubbles = Array.from({ length: 34 }, (_, i) => ({ x: hash(i + 40), y: hash(i + 70), v: 6 + hash(i + 90) * 14, r: hash(i + 11) > 0.7 ? 3 : hash(i + 5) > 0.5 ? 2 : 1 }));

  let S = 4, W = 0, H = 0, target = 0, diving = false, cam = null, last = 0;
  for (const [ml, cls, text] of MARKS) {
    const m = document.createElement("div");
    m.className = "mark " + cls + (ml > 400 ? " deep" : "");
    m.textContent = cls.includes("zone") ? text : cls.startsWith("l") ? "── " + text : text + " ──";
    m.dataset.ml = ml;
    marks.append(m);
  }
  function resize() {
    S = innerWidth < 720 ? 3 : 4;
    W = Math.ceil(innerWidth / S); H = Math.ceil(innerHeight / S);
    cv.width = W * FINE; cv.height = H * FINE;
    cv.style.width = W * S + "px"; cv.style.height = H * S + "px";
    cx.setTransform(FINE, 0, 0, FINE, 0, 0);
    cx.imageSmoothingEnabled = false;
    for (const m of marks.children) m.style.top = m.dataset.ml * PX_PER_ML * S + "px";
    cam = null;
  }
  const snap = (v) => Math.round(v * FINE) / FINE;
  const rect = (x, y, w, h, c) => { cx.fillStyle = c; cx.fillRect(snap(x), snap(y), w, h); };
  const put = (name, x, y, zoom = 1) => cx.drawImage(sprites[name], snap(x), snap(y), (sprites[name].width / FINE) * zoom, (sprites[name].height / FINE) * zoom);

  // ---------- the Unicorn moment: a 100 ml answer ----------
  let party = null;
  function celebrate() {
    if (calm.matches) return;
    const bits = Array.from({ length: 130 }, (_, i) => {
      const a = hash(i + 3) * 6.283, v = 40 + hash(i + 8) * 190;
      return { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, s: 1 + Math.floor(hash(i + 21) * 3), c: ["#ffd27a", "#fff6dc", "#f0a63a", "#b49aea", "#f27d88", "#9ad464"][i % 6], spin: hash(i + 33) * 6 };
    });
    party = { start: null, bits };
  }
  function drawParty(t, ox, oy) {
    if (!party) return;
    party.start ??= t;
    const p = t - party.start;
    if (p > 3.6) { party = null; return; }
    cx.save();
    if (p < 0.5) { cx.globalAlpha = 0.75 * (1 - p / 0.5); rect(0, 0, W, H, "#fff6dc"); } // flash
    cx.globalAlpha = Math.max(0, 0.34 * (1 - p / 2.4)); // rays turning behind the bottle
    cx.fillStyle = "#ffd27a";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283 + p * 0.5, r = W + H;
      cx.beginPath(); cx.moveTo(ox, oy); cx.lineTo(ox + Math.cos(a) * r, oy + Math.sin(a) * r); cx.lineTo(ox + Math.cos(a + 0.2) * r, oy + Math.sin(a + 0.2) * r); cx.fill();
    }
    cx.globalAlpha = 1;
    for (const b of party.bits) {
      const drag = (1 - Math.exp(-2 * p)) / 2, x = ox + b.vx * drag, y = oy + b.vy * drag + 16 * p * p;
      cx.globalAlpha = Math.max(0, Math.min(1, 3 - p));
      rect(x, y, b.s * (0.35 + 0.65 * Math.abs(Math.cos(p * 5 + b.spin))), b.s, b.c);
    }
    cx.globalAlpha = 1;
    const ux = -50 + (p / 2.6) * (W + 100), uy = H * 0.1 - Math.abs(Math.sin(p * 7)) * 7; // and it gallops past
    ["#f27d88", "#f0a63a", "#f7d33c", "#9ad464", "#8fb8c4", "#b49aea"].forEach((c, i) => {
      for (let k = 0; k < 26; k++) { cx.globalAlpha = 0.85 * (1 - k / 26); rect(ux - k * 4, H * 0.1 + 12 + i * 2 - Math.abs(Math.sin((p - k * 0.028) * 7)) * 7, 4, 2, c); }
    });
    cx.globalAlpha = 1;
    put("unicorn", ux, uy, 2);
    cx.restore();
  }

  function air(t, top) { // above the surface: an atomiser and its mist
    const sky = cx.createLinearGradient(0, top - H, 0, top);
    ["#8fb6c9", "#b3cccf", "#dcdcc4", "#f6d9b0"].forEach((c, i) => sky.addColorStop(i / 3, c));
    rect(0, 0, W, Math.max(0, top), sky);
    const nx = W - 46, ny = top - H * 0.6;
    for (let i = 0; i < 9; i++) { // mist puffs drift away from the nozzle
      const p = (hash(i) + t * 0.035) % 1, x = nx - 4 - p * W * 0.95, y = ny + 8 + Math.sin(i * 2.4) * (6 + p * 34), w = 10 + p * 30;
      cx.globalAlpha = 0.85 * (1 - p);
      rect(x, y, w, 5, "#fffaf0"); rect(x + 4, y - 3, w * 0.55, 3, "#fffaf0"); rect(x + 2, y + 5, w * 0.7, 2, "#f3ead6");
      cx.globalAlpha = 1;
    }
    rect(nx, ny, 30, 18, PAL.k); rect(nx + 1, ny + 1, 28, 16, PAL.a); rect(nx + 1, ny + 1, 28, 4, PAL.A); rect(nx + 1, ny + 13, 28, 4, PAL.O);
    rect(nx - 3, ny + 6, 4, 6, PAL.k); rect(nx + 5, ny + 18, 20, 8, PAL.k); rect(nx + 6, ny + 18, 18, 7, PAL.O); rect(nx + 6, ny + 18, 5, 7, PAL.A);
  }

  function draw(now) {
    requestAnimationFrame(draw);
    const t = now / 1000, dt = Math.min(0.05, t - last || 0);
    last = t;
    const small = W * S < 720, anchor = H * (small ? 0.06 : 0.3); // where your depth sits on screen
    const goal = diving ? target * PX_PER_ML - anchor : -H * 0.66;
    const before = cam === null ? goal : cam;
    cam = calm.matches || cam === null ? goal : cam + (goal - cam) * (1 - Math.exp(-dt * 2.1));
    const speed = Math.abs(cam - before) / (dt || 1), time = calm.matches ? 0 : t, y0 = -snap(cam);

    if (y0 > 0) air(time, y0);
    for (let y = Math.max(0, y0); y < H;) { // juice, in dithered steps
      const wy = y - y0, i = Math.min(BANDS - 1, Math.floor(wy / BAND)), end = i === BANDS - 1 ? H : Math.min(H, Math.ceil(y0 + (i + 1) * BAND));
      rect(0, y, W, end - y, bands[i]);
      y = Math.max(y + 1, end);
    }
    if (y0 > -6 && y0 < H) { // wavy surface and the tester-strip boat
      for (let x = 0; x < W; x += 0.5) { const w = Math.sin(x / 13 + time * 1.4) * 1.6 + Math.sin(x / 29 - time) * 1.2; rect(x, y0 + w - 2, 0.5, 5, "#f2e07f"); rect(x, y0 + w - 3, 0.5, 1, "#fffbe0"); }
      put("boat", W * 0.17, y0 - 10 + Math.sin(time * 1.4) * 1.5);
    }
    for (const d of drifters) { // ingredients hang near the sides, clear of the card
      const y = y0 + d.y + Math.sin(time * 0.9 + d.phase) * 3;
      if (y < -16 || y > H + 4) continue;
      const side = d.x < 0.5 ? d.x * 0.56 : 0.72 + (d.x - 0.5) * 0.52;
      put(d.kind, side * (W - 14) + Math.sin(time * 0.5 + d.phase) * 4, y);
    }
    for (const b of bubbles) {
      b.y -= ((b.v + speed * 0.35) / H) * (calm.matches ? 0 : dt);
      if (b.y < -0.02) { b.y = 1.02; b.x = (b.x * 7.31 + 0.137) % 1; }
      const x = b.x * W + Math.sin(time + b.v) * 2, y = b.y * H;
      if (y < y0 + 4) continue;
      cx.fillStyle = "#fff6dc99"; cx.beginPath(); cx.arc(x, y, b.r * 0.6, 0, 6.283); cx.fill();
      if (speed > 40) rect(x, y + b.r, 1, Math.min(14, speed / 22), "#fff6dc55"); // streaks while falling
    }
    const fy = y0 + FLOOR; // the bottom of the bottle
    if (fy < H) {
      for (let x = 0; x < W; x += 3) rect(x, fy - 3 - hash(x) * 6, 3, 14, hash(x + 1) > 0.5 ? "#6b3a1e" : "#4a2614");
      for (let i = 0; i < W / 22; i++) put(i % 3 ? "amber" : "ambergris", i * 22 + hash(i) * 12, fy - 9 - hash(i + 3) * 3);
      rect(0, fy, W, H - fy, "#2a150c"); rect(0, fy + 8, W, 3, "#c6dde0"); rect(0, fy + 13, W, Math.max(0, H - fy - 13), "#8fb8c4"); rect(0, fy + 16, W, 2, "#dff1f2");
    }
    const gy = Math.max(0, y0 - 14); // glass walls
    rect(0, gy, 3, H, "#dff1f2"); rect(3, gy, 1, H, "#ffffff99"); rect(6, gy, 1, H, "#ffffff55"); rect(W - 3, gy, 3, H, "#8fb8c4"); rect(W - 4, gy, 1, H, "#ffffff66");

    const gold = party && diving;
    if (party) drawParty(t, (small ? W * 0.5 : W * 0.13) + 3, anchor + 24);
    const px = small ? W * 0.5 - 5 : W * 0.13, py = diving ? anchor + 18 : y0 - 13;
    if (diving || !small) put("you", (diving ? px : W * 0.17 + 5) + Math.sin(time * 1.3) * (diving ? 2 : 0), py + (diving ? Math.sin(time * 2) * 2 + Math.min(8, speed / 40) - (gold ? 6 : 0) : -7 + Math.sin(time * 1.4) * 1.5), gold ? 1.6 : 1);
    marks.style.transform = `translateY(${y0 * S}px)`;
  }
  addEventListener("resize", resize);
  resize();
  requestAnimationFrame(draw);
  return { celebrate, sink(ml, dive) { target = ml; diving = dive; document.body.classList.toggle("diving", dive); } };
})();
