"use strict";
// Bang theo doi ung vien da/ dang xu ly tu file Excel tong hop.
// Cot duoc nhan theo ten header, khong phu thuoc thu tu cot.
const ExcelJS = require("exceljs");
const normalize = require("./normalize");
const worker = require("./worker");

const FIELDS = [
  "stt",
  "duAn",
  "maNV",
  "hoTen",
  "chucDanh",
  "cccd",
  "ngayTrinhTuyenDung",
  "ngayDenDuAn",
  "ngayVaoLamViec",
  "soDienThoai",
  "tinhTrang",
  "canBoPTLLTC",
];

const LABELS = {
  stt: "STT",
  duAn: "Dự án",
  maNV: "Mã nhân viên",
  hoTen: "Họ và tên",
  chucDanh: "Chức danh",
  cccd: "Số CMND/Hộ chiếu",
  ngayTrinhTuyenDung: "Ngày trình tuyển dụng",
  ngayDenDuAn: "Ngày đến dự án",
  ngayVaoLamViec: "Ngày vào làm việc",
  soDienThoai: "Điện thoại di động",
  tinhTrang: "Tình trạng",
  canBoPTLLTC: "Cán bộ PT LLTC",
};

const ALIASES = {
  stt: ["stt", "so thu tu", "tt"],
  duAn: ["du an", "cong trinh", "du an cong trinh"],
  maNV: ["ma nhan vien", "ma nv", "ma cn", "ma cong nhan", "manv"],
  hoTen: ["ho va ten", "ho ten", "ten", "ten ung vien", "ho ten ung vien"],
  chucDanh: [
    "chuc danh",
    "vi tri chuc danh",
    "vi tri",
    "nganh nghe",
    "chuc danh nganh nghe",
  ],
  cccd: [
    "so cmnd ho chieu",
    "so cmnd",
    "cmnd",
    "ho chieu",
    "cccd",
    "so cccd",
    "cmt",
    "so cmt",
  ],
  ngayTrinhTuyenDung: [
    "ngay trinh tuyen dung",
    "ngay trinh td",
    "ngay trinh",
    "ngay tuyen dung",
  ],
  ngayDenDuAn: [
    "ngay den du an",
    "ngay den da",
    "ngay du kien den",
    "ngay thuc te den",
    "ngay bao den",
  ],
  ngayVaoLamViec: [
    "ngay vao lam viec",
    "ngay vao lam",
    "ngay vao cong ty",
    "ngay vao viec",
  ],
  soDienThoai: [
    "dien thoai di dong",
    "dien thoai",
    "so dien thoai",
    "sdt",
    "dtdd",
    "phone",
  ],
  tinhTrang: ["tinh trang", "trang thai", "ket qua"],
  canBoPTLLTC: [
    "can bo pt lltc",
    "can bo phu trach lltc",
    "can bo pt",
    "can bo phu trach",
    "cb pt lltc",
    "cbpt lltc",
  ],
};

function empty() {
  return Object.fromEntries(FIELDS.map((f) => [f, ""]));
}

function normText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const ALIAS_LOOKUP = (() => {
  const out = {};
  for (const [field, list] of Object.entries(ALIASES)) {
    for (const label of list) out[normText(label)] = field;
  }
  return out;
})();

function fieldForHeader(header) {
  const n = normText(header);
  if (!n) return "";
  if (ALIAS_LOOKUP[n]) return ALIAS_LOOKUP[n];
  for (const [alias, field] of Object.entries(ALIAS_LOOKUP)) {
    if (n === alias || n.includes(alias)) return field;
  }
  return "";
}

function digits(value) {
  return String(value || "").replace(/\D/g, "");
}

function formatDateValue(value) {
  if (!value) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const p = (n) => String(n).padStart(2, "0");
    return `${p(value.getDate())}.${p(value.getMonth() + 1)}.${value.getFullYear()}`;
  }
  return normalize.normalizeDate(value);
}

function cellText(cell) {
  const v = cell && cell.value;
  if (v == null) return "";
  if (v instanceof Date) return formatDateValue(v);
  if (typeof v === "object") {
    if (v.result != null) return cellText({ value: v.result });
    if (v.text) return String(v.text).trim();
    if (v.hyperlink && v.text) return String(v.text).trim();
    if (v.richText) return v.richText.map((t) => t.text || "").join("").trim();
    return "";
  }
  return String(v).trim();
}

function normalizeCandidate(input, opts = {}) {
  const c = Object.assign(empty(), input || {});
  c.stt = normalize.cleanText(c.stt);
  c.duAn = normalize.formatProject(c.duAn);
  c.maNV = normalize.cleanText(c.maNV);
  c.hoTen = normalize.titleCaseName(c.hoTen);
  c.chucDanh = normalize.cleanText(c.chucDanh);
  c.cccd = digits(c.cccd);
  c.ngayTrinhTuyenDung = formatDateValue(c.ngayTrinhTuyenDung);
  c.ngayDenDuAn = formatDateValue(c.ngayDenDuAn);
  c.ngayVaoLamViec = formatDateValue(c.ngayVaoLamViec);
  c.soDienThoai = digits(c.soDienThoai);
  c.tinhTrang = normalize.cleanText(c.tinhTrang);
  c.canBoPTLLTC = normalize.titleCaseName(c.canBoPTLLTC);
  if (!c.stt && opts.index) c.stt = String(opts.index);
  return c;
}

