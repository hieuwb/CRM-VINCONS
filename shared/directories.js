"use strict";
// Truy van danh muc VINCONS (tinh/xa, ngan hang, luong, tay nghe, enum)
// Du lieu goc: directories.json (trich tu mau Excel that).
const fs = require("fs");
const { DIRECTORIES } = require("./paths");

let _data = null;
function data() {
  if (!_data) _data = JSON.parse(fs.readFileSync(DIRECTORIES, "utf8"));
  return _data;
}

// Danh sach tinh: [{code, name, display}]
function provinces() {
  return data().provinces;
}

// Tra ma tinh tu chuoi hien thi "12 - Tỉnh Lai Châu" -> "12"
function provinceCode(display) {
  if (!display) return null;
  const m = String(display).match(/^\s*(\d{2})/);
  if (m) return m[1];
  const found = provinces().find(
    (p) => p.display === display || p.name === display,
  );
  return found ? found.code : null;
}

// Danh sach xa/phuong theo tinh (nhan code "12" hoac chuoi display)
function wardsOf(provinceOrCode) {
  const code = /^\d{2}$/.test(provinceOrCode)
    ? provinceOrCode
    : provinceCode(provinceOrCode);
  return (data().wards[code] || []).slice();
}

// Danh sach ngan hang: [{display, name, branch, code}]
function banks() {
  return data().banks;
}

// Danh sach tay nghe (16 nghe)
function skills() {
  return data().skills;
}

// Ma tran luong day du
function salaryMatrix() {
  return data().salaryMatrix;
}

// Cac enum cho dropdown (gioi tinh, chuc danh, bac luong, tinh trang...)
function enums() {
  return data().enums;
}

function ocrHint() {
  return data().ocrHint;
}

module.exports = {
  provinces,
  provinceCode,
  wardsOf,
  banks,
  skills,
  salaryMatrix,
  enums,
  ocrHint,
  raw: data,
};
