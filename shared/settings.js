"use strict";
// Cai dat he thong dung chung: API key (FB/TikTok/Zalo/AI/OCR), danh sach
// du an / tay nghe / bac / to truong / nguoi gioi thieu, duong dan mau Excel.
// Luu o data/settings.json. API key duoc ma hoa nhe (khong de plaintext ro rang).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DATA_DIR, ensureDir, TEMPLATE, SUMMARY_TEMPLATE } = require("./paths");

ensureDir(DATA_DIR);
const FILE = path.join(DATA_DIR, "settings.json");

// Khoa ma hoa nhe cho API key (chong doc luot, khong phai bao mat tuyet doi)
const SCRAMBLE_KEY = crypto
  .createHash("sha256")
  .update("vincons-settings-v1-" + (process.env.COMPUTERNAME || "local"))
  .digest();

function enc(text) {
  if (!text) return "";
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", SCRAMBLE_KEY, iv);
  const e = Buffer.concat([c.update(String(text), "utf8"), c.final()]);
  return "enc:" + Buffer.concat([iv, c.getAuthTag(), e]).toString("base64");
}
function dec(blob) {
  if (!blob || !String(blob).startsWith("enc:")) return blob || "";
  try {
    const raw = Buffer.from(String(blob).slice(4), "base64");
    const iv = raw.subarray(0, 12),
      tag = raw.subarray(12, 28),
      e = raw.subarray(28);
    const d = crypto.createDecipheriv("aes-256-gcm", SCRAMBLE_KEY, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(e), d.final()]).toString("utf8");
  } catch (_) {
    return "";
  }
}

const DEFAULTS = {
  apiKeys: {
    facebook: { token: "", pageId: "", pages: [] },
    tiktok: { token: "" },
    zalo: {
      token: "", // OA access token (het han 1h -> tu refresh)
      oaId: "",
      baseUrl: "https://openapi.zalo.me",
      appId: "", // de refresh token
      appSecret: "",
      refreshToken: "", // het han 3 thang, dung 1 lan -> tu xoay
    },
    ai: {
      provider: "gemini", // gemini (free) | openai (ChatGPT) | claude (Anthropic)
      model: "gemini-2.5-flash",
      baseUrl: "", // chi can cho OpenAI tuong thich / Claude proxy
      geminiKey: "",
      openaiKey: "",
      claudeKey: "",
      key: "", // tuong thich nguoc
    },
    ocr: {
      provider: "ai", // ai (vision, khuyen nghi) | auto (ai->vizone) | vizone | google
      key: "",
      baseUrl: "https://vincons-ocr.vizone.ai/",
    },
    // Doi dia chi CCCD (cu) -> tinh/xa moi sau sap nhap 2025
    address: {
      provider: "ai", // ai (mac dinh, dung key AI) | diachi (diachi.io, can nang cap/key)
      baseUrl: "", // endpoint diachi.io neu co goi API
      key: "",
    },
  },
  lists: {
    // Du an dang hoat dong (tu du-an-dang-hoat-dong.md)
    duAn: [
      "DA Vũ Yên Hải Phòng - TĐ 01.2",
      "DA Dương Kinh Hải Phòng - TĐ 01.1",
      "DA Hạ Long Xanh Quảng Ninh - TĐ 02.1",
      "DA K02 Xuân Phương Nam Từ Liêm, Hà Nội - TĐ 02.2",
      "DA Khu đô thị thể thao Olympic 01 - TĐ 02.4",
      "DA Cổ Loa, Cầu Tứ Liên Hà Nội - TĐ 03.1",
      "DA Đan Phượng Hà Nội - TĐ 03.2",
      "DA 47 Phạm Văn Đồng Hà Nội - TĐ 03.3",
      "DA Khu đô thị thể thao Olympic 02 - TĐ 03.5",
      "DA Vinhomes Ocean Park 2 + 3 Hưng Yên - TĐ 05.1",
      "DA Mỹ Lâm - Tuyên Quang - TĐ 05.2",
      "DA PVF Hưng Yên - TĐ 05.3",
      "DA Nhà ở xã hội Hưng Yên - TĐ 05.4",
      "DA Vinhomes Hòa Long Bắc Ninh - TĐ 05.5",
      "DA 148 Giảng Võ Ba Đình, Hà Nội - TĐ 07.2",
      "DA Nhà máy Điện mặt trời Lai Châu - TĐ 07.1",
      "DA Star City Thanh Hóa - TĐ 09.1",
      "DA Vũng Áng (Cụm nhà máy xe điện) Hà Tĩnh - TĐ 09.2",
      "DA Điện mặt trời Điện Biên - TĐ 12.1A",
      "DA Sân Golf Điện Biên - TĐ 12.1B",
      "DA Khu đô thị thể thao Olympic 03 Hà Nội - TĐ 12.1C",
      "DA Cần Giờ TP Hồ Chí Minh - TĐ 04.1",
      "DA Làng Vân Đà Nẵng - TĐ 06.1",
      "DA Vinpearl Phú Quý Bình Thuận - TĐ 06.2B",
      "DA Cam Lâm Khánh Hòa - TĐ 06.2A",
      "DA Trụ sở Công an Khánh Hòa - TĐ 06.3",
      "DA Hậu Nghĩa Tây Ninh - TĐ 08.1",
      "DA Đại học Berjaya TP Hồ Chí Minh - TĐ 08.5A",
      "DA Sân Golf Củ Chi TP Hồ Chí Minh - TĐ 08.5B",
      "DA Đường sắt cao tốc Bến Thành - Cần Giờ TP Hồ Chí Minh - TĐ 11.2",
      "DA Khu đô thị Phước Vĩnh Tây Tây Ninh - TĐ 11.1",
    ],
    coSo: ["PTLLTC MB2"],
    duAnEffectiveDate: "",
    tayNghe: [], // load tu directories neu trong
    bac: ["Bậc 1", "Bậc 2", "Bậc 3", "Học việc"],
    toTruong: [],
    nguoiGioiThieu: [], // [{hoTen, maNV}]
  },
  excel: {
    templateBaoCao: TEMPLATE,
    templateCapMa: TEMPLATE,
    templateTongHop: SUMMARY_TEMPLATE,
  },
  meta: { canBoMacDinh: "" },
};

