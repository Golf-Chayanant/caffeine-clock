// ============================================================
// ตัวเลขและข้อความทั้งหมดของเว็บ  ← หลังถ่ายฉลาก 7-11 แก้ที่ไฟล์นี้ไฟล์เดียว
// ที่มาของทุกตัวเลข: whoop-lab-system/articles/2026-12-caffeine-calculator/research-caffeine-sources.md
// ช่อง review: true = ยังต้องเช็คก่อนโพสต์ (ดูรายการใน README.md)
// ============================================================

const SOURCES = {
  anamai: {
    label: "กรมอนามัย สำนักโภชนาการ: การดื่มกาแฟกับผลกระทบต่อสุขภาพ (2562)",
    url: "https://nutrition2.anamai.moph.go.th/web-upload/6x22caac0452648c8dd1f534819ba2f16c/m_document/31943/14331/file_download/521845399598ccaa531b7152951657fe.pdf",
  },
  fda_th: {
    label: "คำสั่ง อย. ที่ 185/2534 เรื่อง เครื่องดื่มที่ผสมแคฟเฟอีน",
    url: "https://exfood.fda.moph.go.th/law/data/command_fda/185_2534.pdf",
  },
  shop_study: {
    label: "Wierzejska & Gielecińska, Nutrients 2024 (วัดคาเฟอีนกาแฟจากร้านเชน)",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC11314177/",
  },
  us_fda: {
    label: "US FDA: Spilling the Beans: How Much Caffeine is Too Much? (2024)",
    url: "https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much",
  },
  efsa: {
    label: "EFSA explains: caffeine (2015)",
    url: "https://www.efsa.europa.eu/sites/default/files/corporate_publications/files/efsaexplainscaffeine150527.pdf",
  },
  walker: {
    label: "Matthew Walker นักวิจัยการนอน UC Berkeley (Diary of a CEO)",
    url: "",
  },
  breus: {
    label: "Dr. Michael Breus \"The Sleep Doctor\" (Diary of a CEO, 2026)",
    url: "",
  },
  label: {
    label: "ฉลากโภชนาการบนบรรจุภัณฑ์ที่ขายในไทย",
    url: "",
  },
};

// ค่าคงที่ที่ใช้คำนวณ
const RULES = {
  // คาเฟอีนต่อเอสเปรสโซ 1 ช็อต: ค่าเฉลี่ยที่วัดจาก 4 ร้านเชน (ต่ำสุด 32.5 สูงสุด 81.5)
  MG_PER_SHOT: 56.8,
  SHOT_RANGE: [32.5, 81.5],
  MAX_SHOTS: 4,
  // ครึ่งชีวิต (ชั่วโมง) ให้เลือก — Walker 5-6 / Breus 6-8
  HALF_LIVES: [5, 6, 8],
  DEFAULT_HALF_LIFE: 6,
  // เส้นตายแก้วสุดท้าย = เวลานอน - 8 ชม. (Breus: หยุดบ่าย 2 สำหรับคนนอน 4 ทุ่ม)
  CUTOFF_HOURS_BEFORE_BED: 8,
  // แก้วแรกหลังตื่น (Breus: ห้ามคาเฟอีน 90 นาทีแรกหลังตื่น)
  FIRST_CUP_AFTER_WAKE_MIN: 90,
  // ตอนเข้านอนเหลือเท่านี้ขึ้นไป = ขึ้นคำเตือน (EFSA: 100 mg ใกล้เวลานอน อาจกระทบการนอน)
  BEDTIME_WARN_MG: 100,
  // ทั้งวันไม่ควรเกิน (กรมอนามัย / US FDA / EFSA)
  DAILY_MAX_MG: 400,
  DAILY_MAX_PREGNANT_MG: 300,
  // ถ้าไวต่อคาเฟอีน: เวลาที่กอล์ฟหยุดเอง (Tier list Perfect Sleep ข้อ 13)
  GOLF_CUTOFF: "13:00",
};

