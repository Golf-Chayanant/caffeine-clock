(() => {
  "use strict";

  // ---------- ค่าพื้นฐาน ----------
  const STORE_KEY = "caffeine-clock-v2";
  const DAY = 1440;
  const STEP = 15;        // ลากทีละ 15 นาที
  const MIN_AWAKE = 240;  // ตื่นถึงนอนห่างกันอย่างน้อย 4 ชม.
  const DEFAULT_AXIS = 240; // กราฟเริ่มตี 4
  const $ = (id) => document.getElementById(id);
  const drinkById = Object.fromEntries(DRINKS.map((d) => [d.id, d]));
  const reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const ICONS = {
    cup: "M6.5 8h11M8 8l1 12.2a1 1 0 0 0 1 .8h4a1 1 0 0 0 1-.8L16 8M7.5 8l.7-2.6a1 1 0 0 1 1-.7h5.6a1 1 0 0 1 1 .7l.7 2.6M8.7 12.5h6.6",
    mug: "M5 9h11v6.5a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 15.5V9zM16 11h1.2a2.6 2.6 0 0 1 0 5.2H16M9 3.5c-.8 1 .8 1.6 0 2.8M12.5 3.5c-.8 1 .8 1.6 0 2.8",
    can: "M8.5 4.5h7l1 2v11l-1 2h-7l-1-2v-11l1-2zM7.5 7.5h9M7.5 16.5h9",
    bottle: "M10 3h4v3.2l1.8 2.6V20a1 1 0 0 1-1 1H9.2a1 1 0 0 1-1-1V8.8L10 6.2V3zM8.2 12.5h7.6M8.2 16.5h7.6",
    tea: "M4.5 10h12v3.5a6 6 0 0 1-12 0V10zM16.5 11.5h1a2.3 2.3 0 0 1 0 4.6h-1.4M10.5 10V4.5l3 1.5v2.5h-2.4",
    plus: "M12 6v12M6 12h12",
  };
  const MOON = "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z";
  const SUN_SVG = '<svg viewBox="-16 -16 32 32"><circle r="7"/>' +
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const a = (i * Math.PI) / 4, c = Math.cos(a), s = Math.sin(a);
      return `<line x1="${(c * 10.5).toFixed(2)}" y1="${(s * 10.5).toFixed(2)}" x2="${(c * 14).toFixed(2)}" y2="${(s * 14).toFixed(2)}" stroke="#F5965A" stroke-width="2.2" stroke-linecap="round"/>`;
    }).join("") + "</svg>";
  const iconSvg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name] || ICONS.cup}"/></svg>`;

  // ---------- เวลา ----------
  const pad = (n) => String(n).padStart(2, "0");
  const mod = (n) => ((n % DAY) + DAY) % DAY;
  const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const fmt = (min) => { const m = mod(Math.round(min)); return pad(Math.floor(m / 60)) + ":" + pad(m % 60); };
  const snap = (m) => Math.round(m / STEP) * STEP;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const round = (n) => Math.round(n).toLocaleString("th-TH");
  const isTime = (t) => typeof t === "string" && /^\d{2}:\d{2}$/.test(t);

  // ---------- state ----------
  let uid = Date.now();
  let state = load() || fromExample();

  function fromExample() {
    return {
      wake: EXAMPLE.wake,
      bed: EXAMPLE.bed,
      halfLife: RULES.DEFAULT_HALF_LIFE,
      example: true,
      drinks: EXAMPLE.drinks.map((e) => entry(e.drinkId, e.time, { shots: e.shots })).filter(Boolean),
    };
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      if (!s || !isTime(s.wake) || !isTime(s.bed) || !Array.isArray(s.drinks)) return null;
      if (mod(toMin(s.bed) - toMin(s.wake)) < MIN_AWAKE) return null;
      s.drinks = s.drinks.filter((e) => e && drinkById[e.drinkId] && isTime(e.time) && mgOf(e) > 0);
      if (!RULES.HALF_LIVES.includes(s.halfLife)) s.halfLife = RULES.DEFAULT_HALF_LIFE;
      return s;
    } catch (e) { return null; }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* โหมดส่วนตัว */ }
  }

  // เครื่องดื่ม 1 แก้ว: { id, drinkId, time, shots? | per100?, ml? | mg? }
  function entry(drinkId, time, opt) {
    const d = drinkById[drinkId];
    if (!d) return null;
    const e = { id: "d" + ++uid, drinkId, time };
    if (d.kind === "shots") e.shots = clamp(Math.round(opt.shots || 1), 1, RULES.MAX_SHOTS);
    if (d.kind === "label") { e.per100 = opt.per100; e.ml = opt.ml; }
    if (d.kind === "custom") e.mg = opt.mg;
    return mgOf(e) > 0 ? e : null;
  }
  function mgOf(e) {
    const d = drinkById[e.drinkId];
    if (!d) return 0;
    if (d.kind === "shots") return (e.shots || 1) * RULES.MG_PER_SHOT;
    if (d.kind === "fixed") return d.mg != null ? d.mg : (d.per100 * d.ml) / 100;
    if (d.kind === "label") return (e.per100 * e.ml) / 100;
    if (d.kind === "custom") return e.mg;
    return 0;
  }
  const safeMg = (e) => { const m = mgOf(e); return m > 0 ? m : 0; };
  function nameOf(e) {
    const d = drinkById[e.drinkId];
    if (d.kind === "shots") return d.name.replace(/\s*\(.*\)$/, "") + " " + e.shots + " ช็อต";
    if (d.kind === "label") return "จากฉลาก " + (e.per100 || 0) + " มก./100 มล. × " + (e.ml || 0) + " มล.";
    if (d.kind === "custom") return "ใส่เอง " + round(safeMg(e)) + " mg";
    return d.short || d.name;
  }

  // ---------- คำนวณ ----------
  const rel = (t) => mod(toMin(t) - toMin(state.wake)); // นาทีนับจากตื่น
  const bedRel = () => rel(state.bed) || DAY;
  const cutoffRel = () => bedRel() - RULES.CUTOFF_HOURS_BEFORE_BED * 60;
  const cutoffOk = () => cutoffRel() > RULES.FIRST_CUP_AFTER_WAKE_MIN;

  function caffeineAt(r, upto) {
    const hl = state.halfLife * 60;
    let total = 0;
    for (const e of state.drinks) {
      const dr = rel(e.time);
      if (dr <= r && (upto == null || dr <= upto)) total += safeMg(e) * Math.pow(0.5, (r - dr) / hl);
    }
    return total;
  }

  // เวลาที่แก้วใหม่จะไปวาง: แก้วแรก = 90 นาทีหลังตื่น, แก้วต่อไป = 3 ชม. หลังแก้วล่าสุด
  function nextSlot() {
    // วันตัวอย่างจะถูกล้างตอนเพิ่มแก้วแรก จึงไม่นับแก้วตัวอย่าง
    const day = (state.example ? [] : state.drinks).map((e) => rel(e.time)).filter((r) => r <= bedRel());
    let r = day.length ? Math.max(...day) + 180 : RULES.FIRST_CUP_AFTER_WAKE_MIN;
    r = clamp(r, 0, bedRel() - 30);
    return fmt(toMin(state.wake) + snap(r));
  }

  // เปลี่ยนเวลาตื่น: แก้วระหว่างวันที่ตอนนี้อยู่ก่อนเวลาตื่น ให้เลื่อนมาที่เวลาตื่น
  function snapshot() {
    return { wake: state.wake, bedP: wakeP() + bedRel(), drinks: state.drinks.map((e) => ({ id: e.id, time: e.time })) };
  }
  function setWake(nw, base) {
    const oldWake = toMin(base.wake);
    const oldBedRel = mod(toMin(state.bed) - oldWake) || DAY;
    state.wake = nw;
    const newBedRel = bedRel();
    base.drinks.forEach((o) => {
      const e = state.drinks.find((x) => x.id === o.id);
      if (!e) return;
      const oldRel = mod(toMin(o.time) - oldWake);
      const newRel = mod(toMin(o.time) - toMin(nw));
      e.time = oldRel <= oldBedRel && newRel > newBedRel ? nw : o.time;
    });
  }

  // ---------- กราฟ ----------
  const NS = "http://www.w3.org/2000/svg";
  const W = 360, H = 290, PL = 14, PR = 14;
  const SKY = 22;            // แนวพระอาทิตย์/พระจันทร์
  const PT = 50, AX = 190;   // ขอบบน/ล่างของพื้นที่กราฟ
  const LANES = [230, 268];  // แถวแก้ว
  const STARS = [[.02, .5], [.05, .16], [.09, .72], [.13, .34], [.84, .62], [.88, .2], [.93, .44], [.97, .1], [.99, .78]];

  let axis0 = DEFAULT_AXIS, span = DAY, yMax = 150;
  let drag = null, popId = null, refocusKey = null, sheet = null, tweening = false;

  const wakeP = () => mod(toMin(state.wake) - axis0);
  const x = (p) => PL + (p / span) * (W - PL - PR);
  const pFromX = (sx) => ((sx - PL) / (W - PL - PR)) * span;
  const y = (mg) => AX - (mg / yMax) * (AX - PT);

  function updateAxis() {
    const w = toMin(state.wake);
    axis0 = w >= DEFAULT_AXIS && w < 960 ? DEFAULT_AXIS : mod(Math.floor((w - 60) / 60) * 60);
    const wP = wakeP();
    const far = Math.max(wP + bedRel(), ...state.drinks.map((e) => wP + rel(e.time)));
    span = Math.max(DAY, Math.ceil((far + 60) / 60) * 60);
  }

  function svg(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function txt(s, tx, ty, cls, anchor, parent) {
    const t = svg("text", { x: tx, y: ty, class: cls, "text-anchor": anchor || "start" }, parent);
    t.textContent = s;
    return t;
  }
  function textW(t) {
    try { const w = t.getComputedTextLength(); if (w > 0) return w; } catch (e) { /* ยังไม่ได้วาด */ }
    return t.textContent.length * 6.5;
  }
  // ป้ายมีพื้นหลัง: วางข้อความก่อน แล้ววัดความกว้างจริง
  function pill(s, px, py, anchor, cls, parent) {
    const g = svg("g", { class: "pill " + (cls || ""), transform: `translate(${px.toFixed(1)} ${py.toFixed(1)})`, "data-anchor": anchor }, parent);
    svg("rect", { y: -13, height: 18, rx: 9 }, g);
    txt(s, 0, 0, "", anchor, g);
    fitPill(g);
    return g;
  }
  function fitPill(g) {
    const t = g.querySelector("text"), r = g.querySelector("rect");
    const w = textW(t);
    const a = g.getAttribute("data-anchor");
    const left = a === "end" ? -w : a === "middle" ? -w / 2 : 0;
    r.setAttribute("x", (left - 7).toFixed(1));
    r.setAttribute("width", (w + 14).toFixed(1));
  }

  function drawChart() {
    const root = $("chart");
    root.setAttribute("viewBox", `0 0 ${W} ${H}`);
    root.textContent = "";

    const wP = wakeP(), bR = bedRel(), bP = wP + bR, cR = cutoffRel(), cP = wP + cR;
    const firstP = wP + RULES.FIRST_CUP_AFTER_WAKE_MIN;
    const warnMg = RULES.BEDTIME_WARN_MG;

    // จุดของเส้นคาเฟอีน (ใส่จุดก่อน/หลังดื่มทุกแก้ว ให้เส้นกระโดดตรงเวลาที่ดื่มพอดี)
    const marks = new Set(state.drinks.map((e) => wP + rel(e.time)));
    const ps = [];
    for (let p = wP; p <= span; p += 5) ps.push(p);
    marks.forEach((p) => { if (p <= span) ps.push(p); });
    ps.sort((a, b) => a - b);
    const pts = [];
    let peak = 0;
    ps.forEach((p) => {
      const r = p - wP;
      if (marks.has(p)) pts.push([p, caffeineAt(r - 1e-6)]);
      const c = caffeineAt(r);
      pts.push([p, c]);
      if (c > peak) peak = c;
    });
    const need = Math.max(150, Math.ceil((peak * 1.12) / 50) * 50);
    yMax = drag && drag.yMax ? Math.max(drag.yMax, need) : need;

    const x0 = x(wP), x1 = x(Math.min(bP, span));

    // ลายทางหลังเส้นตาย
    const defs = svg("defs", {}, root);
    const hatch = svg("pattern", { id: "hatch", width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    svg("rect", { width: 2.5, height: 7, fill: "#F5965A", "fill-opacity": ".3" }, hatch);

    // ดาวช่วงกลางคืน
    STARS.forEach(([fx, fy]) => {
      const sx = PL + fx * (W - PL - PR);
      if (sx < x0 - 10 || sx > x1 + 10) svg("circle", { cx: sx.toFixed(1), cy: (8 + fy * (AX - 20)).toFixed(1), r: 1.3, class: "star" }, root);
    });

    // แถบช่วงตื่น
    const top = 2, rr = 14;
    svg("path", { class: "day", d: `M${x0} ${AX}V${top + rr}Q${x0} ${top} ${x0 + rr} ${top}H${x1 - rr}Q${x1} ${top} ${x1} ${top + rr}V${AX}Z` }, root);

    // ช่วงหลังเส้นตาย
    const hx = x(Math.max(cP, wP));
    if (x1 - hx > 1) svg("rect", { x: hx, y: PT - 10, width: x1 - hx, height: AX - PT + 10, fill: "url(#hatch)" }, root);

    // 90 นาทีแรกหลังตื่น
    svg("rect", { x: x0, y: AX - 3, width: Math.max(0, x(Math.min(firstP, bP)) - x0), height: 3, class: "firstcup" }, root);

    // เส้นระดับ
    // ป้ายตัวเลขอยู่ขอบขวา (ฝั่งกลางคืน) จะได้ไม่ทับเส้นตอนเช้า
    for (let mg = 100; mg < yMax; mg += 100) {
      if (mg === warnMg) continue;
      svg("line", { x1: x0, x2: W - PR, y1: y(mg), y2: y(mg), class: "grid" }, root);
      txt(String(mg), W - PR, y(mg) - 4, "t-grid", "end", root);
    }
    if (warnMg < yMax) {
      svg("line", { x1: x0, x2: W - PR, y1: y(warnMg), y2: y(warnMg), class: "warnline" }, root);
      txt(warnMg + " mg", W - PR, y(warnMg) - 4, "t-warn", "end", root);
    }

    // เส้นคาเฟอีน
    const g = svg("g", { class: "curve" }, root);
    if (pts.length) {
      const line = pts.map(([p, c], i) => (i ? "L" : "M") + x(p).toFixed(1) + " " + y(c).toFixed(1)).join("");
      const last = pts[pts.length - 1][0];
      svg("path", { class: "area", d: `${line}L${x(last).toFixed(1)} ${AX}L${x0.toFixed(1)} ${AX}Z` }, g);
      svg("path", { class: "line", d: line }, g);
    }

    // เส้นตาย
    if (cutoffOk()) {
      const cx = x(cP);
      svg("line", { x1: cx, x2: cx, y1: PT - 10, y2: AX, class: "cutline" }, root);
      const label = "เส้นตาย " + fmt(toMin(state.wake) + cR);
      const t = txt(label, cx - 6, PT + 4, "t-cut", "end", root);
      if (cx - 6 - textW(t) < x0 + 4) { t.setAttribute("x", cx + 6); t.setAttribute("text-anchor", "start"); }
    }

    // คาเฟอีนที่ค้างตอนเข้านอน
    const R = caffeineAt(bR, bR);
    const warn = R >= warnMg;
    const by = y(R);
    svg("circle", { cx: x1, cy: by, r: 4.5, class: "beddot" + (warn ? " warn" : "") }, root);
    pill("ค้าง " + round(R) + " mg", x1 - 10, by - 12 < PT ? by + 22 : by - 10, "end", warn ? "warn" : "", root);

    // แกนเวลา
    svg("line", { x1: PL, x2: W - PR, y1: AX, y2: AX, class: "axis" }, root);
    for (let t = Math.ceil(axis0 / 180) * 180; t - axis0 <= span; t += 180) {
      const tx = x(t - axis0);
      if (tx < PL + 14 || tx > W - PR - 14) continue;
      svg("line", { x1: tx, x2: tx, y1: AX, y2: AX + 4, class: "axis" }, root);
      txt(fmt(t), tx, AX + 16, "t-tick", "middle", root);
    }

    // แก้ว: จัดแถว ไม่ให้ทับกัน
    const items = state.drinks
      .map((e) => ({ e, p: Math.min(wP + rel(e.time), span) }))
      .sort((a, b) => a.p - b.p);
    const lastX = [-1e9, -1e9];
    items.forEach((it) => {
      it.x = x(it.p);
      it.lane = it.x - lastX[0] >= 36 ? 0 : it.x - lastX[1] >= 36 ? 1 : lastX[0] <= lastX[1] ? 0 : 1;
      lastX[it.lane] = it.x;
    });
    items.forEach((it) => {
      const on = drag && drag.moved && drag.key === "d:" + it.e.id;
      svg("line", { x1: it.x, x2: it.x, y1: y(caffeineAt(it.p - wP)), y2: LANES[it.lane] - 17, class: "stem" + (on ? " on" : "") }, root);
    });
    items.forEach((it) => drawToken(root, it));

    // พระอาทิตย์ + พระจันทร์
    drawSky(root, "wake", x0, "ตื่น " + state.wake);
    drawSky(root, "bed", x1, "นอน " + state.bed);

    // เส้นชี้ + ป้ายตอนลาก/แตะกราฟ
    svg("line", { id: "guide", y1: PT - 10, y2: AX, class: "guide", visibility: "hidden" }, root);
    const tip = svg("g", { id: "tip", class: "tip", visibility: "hidden" }, root);
    svg("rect", { y: -14, height: 20, rx: 10 }, tip);
    txt("", 0, 0, "", "middle", tip);

    if (drag && drag.moved && drag.key.startsWith("d:")) {
      const it = items.find((i) => "d:" + i.e.id === drag.key);
      if (it) {
        const r = rel(it.e.time);
        const late = r > cutoffRel() && r <= bedRel();
        setTip(it.x, it.e.time + "  " + nameOf(it.e) + (late ? "  หลังเส้นตาย" : ""), late ? "warn" : "");
      }
    }

    if (popId) popId = null;
    if (refocusKey) {
      const k = root.querySelector(`[data-key="${refocusKey}"]`);
      refocusKey = null;
      if (k) k.focus({ preventScroll: true });
    }
  }

  function drawToken(root, it) {
    const e = it.e, d = drinkById[e.drinkId], r = rel(e.time), key = "d:" + e.id;
    const late = r > cutoffRel();
    const early = r < RULES.FIRST_CUP_AFTER_WAKE_MIN;
    let cls = "knob token";
    if (late) cls += " late"; else if (early) cls += " early";
    if (drag && drag.moved && drag.key === key) cls += " is-drag";
    if (popId === e.id) cls += " pop";
    const status = r > bedRel() ? " หลังเวลานอน" : late ? " หลังเส้นตาย" : early ? " ยังไม่ถึง 90 นาทีหลังตื่น" : "";
    const g = svg("g", {
      class: cls, transform: `translate(${it.x.toFixed(1)} ${LANES[it.lane]})`,
      tabindex: 0, role: "slider", "data-key": key,
      "aria-label": nameOf(e) + " " + round(safeMg(e)) + " mg",
      "aria-valuemin": 0, "aria-valuemax": DAY, "aria-valuenow": r,
      "aria-valuetext": "ดื่มเวลา " + e.time + status,
    }, root);
    const b = svg("g", { class: "knob-body" }, g);
    svg("circle", { r: 22, class: "hit" }, b);
    svg("circle", { r: 20.5, class: "focus" }, b);
    svg("circle", { r: 16.5, class: "ring" }, b);
    svg("path", { d: ICONS[d.icon] || ICONS.cup, class: "ico", transform: "translate(-9 -9) scale(.75)" }, b);
    if (d.kind === "shots") {
      svg("circle", { cx: 13, cy: -13, r: 8.5, class: "badge" }, b);
      txt(String(e.shots), 13, -9.3, "badge-t", "middle", b);
    }
  }

  function drawSky(root, key, kx, label) {
    const g = svg("g", {
      class: "knob " + key, transform: `translate(${kx.toFixed(1)} ${SKY})`,
      tabindex: 0, role: "slider", "data-key": key,
      "aria-label": key === "wake" ? "เวลาตื่น" : "เวลานอน",
      "aria-valuetext": state[key],
    }, root);
    const b = svg("g", { class: "knob-body" }, g);
    svg("circle", { r: 22, class: "hit" }, b);
    svg("circle", { r: 19, class: "focus" }, b);
    if (key === "wake") {
      svg("circle", { r: 7.5, class: "sun" }, b);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        svg("line", { x1: Math.cos(a) * 11, y1: Math.sin(a) * 11, x2: Math.cos(a) * 14.5, y2: Math.sin(a) * 14.5, class: "ray" }, b);
      }
    } else {
      svg("path", { d: MOON, class: "moon", transform: "translate(-12 -12)" }, b);
    }
    const right = key === "wake" || kx + 22 + 62 < W;
    txt(label, right ? kx + 21 : kx - 21, SKY + 4.5, "t-sky", right ? "start" : "end", root);
  }

  function setTip(cx, text, cls) {
    const root = $("chart");
    const guide = root.querySelector("#guide"), tip = root.querySelector("#tip");
    if (!guide || !tip) return;
    guide.setAttribute("x1", cx); guide.setAttribute("x2", cx);
    guide.setAttribute("visibility", "visible");
    const t = tip.querySelector("text");
    t.textContent = text;
    const w = textW(t) + 18;
    const tx = clamp(cx, PL + w / 2, W - PR - w / 2);
    tip.setAttribute("transform", `translate(${tx.toFixed(1)} ${PT - 14})`);
    const rect = tip.querySelector("rect");
    rect.setAttribute("x", (-w / 2).toFixed(1));
    rect.setAttribute("width", w.toFixed(1));
    tip.setAttribute("class", "tip " + (cls || ""));
    tip.setAttribute("visibility", "visible");
  }
  function hideTip() {
    const root = $("chart");
    ["#guide", "#tip"].forEach((s) => { const e = root.querySelector(s); if (e) e.setAttribute("visibility", "hidden"); });
  }

  // ---------- คำตอบ ----------
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function renderAnswer() {
    const wake = toMin(state.wake), bR = bedRel(), cR = cutoffRel();
    $("cutoffTime").textContent = cutoffOk() ? fmt(wake + cR) : "--:--";
    const R = caffeineAt(bR, bR);
    const warn = R >= RULES.BEDTIME_WARN_MG;
    $("bedTime").textContent = state.bed;
    $("bedMg").textContent = round(R);
    $("answer").classList.toggle("warn", warn);

    const v = $("verdict");
    v.textContent = "";
    if (!cutoffOk()) {
      v.append(el("b", null, "ช่วงตื่นวันนี้สั้นเกินไป"), " ถ้านับถอยหลัง " + RULES.CUTOFF_HOURS_BEFORE_BED + " ชม. จากเวลานอน จะไม่เหลือช่วงให้ดื่มเลย");
    } else if (!state.drinks.length) {
      v.append("ยังไม่มีแก้วไหนในวันนี้ แตะแก้วด้านบนเพื่อเพิ่ม");
    } else if (warn) {
      v.append(el("b", null, "เกิน " + RULES.BEDTIME_WARN_MG + " mg"), " EFSA ระบุว่าคาเฟอีน 100 mg ใกล้เวลานอน อาจกระทบระยะเวลาและรูปแบบการนอนในผู้ใหญ่บางคน");
    } else if (R >= 1) {
      v.append("เท่ากับนอนไปพร้อมเอสเปรสโซ ", el("b", null, (R / RULES.MG_PER_SHOT).toFixed(1) + " ช็อต"), " ถ้ายังหลับยาก หรือรู้ตัวว่าไวต่อคาเฟอีน ลองจบให้เร็วขึ้นอีก");
    } else {
      v.append("คาเฟอีนจากวันนี้แทบหมดก่อนเข้านอน");
    }

    // ปุ่มลัด: ย้ายแก้วล่าสุดที่เลยเส้นตาย มาไว้ที่เส้นตาย
    const late = state.drinks
      .filter((e) => { const r = rel(e.time); return r > cR && r <= bR; })
      .sort((a, b) => rel(b.time) - rel(a.time))[0];
    const btn = $("tryMove");
    if (cutoffOk() && late && !tweening) {
      btn.hidden = false;
      btn.textContent = "ย้ายแก้ว " + late.time + " ไปที่ " + fmt(wake + cR);
      btn.dataset.id = late.id;
    } else if (!tweening) {
      btn.hidden = true;
    }

    // ทั้งวัน
    const total = state.drinks.reduce((s, e) => s + safeMg(e), 0);
    const over = total > RULES.DAILY_MAX_MG;
    $("totalMg").textContent = round(total);
    $("totalSub").textContent = "ไม่ควรเกิน " + RULES.DAILY_MAX_MG + " mg (ตั้งครรภ์ " + RULES.DAILY_MAX_PREGNANT_MG + " mg)";
    $("totalWrap").parentElement.classList.toggle("over", over);
    $("meter").classList.toggle("over", over);
    $("meterFill").style.width = Math.min(100, (total / RULES.DAILY_MAX_MG) * 100) + "%";
  }

  function defaultHint() {
    if (state.example) return "นี่คือวันตัวอย่าง ลองลากแก้วบนกราฟดู แล้วแตะแก้วด้านล่างเพื่อเริ่มวันของคุณ";
    if (!state.drinks.length) return "ลากพระอาทิตย์กับพระจันทร์ให้ตรงเวลาตื่นและนอน แล้วแตะแก้วด้านล่าง";
    return "ลากแก้วไปเวลาที่ดื่มจริง แตะแก้วเพื่อแก้หรือลบ";
  }
  let hintTimer = null;
  function hint(msg) {
    clearTimeout(hintTimer);
    $("hint").textContent = msg || defaultHint();
    if (msg) hintTimer = setTimeout(() => { $("hint").textContent = defaultHint(); }, 4500);
  }

  function render() {
    if (!drag || drag.key === "scrub") updateAxis();
    drawChart();
    renderAnswer();
    setSeg($("halfLife"), "value", state.halfLife);
  }

  function setSeg(container, attr, value) {
    container.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(String(b.dataset[attr]) === String(value))));
  }

  function endIntro() { $("chart").classList.remove("intro"); }

  // ---------- เพิ่ม / ลาก / ย้าย ----------
  function startOwnDay() {
    if (state.example) { state.drinks = []; state.example = false; }
  }
  function addEntry(e) {
    endIntro();
    startOwnDay();
    state.drinks.push(e);
    popId = e.id;
    save();
    render();
    hint("เพิ่ม " + nameOf(e) + " ตอน " + e.time + " แล้ว ลากไปเวลาที่ดื่มจริงได้");
  }

  function currentP(key) {
    const wP = wakeP();
    if (key === "wake") return wP;
    if (key === "bed") return wP + bedRel();
    const e = state.drinks.find((x) => "d:" + x.id === key);
    return e ? wP + rel(e.time) : wP;
  }
  function applyMove(key, p, base) {
    const wP = wakeP();
    if (key === "wake") {
      let hi = base.bedP - MIN_AWAKE;
      if (axis0 === DEFAULT_AXIS) hi = Math.min(hi, 960 - DEFAULT_AXIS - STEP);
      setWake(fmt(axis0 + snap(clamp(p, 0, hi))), base);
    } else if (key === "bed") {
      state.bed = fmt(axis0 + snap(clamp(p, wP + MIN_AWAKE, Math.min(span, wP + DAY - STEP))));
    } else {
      const e = state.drinks.find((x) => "d:" + x.id === key);
      if (e) e.time = fmt(axis0 + snap(clamp(p, wP, Math.min(span, wP + DAY - STEP))));
    }
  }

  function tweenDrink(id, toRel) {
    const e = state.drinks.find((x) => x.id === id);
    if (!e) return;
    const from = rel(e.time);
    const wake = toMin(state.wake);
    const finish = () => {
      e.time = fmt(wake + toRel);
      tweening = false;
      save(); render();
      hint("ย้ายมาที่ " + e.time + " แล้ว ตอนเข้านอนเหลือ " + round(caffeineAt(bedRel(), bedRel())) + " mg");
    };
    endIntro();
    if (reduceMotion) return finish();
    tweening = true;
    $("tryMove").hidden = true;
    const t0 = performance.now(), dur = 650;
    const frame = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      const ease = 1 - Math.pow(1 - k, 3);
      e.time = fmt(wake + from + (toRel - from) * ease);
      if (k < 1) { render(); requestAnimationFrame(frame); } else finish();
    };
    requestAnimationFrame(frame);
  }

  function svgPoint(ev) {
    const box = $("chart").getBoundingClientRect();
    return { x: ((ev.clientX - box.left) / box.width) * W, y: ((ev.clientY - box.top) / box.height) * H };
  }
  function scrubAt(sx) {
    const wP = wakeP();
    const p = clamp(pFromX(sx), wP, span);
    const r = p - wP;
    setTip(x(p), fmt(toMin(state.wake) + r) + "  เหลือ " + round(caffeineAt(r)) + " mg");
  }

  function bindChart() {
    const root = $("chart");

    // นิ้วแตะปุ่มบนกราฟ = ลาก ไม่ใช่เลื่อนหน้า
    root.addEventListener("touchstart", (ev) => {
      if (ev.target.closest && ev.target.closest(".knob")) ev.preventDefault();
    }, { passive: false });

    root.addEventListener("pointerdown", (ev) => {
      if (tweening) return;
      endIntro();
      const k = ev.target.closest(".knob");
      const pt = svgPoint(ev);
      if (k) {
        ev.preventDefault();
        const key = k.getAttribute("data-key");
        drag = { key, pointerId: ev.pointerId, sx0: pt.x, moved: false, offset: pt.x - x(currentP(key)), base: snapshot(), yMax };
        try { root.setPointerCapture(ev.pointerId); } catch (e) { /* ไม่เป็นไร */ }
      } else if (pt.y > PT - 12 && pt.y < AX + 4) {
        drag = { key: "scrub", pointerId: ev.pointerId };
        scrubAt(pt.x);
      }
    });

    root.addEventListener("pointermove", (ev) => {
      const pt = svgPoint(ev);
      if (!drag) {
        if (ev.pointerType === "mouse" && !ev.target.closest(".knob") && pt.y > PT - 12 && pt.y < AX + 4) scrubAt(pt.x);
        else if (ev.pointerType === "mouse") hideTip();
        return;
      }
      if (ev.pointerId !== drag.pointerId) return;
      if (drag.key === "scrub") { scrubAt(pt.x); return; }
      if (!drag.moved && Math.abs(pt.x - drag.sx0) < 4) return;
      drag.moved = true;
      applyMove(drag.key, pFromX(pt.x - drag.offset), drag.base);
      render();
    });

    const finish = (ev, cancelled) => {
      if (!drag || ev.pointerId !== drag.pointerId) return;
      const d = drag;
      drag = null;
      if (d.key === "scrub") { if (ev.pointerType !== "mouse") hideTip(); return; }
      if (!d.moved && !cancelled) { openSheet(d.key); return; }
      save();
      render();
      if (d.key.startsWith("d:")) {
        const e = state.drinks.find((x) => "d:" + x.id === d.key);
        if (e) hint(nameOf(e) + " ตอน " + e.time);
      } else hint((d.key === "wake" ? "ตื่น " + state.wake : "นอน " + state.bed) + " เส้นตายขยับตาม");
    };
    root.addEventListener("pointerup", (ev) => finish(ev, false));
    root.addEventListener("pointercancel", (ev) => finish(ev, true));
    root.addEventListener("pointerleave", (ev) => { if (!drag && ev.pointerType === "mouse") hideTip(); });

    // คีย์บอร์ด: ลูกศรซ้าย/ขวา = 15 นาที (Shift = 1 ชม.), Enter = เปิดแผ่นแก้ไข
    root.addEventListener("keydown", (ev) => {
      const k = ev.target.closest && ev.target.closest(".knob");
      if (!k || tweening) return;
      const key = k.getAttribute("data-key");
      if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        ev.preventDefault();
        endIntro();
        const dd = (ev.key === "ArrowLeft" ? -1 : 1) * (ev.shiftKey ? 60 : STEP);
        applyMove(key, currentP(key) + dd, snapshot());
        save();
        refocusKey = key;
        render();
      } else if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        openSheet(key);
      }
    });
  }

  // ---------- แผ่นแก้ไข ----------
  const sheetEntry = () => (sheet && sheet.key.startsWith("d:") ? state.drinks.find((e) => "d:" + e.id === sheet.key) : null);
  const sheetMode = () => (sheet.key === "new" ? "new" : sheet.key === "wake" || sheet.key === "bed" ? sheet.key : "drink");

  function openSheet(key, opener) {
    if (key.startsWith("d:") && !state.drinks.some((e) => "d:" + e.id === key)) return;
    sheet = { key, opener: opener || null };
    if (key === "new") sheet.draft = { drinkId: "label", time: nextSlot(), per100: NaN, ml: NaN, mg: NaN };
    const e = sheetEntry();
    if (e) sheet.backup = { ...e };
    hideTip();
    renderSheet(true);
    $("scrim").hidden = false;
    $("sheet").hidden = false;
    const first = key === "new" ? $("shPer100") : $("sheet").querySelector(".stepper button:last-child");
    setTimeout(() => first && first.focus({ preventScroll: true }), 30);
  }

  function renderSheet(fill) {
    const mode = sheetMode();
    const e = mode === "drink" ? sheetEntry() : mode === "new" ? sheet.draft : null;
    if (mode === "drink" && !e) { closeSheet(); return; }
    const d = e ? drinkById[e.drinkId] : null;

    const icon = $("shIcon");
    icon.className = "sh-icon" + (mode === "wake" ? " sun" : mode === "bed" ? " moon" : "");
    icon.innerHTML = mode === "wake" ? SUN_SVG : mode === "bed" ? `<svg viewBox="0 0 24 24"><path d="${MOON}"/></svg>` : iconSvg(mode === "new" ? "plus" : d.icon);
    $("shName").textContent = mode === "wake" ? "เวลาตื่น" : mode === "bed" ? "เวลานอน" : mode === "new" ? "แก้วอื่นๆ" : nameOf(e);
    $("shSub").textContent =
      mode === "wake" ? "แก้วแรกควรรอ 90 นาทีหลังตื่น (Breus)" :
      mode === "bed" ? "เส้นตายแก้วสุดท้าย = เวลานอนลบ " + RULES.CUTOFF_HOURS_BEFORE_BED + " ชม." :
      d.hint || "";
    const mg = e ? mgOf(e) : NaN;
    $("shMg").textContent = mode === "wake" || mode === "bed" ? "" : mg > 0 ? round(mg) + " mg" : "- mg";

    $("shModes").hidden = mode !== "new";
    if (mode === "new") setSeg($("shModes"), "mode", e.drinkId);
    $("shLabel").hidden = !(d && d.kind === "label");
    $("shCustom").hidden = !(d && d.kind === "custom");
    if (fill && e) {
      $("shPer100").value = e.per100 > 0 ? e.per100 : "";
      $("shVolume").value = e.ml > 0 ? e.ml : "";
      $("shCustomMg").value = e.mg > 0 ? e.mg : "";
    }

    $("shTimeLabel").textContent = mode === "wake" ? "ตื่นนอน" : mode === "bed" ? "เข้านอน" : "เวลาที่ดื่ม";
    $("shTime").textContent = mode === "wake" ? state.wake : mode === "bed" ? state.bed : e.time;
    $("shShotsRow").hidden = !(d && d.kind === "shots");
    if (d && d.kind === "shots") $("shShots").textContent = e.shots;

    $("shDelete").hidden = mode !== "drink";
    $("shCancel").hidden = mode !== "new";
    $("shAdd").hidden = mode !== "new";
    $("shDone").hidden = mode === "new";
  }

  function sheetError(msg) {
    const er = $("shError");
    er.textContent = msg;
    er.hidden = !msg;
  }

  function closeSheet() {
    if (!sheet) return;
    const e = sheetEntry();
    if (e && !(mgOf(e) > 0) && sheet.backup) Object.assign(e, sheet.backup);
    const s = sheet;
    sheet = null;
    sheetError("");
    $("scrim").hidden = true;
    $("sheet").hidden = true;
    save();
    if (s.opener) { render(); s.opener.focus({ preventScroll: true }); }
    else { refocusKey = state.drinks.some((x) => "d:" + x.id === s.key) || s.key === "wake" || s.key === "bed" ? s.key : null; render(); }
  }

  function stepTime(dm) {
    sheetError("");
    const mode = sheetMode();
    if (mode === "wake") {
      const nw = fmt(toMin(state.wake) + dm);
      if (mod(toMin(state.bed) - toMin(nw)) < MIN_AWAKE) return sheetError("เวลาตื่นกับเวลานอนต้องห่างกันอย่างน้อย 4 ชม.");
      setWake(nw, snapshot());
    } else if (mode === "bed") {
      const nb = fmt(toMin(state.bed) + dm);
      if (mod(toMin(nb) - toMin(state.wake)) < MIN_AWAKE) return sheetError("เวลาตื่นกับเวลานอนต้องห่างกันอย่างน้อย 4 ชม.");
      state.bed = nb;
    } else {
      const e = mode === "new" ? sheet.draft : sheetEntry();
      e.time = fmt(toMin(state.wake) + clamp(rel(e.time) + dm, 0, DAY - STEP));
    }
    if (mode !== "new") save();
    render();
    renderSheet(false);
  }

  function bindSheet() {
    $("sheet").addEventListener("click", (ev) => {
      if (!sheet) return;
      const st = ev.target.closest("[data-step]");
      if (st) {
        const dm = Number(st.dataset.d);
        if (st.dataset.step === "time") stepTime(dm);
        else {
          const e = sheetEntry();
          if (e) { e.shots = clamp(e.shots + dm, 1, RULES.MAX_SHOTS); save(); render(); renderSheet(false); }
        }
        return;
      }
      const m = ev.target.closest("[data-mode]");
      if (m && sheet.key === "new") {
        sheet.draft.drinkId = m.dataset.mode;
        sheetError("");
        renderSheet(false);
        (m.dataset.mode === "label" ? $("shPer100") : $("shCustomMg")).focus();
      }
    });

    [["shPer100", "per100"], ["shVolume", "ml"], ["shCustomMg", "mg"]].forEach(([id, field]) => {
      $(id).addEventListener("input", () => {
        if (!sheet) return;
        const e = sheet.key === "new" ? sheet.draft : sheetEntry();
        if (!e) return;
        e[field] = parseFloat($(id).value);
        sheetError("");
        if (sheet.key !== "new" && mgOf(e) > 0) { save(); render(); }
        renderSheet(false);
      });
    });

    $("shDone").addEventListener("click", closeSheet);
    $("shCancel").addEventListener("click", closeSheet);
    $("scrim").addEventListener("click", closeSheet);
    $("shDelete").addEventListener("click", () => {
      const e = sheetEntry();
      if (!e) return;
      state.drinks = state.drinks.filter((x) => x.id !== e.id);
      if (!state.drinks.length) state.example = false;
      const name = nameOf(e);
      sheet.key = "deleted";
      closeSheet();
      hint("ลบ " + name + " แล้ว");
    });
    $("shAdd").addEventListener("click", () => {
      const dft = sheet.draft;
      const e = entry(dft.drinkId, dft.time, dft);
      if (!e) {
        sheetError(dft.drinkId === "label" ? "ใส่ตัวเลขจากฉลากให้ครบทั้ง 2 ช่อง" : "ใส่ปริมาณคาเฟอีนเป็น mg");
        return;
      }
      sheet.opener = null;
      sheet.key = "d:" + e.id;
      startOwnDay();
      state.drinks.push(e);
      sheet.key = "added";
      closeSheet();
      popId = e.id;
      render();
      hint("เพิ่ม " + nameOf(e) + " ตอน " + e.time + " แล้ว ลากไปเวลาที่ดื่มจริงได้");
    });
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && sheet) closeSheet(); });
  }

  // ---------- ส่วนที่วาดครั้งเดียว ----------
  function renderStatic() {
    $("question").textContent = TEXT.question;
    $("disclaimer").textContent = TEXT.disclaimer;
    $("golfCutoff").textContent = RULES.GOLF_CUTOFF;

    const tray = $("tray");
    QUICK.forEach((q) => {
      const b = el("button", "chip" + (q.other ? " other" : ""));
      b.type = "button";
      const ring = el("span", "ico-ring");
      const d = q.other ? null : drinkById[q.drinkId];
      ring.innerHTML = iconSvg(q.other ? "plus" : d.icon);
      if (d && d.kind === "shots") ring.appendChild(el("span", "badge", String(q.shots)));
      b.appendChild(ring);
      b.appendChild(el("span", "chip-name", q.label));
      b.appendChild(el("span", "chip-mg", q.other ? "พิมพ์เลขเอง" : round(mgOf({ drinkId: q.drinkId, shots: q.shots })) + " mg"));
      b.addEventListener("click", () => {
        if (tweening) return;
        if (q.other) { openSheet("new", b); return; }
        const e = entry(q.drinkId, nextSlot(), { shots: q.shots });
        if (e) addEntry(e);
      });
      tray.appendChild(b);
    });

    const hl = $("halfLife");
    RULES.HALF_LIVES.forEach((h) => {
      const b = el("button", null, h + " ชม.");
      b.type = "button";
      b.setAttribute("role", "radio");
      b.dataset.value = h;
      b.addEventListener("click", () => { state.halfLife = h; save(); render(); });
      hl.appendChild(b);
    });

    const src = $("sources");
    Object.values(SOURCES).forEach((s) => {
      const li = el("li");
      if (s.url) {
        const a = el("a", null, s.label);
        a.href = s.url; a.target = "_blank"; a.rel = "noopener";
        li.appendChild(a);
      } else li.textContent = s.label;
      src.appendChild(li);
    });

    if (typeof CONFIG !== "undefined" && CONFIG.POST_URL) { $("postLink").href = CONFIG.POST_URL; $("postLink").hidden = false; }

    $("tryMove").addEventListener("click", () => {
      const id = $("tryMove").dataset.id;
      if (id && !tweening && cutoffOk()) tweenDrink(id, cutoffRel());
    });
    $("reset").addEventListener("click", () => {
      state = { wake: state.wake, bed: state.bed, halfLife: state.halfLife, example: false, drinks: [] };
      save(); render(); hint();
      $("chart").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    });
  }

  renderStatic();
  bindChart();
  bindSheet();
  render();
  hint();
  setTimeout(endIntro, 4200);
  // ฟอนต์โหลดเสร็จแล้ววัดป้ายใหม่ (ไม่วาดกราฟใหม่ จะได้ไม่เริ่มแอนิเมชันซ้ำ)
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { document.querySelectorAll("#chart .pill").forEach(fitPill); });
  }
})();
