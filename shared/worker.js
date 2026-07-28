"use strict";
// Mo hinh ho so cong nhan (dung chung 3 app) + anh xa sang 47 cot form VINCONS
// (sheet "ZA - Dữ liệu nhập", du lieu bat dau dong 4) + kiem tra thieu/sai.

// Anh xa field -> cot Excel (1-based). Theo recon mau that.
const COLS = {
  stt: 1, // A
  ngay: 2, // B  Ngay
  maToTrinh: 3, // C  Ma to trinh
  tuyenMoi: 4, // D  Tuyen moi/Tai tuyen
  duAn: 5, // E  Du an
  coSo: 6, // F  Co so
  maNV: 7, // G  Ma nhan vien (neu tai TD)
  hoTen: 8, // H  Ho va ten
  ngaySinh: 9, // I  Ngay sinh dd.mm.yyyy
  gioiTinh: 10, // J  Gioi tinh
  soDienThoai: 11, // K  So dien thoai
  chucDanh: 12, // L  Chuc danh
  ngayDuKienDen: 13, // M  Ngay du kien den DA
  ngayThucTeDen: 14, // N  Ngay thuc te den DA
  ngayVaoCongTy: 15, // O  Ngay vao cong ty
  danToc: 16, // P  Dan toc
  cccd: 17, // Q  CCCD
  ngayCap: 18, // R  Ngay cap
  noiCap: 19, // S  Noi cap
  // Dia chi thuong tru T-X (20-24)
  ttru_country: 20,
  ttru_tinh: 21,
  ttru_huyen: 22, // bo trong
  ttru_xa: 23,
  ttru_chiTiet: 24,
  // Dia chi hien tai Y-AC (25-29)
  htai_country: 25,
  htai_tinh: 26,
  htai_huyen: 27,
  htai_xa: 28,
  htai_chiTiet: 29,
  // Noi lam viec AD-AH (30-34)
  lv_country: 30,
  lv_tinh: 31,
  lv_huyen: 32,
  lv_xa: 33,
  lv_chiTiet: 34,
  soTaiKhoan: 35, // AI
  tenNganHang: 36, // AJ
  trinhDo: 37, // AK
  tayNghe: 38, // AL
  toTruong: 39, // AM
  nguoiGioiThieu: 40, // AN
  maNVGioiThieu: 41, // AO
  bacLuong: 42, // AP
  luongNet: 43, // AQ
  tayNghePhu: 44, // AR
  bacLuongPhu: 45, // AS
  ghiChu: 46, // AT  Tinh trang lam viec
  canBoDanhGia: 47, // AU
};

const DATA_START_ROW = 4; // dong du lieu dau tien tren sheet ZA

// Ho so rong (gia tri mac dinh)
function empty() {
  return {
    ngay: "",
    maToTrinh: "",
    tuyenMoi: "ZA || Tuyển mới",
    duAn: "",
    coSo: "",
    maNV: "",
    hoTen: "",
    ngaySinh: "",
    gioiTinh: "",
    soDienThoai: "",
    chucDanh: "Công nhân cơ hữu",
    ngayDuKienDen: "",
    ngayThucTeDen: "",
    ngayVaoCongTy: "",
    danToc: "",
    cccd: "",
    ngayCap: "",
    noiCap: "Bộ Công An",
    ttru: { country: "Việt Nam", tinh: "", huyen: "", xa: "", chiTiet: "" },
    htai: { country: "Việt Nam", tinh: "", huyen: "", xa: "", chiTiet: "" },
    lamViec: { country: "Việt Nam", tinh: "", huyen: "", xa: "", chiTiet: "" },
    soTaiKhoan: "",
    tenNganHang: "",
    trinhDo: "",
    tayNghe: "",
    toTruong: "",
    nguoiGioiThieu: "",
    maNVGioiThieu: "",
    congTacVien: "",
    bacLuong: "",
    luongNet: "",
    tayNghePhu: "",
    bacLuongPhu: "",
    ghiChu: "Đăng kí thông tin",
    canBoDanhGia: "",
    // anh CCCD: chi luu trang thai + file ma hoa, KHONG hien thi
    cccdFront: { file: "", status: "missing" }, // missing|received|ocr_ok|ocr_err
    cccdBack: { file: "", status: "missing" },
    otherImages: [], // anh khac (vd anh chup STK) — ma hoa, KHONG hien thi

    // workflow nhap lieu
    trangThaiNhapLieu: "cho_nhap", // cho_nhap|dang_nhap|luu_tam|can_bo_sung|san_sang
    // cap ma
    daKyHopDong: false,
    thoiGianKy: "",
    daCoMa: false,
    maCongNhan: "",
    ngayCoMa: "",
    trangThaiCapMa: "chua_goi", // chua_goi|khong_nghe|dang_di|da_toi|doi_ngay|tu_choi|da_ky|dang_lam
  };
}

