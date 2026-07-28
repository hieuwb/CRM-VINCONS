"use strict";
// Chuan hoa du lieu nhap lieu truoc khi luu/xuat Excel.
// Muc tieu: du lieu gon trong tung o mau, khong dinh tab/newline, ten khong IN HOA.
const settings = require("./settings");
const directories = require("./directories");
const match = require("./match");
const salary = require("./salary");

const DATE_FIELDS = [
  "ngay",
  "ngaySinh",
  "ngayCap",
  "ngayDuKienDen",
  "ngayThucTeDen",
  "ngayDoiLai",
  "ngayVaoCongTy",
];

const TEXT_FIELDS = [
  "maToTrinh",
  "tuyenMoi",
  "duAn",
  "coSo",
  "maNV",
  "hoTen",
  "gioiTinh",
  "chucDanh",
  "danToc",
  "noiCap",
  "tenNganHang",
  "trinhDo",
  "tayNghe",
  "toTruong",
  "nguoiGioiThieu",
  "maNVGioiThieu",
  "congTacVien",
  "bacLuong",
  "tayNghePhu",
  "bacLuongPhu",
  "ghiChu",
  "canBoDanhGia",
  "tongHopTinhTrang",
  "tinhTrangGioiThieu",
];

function clone(obj) {
  return JSON.parse(JSON.stringify(obj || {}));
}