function isMeaningful(c) {
  return !!(c.hoTen || c.cccd || c.soDienThoai || c.maNV);
}

function keyOf(c) {
  const n = normalizeCandidate(c);
  if (n.cccd) return "cccd:" + n.cccd;
  if (n.maNV) return "ma:" + normText(n.maNV);
  if (n.soDienThoai && n.hoTen) return "phone-name:" + n.soDienThoai + ":" + normText(n.hoTen);
  if (n.soDienThoai) return "phone:" + n.soDienThoai;
  return "";
}

function detectHeader(ws) {
  let best = null;
  const maxRow = Math.min(ws.rowCount || 0, 20);
  for (let r = 1; r <= maxRow; r++) {
    const row = ws.getRow(r);
    const map = {};
    let score = 0;
    for (let c = 1; c <= Math.min(row.cellCount || 0, 80); c++) {
      const field = fieldForHeader(cellText(row.getCell(c)));
      if (field && !map[field]) {
        map[field] = c;
        score++;
      }
    }
    if (!best || score > best.score) best = { row: r, map, score };
  }
  if (
    !best ||
    best.score < 3 ||
    !best.map.hoTen ||
    (!best.map.ngayTrinhTuyenDung && !best.map.canBoPTLLTC)
  )
    return null;
  return best;
}

async function importExcel(filePath) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  let picked = null;
  for (const ws of wb.worksheets) {
    const header = detectHeader(ws);
    if (header && (!picked || header.score > picked.header.score)) {
      picked = { ws, header };
    }
  }
  if (!picked) return [];
  const { ws, header } = picked;
  const out = [];
  for (let r = header.row + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const rec = {};
    for (const field of FIELDS) {
      const col = header.map[field];
      rec[field] = col ? cellText(row.getCell(col)) : "";
    }
    const c = normalizeCandidate(rec, { index: out.length + 1 });
    if (isMeaningful(c)) out.push(c);
  }
  return out;
}

function fromWorker(w, index) {
  return normalizeCandidate(
    {
      stt: index || "",
      duAn: w.duAn,
      maNV: w.maNV || w.maCongNhan,
      hoTen: w.hoTen,
      chucDanh: w.chucDanh,
      cccd: w.cccd,
      ngayTrinhTuyenDung: w.ngay,
      ngayDenDuAn: w.ngayThucTeDen || w.ngayDuKienDen,
      ngayVaoLamViec: w.ngayVaoCongTy,
      soDienThoai: w.soDienThoai,
      tinhTrang: w.ghiChu || w.trangThaiNhapLieu || w.trangThaiCapMa,
      canBoPTLLTC: w.canBoDanhGia,
    },
    { index },
  );
}

function statusToCapMa(tinhTrang) {
  const n = normText(tinhTrang);
  if (/da ky|ky hop dong/.test(n)) return "da_ky";
  if (/doi ngay|doi lich|hen lai/.test(n)) return "doi_ngay";
  if (/tu choi|khong di|huy/.test(n)) return "tu_choi";
  if (/da toi|co mat|den du an/.test(n)) return "da_toi";
  if (/dang di|tren duong/.test(n)) return "dang_di";
  if (/khong nghe|khong lien lac/.test(n)) return "khong_nghe";
  return "chua_goi";
}

function toWorker(c) {
  const src = normalizeCandidate(c);
  const w = worker.empty();
  w.duAn = src.duAn;
  w.maNV = src.maNV;
  w.maCongNhan = src.maNV;
  w.hoTen = src.hoTen;
  w.chucDanh = src.chucDanh;
  w.cccd = src.cccd;
  w.ngay = src.ngayTrinhTuyenDung;
  w.ngayDuKienDen = src.ngayDenDuAn;
  w.ngayThucTeDen = src.ngayDenDuAn;
  w.ngayVaoCongTy = src.ngayVaoLamViec;
  w.soDienThoai = src.soDienThoai;
  w.ghiChu = src.tinhTrang;
  w.canBoDanhGia = src.canBoPTLLTC;
  w.trangThaiNhapLieu = "luu_tam";
  w.trangThaiCapMa = statusToCapMa(src.tinhTrang);
  w.daKyHopDong = w.trangThaiCapMa === "da_ky";
  w.daCoMa = !!src.maNV;
  return normalize.worker(w);
}

module.exports = {
  FIELDS,
  LABELS,
  empty,
  normalize: normalizeCandidate,
  keyOf,
  importExcel,
  fromWorker,
  toWorker,
  statusToCapMa,
};
