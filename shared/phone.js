"use strict";
// Tien ich so dien thoai VN: chuan hoa, kiem tra hop le, loc trung/rac, trich tu text.

// Dau so di dong VN hop le (sau khi chuan hoa ve 0xxxxxxxxx)
const VALID_PREFIX = /^0(3[2-9]|5[2689]|7[06-9]|8[1-9]|9[0-9])\d{7}$/;

// Chuan hoa: +84 / 84 -> 0; bo ky tu thua
function normalize(raw) {
  let s = String(raw || "").replace(/[^\d+]/g, "");
  if (s.startsWith("+84")) s = "0" + s.slice(3);
  else if (s.startsWith("84") && s.length === 11) s = "0" + s.slice(2);
  return s;
}

// Phan loai 1 so: { phone, valid, reason }
function classify(raw) {
  const phone = normalize(raw);
  if (!phone) return { phone, valid: false, reason: "rỗng" };
  if (!/^\d{10}$/.test(phone))
    return { phone, valid: false, reason: "không đủ 10 số" };
  // So rac: toan so giong nhau hoac day lien tiep
  if (/^(\d)\1{9}$/.test(phone))
    return { phone, valid: false, reason: "số rác (lặp)" };
  if (phone === "0123456789" || phone === "0000000000")
    return { phone, valid: false, reason: "số rác" };
  if (!VALID_PREFIX.test(phone))
    return { phone, valid: false, reason: "đầu số không hợp lệ" };
  return { phone, valid: true, reason: "" };
}

// Trich tat ca so dien thoai tu mot doan text (comment FB, tin nhan)
function extractFromText(text) {
  const t = String(text || "");
  const found = new Set();
  // Bat cac cum so co the la SDT (cho phep dau cach/cham/gach)
  const re = /(?:(?:\+?84)|0)[\s.\-]?(?:\d[\s.\-]?){8,10}\d/g;
  let m;
  while ((m = re.exec(t))) {
    const c = classify(m[0]);
    if (c.valid) found.add(c.phone);
  }
  return [...found];
}

// Loc danh sach: tra { valid:[], invalid:[{phone,reason}], duplicates:[] }
function filterList(rawList) {
  const seen = new Set();
  const valid = [];
  const invalid = [];
  const duplicates = [];
  for (const raw of rawList) {
    const c = classify(raw);
    if (!c.valid) {
      invalid.push({ phone: c.phone || String(raw), reason: c.reason });
      continue;
    }
    if (seen.has(c.phone)) {
      duplicates.push(c.phone);
      continue;
    }
    seen.add(c.phone);
    valid.push(c.phone);
  }
  return { valid, invalid, duplicates };
}

module.exports = {
  normalize,
  classify,
  extractFromText,
  filterList,
  VALID_PREFIX,
};
