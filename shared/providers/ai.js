"use strict";
// AI trich xuat thong tin cong nhan tu van ban + ANH (CCCD/STK).
// Ho tro 3 nha cung cap: Gemini (free tier), OpenAI (ChatGPT API), Claude (Anthropic).
// Moi nha cung cap co key rieng + chon model. Doc anh (vision) + retry vi OCR hay loi.
const settings = require("../settings");
const dirs = require("../directories");

const FIELDS_DESC = `Tra ve JSON object voi cac khoa (BO QUA khoa neu khong co trong du lieu, KHONG doan):
hoTen, ngaySinh(dd.mm.yyyy), gioiTinh(Nam/Nữ), soDienThoai(10 so), cccd(12 so),
ngayCap(dd.mm.yyyy), noiCap(co quan cap CCCD; neu doc thay "Cuc canh sat quan ly hanh chinh ve trat tu xa hoi" thi tra "Cuc CS QLHC ve TTXH"),
danToc, diaChi(dia chi thuong tru day du tren CCCD), soTaiKhoan,
tenNganHang(ten ngan hang, co the viet tat), nguoiGioiThieu, maNVGioiThieu, tayNghe,
bac(Bậc 1/2/3), luongNet(luong net VND; neu thay 14/16/19/22/26... trong khung luong thi nhan 1,000,000, vi du 19 = 19000000),
toTruong, duAn, ngayNhanViec(dd.mm.yyyy), ghiChu.
Neu anh la CCCD, lay hoTen/ngaySinh/gioiTinh/cccd/ngayCap/noiCap/danToc/diaChi tu CCCD lam nguon chuan; khong nham hoTen voi noi cap hoac dia chi.`;

const DEFAULT_MODEL = {
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  claude: "claude-haiku-4-5",
};

function keyFor(cfg) {
  const p = (cfg.provider || "gemini").toLowerCase();
  if (p === "openai") return cfg.openaiKey || cfg.key || "";
  if (p === "claude") return cfg.claudeKey || cfg.key || "";
  return cfg.geminiKey || cfg.key || "";
}
function modelFor(cfg) {
  return (
    cfg.model ||
    DEFAULT_MODEL[(cfg.provider || "gemini").toLowerCase()] ||
    "gemini-2.5-flash"
  );
}
function detectMime(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return "image/png";
  if (buf[0] === 0x47 && buf[1] === 0x49) return "image/gif";
  if (buf[0] === 0x52 && buf[1] === 0x49) return "image/webp";
  return "image/jpeg";
}

// ---- API chung (theo nha cung cap) ----
async function callText(prompt, cfg) {
  return callMulti(prompt, [], cfg);
}

// Goi AI voi prompt + N anh (vision). buffers = [Buffer,...]
async function callMulti(prompt, buffers, cfg) {
  const provider = (cfg.provider || "gemini").toLowerCase();
  const key = keyFor(cfg);
  if (!key && provider !== "openai")
    throw new Error("Chưa có API key cho " + provider + " (Cài đặt > AI)");
  if (provider === "openai") return callOpenAI(prompt, buffers, cfg, key);
  if (provider === "claude") return callClaude(prompt, buffers, cfg, key);
  return callGemini(prompt, buffers, cfg, key);
}

// Retry (OCR/AI hay loi tam thoi) — thu lai 3 lan, KHONG retry 4xx
async function withRetry(fn, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if (/HTTP 4\d\d/.test(e.message)) throw e; // loi client -> bail
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw lastErr;
}

// ---- GEMINI ----
async function callGemini(prompt, buffers, cfg, key) {
  const model = modelFor(cfg);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
  const parts = [{ text: prompt }];
  for (const b of buffers)
    parts.push({
      inline_data: { mime_type: detectMime(b), data: b.toString("base64") },
    });
  return withRetry(async () => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { temperature: 0 },
      }),
    });
    if (!res.ok)
      throw new Error(
        "Gemini HTTP " + res.status + " " + (await res.text()).slice(0, 120),
      );
    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || "";
  });
}

// ---- OPENAI (ChatGPT API, hoac endpoint tuong thich qua baseUrl) ----
async function callOpenAI(prompt, buffers, cfg, key) {
  const base = (cfg.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
  if (!key) throw new Error("Chưa có OpenAI API key (Cài đặt > AI)");
  const content = [{ type: "text", text: prompt }];
  for (const b of buffers)
    content.push({
      type: "image_url",
      image_url: {
        url: `data:${detectMime(b)};base64,${b.toString("base64")}`,
      },
    });
  return withRetry(async () => {
    const res = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
      },
      body: JSON.stringify({
        model: modelFor(cfg),
        messages: [{ role: "user", content }],
        temperature: 0,
      }),
    });
    if (!res.ok)
      throw new Error(
        "OpenAI HTTP " + res.status + " " + (await res.text()).slice(0, 120),
      );
    const data = await res.json();
    return data.choices?.[0]?.message?.content || "";
  });
}