// Cac truong bat buoc de "San sang xuat Excel" — sinh canh bao thieu/sai
const REQUIRED = [
  ["hoTen", "Họ và tên"],
  ["ngaySinh", "Ngày sinh"],
  ["gioiTinh", "Giới tính"],
  ["soDienThoai", "Số điện thoại"],
  ["cccd", "CCCD"],
  ["ngayCap", "Ngày cấp CCCD"],
  ["soTaiKhoan", "Số tài khoản"],
  ["tenNganHang", "Ngân hàng"],
  ["tayNghe", "Tay nghề"],
  ["bacLuong", "Bậc lương"],
  ["luongNet", "Lương net"],
  ["duAn", "Dự án"],
];

function isDate(s) {
  return /^\d{2}\.\d{2}\.\d{4}$/.test(String(s || "").trim());
}

function dateParts(s) {
  const m = String(s || "").trim().match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return null;
  return { day: Number(m[1]), month: Number(m[2]), year: Number(m[3]) };
}

function isPhuTro(w) {
  return String((w && w.tayNghe) || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .includes("phu tro");
}

// Kiem tra ho so -> tra { errors:[], warnings:[] }
function validate(w) {
  const errors = [];
  const warnings = [];
  for (const [f, label] of REQUIRED) {
    if (f === "bacLuong" && isPhuTro(w)) continue;
    if (!String(w[f] || "").trim()) warnings.push(`Thiếu: ${label}`);
  }
  // CCCD 12 so
  if (w.cccd && !/^\d{12}$/.test(String(w.cccd).trim()))
    errors.push("CCCD phải đủ 12 số");
  // SDT 10 so
  if (
    w.soDienThoai &&
    !/^0\d{9}$/.test(String(w.soDienThoai).replace(/\D/g, ""))
  )
    errors.push("Số điện thoại phải 10 số (bắt đầu 0)");
  // STK toi da 18 ky tu
  if (w.soTaiKhoan && String(w.soTaiKhoan).replace(/\s/g, "").length > 18)
    errors.push("Số tài khoản tối đa 18 ký tự");
  // Ngay dung dinh dang
  for (const [f, label] of [
    ["ngaySinh", "Ngày sinh"],
    ["ngayCap", "Ngày cấp"],
    ["ngayDuKienDen", "Ngày dự kiến đến DA"],
  ]) {
    if (w[f] && !isDate(w[f]))
      warnings.push(`${label} sai định dạng (dd.mm.yyyy)`);
  }
  for (const [f, label] of [
    ["ngay", "Ngày báo cáo"],
    ["ngayDuKienDen", "Ngày dự kiến đến DA"],
    ["ngayThucTeDen", "Ngày thực tế đến DA"],
    ["ngayDoiLai", "Ngày dời lại"],
  ]) {
    const p = dateParts(w[f]);
    if (!p) continue;
    const cy = new Date().getFullYear();
    if (p.month < 1 || p.month > 12 || p.day < 1 || p.day > 31) {
      warnings.push(`${label} có ngày/tháng bất thường`);
    } else if (p.year < cy || p.year > cy + 1) {
      warnings.push(`${label} có năm bất thường: ${p.year}`);
    }
  }
  // Anh CCCD
  if (w.cccdFront && w.cccdFront.status === "missing")
    warnings.push("Chưa có ảnh CCCD mặt trước");
  if (w.cccdBack && w.cccdBack.status === "missing")
    warnings.push("Chưa có ảnh CCCD mặt sau");
  // Dia chi thuong tru
  if (!w.ttru || !w.ttru.tinh) warnings.push("Thiếu: Tỉnh (thường trú)");
  if (!w.ttru || !w.ttru.xa) warnings.push("Thiếu: Xã/Phường (thường trú)");
  return { errors, warnings, ok: errors.length === 0 && warnings.length === 0 };
}

module.exports = { COLS, DATA_START_ROW, empty, validate, REQUIRED, isDate };
