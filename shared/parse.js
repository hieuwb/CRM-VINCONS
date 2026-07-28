"use strict";
// Bo doc thong tin cong nhan tu van ban TU DO (tin nhan lon xon, viet tat, sai
// chinh ta, nhieu dong). KHONG can AI -> luon chay duoc (du phong khi AI loi).
// Tra ve cac field worker (chi field doc chac chan). Ket hop voi AI o tang tren.
const phoneUtil = require("./phone");
const match = require("./match");

function stripAccents(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

function splitProfiles(text) {
  return String(text || "")
    .split(/\s*\/\/\s*/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

// Tach so dien thoai (0xxxxxxxxx) — uu tien dong co tu "dien thoai/sdt/phone/zalo"
function findPhone(text) {
  const lines = text.split(/\n/);
  for (const ln of lines) {
    if (
      /(điện thoại|dien thoai|sđt|sdt|phone|zalo|sô dt|so dt|liên hệ|lien he)/i.test(
        ln,
      )
    ) {
      const p = phoneUtil.extractFromText(ln)[0];
      if (p) return p;
    }
  }
  return phoneUtil.extractFromText(text)[0] || "";
}

// Tach so tai khoan ngan hang: chuoi so 8-19 chu so, KHONG phai SDT
function findAccount(text, phone) {
  const cands = [];
  // Uu tien dong co tu khoa STK
  const re =
    /(?:số\s*tài\s*khoản|so\s*tai\s*khoan|stk|s[ốo]\s*tk|tài\s*khoản|tai\s*khoan|account)\D{0,15}(\d[\d\s.\-]{6,25}\d)/gi;
  let m;
  while ((m = re.exec(text))) cands.push(m[1].replace(/\D/g, ""));
  // Bo sung: moi chuoi so dai 9-19
  for (const g of text.match(/\d[\d\s.\-]{7,24}\d/g) || []) {
    const d = g.replace(/\D/g, "");
    if (d.length >= 8 && d.length <= 19) cands.push(d);
  }
  // Loai SDT + chuoi 12 so (CCCD) + ngay
  const phoneDigits = (phone || "").replace(/\D/g, "");
  const valid = cands.filter(
    (d) =>
      d !== phoneDigits &&
      !(phoneDigits && d.includes(phoneDigits)) &&
      !(d.length === 10 && d.startsWith("0")) &&
      d.length !== 12 &&
      d.length >= 8 &&
      d.length <= 18,
  );
  // Chon so dai nhat (STK thuong 9-15 so)
  valid.sort((a, b) => b.length - a.length);
  return valid[0] || "";
}

// Tach ten ngan hang tu input (match.bank da an toan voi tu thong dung)
function findBank(text) {
  return match.bank(text) || "";
}

const NAME_STOP_WORDS = new Set([
  "cccd",
  "cmnd",
  "can",
  "cuoc",
  "cong",
  "dan",
  "so",
  "sdt",
  "dt",
  "dien",
  "thoai",
  "phone",
  "zalo",
  "stk",
  "tk",
  "tai",
  "khoan",
  "ngan",
  "hang",
  "bank",
  "du",
  "an",
  "tay",
  "nghe",
  "bac",
  "luong",
  "net",
  "gioi",
  "tinh",
  "dia",
  "chi",
]);

function bestNameFromTokens(tokens) {
  let best = "";
  let cur = [];
  const flush = () => {
    if (cur.length >= 2 && cur.length <= 5 && cur.join(" ").length > best.length) {
      best = cur.join(" ");
    }
    cur = [];
  };
  for (const token of tokens) {
    const key = stripAccents(token);
    if (!key || NAME_STOP_WORDS.has(key)) {
      flush();
      continue;
    }
    cur.push(token);
    if (cur.length > 5) flush();
  }
  flush();
  return best;
}

function findEmbeddedName(line) {
  const cleaned = String(line || "")
    .replace(/(?:\+?84|0)[\s.\-]?(?:\d[\s.\-]?){8,10}\d/g, " ")
    .replace(/\d[\d\s.\-]{10,24}\d/g, " ")
    .replace(/[,:;|/\\()[\]{}]+/g, " ");
  const tokens = cleaned.match(/\p{L}+/gu) || [];
  return bestNameFromTokens(tokens);
}

// Tach ho ten kha di: dong nhieu chu cai dau hoa, khong co chu so
function findName(text) {
  const lines = text.split(/\n/).map((s) => s.trim());
  for (const ln of lines) {
    const clean = ln.replace(/[.,!].*$/, "").trim();
    const words = clean.split(/\s+/);
    if (
      words.length >= 2 &&
      words.length <= 5 &&
      /^[A-ZÀ-Ỹ][a-zà-ỹ]+(\s+[A-ZÀ-Ỹ][a-zà-ỹ]+)+$/.test(clean) &&
      !/\d/.test(clean)
    ) {
      // bo dong co tu khoa khong phai ten
      if (
        !/(dự án|du an|ngân hàng|ngan hang|thợ|tho |bậc|bac |điện thoại|tài khoản)/i.test(
          clean,
        )
      )
        return clean;
    }
    const key = stripAccents(ln);
    const hasIdSignal = /\d|cccd|cmnd|sdt|stk|phone|zalo/.test(key);
    const hasFieldKeyword =
      /tai\s*khoan|ngan\s*hang|du\s*an|tay\s*nghe|dien\s*thoai|luong|dia\s*chi|bac/.test(
        key,
      );
    if (hasIdSignal || !hasFieldKeyword) {
      const embedded = findEmbeddedName(ln);
      if (embedded) return embedded;
    }
  }
  return "";
}

// Tach tay nghe + bac: "Thợ hàn bậc 3", "tho han b3", "ốp lát bậc 2"
function findCccd(text, phone, account) {
  const phoneDigits = (phone || "").replace(/\D/g, "");
  const accountDigits = (account || "").replace(/\D/g, "");
  const cands = [];
  const keywordRe =
    /(?:cccd|cmnd|can\s*cuoc|c[aă]n\s*c[uư][oô]c)\D{0,20}(\d[\d\s.\-]{10,24}\d)/gi;
  let m;
  while ((m = keywordRe.exec(text))) cands.push(m[1]);
  for (const raw of text.match(/\d[\d\s.\-]{10,24}\d/g) || []) cands.push(raw);
  for (const raw of cands) {
    const d = raw.replace(/\D/g, "");
    if (d.length === 12 && d !== phoneDigits && d !== accountDigits) return d;
  }
  return "";
}

function findSkillGrade(text, skillList) {
  const out = {};
  // Tim cau co tay nghe
  const sk = match.skill(text, skillList);
  if (sk) out.tayNghe = sk;
  const g = match.grade(text);
  if (g) out.bacLuong = g;
  // Neu chua ra tay nghe, thu tung dong
  if (!out.tayNghe) {
    for (const ln of text.split(/[\n!.]/)) {
      const s = match.skill(ln, skillList);
      if (s) {
        out.tayNghe = s;
        const gg = match.grade(ln);
        if (gg) out.bacLuong = gg;
        break;
      }
    }
  }
  return out;
}

// Tach du an: sau tu "dự án/da" hoac fuzzy toan van ban
function findProject(text, projectList) {
  if (!projectList || !projectList.length) return "";
  const m = text.match(/(?:dự\s*án|du\s*an|da)\s*[:\-]?\s*([^\n!.]{3,60})/i);
  if (m) {
    const p = match.project(m[1], projectList);
    if (p) return p;
  }
  return match.project(text, projectList) || "";
}

// Diem vao: phan tich van ban -> field worker
function parseText(text, opts = {}) {
  text = String(text || "");
  if (!text.trim()) return {};
  const out = {};
  const phone = findPhone(text);
  if (phone) out.soDienThoai = phone;
  const acc = findAccount(text, phone);
  if (acc) out.soTaiKhoan = acc;
  const bank = findBank(text);
  if (bank) out.tenNganHang = bank;
  const name = findName(text);
  if (name) out.hoTen = name;
  const sg = findSkillGrade(text, opts.skills);
  Object.assign(out, sg);
  const proj = findProject(text, opts.projects);
  if (proj) out.duAn = proj;
  // CCCD 12 so neu xuat hien (it gap trong tin nhan, thuong tu OCR)
  const cccd = findCccd(text, phone, acc);
  if (cccd) out.cccd = cccd;
  return out;
}

module.exports = {
  parseText,
  splitProfiles,
  findPhone,
  findAccount,
  findCccd,
  findBank,
  findName,
  findSkillGrade,
  findProject,
};