function cleanText(value) {
  if (value == null) return "";
  return String(value)
    .replace(/[\t\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function digits(value) {
  return String(value || "").replace(/\D/g, "");
}

function titlePart(part) {
  const lower = part.toLocaleLowerCase("vi-VN");
  const chars = [...lower];
  if (!chars.length) return "";
  return chars[0].toLocaleUpperCase("vi-VN") + chars.slice(1).join("");
}

function titleCaseName(value) {
  const s = cleanText(value);
  if (!s) return "";
  return s
    .split(" ")
    .map((word) =>
      word
        .split(/([-'])/)
        .map((part) => (/^[-']$/.test(part) ? part : titlePart(part)))
        .join(""),
    )
    .join(" ");
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

function currentYear(now) {
  return (now || new Date()).getFullYear();
}

function today(now) {
  const d = now || new Date();
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function normalizeDate(value, now) {
  const s = cleanText(value).replace(/[\/-]/g, ".");
  if (!s) return "";
  const m = s.match(/^(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?$/);
  if (!m) return s;
  let y = m[3] || String(currentYear(now));
  if (y.length === 2) y = "20" + y;
  return `${pad2(m[1])}.${pad2(m[2])}.${y}`;
}

function normalizeWorkDate(value, now) {
  const s = cleanText(value).replace(/[\/-]/g, ".");
  if (!s) return "";
  const m = s.match(/^(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?$/);
  if (!m) return s;
  let day = Number(m[1]);
  let month = Number(m[2]);
  if (month > 12 && day <= 12) {
    const tmp = day;
    day = month;
    month = tmp;
  }
  let y = m[3] || String(currentYear(now));
  const explicitYear = !!m[3];
  if (y.length === 2) y = "20" + y;
  let year = Number(y);
  const cy = currentYear(now);
  if (year && year < cy && year >= cy - 1) {
    year = cy;
  }
  if (!explicitYear) year = cy;
  return `${pad2(day)}.${pad2(month)}.${year || cy}`;
}

function normalizeMoney(value) {
  if (value == null || value === "") return "";
  if (typeof value === "number") {
    return value > 0 && value < 1000 ? Math.round(value * 1000000) : value;
  }
  const raw = cleanText(value).toLocaleLowerCase("vi-VN");
  const unitMatch = raw.match(
    /(\d+(?:[,.]\d+)?)\s*(tr|triệu|trieu)(?=$|[^a-z0-9à-ỹ])/i,
  );
  if (unitMatch) {
    return Math.round(Number(unitMatch[1].replace(",", ".")) * 1000000);
  }
  const compact = raw.replace(/\s+/g, "");
  if (/^\d{1,3}(?:[,.]\d)?$/.test(compact)) {
    return Math.round(Number(compact.replace(",", ".")) * 1000000);
  }
  const d = digits(value);
  return d ? Number(d) : cleanText(value);
}

function isPhuTroText(value) {
  const n = match.norm(value);
  return /\bphu tro\b/.test(n);
}

function isGenericCongNhan(value) {
  const n = match.norm(value);
  return /\bcong nhan co huu\b/.test(n) || /^cong nhan$/.test(n);
}

function normalizeNoiCap(value) {
  const s = cleanText(value);
  if (!s) return "";
  const n = match.norm(s);
  if (
    /(cuc.*canh sat.*quan ly hanh chinh.*trat tu xa hoi)/.test(n) ||
    /(cuc.*cs.*qlhc.*ttxh)/.test(n) ||
    /(cuc.*canh sat.*qlhc.*ttxh)/.test(n) ||
    /(police.*administrative.*management.*social.*order)/.test(n)
  ) {
    return "Cục CS QLHC về TTXH";
  }
  if (/bo cong an|ministry of public security/.test(n)) return "Bộ Công An";
  return s;
}

function formatProject(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const tabParts = raw.split(/\t+/).map(cleanText).filter(Boolean);
  const source = tabParts.join(" ");
  const battalion = normalizeBattalion(source);
  let project = source
    .replace(
      /\b(?:tiểu\s*đoàn|tieu\s*doan|td|tđ)\s*([0-9]{1,4}(?:\.\d+)*[a-z]?)/gi,
      "",
    )
    .replace(/\s+-\s*$/g, "")
    .replace(/\s+-\s+/g, " - ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!/^DA\b/i.test(project) && project) project = "DA " + project;
  return battalion ? `${project} - ${battalion}` : project;
}

function extractBattalion(value) {
  const s = cleanText(value);
  const plain = s
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
  const m = plain.match(
    /\b(?:tieu\s*doan|td)\s*([0-9]{1,4}(?:\.\d+)*[a-z]?)/i,
  );
  return m ? m[1] : "";
}

function normalizeBattalion(value) {
  const code = extractBattalion(value);
  if (!code) return "";
  const compact = String(code).replace(/\s+/g, "");
  let normalized = compact;
  const letter = ((compact.match(/[a-z]$/i) || [""])[0] || "").toUpperCase();
  const numeric = letter ? compact.slice(0, -1) : compact;
  if (numeric.includes(".")) {
    normalized = numeric + letter;
  } else if (/^\d{3,4}$/.test(numeric)) {
    normalized = numeric.slice(0, -1) + "." + numeric.slice(-1) + letter;
  }
  return "TĐ " + normalized;
}

function projectOptions(projects) {
  return (projects || []).map(formatProject).filter(Boolean);
}

function normalizeAddressBlock(block) {
  const out = Object.assign(
    { country: "Việt Nam", tinh: "", huyen: "", xa: "", chiTiet: "" },
    block || {},
  );
  for (const k of ["country", "tinh", "huyen", "xa", "chiTiet", "raw", "note"]) {
    if (out[k] != null) out[k] = cleanText(out[k]);
  }
  if (!out.country) out.country = "Việt Nam";
  return out;
}

function settingsLists() {
  try {
    return settings.load().lists || {};
  } catch (_) {
    return {};
  }
}

function normalizeWorker(input, opts = {}) {
  const w = clone(input);
  const lists = opts.lists || settingsLists();
  const skills =
    (lists.tayNghe && lists.tayNghe.length ? lists.tayNghe : null) ||
    directories.skills();
  const projects = lists.duAn || [];
  const now = opts.now || new Date();

  for (const f of TEXT_FIELDS) {
    if (w[f] != null) w[f] = cleanText(w[f]);
  }
  for (const f of DATE_FIELDS) {
    if (w[f] != null) {
      w[f] =
        f === "ngaySinh" || f === "ngayCap"
          ? normalizeDate(w[f], now)
          : normalizeWorkDate(w[f], now);
    }
  }
  if (!w.ngay) w.ngay = today(now);
  w.noiCap = normalizeNoiCap(w.noiCap);

  w.hoTen = titleCaseName(w.hoTen);
  w.toTruong = titleCaseName(w.toTruong);
  w.nguoiGioiThieu = titleCaseName(w.nguoiGioiThieu);
  w.congTacVien = titleCaseName(w.congTacVien);
  w.canBoDanhGia = titleCaseName(w.canBoDanhGia);

  if (w.soDienThoai) w.soDienThoai = digits(w.soDienThoai);
  if (w.cccd) w.cccd = digits(w.cccd);
  if (w.soTaiKhoan) w.soTaiKhoan = digits(w.soTaiKhoan);

  if (w.duAn && !opts.preserveProject) {
    const formatted = formatProject(w.duAn);
    const exact = projectOptions(projects).find(
      (project) => match.norm(project) === match.norm(formatted),
    );
    w.duAn = exact || formatted;
  }

  if (w.tenNganHang && !/\d{6,}/.test(w.tenNganHang)) {
    const bank = match.bank(w.tenNganHang);
    if (bank) w.tenNganHang = bank;
  }

  const rawSkill = w.tayNghe || "";
  if (rawSkill) {
    const skill =
      match.skill(rawSkill, skills) || match.skill(rawSkill, directories.skills());
    if (skill) w.tayNghe = skill;
    const rawGrade = match.grade(rawSkill);
    if (rawGrade && !/^Bậc [123]$|^Học việc$/.test(w.bacLuong || "")) {
      w.bacLuong = rawGrade;
    }
  }

  const phuTroByText =
    isPhuTroText(rawSkill) ||
    isPhuTroText(w.chucDanh) ||
    isGenericCongNhan(w.tayNghe) ||
    (!rawSkill && isGenericCongNhan(w.chucDanh));
  if (phuTroByText) {
    w.tayNghe = "Phụ trợ";
    w.bacLuong = "";
  }

  if (w.tayNghePhu) {
    const skill =
      match.skill(w.tayNghePhu, skills) ||
      match.skill(w.tayNghePhu, directories.skills());
    if (skill) w.tayNghePhu = skill;
  }

  if (w.bacLuong && !/^Bậc [123]$|^Học việc$/.test(w.bacLuong)) {
    const grade = match.grade(w.bacLuong);
    if (grade) w.bacLuong = grade;
  }
  if (w.bacLuongPhu && !/^Bậc [123]$|^Học việc$/.test(w.bacLuongPhu)) {
    const grade = match.grade(w.bacLuongPhu);
    if (grade) w.bacLuongPhu = grade;
  }

  if (isPhuTroText(w.tayNghe)) {
    w.tayNghe = "Phụ trợ";
    w.bacLuong = "";
  }

  w.luongNet = normalizeMoney(w.luongNet);
  if (w.tayNghe && !w.luongNet) {
    const value = salary.lookup(w.chucDanh, w.tayNghe, w.bacLuong);
    if (value != null) w.luongNet = value;
  }

  w.ttru = normalizeAddressBlock(w.ttru);
  w.htai = normalizeAddressBlock(w.htai);
  w.lamViec = normalizeAddressBlock(w.lamViec);

  return w;
}

module.exports = {
  cleanText,
  titleCaseName,
  normalizeDate,
  normalizeWorkDate,
  normalizeMoney,
  normalizeNoiCap,
  formatProject,
  extractBattalion,
  normalizeBattalion,
  projectOptions,
  worker: normalizeWorker,
};