// รายการเครื่องดื่ม
// kind: "shots" = เลือกจำนวนช็อต / "fixed" = ค่าตายตัวต่อหน่วย / "label" = กรอกจากฉลาก / "custom" = กรอก mg เอง
// icon: cup / mug / can / bottle / tea / plus
const DRINKS = [
  {
    id: "shop",
    kind: "shots",
    icon: "cup",
    name: "กาแฟร้าน (นับช็อต)",
    hint: "ไม่รู้ว่ากี่ช็อต ถามบาริสต้าได้เลย อเมริกาโน่หรือลาเต้แต่ละร้านใส่ไม่เท่ากัน",
    source: "shop_study",
  },
  {
    id: "home",
    kind: "fixed",
    icon: "mug",
    name: "กาแฟชงเอง / ไม่รู้กี่ช็อต (แก้ว 150 มล.)",
    short: "กาแฟชงเอง 150 มล.",
    mg: 90,
    hint: "กรมอนามัยบอก 80-100 mg ต่อแก้ว 150 มล. ใช้ค่ากลาง 90 แก้วใหญ่กว่านี้ คาเฟอีนก็มากกว่านี้",
    source: "anamai",
    review: true, // ใช้ค่ากลาง 90 หรือค่าสูง 100 — รอกอล์ฟเลือก
  },
  {
    id: "sbux-doubleshot",
    kind: "fixed",
    icon: "can",
    name: "Starbucks Doubleshot Espresso กระป๋อง 220 มล.",
    short: "Starbucks Doubleshot กระป๋อง",
    per100: 30,
    ml: 220,
    hint: "ฉลาก: มีคาเฟอีน 30 มก. ต่อ 100 มล.",
    source: "label",
    review: true, // ข้อมูลจากรูปฉลากของคนอื่น — รอกอล์ฟถ่ายเอง
  },
  {
    id: "energy",
    kind: "fixed",
    icon: "bottle",
    name: "เครื่องดื่มชูกำลัง 1 ขวด",
    short: "ชูกำลัง 1 ขวด",
    mg: 50,
    hint: "กฎหมายไทยให้มีได้ไม่เกิน 50 mg ต่อขวด ใช้ค่าสูงสุดไว้ก่อน ของจริงดูที่ฉลาก",
    source: "fda_th",
  },
  {
    id: "black-tea",
    kind: "fixed",
    icon: "tea",
    name: "ชาดำชง (แก้ว 12 ออนซ์)",
    short: "ชาดำ 12 ออนซ์",
    mg: 71,
    hint: "ค่าเฉลี่ยจาก US FDA ต่อ 12 ออนซ์ (~355 มล.)",
    source: "us_fda",
  },
  {
    id: "green-tea",
    kind: "fixed",
    icon: "tea",
    name: "ชาเขียวชง (แก้ว 12 ออนซ์)",
    short: "ชาเขียว 12 ออนซ์",
    mg: 37,
    hint: "ค่าเฉลี่ยจาก US FDA ต่อ 12 ออนซ์ (~355 มล.)",
    source: "us_fda",
  },
  {
    id: "label",
    kind: "label",
    icon: "can",
    name: "ดูจากฉลาก (มก. ต่อ 100 มล.)",
    hint: "ฉลากไทยเขียนว่า \"มีคาเฟอีน ... มิลลิกรัมต่อ 100 มิลลิลิตร\" ใส่เลขนั้นกับปริมาตรสุทธิ",
    source: "label",
  },
  {
    id: "custom",
    kind: "custom",
    icon: "plus",
    name: "ใส่ปริมาณคาเฟอีนเอง (mg)",
    hint: "",
    source: null,
  },
];

// ปุ่มลัดแถว "แตะเพื่อเพิ่มแก้ว" (เรียงตามลำดับที่โชว์)
const QUICK = [
  { drinkId: "shop", shots: 1, label: "กาแฟร้าน 1 ช็อต" },
  { drinkId: "shop", shots: 2, label: "กาแฟร้าน 2 ช็อต" },
  { drinkId: "home", label: "กาแฟชงเอง" },
  { drinkId: "sbux-doubleshot", label: "Starbucks กระป๋อง" },
  { drinkId: "energy", label: "ชูกำลัง" },
  { drinkId: "black-tea", label: "ชาดำ" },
  { drinkId: "green-tea", label: "ชาเขียว" },
  { other: true, label: "อื่นๆ จากฉลาก" },
];

// ตัวอย่างที่โชว์ตอนเปิดเว็บครั้งแรก (ยังไม่เคยกรอก)
const EXAMPLE = {
  wake: "07:00",
  bed: "22:30",
  drinks: [
    { drinkId: "shop", shots: 2, time: "08:30" },
    { drinkId: "shop", shots: 2, time: "15:00" },
  ],
};

// ข้อความบนหน้าเว็บ
const TEXT = {
  question: "กาแฟแก้วสุดท้าย ดื่มได้ถึงกี่โมง?",
  disclaimer: "ตัวเลขทั้งหมดเป็นค่าประมาณเพื่อช่วยวางแผน ไม่ใช่คำแนะนำทางการแพทย์ ถ้าตั้งครรภ์ ให้นมบุตร หรือมีโรคประจำตัว ปรึกษาแพทย์ก่อน",
};
