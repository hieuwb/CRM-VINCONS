"use strict";
// Ma hoa du lieu nhay cam (anh CCCD, so CCCD, STK) khi luu o dia.
// AES-256-GCM. Khoa luu o data/_secure/.key (sinh tu dong lan dau).
// QUAN TRONG: anh CCCD KHONG BAO GIO duoc giai ma de hien thi len UI —
// chi dung de OCR (giai trong RAM, doc xong xoa), roi luu ban ma hoa.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { secureDir } = require("./paths");

const KEY_FILE = path.join(secureDir(), ".key");

function getKey() {
  if (fs.existsSync(KEY_FILE)) {
    return Buffer.from(fs.readFileSync(KEY_FILE, "utf8").trim(), "hex");
  }
  const key = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE, key.toString("hex"), { mode: 0o600 });
  return key;
}

// Ma hoa buffer (anh) -> buffer (iv|tag|cipher)
function encryptBuffer(buf) {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(buf), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]);
}

// Giai ma -> buffer goc (CHI dung trong RAM cho OCR, khong ghi ra/hien thi)
function decryptBuffer(blob) {
  const key = getKey();
  const iv = blob.subarray(0, 12);
  const tag = blob.subarray(12, 28);
  const enc = blob.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]);
}

// Luu anh CCCD da ma hoa -> tra ten file (khong chua thong tin nhan dang)
function storeImage(buf, ext) {
  const dir = secureDir();
  const name = crypto.randomBytes(16).toString("hex") + ".enc";
  fs.writeFileSync(path.join(dir, name), encryptBuffer(buf));
  return name;
}

// Lay buffer anh (giai ma trong RAM) — chi cho OCR
function loadImage(name) {
  const file = path.join(secureDir(), name);
  if (!fs.existsSync(file)) return null;
  return decryptBuffer(fs.readFileSync(file));
}

// Xoa anh ma hoa
function removeImage(name) {
  try {
    fs.unlinkSync(path.join(secureDir(), name));
  } catch (_) {}
}

// Che so nhay cam khi log/hien thi (vd CCCD 012***...803)
function mask(s, head = 3, tail = 3) {
  s = String(s || "");
  if (s.length <= head + tail) return s.replace(/./g, "*");
  return s.slice(0, head) + "*".repeat(s.length - head - tail) + s.slice(-tail);
}

module.exports = {
  encryptBuffer,
  decryptBuffer,
  storeImage,
  loadImage,
  removeImage,
  mask,
};
