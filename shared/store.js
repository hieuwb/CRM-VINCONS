"use strict";
// Kho du lieu local don gian (JSON collection) — ghi atomic, chong mat du lieu.
// Moi app co kho rieng: data/<app>/<collection>.json
// Du lieu nhay cam (CCCD, STK) duoc ma hoa rieng qua secure.js truoc khi luu o day
// (o day chi luu so da che hoac tham chieu file ma hoa).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { appDir } = require("./paths");

function fileFor(app, collection) {
  return path.join(appDir(app), collection + ".json");
}

function readAll(app, collection) {
  const f = fileFor(app, collection);
  if (!fs.existsSync(f)) return [];
  try {
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch (_) {
    // Backup file hong de khoi mat sach
    try {
      fs.copyFileSync(f, f + ".corrupt-" + Date.now());
    } catch (_) {}
    return [];
  }
}

function writeAll(app, collection, rows) {
  const f = fileFor(app, collection);
  const tmp = f + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(rows, null, 2), "utf8");
  fs.renameSync(tmp, f); // doi ten = atomic tren cung o dia
  return true;
}

function genId() {
  return Date.now().toString(36) + crypto.randomBytes(4).toString("hex");
}

// Upsert theo id (tao moi neu khong co id)
function upsert(app, collection, record) {
  const rows = readAll(app, collection);
  const now = new Date().toISOString();
  if (!record.id) {
    record.id = genId();
    record.createdAt = now;
    record.updatedAt = now;
    rows.push(record);
  } else {
    const idx = rows.findIndex((r) => r.id === record.id);
    record.updatedAt = now;
    if (idx >= 0) {
      record.createdAt = rows[idx].createdAt || now;
      rows[idx] = { ...rows[idx], ...record };
    } else {
      record.createdAt = now;
      rows.push(record);
    }
  }
  writeAll(app, collection, rows);
  return record;
}

function remove(app, collection, id) {
  const rows = readAll(app, collection).filter((r) => r.id !== id);
  writeAll(app, collection, rows);
  return true;
}

function get(app, collection, id) {
  return readAll(app, collection).find((r) => r.id === id) || null;
}

module.exports = { readAll, writeAll, upsert, remove, get, genId, fileFor };
