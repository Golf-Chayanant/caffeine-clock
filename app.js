(() => {
  "use strict";

  const STORE_KEY = "caffeine-clock-v1";
  const DAY = 1440;
  const $ = (id) => document.getElementById(id);
  const drinkById = Object.fromEntries(DRINKS.map((d) => [d.id, d]));

  // ---------- เวลา ----------
  const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const fmt = (min) => {
    const m = ((Math.round(min) % DAY) + DAY) % DAY;
    return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  };
  const nowHHMM = () => { const d = new Date(); return fmt(d.getHours() * 60 + Math.floor(d.getMinutes() / 5) * 5); };
  // นาทีนับจากเวลาตื่น (0 ถึง 1439)
  const rel = (t) => ((toMin(t) - toMin(state.wake)) % DAY + DAY) % DAY;
  const bedRel = () => rel(state.bed) || DAY;

  // ---------- state ----------
  let uid = Date.now();
  let state = load() || fromExample();
  let form = { drinkId: DRINKS[0].id, shots: 2 };

  function fromExample() {
    return {
      wake: EXAMPLE.wake,
      bed: EXAMPLE.bed,
      halfLife: RULES.DEFAULT_HALF_LIFE,
      example: true,
      drinks: EXAMPLE.drinks.map((e) => makeEntry(e.drinkId, { shots: e.shots }, e.time)).filter(Boolean),
    };
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      if (s && s.wake && s.bed && Array.isArray(s.drinks)) return s;
    } catch (e) { /* ข้อมูลเสีย ใช้ตัวอย่างแทน */ }
    return null;
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* โหมดส่วนตัว */ }
  }

  // คำนวณ mg ของเครื่องดื่ม 1 รายการ
  function drinkMg(d, opt) {
    if (d.kind === "shots") return (opt.shots || 1) * RULES.MG_PER_SHOT;
    if (d.kind === "fixed") return d.mg != null ? d.mg : (d.per100 * d.ml) / 100;
    if (d.kind === "label") return (opt.per100 * opt.ml) / 100;
    if (d.kind === "custom") return opt.mg;
    return 0;
  }
  function drinkName(d, opt) {
    if (d.kind === "shots") return d.name.replace(/\s*\(.*\)$/, "") + " " + opt.shots + " ช็อต";
    if (d.kind === "label") return "จากฉลาก " + opt.per100 + " มก./100 มล. × " + opt.ml + " มล.";
    if (d.kind === "custom") return "ใส่เอง";
    return d.name;
  }
  function makeEntry(drinkId, opt, time) {
    const d = drinkById[drinkId];
    if (!d) return null;
    const mg = drinkMg(d, opt);
    if (!(mg > 0) || !time) return null;
    return { id: ++uid + Math.random(), drinkId, name: drinkName(d, opt), mg, time };
  }

  // ---------- คำนวณ ----------
  function caffeineAt(r, upto) {
    const hl = state.halfLife * 60;
    let total = 0;
    for (const d of state.drinks) {
      const dr = rel(d.time);
      if (dr <= r && (upto == null || dr <= upto)) total += d.mg * Math.pow(0.5, (r - dr) / hl);
    }
    return total;
  }
  const cutoffRel = () => bedRel() - RULES.CUTOFF_HOURS_BEFORE_BED * 60;

  // ---------- วาดหน้าจอ ----------
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  const round = (n) => Math.round(n).toLocaleString("th-TH");

  function renderStatic() {
    $("eyebrow").textContent = TEXT.eyebrow;
    $("title").innerHTML = TEXT.title;
    $("lead").textContent = TEXT.lead;
    $("disclaimer").textContent = TEXT.disclaimer;
    $("golfCutoff").textContent = RULES.GOLF_CUTOFF;

    const sel = $("drinkType");
    DRINKS.forEach((d) => { const o = el("option", null, d.name); o.value = d.id; sel.appendChild(o); });

    const shots = $("shots");
    [1, 2, 3, 4].forEach((n) => {
      const b = el("button", null, String(n));
      b.type = "button"; b.setAttribute("role", "radio"); b.dataset.value = n;
      b.addEventListener("click", () => { form.shots = n; renderForm(); });
      shots.appendChild(b);
    });

    const hl = $("halfLife");
    RULES.HALF_LIVES.forEach((h) => {
      const b = el("button", null, h + " ชม.");
      b.type = "button"; b.setAttribute("role", "radio"); b.dataset.value = h;
      b.addEventListener("click", () => { state.halfLife = h; save(); render(); });
      hl.appendChild(b);
    });

    const src = $("sources");
    Object.values(SOURCES).forEach((s) => {
      const li = el("li");
      if (s.url) { const a = el("a", null, s.label); a.href = s.url; a.target = "_blank"; a.rel = "noopener"; li.appendChild(a); }
      else li.textContent = s.label;
      src.appendChild(li);
    });

    if (CONFIG.POST_URL) { $("postLink").href = CONFIG.POST_URL; $("postLink").hidden = false; }
    $("drinkTime").value = nowHHMM();
  }

  function setSeg(container, value) {
    container.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.value) === Number(value))));
  }

  function formOpt() {
    return {
      shots: form.shots,
      per100: parseFloat($("per100").value),
      ml: parseFloat($("volume").value),
      mg: parseFloat($("customMg").value),
    };
  }

  function renderForm() {
    const d = drinkById[form.drinkId];
    $("drinkType").value = d.id;
    $("drinkHint").textContent = d.hint || "";
    $("shotsField").hidden = d.kind !== "shots";
    $("labelField").hidden = d.kind !== "label";
    $("customField").hidden = d.kind !== "custom";
    setSeg($("shots"), form.shots);
    const mg = drinkMg(d, formOpt());
    $("addMg").textContent = mg > 0 ? round(mg) : "0";
  }

  function render() {
    $("wake").value = state.wake;
    $("bed").value = state.bed;
    setSeg($("halfLife"), state.halfLife);

    // เส้นตาย + แก้วแรก
    const cut = cutoffRel();
    const firstRel = RULES.FIRST_CUP_AFTER_WAKE_MIN;
    if (cut > firstRel) {
      $("cutoffTime").textContent = fmt(toMin(state.wake) + cut);
      $("cutoffSub").innerHTML = "";
      $("cutoffSub").append(
        "นับถอยหลัง " + RULES.CUTOFF_HOURS_BEFORE_BED + " ชม. จากเวลานอน (Breus) · ถ้าไวต่อคาเฟอีน กอล์ฟหยุดที่ ",
        el("b", null, RULES.GOLF_CUTOFF),
      );
    } else {
      $("cutoffTime").textContent = "--:--";
      $("cutoffSub").textContent = "ช่วงตื่นวันนี้สั้นเกินไป ถ้านับถอยหลัง " + RULES.CUTOFF_HOURS_BEFORE_BED + " ชม. จากเวลานอน จะไม่เหลือช่วงให้ดื่มเลย";
    }
    $("firstCup").innerHTML = "";
    $("firstCup").append("แก้วแรก: หลัง ", el("b", null, fmt(toMin(state.wake) + firstRel)), " (Breus แนะนำให้รอ 90 นาทีหลังตื่น)");

    // รายการที่ดื่ม
    const list = $("drinkList");
    list.innerHTML = "";
    const sorted = [...state.drinks].sort((a, b) => rel(a.time) - rel(b.time));
    if (!sorted.length) {
      const li = el("li"); li.appendChild(el("span", "empty", "ยังไม่มีเครื่องดื่ม เพิ่มด้านบนได้เลย")); li.style.display = "block";
      list.appendChild(li);
    }
    sorted.forEach((d) => {
      const r = rel(d.time);
      const li = el("li");
      li.appendChild(el("span", "d-time", d.time));
      const mid = el("div");
      mid.appendChild(el("div", "d-name", d.name));
      const meta = el("div");
      meta.appendChild(el("span", "d-mg", round(d.mg) + " mg"));
      if (r > bedRel()) meta.append(" ", el("span", "tag early", "หลังเวลานอน"));
      else if (cut > 0 && r > cut) meta.append(" ", el("span", "tag late", "หลังเส้นตาย"));
      else if (r < firstRel) meta.append(" ", el("span", "tag early", "ยังไม่ถึง 90 นาทีหลังตื่น"));
      mid.appendChild(meta);
      li.appendChild(mid);
      const del = el("button", "del");
      del.type = "button"; del.setAttribute("aria-label", "ลบ " + d.name + " เวลา " + d.time);
      del.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
      del.addEventListener("click", () => { state.drinks = state.drinks.filter((x) => x.id !== d.id); state.example = false; save(); render(); });
      li.appendChild(del);
      list.appendChild(li);
    });
    if (state.example && sorted.length) {
      const li = el("li"); li.style.display = "block";
      li.appendChild(el("span", "empty", "นี่คือตัวอย่าง พอเพิ่มเครื่องดื่มแรกของคุณ ตัวอย่างจะหายไปเอง"));
      list.appendChild(li);
    }

    // ผลลัพธ์ตอนเข้านอน
    const bed = bedRel();
    const R = caffeineAt(bed, bed);
    const total = state.drinks.reduce((s, d) => s + d.mg, 0);
    $("bedLabel").textContent = state.bed;
    $("bedMg").textContent = round(R);
    $("bedEq").textContent = R >= 1 ? "พอๆ กับเอสเปรสโซ " + (R / RULES.MG_PER_SHOT).toFixed(1) + " ช็อต" : "";
    const box = $("result");
    const v = $("verdict");
    v.innerHTML = "";
    box.classList.toggle("warn", R >= RULES.BEDTIME_WARN_MG);
    if (!state.drinks.length) {
      v.append(el("b", null, "ยังไม่มีเครื่องดื่ม"), "เพิ่มสิ่งที่ดื่มวันนี้ในข้อ 2 แล้วตัวเลขจะขึ้นตรงนี้");
    } else if (R >= RULES.BEDTIME_WARN_MG) {
      v.append(el("b", null, "ค้างเกิน " + RULES.BEDTIME_WARN_MG + " mg"),
        "EFSA ระบุว่าคาเฟอีน 100 mg ใกล้เวลานอน อาจกระทบระยะเวลาและรูปแบบการนอนในผู้ใหญ่บางคน ลองขยับแก้วสุดท้ายให้เร็วขึ้น หรือลดช็อตลง");
    } else if (R >= 1) {
      v.append(el("b", null, "ยังค้างอยู่ แต่ต่ำกว่า " + RULES.BEDTIME_WARN_MG + " mg"),
        "ต่ำกว่าระดับ 100 mg ที่ EFSA พูดถึง แต่ถ้ายังหลับยาก หรือรู้ตัวว่าไวต่อคาเฟอีน ลองหยุดให้เร็วขึ้นอีก");
    } else {
      v.append(el("b", null, "แทบไม่เหลือแล้ว"), "คาเฟอีนจากวันนี้หายไปเกือบหมดก่อนเข้านอน");
    }
    const t = $("total");
    t.innerHTML = "";
    t.append("ทั้งวัน ", el("b", total > RULES.DAILY_MAX_MG ? "over" : null, round(total) + " mg"),
      " · ผู้ใหญ่สุขภาพดีไม่ควรเกิน " + RULES.DAILY_MAX_MG + " mg ต่อวัน (หญิงตั้งครรภ์ " + RULES.DAILY_MAX_PREGNANT_MG + " mg)");

    drawChart();
  }

  // ---------- กราฟ (SVG) ----------
  const NS = "http://www.w3.org/2000/svg";
  const W = 360, H = 230, PL = 34, PR = 10, PT = 22, PB = 26;
  let chartScale = null;

  function svg(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function drawChart() {
    const root = $("chart");
    root.setAttribute("viewBox", `0 0 ${W} ${H}`);
    root.innerHTML = "";
    const step = 4;
    const pts = [];
    let peak = 0;
    for (let r = 0; r <= DAY; r += step) { const c = caffeineAt(r); pts.push([r, c]); if (c > peak) peak = c; }
    const yMax = Math.max(150, Math.ceil((peak * 1.15) / 50) * 50);
    const x = (r) => PL + (r / DAY) * (W - PL - PR);
    const y = (mg) => PT + (1 - mg / yMax) * (H - PT - PB);
    chartScale = { x, y, yMax };
    const bed = bedRel();
    const cut = cutoffRel();

    // ช่วงนอน
    svg("rect", { x: x(bed), y: PT, width: x(DAY) - x(bed), height: H - PT - PB, fill: "#000", "fill-opacity": ".22" }, root);
    // เส้นตาราง + ป้ายแกน
    for (let i = 0; i <= 2; i++) {
      const mg = (yMax / 2) * i;
      svg("line", { x1: PL, x2: W - PR, y1: y(mg), y2: y(mg), stroke: "#F3EBD3", "stroke-opacity": ".10" }, root);
      const tx = svg("text", { x: PL - 6, y: y(mg) + 4, "text-anchor": "end", "font-size": 10, fill: "#A9B8AE" }, root);
      tx.textContent = Math.round(mg);
    }
    for (let r = 0; r <= DAY; r += 240) {
      const tx = svg("text", { x: x(r), y: H - 8, "text-anchor": r === 0 ? "start" : r === DAY ? "end" : "middle", "font-size": 10, fill: "#A9B8AE" }, root);
      tx.textContent = fmt(toMin(state.wake) + r);
    }
    // 100 mg
    if (RULES.BEDTIME_WARN_MG < yMax) {
      svg("line", { x1: PL, x2: W - PR, y1: y(RULES.BEDTIME_WARN_MG), y2: y(RULES.BEDTIME_WARN_MG), stroke: "#FF6B57", "stroke-width": 1.5, "stroke-dasharray": "2 4" }, root);
    }
    // พื้นที่ + เส้นคาเฟอีน
    const line = pts.map(([r, c], i) => (i ? "L" : "M") + x(r).toFixed(1) + " " + y(c).toFixed(1)).join(" ");
    svg("path", { d: line + ` L${x(DAY)} ${y(0)} L${x(0)} ${y(0)} Z`, fill: "#3DDC97", "fill-opacity": ".16" }, root);
    svg("path", { d: line, fill: "none", stroke: "#3DDC97", "stroke-width": 2.5, "stroke-linejoin": "round" }, root);
    // เส้นตาย + เวลานอน
    const vline = (r, color, label, anchor) => {
      svg("line", { x1: x(r), x2: x(r), y1: PT - 4, y2: H - PB, stroke: color, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, root);
      const tx = svg("text", { x: x(r) + (anchor === "end" ? -4 : 4), y: PT - 8, "text-anchor": anchor, "font-size": 11, "font-weight": 700, fill: color }, root);
      tx.textContent = label;
    };
    if (cut > 0) vline(cut, "#F5965A", "เส้นตาย " + fmt(toMin(state.wake) + cut), "end");
    vline(bed, "#F3EBD3", "นอน " + state.bed, "start");
    // จุดที่ดื่ม
    state.drinks.forEach((d) => {
      const r = rel(d.time);
      svg("circle", { cx: x(r), cy: y(caffeineAt(r)), r: 4, fill: "#F5965A", stroke: "#1E3A2B", "stroke-width": 2 }, root);
    });
    // เส้นชี้ตอนแตะ
    svg("line", { id: "guide", x1: 0, x2: 0, y1: PT, y2: H - PB, stroke: "#F3EBD3", "stroke-opacity": ".5", visibility: "hidden" }, root);
  }

  function chartPointer(ev) {
    if (!chartScale) return;
    const root = $("chart");
    const box = root.getBoundingClientRect();
    const sx = ((ev.clientX - box.left) / box.width) * W;
    const r = Math.min(DAY, Math.max(0, ((sx - PL) / (W - PL - PR)) * DAY));
    const c = caffeineAt(r);
    const g = root.querySelector("#guide");
    const gx = chartScale.x(r);
    g.setAttribute("x1", gx); g.setAttribute("x2", gx); g.setAttribute("visibility", "visible");
    const tip = $("chartTip");
    tip.hidden = false;
    tip.textContent = fmt(toMin(state.wake) + r) + " · " + round(c) + " mg";
    const px = (gx / W) * box.width;
    tip.style.left = Math.min(box.width - 60, Math.max(60, px)) + "px";
  }
  function chartLeave() {
    const g = $("chart").querySelector("#guide");
    if (g) g.setAttribute("visibility", "hidden");
    $("chartTip").hidden = true;
  }

  // ---------- เหตุการณ์ ----------
  function bind() {
    $("wake").addEventListener("change", (e) => { if (e.target.value) { state.wake = e.target.value; save(); render(); } });
    $("bed").addEventListener("change", (e) => { if (e.target.value) { state.bed = e.target.value; save(); render(); } });
    $("drinkType").addEventListener("change", (e) => { form.drinkId = e.target.value; $("addError").hidden = true; renderForm(); });
    ["per100", "volume", "customMg"].forEach((id) => $(id).addEventListener("input", renderForm));
    $("addDrink").addEventListener("click", () => {
      const time = $("drinkTime").value;
      const err = $("addError");
      const entry = makeEntry(form.drinkId, formOpt(), time);
      if (!time) { err.textContent = "ใส่เวลาที่ดื่มก่อน"; err.hidden = false; return; }
      if (!entry) { err.textContent = "ใส่ตัวเลขให้ครบก่อน"; err.hidden = false; return; }
      err.hidden = true;
      if (state.example) { state.drinks = []; state.example = false; }
      state.drinks.push(entry);
      save(); render();
    });
    $("reset").addEventListener("click", () => {
      state = { wake: state.wake, bed: state.bed, halfLife: state.halfLife, example: false, drinks: [] };
      save(); render();
    });
    const chart = $("chart");
    chart.addEventListener("pointermove", chartPointer);
    chart.addEventListener("pointerdown", chartPointer);
    chart.addEventListener("pointerleave", chartLeave);
  }

  renderStatic();
  bind();
  renderForm();
  render();
})();
