"use strict";
// Lop Electron dung chung cho ca 3 app: tao cua so + dang ky IPC handler
// (cai dat, danh muc, ho so, Excel, OCR/AI, SDT, nha cung cap...).
// Moi app goi: registerCommonIpc({app, ipcMain, dialog, shell, getWin})
const path = require("path");
const fs = require("fs");
const S = require("../index");

function createWindow(BrowserWindow, opts = {}) {
  const win = new BrowserWindow({
    width: opts.width || 1280,
    height: opts.height || 820,
    title: opts.title || "VINCONS",
    autoHideMenuBar: true,
    webPreferences: {
      preload: opts.preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // cho phep preload require module local (../shared/...)
    },
  });
  win.loadFile(opts.indexHtml);
  if (opts.dev) win.webContents.openDevTools({ mode: "detach" });
  return win;
}

// Gop field do AI/OCR tra ve vao ho so (chi dien o trong, khong ghi de)
function applyFields(w, f) {
  if (!f) return w;
  for (const k of Object.keys(f)) {
    if (k.startsWith("_")) continue;
    if (k === "ttru" && f.ttru) {
      w.ttru = Object.assign(w.ttru || {}, f.ttru);
    } else if (f[k] && !w[k]) {
      w[k] = f[k];
    }
  }
  if (f._diaChiRaw && !w._diaChiRaw) w._diaChiRaw = f._diaChiRaw;
  return w;
}

const CCCD_PRIORITY_FIELDS = [
  "cccd",
  "hoTen",
  "ngaySinh",
  "gioiTinh",
  "danToc",
  "ngayCap",
  "noiCap",
];

// CCCD la nguon chuan cho dinh danh: cho phep ghi de text/AI text da doc truoc.
function applyCccdFields(w, f) {
  if (!f) return w;
  for (const k of CCCD_PRIORITY_FIELDS) {
    if (f[k]) w[k] = f[k];
  }
  if (f.ttru) w.ttru = Object.assign(w.ttru || {}, f.ttru);
  const rawAddress = f._diaChiRaw || f.thuongTru;
  if (rawAddress) w._diaChiRaw = rawAddress;
  return w;
}

function addressScore(a) {
  if (!a) return 0;
  return (a.tinh ? 4 : 0) + (a.xa ? 4 : 0) + (a.chiTiet ? 1 : 0);
}

async function convertAddressTwice(oldAddress) {
  const raw = String(oldAddress || "").trim();
  if (!raw) return null;
  const first = await S.providers.address.convert(raw);
  const secondInput = [
    raw,
    first && first.tinh ? first.tinh : "",
    first && first.xa ? first.xa : "",
  ]
    .filter(Boolean)
    .join(", ");
  let second = null;
  try {
    second = await S.providers.address.convert(secondInput || raw);
  } catch (_) {
    second = null;
  }
  return addressScore(second) >= addressScore(first) ? second : first;
}

function recordDateForProject(w) {
  return String((w && (w.ngay || w.createdAt || w.updatedAt)) || "").trim();
}

function parseDateOnly(value) {
  const s = String(value || "").trim();
  const m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : 0;
}

function shouldPreserveProject(w) {
  const effective = S.settings.load().lists.duAnEffectiveDate;
  const effectiveTime = parseDateOnly(effective);
  if (!effectiveTime) return false;
  const recordTime = parseDateOnly(recordDateForProject(w));
  return !!recordTime && recordTime < effectiveTime;
}

// Chuan hoa cac field mo ho ve dung danh muc + dinh dang nhap lieu.
function normalizeWorker(w) {
  const out = S.normalize.worker(w, { preserveProject: shouldPreserveProject(w) });
  if (w && typeof w === "object") Object.assign(w, out);
  return out;
}

function upsertCandidate(app, rec) {
  const next = S.candidate.normalize(rec);
  const key = S.candidate.keyOf(next);
  const rows = S.store.readAll(app, "candidates").map((r) =>
    S.candidate.normalize(r),
  );
  if (key) {
    const hit = rows.find((r) => S.candidate.keyOf(r) === key);
    if (hit && hit.id) next.id = hit.id;
  }
  return S.store.upsert(app, "candidates", next);
}

