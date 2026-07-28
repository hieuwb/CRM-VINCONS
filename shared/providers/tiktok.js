"use strict";
// Lay SDT tu comment TikTok (qua API khi co token).
// LUU Y: TikTok khong co API doc comment cong khai mo; thuong can TikTok
// Business/Developer app + quyen. Module nay chuan bi cau truc; khi co API key
// + endpoint thuc te, dien vao baseUrl/token. Hien ho tro nhap thu cong/CSV.
const settings = require("../settings");
const phone = require("../phone");

async function commentsToPhones(videoId, cfg) {
  cfg = cfg || settings.load().apiKeys.tiktok;
  if (!cfg.token)
    throw new Error(
      "Chưa có TikTok API token (Cài đặt). Tạm thời dùng nhập thủ công/CSV.",
    );
  // Cau truc goi API (tuy endpoint thuc te cua app TikTok da duoc duyet)
  const base = (cfg.baseUrl || "https://open.tiktokapis.com/v2").replace(
    /\/$/,
    "",
  );
  const url = `${base}/video/comment/list/?video_id=${encodeURIComponent(videoId)}`;
  const res = await fetch(url, {
    headers: { Authorization: "Bearer " + cfg.token },
  });
  if (!res.ok) throw new Error("TikTok API lỗi HTTP " + res.status);
  const data = await res.json();
  const list = data.data?.comments || data.comments || [];
  const phones = new Map();
  for (const c of list) {
    for (const p of phone.extractFromText(c.text || c.comment || "")) {
      if (!phones.has(p))
        phones.set(p, {
          phone: p,
          from: c.user?.nickname || "",
          message: c.text || "",
          source: "tiktok",
        });
    }
  }
  return [...phones.values()];
}

// Trich SDT tu noi dung dan tay (export comment TikTok) — fallback luon dung duoc
function phonesFromPastedText(text) {
  return phone
    .extractFromText(text)
    .map((p) => ({ phone: p, from: "", message: "", source: "tiktok" }));
}

async function testConnection(cfg) {
  cfg = cfg || settings.load().apiKeys.tiktok;
  if (!cfg.token)
    return { ok: false, message: "Thiếu token (có thể dùng nhập thủ công)" };
  return { ok: true, message: "Đã có token (sẽ kiểm tra khi gọi API thật)" };
}

module.exports = { commentsToPhones, phonesFromPastedText, testConnection };