// ---- CLAUDE (Anthropic Messages API) ----
async function callClaude(prompt, buffers, cfg, key) {
  const base = (cfg.baseUrl || "https://api.anthropic.com/v1").replace(
    /\/$/,
    "",
  );
  const content = [];
  for (const b of buffers)
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: detectMime(b),
        data: b.toString("base64"),
      },
    });
  content.push({ type: "text", text: prompt });
  return withRetry(async () => {
    const res = await fetch(base + "/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: modelFor(cfg),
        max_tokens: 1500,
        messages: [{ role: "user", content }],
      }),
    });
    if (!res.ok)
      throw new Error(
        "Claude HTTP " + res.status + " " + (await res.text()).slice(0, 120),
      );
    const data = await res.json();
    return (data.content || []).map((c) => c.text || "").join("") || "";
  });
}

// ---- Trich xuat ----
function buildPrompt(text) {
  return `Ban la tro ly nhap lieu tuyen dung cong nhan xay dung. Du lieu co the lon xon, viet tat, sai chinh ta, nhieu tin nhan roi. ${FIELDS_DESC}
Chi tra JSON, khong giai thich.
--- NOI DUNG ---
${text}`;
}

async function extractFromText(text, cfg) {
  cfg = cfg || settings.load().apiKeys.ai;
  const raw = await callText(buildPrompt(text), cfg);
  return normalizeFields(parseJson(raw));
}

// Doc 1 hoac NHIEU anh cung luc (CCCD truoc/sau + STK) -> fields
async function extractFromImages(buffers, cfg) {
  cfg = cfg || settings.load().apiKeys.ai;
  const prompt = `Doc cac anh sau (co the gom CCCD mat truoc, mat sau, va anh chup so tai khoan ngan hang). Trich xuat thong tin. ${FIELDS_DESC} Chi tra JSON.`;
  const raw = await callMulti(prompt, [].concat(buffers), cfg);
  return {
    text: raw,
    fields: normalizeFields(parseJson(raw)),
    provider: cfg.provider,
  };
}
async function extractFromImage(buf, cfg) {
  return extractFromImages([buf], cfg);
}

function parseJson(s) {
  if (!s) return {};
  const m = String(s).match(/\{[\s\S]*\}/);
  try {
    return JSON.parse(m ? m[0] : s);
  } catch (_) {
    return {};
  }
}

async function rawJson(prompt, cfg) {
  cfg = cfg || settings.load().apiKeys.ai;
  return parseJson(await callText(prompt, cfg));
}

function normalizeFields(f) {
  const out = {};
  const copy = [
    "hoTen",
    "ngaySinh",
    "gioiTinh",
    "soDienThoai",
    "cccd",
    "ngayCap",
    "noiCap",
    "danToc",
    "soTaiKhoan",
    "tenNganHang",
    "nguoiGioiThieu",
    "maNVGioiThieu",
    "tayNghe",
    "toTruong",
    "duAn",
    "ghiChu",
    "luongNet",
  ];
  for (const k of copy) if (f[k]) out[k] = String(f[k]).trim();
  if (f.bac) out.bacLuong = String(f.bac).trim();
  if (f.ngayNhanViec) out.ngayDuKienDen = String(f.ngayNhanViec).trim();
  if (f.soDienThoai) out.soDienThoai = String(f.soDienThoai).replace(/\D/g, "");
  if (f.diaChi) {
    out._diaChiRaw = String(f.diaChi).trim();
    out.ttru = matchAddress(f.diaChi);
  }
  return out;
}

function matchAddress(s) {
  s = String(s || "").toLowerCase();
  const res = {
    country: "Việt Nam",
    tinh: "",
    huyen: "",
    xa: "",
    chiTiet: String(s),
  };
  for (const p of dirs.provinces()) {
    const pname = p.name.toLowerCase().replace(/^(tỉnh|thành phố)\s+/, "");
    if (s.includes(pname)) {
      res.tinh = p.display;
      for (const w of dirs.wardsOf(p.code)) {
        const wname = w.name
          .toLowerCase()
          .replace(/^(xã|phường|thị trấn)\s+/, "");
        if (wname.length > 2 && s.includes(wname)) {
          res.xa = w.display;
          break;
        }
      }
      break;
    }
  }
  return res;
}

async function testConnection(cfg) {
  cfg = cfg || settings.load().apiKeys.ai;
  try {
    const out = await extractFromText("Nguyễn Văn A, sđt 0901234567", cfg);
    return {
      ok: !!out,
      message:
        "OK — " +
        (cfg.provider || "gemini") +
        " (" +
        modelFor(cfg) +
        ") trả lời được",
    };
  } catch (e) {
    return { ok: false, message: "Lỗi: " + e.message };
  }
}

module.exports = {
  extractFromText,
  extractFromImages,
  extractFromImage,
  rawJson,
  testConnection,
  matchAddress,
  keyFor,
  modelFor,
};