function mergeWorkers(base, incoming) {
  const out = Object.assign({}, base || {});
  const overwriteFields = new Set([
    "ngay",
    "ngayDuKienDen",
    "ngayThucTeDen",
    "ngayDoiLai",
    "tongHopTinhTrang",
    "tinhTrangGioiThieu",
    "ghiChu",
    "maCongNhan",
    "maNV",
    "trangThaiCapMa",
    "trangThaiNhapLieu",
    "daCoMa",
    "daKyHopDong",
    "thoiGianKy",
  ]);
  for (const [k, v] of Object.entries(incoming || {})) {
    if (v == null || v === "") continue;
    if (typeof v === "object" && !Array.isArray(v)) {
      const cur = out[k] && typeof out[k] === "object" ? out[k] : {};
      out[k] = mergeWorkers(cur, v);
    } else if (!out[k] || overwriteFields.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

// Cac truong nay la ket qua xu ly o tung man hinh, khong phai du lieu ho so
// tu Nhap lieu. Dong bo khong duoc ghi de chung.
const SYNC_LOCAL_FIELDS = new Set([
  "tinhTrang",
  "tongHopTinhTrang",
  "tinhTrangGioiThieu",
  "trangThaiCapMa",
  "trangThaiNhapLieu",
  "ghiChu",
  "ghiChuCapMa",
  "thongBaoNhanViec",
  "_tongHopLockedFields",
  "daCoMa",
  "daKyHopDong",
  "thoiGianKy",
  "maCongNhan",
]);

// Dong bo ho so: lay gia tri moi nhat tu Nhap lieu cho cac truong du lieu
// (ke ca Ho ten), nhung giu nguyen trang thai/ghi chu da xu ly o dich.
function mergeSyncedWorker(base, incoming) {
  const old = base || {};
  const out = Object.assign({}, old);
  for (const [field, value] of Object.entries(incoming || {})) {
    if (SYNC_LOCAL_FIELDS.has(field) || value == null || value === "") continue;
    if (typeof value === "object" && !Array.isArray(value)) {
      out[field] = Object.assign({}, out[field] || {}, value);
    } else {
      out[field] = value;
    }
  }
  for (const field of SYNC_LOCAL_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(old, field)) out[field] = old[field];
    else delete out[field];
  }
  return out;
}

// Cac ngay thuc te co the duoc cap nhat tai Cap ma va can hien thi trong
// Tong hop. Nhung Cap ma khong duoc thay the cac thong tin nhan than da sua
// tai Nhap lieu (dac biet la Ho ten co dau).
const CAPMA_SUMMARY_OVERRIDE_FIELDS = new Set([
  "ngayThucTeDen",
  "ngayDoiLai",
]);

function mergeSummarySources(intake, capMa) {
  if (!intake) return capMa || {};
  if (!capMa) return intake;
  const out = Object.assign({}, intake);
  for (const [field, value] of Object.entries(capMa)) {
    if (SYNC_LOCAL_FIELDS.has(field) || value == null || value === "") continue;
    if (!hasValue(out[field]) || CAPMA_SUMMARY_OVERRIDE_FIELDS.has(field)) {
      out[field] =
        typeof value === "object" && !Array.isArray(value)
          ? Object.assign({}, out[field] || {}, value)
          : value;
    }
  }
  return out;
}

const SUMMARY_FINAL_FIELDS = new Set([
  "tongHopTinhTrang",
  "tinhTrangGioiThieu",
  "ghiChu",
  "thongBaoNhanViec",
  "ngayDoiLai",
  // Ngay co ma co the nhap truc tiep tai Tong hop. Neu Tong hop da co
  // gia tri thi lan dong bo sau khong duoc de Cap ma ghi de.
  "ngayCoMa",
  "trangThaiCapMa",
  "trangThaiNhapLieu",
  "daCoMa",
  "daKyHopDong",
  "thoiGianKy",
  "maCongNhan",
]);

const SUMMARY_SOURCE_FIELDS = new Set([
  "ngay",
  "maToTrinh",
  "tuyenMoi",
  "duAn",
  "coSo",
  "maNV",
  "hoTen",
  "ngaySinh",
  "gioiTinh",
  "soDienThoai",
  "chucDanh",
  "ngayDuKienDen",
  "ngayThucTeDen",
  "ngayVaoCongTy",
  "danToc",
  "cccd",
  "ngayCap",
  "noiCap",
  "soTaiKhoan",
  "tenNganHang",
  "trinhDo",
  "tayNghe",
  "bacLuong",
  "luongNet",
  "tayNghePhu",
  "bacLuongPhu",
  "toTruong",
  "nguoiGioiThieu",
  "maNVGioiThieu",
  "congTacVien",
  "canBoDanhGia",
]);

function hasValue(value) {
  return value != null && value !== "";
}

function parseDdmmyyyy(value) {
  const m = String(value || "").trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m) return 0;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime() || 0;
}

function workerFreshness(w) {
  return {
    reportDate: parseDdmmyyyy(w && w.ngay),
    updatedAt: Date.parse((w && (w.updatedAt || w.createdAt)) || "") || 0,
  };
}

function isWorkerNewer(candidate, current) {
  const next = workerFreshness(candidate);
  const old = workerFreshness(current);
  if (next.reportDate !== old.reportDate) return next.reportDate > old.reportDate;
  return next.updatedAt >= old.updatedAt;
}

function latestWorkersByKey(rows) {
  const byKey = new Map();
  for (const raw of rows || []) {
    const rec = normalizeWorker(raw);
    const key = workerKey(rec);
    if (!key) continue;
    const old = byKey.get(key);
    if (!old || isWorkerNewer(rec, old)) byKey.set(key, rec);
  }
  return [...byKey.values()];
}

function mergeSummaryWorker(base, incoming) {
  const old = base || {};
  const out = mergeSyncedWorker(old, incoming);
  for (const [field, value] of Object.entries(incoming || {})) {
    if (SUMMARY_SOURCE_FIELDS.has(field) && hasValue(value)) out[field] = value;
  }
  const lockedFields = Array.isArray(old._tongHopLockedFields)
    ? old._tongHopLockedFields
    : [];
  for (const field of lockedFields) {
    if (Object.prototype.hasOwnProperty.call(old, field)) out[field] = old[field];
  }
  if (lockedFields.length) out._tongHopLockedFields = [...new Set(lockedFields)];
  for (const field of SUMMARY_FINAL_FIELDS) {
    if (hasValue(old[field])) out[field] = old[field];
  }
  return out;
}

function workerKey(w) {
  const cccd = String((w && w.cccd) || "").replace(/\D/g, "");
  if (cccd) return "cccd:" + cccd;
  const phone = String((w && w.soDienThoai) || "").replace(/\D/g, "");
  if (phone) return "phone:" + phone;
  const ma = String((w && (w.maNV || w.maCongNhan)) || "").trim().toLowerCase();
  if (ma) return "ma:" + ma;
  return "";
}

function rememberProject(rec) {
  // Danh muc du an hien hanh chi duoc thay doi trong man hinh Cai dat.
  // Ho so cu van giu du an lich su, nhung luu/import/dong bo ho so khong duoc
  // tu dong chen du an cu tro lai danh muc dang hoat dong.
  return false;
}

function upsertWorkerByKey(app, rec) {
  const next = normalizeWorker(rec);
  rememberProject(next);
  const key = workerKey(next);
  const rows = S.store.readAll(app, "workers").map((r) => normalizeWorker(r));
  const hit = key ? rows.find((r) => workerKey(r) === key) : null;
  if (hit && hit.id) next.id = hit.id;
  return S.store.upsert(app, "workers", hit ? mergeWorkers(hit, next) : next);
}

function upsertWorkerBySync(app, rec) {
  const next = normalizeWorker(rec);
  rememberProject(next);
  const key = workerKey(next);
  const rows = S.store.readAll(app, "workers").map((r) => normalizeWorker(r));
  const hit = key ? rows.find((r) => workerKey(r) === key) : null;
  const saved = hit
    ? Object.assign(mergeSyncedWorker(hit, next), { id: hit.id })
    : next;
  return S.store.upsert(app, "workers", saved);
}

function upsertSummaryWorker(app, rec) {
  const next = normalizeWorker(rec);
  rememberProject(next);
  const key = workerKey(next);
  const rows = S.store.readAll(app, "workers").map((r) => normalizeWorker(r));
  const hit = key ? rows.find((r) => workerKey(r) === key) : null;
  if (hit && hit.id) next.id = hit.id;
  return S.store.upsert(app, "workers", hit ? mergeSummaryWorker(hit, next) : next);
}

// Tong hop la nguon uu tien cua Ngay co ma khi nguoi dung da nhap tai day.
// Chi day rieng thong tin cap ma sang kho Cap ma de tranh ghi de cac xu ly
// cuc bo khac tren man hinh Cap ma.
function syncSummaryCodeDateToCapMa(rec) {
  const next = normalizeWorker(rec);
  if (!hasValue(next.ngayCoMa)) return null;
  const key = workerKey(next);
  if (!key) return null;
  const rows = S.store.readAll("cap-ma", "workers").map((r) => normalizeWorker(r));
  const hit = rows.find((r) => workerKey(r) === key);
  const target = hit ? Object.assign({}, hit) : Object.assign({}, next);
  if (hit && hit.id) target.id = hit.id;
  target.ngayCoMa = next.ngayCoMa;
  target.daCoMa = true;
  return S.store.upsert("cap-ma", "workers", target);
}

function capMaReportDate(w) {
  return String((w && w.ngayThucTeDen) || "").trim();
}

function todayDdmmyyyy() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function prepareExportWorker(w, opts = {}) {
  const next = normalizeWorker(w);
  if (opts.kind === "capma" && !next.ngay) next.ngay = todayDdmmyyyy();
  return next;
}

function normText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

function summaryStatusToPhoneCall(value) {
  const n = normText(value);
  if (!n) return "";
  if (/goi k|khong nghe|khong goi/.test(n)) return "khong_nghe";
  if (/hen|doi ngay|doi lich/.test(n)) return "hen_lai";
  if (/tu choi|khong ky|khong lam|bo ve/.test(n)) return "tu_choi";
  if (/quan tam|dang len|da len|cho cap ma|da ky|dang lam|co ma/.test(n))
    return "quan_tam";
  return "";
}

function isSignedContract(w) {
  if (!w) return false;
  if (w.daKyHopDong || w.trangThaiCapMa === "da_ky" || w.trangThaiCapMa === "dang_lam") return true;
  const text = normText(
    [w.tongHopTinhTrang, w.tinhTrang, w.ghiChu].filter(Boolean).join(" "),
  );
  if (/khong ky|chua ky|khong lam|bo ve/.test(text)) return false;
  return /da ky|ky hd|ky hop dong|da ky hop dong/.test(text);
}

function hasWorkerCode(w) {
  return !!(w && (w.daCoMa || String(w.maCongNhan || w.maNV || "").trim()));
}

function prepareCapMaSyncRecord(raw) {
  const rec = normalizeWorker(raw);
  const statusText = normText(
    [
      rec.tongHopTinhTrang,
      rec.tinhTrang,
      rec.ghiChu,
      rec.trangThaiCapMa,
    ]
      .filter(Boolean)
      .join(" "),
  );
  if (/hen|doi ngay|doi lich/.test(statusText)) {
    rec.trangThaiCapMa = "doi_ngay";
  }
  if (rec.ngayDoiLai && !rec.ngayThucTeDen && rec.trangThaiCapMa === "doi_ngay") {
    rec.ngayThucTeDen = rec.ngayDoiLai;
  }
  return rec;
}

function syncPhonesFromSummary(app) {
  const sources =
    app === "tong-hop"
      ? S.store.readAll(app, "workers")
      : S.store.readAll("tong-hop", "workers");
  const existing = S.store.readAll("phong-van", "phones");
  const byPhone = new Map(existing.map((p) => [p.phone, p]));
  let added = 0;
  let updated = 0;
  let skipped = 0;
  for (const raw of sources) {
    const w = normalizeWorker(raw);
    const c = S.phone.classify(w.soDienThoai);
    if (!c.valid) {
      skipped++;
      continue;
    }
    const callStatus = summaryStatusToPhoneCall(
      w.tongHopTinhTrang || w.ghiChu || w.trangThaiCapMa,
    );
    const noteParts = [
      w.hoTen || "",
      w.duAn || "",
      w.ngayDuKienDen ? "NDKDDA " + w.ngayDuKienDen : "",
      w.ngayDoiLai ? "Doi lai " + w.ngayDoiLai : "",
    ].filter(Boolean);
    const old = byPhone.get(c.phone);
    if (old) {
      const next = Object.assign({}, old);
      let changed = false;
      if (w.cccd && !next.daNhanCccd) {
        next.daNhanCccd = true;
        changed = true;
      }
      if (callStatus && (!next.goi || next.goi === "chua_goi")) {
        next.goi = callStatus;
        changed = true;
      }
      const note = noteParts.join(" | ");
      if (note && !String(next.note || "").includes(note)) {
        next.note = [next.note, note].filter(Boolean).join(" | ");
        changed = true;
      }
      if (changed) {
        S.store.upsert("phong-van", "phones", next);
        updated++;
      }
      continue;
    }
    const rec = {
      phone: c.phone,
      source: "tong-hop",
      zalo: "chua_kiem_tra",
      ketBan: "chua",
      goi: callStatus || "chua_goi",
      daNhanCccd: !!w.cccd,
      daChuyenNhom: false,
      note: noteParts.join(" | "),
    };
    S.store.upsert("phong-van", "phones", rec);
    byPhone.set(c.phone, rec);
    added++;
  }
  return { added, updated, skipped, total: sources.length };
}

const SUMMARY_EXTRA_COLUMNS = [
  { header: "Tinh trang tong hop", key: "tongHopTinhTrang" },
  { header: "Ma cong nhan", key: "maCongNhan" },
  { header: "Ngay co ma", key: "ngayCoMa" },
  { header: "Ngay doi lai", key: "ngayDoiLai" },
  { header: "Ghi chu cap ma", key: "ghiChuCapMa" },
  { header: "Tinh trang gioi thieu", key: "tinhTrangGioiThieu" },
  { header: "Thong bao nhan viec", key: "thongBaoNhanViec" },
];

async function exportSummaryExcel(rows, filePath) {
  const cfg = S.settings.load();
  const template = cfg.excel.templateTongHop || cfg.excel.templateBaoCao;
  const workers = (rows || []).map((rec) => S.normalize.worker(rec));
  const result = await S.excel.exportWorkers(workers, filePath, {
    template,
    extraColumns: SUMMARY_EXTRA_COLUMNS,
  });
  return { file: filePath, count: result.count };
}

// Dang ky toan bo IPC. `app` = ten app ("phong-van"|"nhap-lieu"|"cap-ma")
function registerCommonIpc({ app, ipcMain, dialog, shell, getWin, channelPrefix = "" }) {
  const H = (channel, fn) =>
    ipcMain.handle(channelPrefix ? `${channelPrefix}:${channel}` : channel, (_e, ...args) =>
      fn(...args),
    );

  // ----- Cai dat -----
  H("settings:load", () => S.settings.load());
  H("settings:save", (s) => S.settings.save(s));
  H("settings:chooseExcelTemplate", async () => {
    const win = getWin();
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Chọn file mẫu Excel",
      properties: ["openFile"],
      filters: [{ name: "Excel", extensions: ["xlsx", "xlsm", "xls"] }],
    });
    if (canceled || !filePaths[0]) return { canceled: true };
    return { filePath: filePaths[0] };
  });

  // ----- Danh muc -----
  H("dir:provinces", () => S.directories.provinces());
  H("dir:wards", (code) => S.directories.wardsOf(code));
  H("dir:banks", () => S.directories.banks());
  H("dir:skills", () => {
    const fromSettings = S.settings.load().lists.tayNghe;
    return fromSettings && fromSettings.length
      ? fromSettings
      : S.directories.skills();
  });
  H("dir:enums", () => S.directories.enums());
  H("dir:salary", (chuc, tay, bac) => S.salary.lookup(chuc, tay, bac));
  H("dir:grades", (tay) => S.salary.gradesFor(tay));

  // ----- Nha cung cap (kiem tra ket noi) -----
  H("provider:test", async (which, cfg) => {
    const p = S.providers[which];
    if (!p || !p.testConnection)
      return { ok: false, message: "Không hỗ trợ: " + which };
    return p.testConnection(cfg);
  });

  // ----- Ho so cong nhan (kho local) -----
  H("worker:list", () =>
    S.store.readAll(app, "workers").map((rec) => normalizeWorker(rec)),
  );
  H("worker:get", (id) => {
    const rec = S.store.get(app, "workers", id);
    return rec ? normalizeWorker(rec) : null;
  });
  H("worker:save", (rec) => {
    const next = normalizeWorker(rec);
    rememberProject(next);
    const saved = S.store.upsert(app, "workers", next);
    if (app === "tong-hop") syncSummaryCodeDateToCapMa(saved);
    return saved;
  });
  H("worker:remove", (id) => S.store.remove(app, "workers", id));
  H("worker:validate", (rec) => S.worker.validate(normalizeWorker(rec)));
  H("worker:empty", () => normalizeWorker(S.worker.empty()));

  // Import Excel o Tong hop phai dung cung quy tac voi dong bo: cap nhat
  // thong tin ho so, nhung khong duoc ghi de cac trang thai da xu ly.
  H("worker:upsertByKey", (rec) =>
    app === "tong-hop" ? upsertSummaryWorker(app, rec) : upsertWorkerByKey(app, rec),
  );

  H("worker:syncFromNhapLieu", (reportDate = "all") => {
    let added = 0;
    let updated = 0;
    let skipped = 0;
    const beforeKeys = new Set(
      S.store.readAll(app, "workers").map((w) => workerKey(normalizeWorker(w))),
    );
    // Nhap lieu la nguon ho so duy nhat. Khong lay nguoc tu Tong hop de
    // tranh tinh trang cu o Tong hop quay lai ghi de du lieu Cap ma.
    const rawSources = S.store.readAll("nhap-lieu", "workers");
    const sources = latestWorkersByKey(rawSources);
    for (const raw of sources) {
      const rec = app === "cap-ma" ? prepareCapMaSyncRecord(raw) : normalizeWorker(raw);
      const recDate =
        app === "cap-ma" ? capMaReportDate(rec) : String(rec.ngay || "").trim();
      if (reportDate !== "all" && recDate !== reportDate) {
        skipped++;
        continue;
      }
      const key = workerKey(rec);
      if (!key) {
        skipped++;
        continue;
      }
      upsertWorkerBySync(app, rec);
      if (beforeKeys.has(key)) updated++;
      else {
        beforeKeys.add(key);
        added++;
      }
    }
    return { added, updated, skipped, total: sources.length, reportDate };
  });

  H("summary:syncStores", () => {
    let added = 0;
    let updated = 0;
    const beforeKeys = new Set(
      S.store.readAll(app, "workers").map((w) => workerKey(normalizeWorker(w))),
    );
    // Uu tien ban ghi moi nhat o Nhap lieu cho thong tin ung vien. Cap ma
    // chi bo sung cac du lieu co gia tri ma Nhap lieu chua co; tu do mot lan
    // sua ten co dau o Nhap lieu se luon thay the ten cu o Tong hop.
    const intakeByKey = new Map(
      latestWorkersByKey(S.store.readAll("nhap-lieu", "workers")).map((rec) => [
        workerKey(rec),
        rec,
      ]),
    );
    const capMaByKey = new Map(
      latestWorkersByKey(S.store.readAll("cap-ma", "workers")).map((rec) => [
        workerKey(rec),
        rec,
      ]),
    );
    const sourceKeys = new Set([...intakeByKey.keys(), ...capMaByKey.keys()]);
    const sources = [];
    for (const key of sourceKeys) {
      const intake = intakeByKey.get(key);
      const capMa = capMaByKey.get(key);
      // Neu co Nhap lieu, ban nay la nen. Cap ma chi cung cap cac o con
      // trong va NTTDDA, tuyet doi khong dua tinh trang sang Tong hop.
      sources.push(mergeSummarySources(intake, capMa));
    }
    for (const rec of sources) {
      const key = workerKey(normalizeWorker(rec));
      if (!key) continue;
      upsertSummaryWorker(app, rec);
      if (beforeKeys.has(key)) updated++;
      else {
        beforeKeys.add(key);
        added++;
      }
    }
    return { added, updated, total: sources.length };
  });

  H("summary:exportExcel", async (rows, opts = {}) => {
    const win = getWin();
    const suggested =
      opts.suggestedName ||
      "Tong_hop_" + new Date().toISOString().slice(0, 10) + ".xlsx";
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: "Luu file Excel tong hop",
      defaultPath: path.join(S.paths.exportDir(), suggested),
      filters: [{ name: "Excel", extensions: ["xlsx"] }],
    });
    if (canceled) return { canceled: true };
    return exportSummaryExcel(rows || [], filePath);
  });

  // ----- Bang theo doi ung vien (import Excel cu / tinh trang) -----
  H("candidate:list", () =>
    S.store.readAll(app, "candidates").map((rec) => S.candidate.normalize(rec)),
  );
  H("candidate:save", (rec) => upsertCandidate(app, rec));
  H("candidate:remove", (id) => S.store.remove(app, "candidates", id));
  H("candidate:importExcel", async () => {
    const win = getWin();
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Chon file Excel theo doi ung vien",
      properties: ["openFile"],
      filters: [{ name: "Excel", extensions: ["xlsx"] }],
    });
    if (canceled || !filePaths[0]) return { canceled: true };
    const candidates = await S.candidate.importExcel(filePaths[0]);
    let added = 0;
    let updated = 0;
    for (const c of candidates) {
      const before = !!(S.candidate.keyOf(c) &&
        S.store
          .readAll(app, "candidates")
          .some((r) => S.candidate.keyOf(r) === S.candidate.keyOf(c)));
      upsertCandidate(app, c);
      if (before) updated++;
      else added++;
    }
    return { candidates, added, updated, file: filePaths[0] };
  });

  // ----- Danh sach SDT (app phong van) -----
  H("phone:list", () => S.store.readAll(app, "phones"));
  H("phone:save", (rec) => S.store.upsert(app, "phones", rec));
  H("phone:remove", (id) => S.store.remove(app, "phones", id));
  H("phone:filter", (list) => S.phone.filterList(list));
  H("phone:extract", (text) => S.phone.extractFromText(text));
  H("phone:import", (list) => {
    // Nhap nhieu so -> loc -> luu cac so hop le chua co
    const rawList = list || [];
    const metaByPhone = new Map();
    for (const item of rawList) {
      if (!item || typeof item !== "object") continue;
      const c = S.phone.classify(item.phone);
      if (c.valid && !metaByPhone.has(c.phone)) metaByPhone.set(c.phone, item);
    }
    const { valid, invalid, duplicates } = S.phone.filterList(
      rawList.map((x) => (x && typeof x === "object" ? x.phone : x)),
    );
    const existing = new Set(
      S.store.readAll(app, "phones").map((p) => p.phone),
    );
    let added = 0;
    for (const ph of valid) {
      if (existing.has(ph)) continue;
      const meta = metaByPhone.get(ph) || {};
      S.store.upsert(app, "phones", {
        phone: ph,
        source: meta.source || "import",
        zalo: "chua_kiem_tra",
        ketBan: "chua",
        goi: "chua_goi",
        daNhanCccd: false,
        daChuyenNhom: false,
        note: meta.from ? `Tu: ${meta.from}` : "",
      });
      existing.add(ph);
      added++;
    }
    return { added, valid: valid.length, invalid, duplicates };
  });
  H("phone:syncFromSummary", () => syncPhonesFromSummary(app));

  // ----- CCCD: luu anh ma hoa + OCR (KHONG hien thi anh) -----
  H("cccd:store", async (workerId, side, base64, ext) => {
    const buf = Buffer.from(base64, "base64");
    const file = S.secure.storeImage(buf, ext || "jpg");
    const rec = S.store.get(app, "workers", workerId) || S.worker.empty();
    rec.id = workerId || rec.id;
    const slot = side === "back" ? "cccdBack" : "cccdFront";
    rec[slot] = { file, status: "received" };
    // Thu OCR ngay (giai ma trong RAM)
    let fields = null;
    try {
      const res = await S.providers.ocr.recognize(buf, {});
      fields = res.fields;
      applyCccdFields(rec, fields);
      rec[slot].status = "ocr_ok";
    } catch (e) {
      rec[slot].status = "ocr_err";
      rec[slot].ocrError = e.message;
    }
    const saved = S.store.upsert(app, "workers", normalizeWorker(rec));
    return { worker: saved, fields, status: saved[slot].status };
  });

  // OCR tu base64 (khong gan vao ho so) — tra fields de dien form
  H("cccd:ocr", async (base64) => {
    const buf = Buffer.from(base64, "base64");
    const res = await S.providers.ocr.recognize(buf, {});
    return res.fields || S.providers.ocr.parseCccdText(res.text || "");
  });

  // ----- AI trich xuat tu text (tin nhan Zalo) -----
  H("ai:extract", async (text) => S.providers.ai.extractFromText(text));

  // ----- Phan tich van ban thuan heuristic (khong can AI) -----
  H("parse:text", (text) => {
    const lists = S.settings.load().lists;
    const skills =
      lists.tayNghe && lists.tayNghe.length
        ? lists.tayNghe
        : S.directories.skills();
    return S.parse.parseText(text, { skills, projects: lists.duAn || [] });
  });

  // ----- XU LY NHAP NHANH: text + NHIEU anh -> ho so day du (chua luu) -----
  // images = [base64,...] (CCCD truoc/sau + anh STK). Ket hop AI + heuristic + OCR.
  H("intake:process", async ({ text = "", images = [] } = {}) => {
    const lists = S.settings.load().lists;
    const skills =
      lists.tayNghe && lists.tayNghe.length
        ? lists.tayNghe
        : S.directories.skills();

    const parts = S.parse.splitProfiles(text);
    if (parts.length > 1) {
      const drafts = [];
      const log = [`Tach ${parts.length} ho so bang //`];
      if (images.length) {
        log.push(
          "! Nhap nhieu ho so: anh chua tu ghep duoc theo tung nguoi, hay xu ly anh rieng tung ho so.",
        );
      }
      for (let i = 0; i < parts.length; i++) {
        const w = S.worker.empty();
        const label = `Ho so ${i + 1}`;
        applyFields(
          w,
          S.parse.parseText(parts[i], { skills, projects: lists.duAn || [] }),
        );
        log.push(`${label}: doc tin nhan bang quy tac`);
        try {
          applyFields(w, await S.providers.ai.extractFromText(parts[i]));
          log.push(`${label}: AI doc them thong tin`);
        } catch (e) {
          log.push(`${label}: AI text loi: ${e.message}`);
        }
        normalizeWorker(w);
        const addrRaw = w._diaChiRaw || "";
        if (addrRaw && !w.ttru.tinh) {
          try {
            const a = await convertAddressTwice(addrRaw);
            if (a && (a.tinh || a.xa)) w.ttru = a;
          } catch (e) {
            log.push(`${label}: doi dia chi loi: ${e.message}`);
          }
        }
        w.trangThaiNhapLieu = "luu_tam";
        drafts.push(w);
      }
      return { drafts, log };
    }

    const w = S.worker.empty();
    const log = [];

    // 1) Heuristic parse text (luon chay)
    if (text.trim()) {
      applyFields(
        w,
        S.parse.parseText(text, { skills, projects: lists.duAn || [] }),
      );
      log.push("✓ Đọc tin nhắn (quy tắc)");
    }
    // 2) AI doc text (dien them ho ten/dia chi... ma heuristic bo sot)
    if (text.trim()) {
      try {
        applyFields(w, await S.providers.ai.extractFromText(text));
        log.push("✓ AI đọc tin nhắn");
      } catch (e) {
        log.push("! AI text lỗi: " + e.message);
      }
    }
    // 3) Doc TAT CA anh cung luc bang AI vision (CCCD truoc/sau + STK)
    const buffers = images.map((b64) => Buffer.from(b64, "base64"));
    let ocrAddr = "";
    if (buffers.length) {
      try {
        const r = await S.providers.ai.extractFromImages(buffers);
        applyFields(w, r.fields);
        applyCccdFields(w, r.fields);
        if (r.fields._diaChiRaw) ocrAddr = r.fields._diaChiRaw;
        log.push(`✓ Đọc ${buffers.length} ảnh (AI vision)`);
      } catch (e) {
        log.push(
          "! Đọc ảnh lỗi: " + e.message + " — thử lại hoặc đổi nhà cung cấp AI",
        );
      }
      // Luu anh ma hoa, gan vao cccdFront/Back (toi da 2), con lai vao otherImages
      w.otherImages = [];
      buffers.forEach((buf, i) => {
        const file = S.secure.storeImage(buf, "jpg");
        if (i === 0) w.cccdFront = { file, status: "ocr_ok" };
        else if (i === 1) w.cccdBack = { file, status: "ocr_ok" };
        else w.otherImages.push({ file });
      });
    }
    // 4) Chuan hoa fuzzy (ngan hang/tay nghe/du an/bac) + tu dong luong
    normalizeWorker(w);
    // 5) Doi dia chi cu -> moi
    const addrRaw = ocrAddr || w._diaChiRaw || "";
    if (addrRaw && !w.ttru.tinh) {
      try {
        const a = await convertAddressTwice(addrRaw);
        if (a && (a.tinh || a.xa)) {
          w.ttru = a;
          log.push("✓ Đổi địa chỉ → mới" + (a.note ? " (" + a.note + ")" : ""));
        }
      } catch (e) {
        log.push("! Đổi địa chỉ lỗi: " + e.message);
      }
    }
    w.trangThaiNhapLieu = "luu_tam";
    return { draft: w, log };
  });

  // ----- Doi dia chi CCCD (cu) -> tinh/xa moi -----
  H("address:convert", async (oldAddress) => convertAddressTwice(oldAddress));

  // ----- Facebook / TikTok -----
  H("fb:posts", () => S.providers.facebook.recentPosts());
  H("fb:comments", (post) => S.providers.facebook.commentsToPhones(post));
  H("fb:conversations", () => S.providers.facebook.conversationsToPhones());
  H("tiktok:comments", (videoId) =>
    S.providers.tiktok.commentsToPhones(videoId),
  );
  H("tiktok:paste", (text) => S.providers.tiktok.phonesFromPastedText(text));

  // ----- Zalo OA -----
  H("zalo:check", (phone) => S.providers.zalo.checkHasZalo(phone));
  H("zalo:refresh", () => S.providers.zalo.refreshAccessToken());
  H("zalo:recent", (offset, count) =>
    S.providers.zalo.listRecentChat(offset, count),
  );
  // Keo 1 hoi thoai OA -> OCR anh + AI text + doi dia chi -> tra ban nhap (chua luu)
  H("zalo:ingest", async (userId) => {
    const convo = await S.providers.zalo.getConversation(userId);
    const w = S.worker.empty();
    if (convo.name && !w.hoTen) w.hoTen = convo.name;
    // 1) Heuristic parse + AI doc text
    const joined = (convo.texts || []).join("\n");
    if (joined.trim()) {
      const lists = S.settings.load().lists;
      const skills =
        lists.tayNghe && lists.tayNghe.length
          ? lists.tayNghe
          : S.directories.skills();
      applyFields(
        w,
        S.parse.parseText(joined, { skills, projects: lists.duAn || [] }),
      );
      try {
        applyFields(w, await S.providers.ai.extractFromText(joined));
      } catch (e) {
        w._aiError = e.message;
      }
    }
    // 2) OCR tung anh + luu ma hoa
    let ocrAddr = "";
    for (const url of convo.images || []) {
      try {
        const buf = await S.providers.zalo.downloadImage(url);
        let f = {};
        try {
          const res = await S.providers.ocr.recognize(buf, {});
          f = res.fields || S.providers.ocr.parseCccdText(res.text || "");
        } catch (e) {
          w._ocrError = (w._ocrError || "") + " " + e.message;
        }
        applyCccdFields(w, f);
        if ((f._diaChiRaw || f.thuongTru) && !ocrAddr) {
          ocrAddr = f._diaChiRaw || f.thuongTru;
        }
        const file = S.secure.storeImage(buf, "jpg");
        const slot =
          w.cccdFront.status === "missing" ? "cccdFront" : "cccdBack";
        w[slot] = {
          file,
          status: Object.keys(f).length ? "ocr_ok" : "received",
        };
      } catch (e) {
        w._ocrError = (w._ocrError || "") + " " + e.message;
      }
    }
    // 3) Chuan hoa fuzzy + tu dong luong
    normalizeWorker(w);
    // 4) Doi dia chi cu -> moi
    const addrRaw = ocrAddr || w._diaChiRaw || "";
    if (addrRaw && !w.ttru.tinh) {
      try {
        const a = await convertAddressTwice(addrRaw);
        if (a && (a.tinh || a.xa)) w.ttru = a;
      } catch (_) {}
    }
    w.trangThaiNhapLieu = "luu_tam";
    return {
      draft: w,
      images: (convo.images || []).length,
      texts: (convo.texts || []).length,
      name: convo.name,
    };
  });

  // ----- Excel -----
  H("excel:export", async (workers, opts) => {
    const cfg = S.settings.load();
    const def =
      opts?.kind === "capma"
        ? cfg.excel.templateCapMa
        : cfg.excel.templateBaoCao;
    const suggested =
      opts?.suggestedName ||
      (opts?.kind === "capma" ? "Trinh_cap_ma_" : "Bao_cao_tuyen_dung_") +
        new Date().toISOString().slice(0, 10) +
        ".xlsx";
    const win = getWin();
    if (opts?.autoSave) {
      const safeName = path.basename(suggested).replace(/[<>:"/\\|?*]+/g, "_");
      const filePath = path.join(S.paths.exportDir(), safeName);
      const cleanWorkers = (workers || [])
        .map((w) => prepareExportWorker(w, opts || {}))
        .filter((w) => opts?.kind !== "capma" || (isSignedContract(w) && !hasWorkerCode(w)));
      return S.excel.exportWorkers(cleanWorkers, filePath, { template: def });
    }
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: "Lưu file Excel",
      defaultPath: path.join(S.paths.exportDir(), suggested),
      filters: [{ name: "Excel", extensions: ["xlsx"] }],
    });
    if (canceled) return { canceled: true };
    const cleanWorkers = (workers || [])
      .map((w) => prepareExportWorker(w, opts || {}))
      .filter((w) => opts?.kind !== "capma" || (isSignedContract(w) && !hasWorkerCode(w)));
    const r = await S.excel.exportWorkers(cleanWorkers, filePath, {
      template: def,
    });
    return r;
  });

  H("excel:import", async () => {
    const win = getWin();
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Chọn file Excel trình tuyển dụng",
      properties: ["openFile"],
      filters: [{ name: "Excel", extensions: ["xlsx"] }],
    });
    if (canceled || !filePaths[0]) return { canceled: true };
    const workers = await S.excel.importWorkers(filePaths[0]);
    const candidates = await S.candidate.importExcel(filePaths[0]);
    return {
      workers,
      candidates,
      candidateWorkers: candidates.map((c) => S.candidate.toWorker(c)),
      file: filePaths[0],
    };
  });

  // ----- Tien ich -----
  H("shell:open", (p) => {
    if (p && fs.existsSync(p)) shell.showItemInFolder(p);
    else shell.openPath(S.paths.exportDir());
  });
  H("shell:openExportDir", () => shell.openPath(S.paths.exportDir()));
}

module.exports = {
  createWindow,
  registerCommonIpc,
  // Chi phuc vu kiem thu hoi quy dong bo, khong duoc goi tu renderer.
  __test: {
    latestWorkersByKey,
    rememberProject,
    mergeSyncedWorker,
    mergeSummaryWorker,
    mergeSummarySources,
    prepareExportWorker,
  },
};
