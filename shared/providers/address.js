"use strict";
// Doi dia chi CCCD (cu, truoc sap nhap) -> tinh/xa MOI (sau 1/7/2025).
// Tra ve dung chuoi hien thi trong danh muc VINCONS (vd "12 - Tỉnh Lai Châu",
// "03637 - Xã Mường Kim") de map thang vao dropdown form.
//
// Nha cung cap (Cai dat > Đổi địa chỉ):
//   - "ai"     (mac dinh): dung AI da cau hinh, RANG BUOC theo danh muc moi -> chinh xac.
//   - "diachi" : diachi.io (can goi API/nang cap). Endpoint cau hinh o baseUrl.
const settings = require("../settings");
const dirs = require("../directories");

// Bo dau tieng Viet + chuan hoa de so khop
function norm(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(
      /\b(tinh|thanh pho|tp|huyen|quan|phuong|xa|thi tran|thi xa)\b/g,
      " ",
    )
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Map ten tinh + ten xa -> chuoi hien thi trong danh muc. Tra {tinh, xa, found}
function matchToDirectory(tinhName, xaName) {
  const out = {
    country: "Việt Nam",
    tinh: "",
    huyen: "",
    xa: "",
    found: { tinh: false, xa: false },
  };
  const tn = norm(tinhName);
  let province = null;
  if (tn) {
    province =
      dirs.provinces().find((p) => norm(p.name) === tn) ||
      dirs
        .provinces()
        .find((p) => norm(p.name).includes(tn) || tn.includes(norm(p.name)));
  }
  if (province) {
    out.tinh = province.display;
    out.found.tinh = true;
    const wn = norm(xaName);
    if (wn) {
      const wards = dirs.wardsOf(province.code);
      let w =
        wards.find((x) => norm(x.name) === wn) ||
        wards.find(
          (x) => norm(x.name).includes(wn) || wn.includes(norm(x.name)),
        );
      if (w) {
        out.xa = w.display;
        out.found.xa = true;
      }
    }
  }
  return out;
}

// Diem vao: doi 1 dia chi cu -> {country, tinh, huyen, xa, chiTiet, raw, note}
async function convert(oldAddress, opts = {}) {
  // opts.config = cau hinh address truc tiep {provider, baseUrl, key}
  const cfg = opts.config ||
    settings.load().apiKeys.address || { provider: "ai" };
  const raw = String(oldAddress || "").trim();
  if (!raw) return null;
  let pair = null;
  try {
    if ((cfg.provider || "ai") === "diachi") pair = await viaDiachi(raw, cfg);
    else pair = await viaAI(raw, opts.aiConfig);
  } catch (e) {
    pair = null; // se fallback ben duoi
  }
  // Fallback: so khop truc tiep ten cu con ton tai trong danh muc moi
  if (!pair || (!pair.tinh && !pair.xa)) {
    const guess = guessFromText(raw);
    pair = matchToDirectory(guess.tinh, guess.xa);
    pair.note = "khớp tự động (chưa chắc) — kiểm tra lại";
  }
  return {
    country: "Việt Nam",
    tinh: pair.tinh || "",
    huyen: "",
    xa: pair.xa || "",
    chiTiet: extractDetail(raw),
    raw,
    note:
      pair.note ||
      (pair.found && pair.found.xa ? "" : "chưa khớp được Xã — chọn tay"),
  };
}

// AI doi cu->moi, rang buoc tra ten tinh/xa moi roi map vao danh muc
async function viaAI(raw, aiCfg) {
  const ai = require("./ai");
  const prompt = `Đổi địa chỉ thường trú CŨ trên CCCD sau đây sang đơn vị hành chính MỚI áp dụng từ 01/07/2025 (Việt Nam bỏ cấp huyện, còn Tỉnh + Xã/Phường, 34 tỉnh thành).
Địa chỉ cũ: "${raw}"
Chỉ trả JSON: {"tinh":"<tên tỉnh/thành MỚI>","xa":"<tên xã/phường MỚI>"}. Không giải thích. Nếu không chắc xã mới, để "xa":"".`;
  const out = await ai.rawJson(prompt, aiCfg);
  if (!out || (!out.tinh && !out.xa)) return null;
  const m = matchToDirectory(out.tinh, out.xa);
  m.note = m.found.xa ? "" : "AI gợi ý tỉnh, chọn lại Xã cho chắc";
  return m;
}

// diachi.io (cau hinh endpoint khi co API/nang cap). Linh hoat nhieu dang response.
async function viaDiachi(raw, cfg) {
  if (!cfg.baseUrl)
    throw new Error("Chưa cấu hình endpoint diachi.io (Cài đặt > Đổi địa chỉ)");
  const res = await fetch(cfg.baseUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cfg.key ? { Authorization: "Bearer " + cfg.key } : {}),
    },
    body: JSON.stringify({ address: raw, q: raw }),
  });
  if (!res.ok) throw new Error("diachi.io HTTP " + res.status);
  const data = await res.json();
  const d = data.data || data.result || data;
  const tinh = d.tinh || d.province || d.new_province || d.provinceName || "";
  const xa = d.xa || d.ward || d.commune || d.new_ward || d.wardName || "";
  return matchToDirectory(tinh, xa);
}

// Doan tho tinh/xa tu chuoi (fallback offline)
function guessFromText(raw) {
  const parts = raw
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const tinh = parts[parts.length - 1] || "";
  // xa thuong la phan tu thu 2 tu cuoi (huyen o giua bi bo)
  const xa = parts.length >= 3 ? parts[parts.length - 3] : parts[0] || "";
  return { tinh, xa };
}

// Lay phan chi tiet (so nha, thon/xom) = phan dau truoc xa/huyen/tinh
function extractDetail(raw) {
  const parts = raw
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 3 ? parts.slice(0, parts.length - 3).join(", ") : "";
}

async function testConnection(cfg) {
  cfg = cfg || settings.load().apiKeys.address;
  try {
    const r = await convert("Xã Mường Kim, Huyện Than Uyên, Tỉnh Lai Châu", {
      config: cfg,
    });
    return {
      ok: !!(r && r.tinh),
      message:
        r && r.tinh
          ? "OK — ví dụ ra: " + r.tinh + (r.xa ? " / " + r.xa : "")
          : "Không khớp được",
    };
  } catch (e) {
    return { ok: false, message: "Lỗi: " + e.message };
  }
}

module.exports = { convert, matchToDirectory, testConnection };