const SENSITIVE_FIELDS = new Set([
  "token",
  "key",
  "refreshToken",
  "appSecret",
  "geminiKey",
  "openaiKey",
  "claudeKey",
]);

function visitSensitive(obj, transform) {
  if (!obj || typeof obj !== "object") return;
  if (Array.isArray(obj)) {
    obj.forEach((x) => visitSensitive(x, transform));
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_FIELDS.has(k) && typeof v !== "object") {
      obj[k] = transform(v);
    } else {
      visitSensitive(v, transform);
    }
  }
}

function deepMerge(base, over) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const k of Object.keys(over || {})) {
    if (
      over[k] &&
      typeof over[k] === "object" &&
      !Array.isArray(over[k]) &&
      base[k] &&
      typeof base[k] === "object"
    ) {
      out[k] = deepMerge(base[k], over[k]);
    } else {
      out[k] = over[k];
    }
  }
  return out;
}

function cleanListText(value) {
  return String(value || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeProjectEntry(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const source = raw.split(/\t+/).map(cleanListText).filter(Boolean).join(" ");
  const plain = source
    .toLocaleLowerCase("vi-VN")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
  const hit = plain.match(
    /\b(?:tieu\s*doan|td)\s*([0-9]{1,4}(?:\.\d+)*[a-z]?)/i,
  );
  let battalion = "";
  if (hit) {
    const compact = hit[1].replace(/\s+/g, "");
    const letter = ((compact.match(/[a-z]$/i) || [""])[0] || "").toUpperCase();
    const numeric = letter ? compact.slice(0, -1) : compact;
    battalion =
      numeric.includes(".")
        ? numeric + letter
        : /^\d{3,4}$/.test(numeric)
        ? numeric.slice(0, -1) + "." + numeric.slice(-1) + letter
        : compact;
  }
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
  return battalion ? `${project} - TĐ ${battalion}` : project;
}

function normalizeProjectList(list) {
  const seen = new Set();
  const out = [];
  for (const item of Array.isArray(list) ? list : []) {
    const v = normalizeProjectEntry(item);
    const key = v.toLocaleLowerCase("vi-VN");
    if (v && !seen.has(key)) {
      seen.add(key);
      out.push(v);
    }
  }
  return out;
}

function todayDdmmyyyy() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function sameStringList(a, b) {
  const left = (Array.isArray(a) ? a : []).map(String);
  const right = (Array.isArray(b) ? b : []).map(String);
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i++) {
    if (left[i] !== right[i]) return false;
  }
  return true;
}

function load() {
  let raw = {};
  if (fs.existsSync(FILE)) {
    try {
      raw = JSON.parse(fs.readFileSync(FILE, "utf8"));
    } catch (_) {}
  }
  const s = deepMerge(DEFAULTS, raw);
  if (s.lists) s.lists.duAn = normalizeProjectList(s.lists.duAn);
  // Giai ma cac truong nhay cam de tra ve cho app dung
  visitSensitive(s.apiKeys, dec);
  return s;
}

function save(s, opts = {}) {
  // Ma hoa API key truoc khi ghi
  const previous = load();
  const clone = JSON.parse(JSON.stringify(s));
  if (clone.lists) clone.lists.duAn = normalizeProjectList(clone.lists.duAn);
  if (
    clone.lists &&
    !opts.preserveProjectEffectiveDate &&
    !sameStringList(clone.lists.duAn, previous.lists && previous.lists.duAn)
  ) {
    clone.lists.duAnEffectiveDate = todayDdmmyyyy();
  }
  visitSensitive(clone.apiKeys, (v) =>
    v && String(v).startsWith("enc:") ? v : enc(v),
  );
  fs.writeFileSync(FILE, JSON.stringify(clone, null, 2), "utf8");
  return true;
}

// Cap nhat 1 phan cau hinh (vd token Zalo sau khi refresh) ma giu nguyen phan con lai
function patch(partial) {
  const s = load();
  const merged = deepMerge(s, partial);
  return save(merged);
}

module.exports = {
  load,
  save,
  patch,
  FILE,
  DEFAULTS,
  __test: { normalizeProjectEntry, normalizeProjectList },
};
