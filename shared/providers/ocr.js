"use strict";
// OCR CCCD — doc anh (buffer) tra ve text + truong da tach.
// Cau hinh nha cung cap qua Cai dat: vizone (mac dinh VINCONS) | google | gemini.
// Anh duoc giai ma trong RAM va truyen vao day; KHONG luu/ hien thi anh.
const settings = require("../settings");
const { normalizeNoiCap } = require("../normalize");

// Tach truong CCCD tu text OCR tho (regex tieng Viet)
function parseCccdText(text) {
  const t = String(text || "").replace(/\r/g, "");
  const out = {};
  let m;
  if (
    (m = t.match(/(?:Số|So|No)[^\d]{0,8}(\d{9,12})/i)) ||
    (m = t.match(/\b(\d{12})\b/))
  )
    out.cccd = m[1];
  if ((m = t.match(/(?:Họ và tên|Full name|Họ tên)[:\s]*([A-ZÀ-Ỹ][^\n]+)/i)))
    out.hoTen = m[1].trim();
  if ((m = t.match(/(?:Ngày sinh|Date of birth|Sinh)[:\s]*([\d./-]{8,10})/i)))
    out.ngaySinh = normDate(m[1]);
  if ((m = t.match(/(?:Giới tính|Sex)[:\s]*(Nam|Nữ|Male|Female)/i)))
    out.gioiTinh = /n[uữ]|female/i.test(m[1]) ? "Nữ" : "Nam";
  if ((m = t.match(/(?:Quốc tịch|Nationality)[:\s]*([^\n]+)/i)))
    out.quocTich = m[1].trim();
  if ((m = t.match(/(?:Quê quán|Place of origin)[:\s]*([^\n]+)/i)))
    out.queQuan = m[1].trim();
  if (
    (m = t.match(
      /(?:Nơi thường trú|Place of residence|Thường trú)[:\s]*([^\n]+(?:\n[^\n]+)?)/i,
    ))
  )
    out.thuongTru = m[1].replace(/\n/g, " ").trim();
  if ((m = t.match(/(?:Có giá trị đến|Date of expiry)[:\s]*([\d./-]{8,10})/i)))
    out.giaTriDen = normDate(m[1]);
  // Ngay cap (mat sau)
  if (
    (m = t.match(
      /(?:Ngày[,\s]*tháng[,\s]*năm|Date)[^\d]{0,12}(\d{1,2})[./-](\d{1,2})[./-](\d{4})/i,
    ))
  )
    out.ngayCap = `${pad(m[1])}.${pad(m[2])}.${m[3]}`;
  // Noi cap (mat sau): viet tat "Cuc CS QLHC ve TTXH" hoac viet day du.
  const issuerLine =
    t.match(/(?:Nơi cấp|Noi cap|Issued by|Place of issue)[:\s]*([^\n]+)/i) ||
    t.match(/(Cục[^\n]*(?:TTXH|trật tự xã hội))/i) ||
    t.match(/(Cuc[^\n]*(?:TTXH|trat tu xa hoi))/i);
  const issuer = normalizeNoiCap(issuerLine ? issuerLine[1] : t);
  if (issuer === "Cục CS QLHC về TTXH" || issuer === "Bộ Công An")
    out.noiCap = issuer;
  return out;
}
function pad(n) {
  return String(n).padStart(2, "0");
}
function normDate(s) {
  const m = String(s).match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  return m ? `${pad(m[1])}.${pad(m[2])}.${m[3]}` : String(s).trim();
}

// Goi OCR theo nha cung cap cau hinh.
//  - "ai"   : dung AI vision (Gemini/OpenAI/Claude theo Cai dat AI) — ON DINH, khuyen nghi
//  - "auto" : thu AI vision truoc, loi thi fallback vizone
//  - "vizone"/"google"/"gemini" : nhu cu
async function recognize(imageBuffer, opts = {}) {
  const full = opts.config || settings.load();
  const cfg = full.apiKeys.ocr;
  const provider = (opts.provider || cfg.provider || "ai").toLowerCase();
  if (provider === "ai" || provider === "gemini") return ocrAI(imageBuffer);
  if (provider === "google") return ocrGoogle(imageBuffer, cfg);
  if (provider === "vizone") return ocrVizone(imageBuffer, cfg);
  if (provider === "auto") {
    try {
      return await ocrAI(imageBuffer);
    } catch (e) {
      return ocrVizone(imageBuffer, cfg); // du phong khi AI loi
    }
  }
  return ocrAI(imageBuffer); // mac dinh: AI vision (on dinh hon vizone)
}

// AI vision: doc anh CCCD bang nha cung cap AI da cau hinh
async function ocrAI(buf) {
  const ai = require("./ai");
  const r = await ai.extractFromImages([buf]);
  return { text: r.text, fields: r.fields, provider: "ai" };
}

// VINCONS OCR (vizone) — endpoint noi bo; payload tuy API that (cau hinh baseUrl + key)
async function ocrVizone(buf, cfg) {
  if (!cfg.baseUrl)
    throw new Error("Chưa cấu hình OCR baseUrl (Cài đặt > OCR)");
  const url = cfg.baseUrl.replace(/\/$/, "") + "/api/ocr";
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cfg.key ? { Authorization: "Bearer " + cfg.key } : {}),
    },
    body: JSON.stringify({ image: buf.toString("base64") }),
  });
  if (!res.ok) throw new Error("OCR vizone lỗi HTTP " + res.status);
  const data = await res.json();
  // Chap nhan ca dang { text } lan { fields }
  const text = data.text || data.raw || "";
  const fields = data.fields || parseCccdText(text);
  return { text, fields, provider: "vizone", raw: data };
}

// Google Cloud Vision (text detection)
async function ocrGoogle(buf, cfg) {
  if (!cfg.key) throw new Error("Chưa có Google Vision API key");
  const url = "https://vision.googleapis.com/v1/images:annotate?key=" + cfg.key;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: [
        {
          image: { content: buf.toString("base64") },
          features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error("Google Vision lỗi HTTP " + res.status);
  const data = await res.json();
  const text = data.responses?.[0]?.fullTextAnnotation?.text || "";
  return { text, fields: parseCccdText(text), provider: "google" };
}

// Kiem tra ket noi (nut "Kiem tra" trong Cai dat)
async function testConnection(cfg) {
  cfg = cfg || settings.load().apiKeys.ocr;
  const provider = (cfg.provider || "ai").toLowerCase();
  try {
    if (provider === "ai" || provider === "auto" || provider === "gemini") {
      // Dung AI da cau hinh -> kiem tra qua AI
      const ai = require("./ai");
      const r = await ai.testConnection();
      return { ok: r.ok, message: "Dùng AI vision — " + r.message };
    }
    if (provider === "vizone") {
      if (!cfg.baseUrl) return { ok: false, message: "Chưa nhập baseUrl" };
      const res = await fetch(cfg.baseUrl, { method: "GET" });
      return { ok: res.status < 500, message: "Phản hồi HTTP " + res.status };
    }
    if (provider === "google")
      return cfg.key
        ? { ok: true, message: "Đã có Google Vision key" }
        : { ok: false, message: "Thiếu API key" };
    return { ok: false, message: "Nhà cung cấp không xác định" };
  } catch (e) {
    return { ok: false, message: "Lỗi: " + e.message };
  }
}

module.exports = { recognize, parseCccdText, testConnection };
