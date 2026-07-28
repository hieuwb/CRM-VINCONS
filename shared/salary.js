"use strict";
// Tra luong tu dong tu ma tran luong (Chuc danh x Tay nghe x Bac -> Luong net)
// Dung trong app Nhap lieu de auto-dien luong khi chon tay nghe + bac.
const dirs = require("./directories");

function norm(s) {
  return String(s || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

// Tra luong; tra null neu khong khop
function lookup(chucDanh, tayNghe, bac) {
  const matrix = dirs.salaryMatrix();
  // Phu tro = luong co dinh, khong phan bac
  const cn = norm(chucDanh);
  const tn = norm(tayNghe);
  const bc = norm(bac);
  // Uu tien khop ca 3; neu nghe khong phan bac (Phu tro) thi khop nghe
  let row = matrix.find(
    (r) =>
      norm(r.tay_nghe) === tn && norm(r.chuc_danh) === cn && norm(r.bac) === bc,
  );
  if (!row) {
    // Khop theo nghe + bac (bo qua chuc danh)
    row = matrix.find((r) => norm(r.tay_nghe) === tn && norm(r.bac) === bc);
  }
  if (!row) {
    // Nghe co dinh (Phu tro): khong co bac
    row = matrix.find((r) => norm(r.tay_nghe) === tn && !r.bac);
  }
  return row ? row.luong : null;
}

// Cac bac kha dung cho 1 tay nghe (de gioi han dropdown)
function gradesFor(tayNghe) {
  const tn = norm(tayNghe);
  const set = [];
  for (const r of dirs.salaryMatrix()) {
    if (norm(r.tay_nghe) === tn && r.bac && !set.includes(r.bac))
      set.push(r.bac);
  }
  return set;
}

module.exports = { lookup, gradesFor };
