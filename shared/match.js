"use strict";
// So khop "gan dung" (fuzzy) cho ngan hang / tay nghe / du an / bac luong.
// Xu ly viet tat + sai chinh ta + thieu dau (vd "agribank", "vietcom", "tho han b3").
const dirs = require("./directories");

// Bo dau + chuan hoa de so sanh
function norm(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Khoang cach Levenshtein (cho sai chinh ta)
function lev(a, b) {
  a = a || "";
  b = b || "";
  const m = a.length,
    n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
  return d[m][n];
}

// Do giong nhau 0..1
function sim(a, b) {
  a = norm(a);
  b = norm(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.9;
  const dist = lev(a, b);
  return 1 - dist / Math.max(a.length, b.length);
}

// ----- NGAN HANG -----
// Alias viet tat pho bien -> tu khoa xuat hien trong ten ngan hang (danh muc)
const BANK_ALIAS = {
  agribank: "agribank",
  vietcombank: "vietcombank",
  vcb: "vietcombank",
  vietinbank: "vietinbank",
  viettin: "vietinbank",
  ctg: "vietinbank",
  bidv: "bidv",
  techcombank: "techcombank",
  tcb: "techcombank",
  mb: "mb bank",
  mbbank: "mb bank",
  "mb bank": "mb bank",
  quandoi: "mb bank",
  acb: "acb",
  vpbank: "vp bank",
  vpb: "vp bank",
  sacombank: "sacombank",
  stb: "sacombank",
  tpbank: "tien phong",
  tienphong: "tien phong",
  vib: "quoc te",
  shb: "saigon hanoi",
  hdbank: "hd bank",
  hd: "hd bank",
  ocb: "phuong dong",
  msb: "hang hai",
  maritime: "hang hai",
  seabank: "dong nam a",
  eximbank: "eximbank",
  lpbank: "lien viet",
  lienvietpostbank: "lien viet",
  pvcombank: "dai chung",
  namabank: "nam a",
  bacabank: "bac a",
  vietabank: "viet a",
  abbank: "an binh",
  baovietbank: "bao viet",
  kienlongbank: "kien long",
  ncb: "quoc dan",
  scb: "sai gon",
  saigonbank: "sai gon cong thuong",
  shinhan: "shinhan",
  woori: "woori",
  publicbank: "public",
  cimb: "cimb",
  hsbc: "hsbc",
  standardchartered: "standard chartered",
  vrb: "viet -nga",
};

const BANK_STOP_WORDS = new Set([
  "ngan",
  "hang",
  "nh",
  "bank",
  "viet",
  "tat",
  "viettat",
  "la",
  "ten",
  "chu",
  "anh",
  "hinh",
  "van",
  "ban",
  "stk",
  "tai",
  "khoan",
]);

// Tra ve chuoi hien thi ngan hang trong danh muc tu input mo ho. null neu khong ro.
function bank(input) {
  let q = norm(input)
    .replace(/\b(ngan hang|nh|bank)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!q) return null;
  const brands = bankBrands();
  const tokens = q.split(/\s+/).filter(Boolean);
  const joined = tokens.join("");
  const candidates = [...tokens, joined].filter(
    (x, i, arr) => x && arr.indexOf(x) === i,
  );

  // 1) alias theo tung token / ca cum (vd "techcombank","vcb","mb").
  // Chi doi chieu voi ten viet tat trong ngoac cua danh muc.
  for (const tok of candidates) {
    const kw = BANK_ALIAS[tok];
    if (kw) {
      const compact = norm(kw).replace(/\s+/g, "");
      const hit = brands.find(
        (b) =>
          b.aliases.includes(compact) ||
          b.brandCompact.includes(compact) ||
          compact.includes(b.brandCompact),
      );
      if (hit) return hit.display;
    }
  }

  // 2) khop thang voi brand trong ngoac. Bo qua tu mo ta trong anh/van ban.
  for (const tok of candidates) {
    if (tok.length < 2 || BANK_STOP_WORDS.has(tok)) continue;
    const hit = brands.find((b) => b.aliases.includes(tok));
    if (hit) return hit.display;
  }

  // 3) fuzzy voi BRAND trong ngoac, token >=4 ky tu de tranh tu thong dung
  // ("dien","chu","han") khop nham vao ten ngan hang.
  let best = null,
    bestScore = 0;
  for (const b of brands) {
    for (const tok of tokens) {
      if (tok.length < 4 || BANK_STOP_WORDS.has(tok)) continue;
      let s = 0;
      if (b.brandCompact.includes(tok) || tok.includes(b.brandCompact)) s = 0.95;
      else s = Math.max(sim(tok, b.brandCompact), sim(tok, b.brandWords));
      if (s > bestScore) {
        bestScore = s;
        best = b;
      }
    }
    const sc2 = sim(joined, b.brandCompact);
    if (sc2 > bestScore) {
      bestScore = sc2;
      best = b;
    }
  }
  return bestScore >= 0.82 ? best.display : null;
}

// Brand = ten thuong hieu trong ngoac, vd "(ACB Bank)" — distinctive, it nham
let _brands = null;
function bankBrands() {
  if (_brands) return _brands;
  _brands = dirs.banks().map((b) => {
    const m = (b.display || "").match(/\(([^)]+)\)/);
    const brandWords = norm(m ? m[1] : b.name);
    const brandCompact = brandWords.replace(/\s+/g, "");
    const aliases = new Set([brandWords, brandCompact]);
    if (brandCompact.endsWith("bank")) aliases.add(brandCompact.slice(0, -4));
    aliases.add(brandWords.replace(/\bbank\b/g, "").replace(/\s+/g, ""));
    return {
      display: b.display,
      brandWords,
      brandCompact,
      aliases: [...aliases].filter(Boolean),
    };
  });
  return _brands;
}

// ----- TAY NGHE -----
function skill(input, skillList) {
  const list = skillList && skillList.length ? skillList : dirs.skills();
  const q = norm(input);
  if (!q) return null;
  let best = null,
    bestScore = 0;
  for (const s of list) {
    const score = sim(q, s);
    // uu tien chuoi con
    const sc = norm(s);
    const finalScore =
      q.includes(sc) || sc.includes(q) ? Math.max(score, 0.9) : score;
    if (finalScore > bestScore) {
      bestScore = finalScore;
      best = s;
    }
  }
  return bestScore >= 0.6 ? best : null;
}

// ----- BAC LUONG -----  "bậc 3", "b3", "bac3" -> "Bậc 3"
function grade(input) {
  const q = norm(input);
  const m =
    q.match(/\bb(?:ac)?\s*([123])\b/) ||
    q.match(/bac\s*([123])/) ||
    q.match(/\b([123])\b/);
  if (m) return "Bậc " + m[1];
  if (/hoc viec|hocviec|tho phu|phu/.test(q)) return "Học việc";
  return null;
}

// ----- DU AN -----  fuzzy match chuoi tu do vao danh sach du an
function project(input, projectList) {
  const list = projectList || [];
  const q = norm(input);
  if (!q || !list.length) return null;
  let best = null,
    bestScore = 0;
  for (const p of list) {
    const np = norm(p);
    let score = 0;
    // dem tu chung
    const qt = q.split(" ").filter((t) => t.length > 2);
    const overlap = qt.filter((t) => np.includes(t)).length;
    score = qt.length ? overlap / qt.length : 0;
    // boost neu chua cum dac trung (vd "vung ang")
    if (np.includes(q) || q.includes(np.replace(/^da\s*/, "")))
      score = Math.max(score, 0.9);
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return bestScore >= 0.5 ? best : null;
}

module.exports = { norm, sim, bank, skill, grade, project };
