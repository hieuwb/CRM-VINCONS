"use strict";
// Quan ly duong dan dung chung cho ca 3 app (cung tro ve D:\WIBU\data)
const path = require("path");
const fs = require("fs");

// Goc workspace = thu muc cha cua shared/
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const TEMPLATE = path.join(__dirname, "templates", "mau_vincons.xlsx");
const SUMMARY_TEMPLATE = path.join(__dirname, "templates", "mau_tong_hop_vincons.xlsx");
const DIRECTORIES = path.join(__dirname, "directories.json");

// Tao thu muc neu chua co (dong bo, goi luc khoi dong)
function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// Thu muc du lieu cua tung app: data/<app>/...
function appDir(app) {
  return ensureDir(path.join(DATA_DIR, app));
}

// File luu ho so anh CCCD da ma hoa (khong bao gio hien thi)
function secureDir() {
  return ensureDir(path.join(DATA_DIR, "_secure"));
}

// File xuat Excel hang ngay: data/exports/
function exportDir() {
  return ensureDir(path.join(DATA_DIR, "exports"));
}

module.exports = {
  ROOT,
  DATA_DIR,
  TEMPLATE,
  SUMMARY_TEMPLATE,
  DIRECTORIES,
  ensureDir,
  appDir,
  secureDir,
  exportDir,
};
