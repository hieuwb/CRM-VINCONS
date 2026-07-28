"use strict";
// Tich hop Zalo Official Account (OA).
// CACH DUNG (user da chot): tao OA, cong nhan QUAN TAM OA roi nhan tin / gui anh
// CCCD vao OA. App KEO tin nhan + anh tu OA ve qua API "conversation" (POLL,
// khong can host webhook) -> OCR + AI tao ho so. KHONG dung kieu nhom ca nhan.
//
// API dung:
//   GET  {base}/v2.0/oa/listrecentchat?data={offset,count}   header access_token
//   GET  {base}/v2.0/oa/conversation?data={user_id,offset,count}  header access_token
//   POST https://oauth.zaloapp.com/v4/oa/access_token  (refresh token, het han 1h)
// Token OA het han 1 gio -> tu refresh bang app_id + secret + refresh_token.
const settings = require("../settings");

function base(cfg) {
  return (cfg.baseUrl || "https://openapi.zalo.me").replace(/\/$/, "");
}

// Refresh access token (luu lai token + refresh_token moi vao settings)
async function refreshAccessToken(cfg) {
  cfg = cfg || settings.load().apiKeys.zalo;
  if (!cfg.appId || !cfg.appSecret || !cfg.refreshToken)
    throw new Error(
      "Thiếu App ID / App Secret / Refresh Token để làm mới (Cài đặt > Zalo)",
    );
  const res = await fetch("https://oauth.zaloapp.com/v4/oa/access_token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      secret_key: cfg.appSecret,
    },
    body: new URLSearchParams({
      app_id: cfg.appId,
      grant_type: "refresh_token",
      refresh_token: cfg.refreshToken,
    }),
  });
  const data = await res.json();
  if (!data.access_token)
    throw new Error(
      "Làm mới token thất bại: " +
        (data.error_description || data.error || JSON.stringify(data)),
    );
  // Luu token + refresh_token MOI (refresh_token dung 1 lan)
  settings.patch({
    apiKeys: {
      zalo: {
        token: data.access_token,
        refreshToken: data.refresh_token || cfg.refreshToken,
      },
    },
  });
  return data.access_token;
}

// Goi API OA co tu dong refresh khi token het han (-216/-211...)
async function callOA(path, dataObj, cfg, _retried) {
  cfg = cfg || settings.load().apiKeys.zalo;
  if (!cfg.token)
    throw new Error("Chưa có Zalo OA access token (Cài đặt > Zalo)");
  const url = `${base(cfg)}${path}?data=${encodeURIComponent(JSON.stringify(dataObj))}`;
  const res = await fetch(url, { headers: { access_token: cfg.token } });
  const data = await res.json();
  // Token het han -> refresh 1 lan roi thu lai
  if (
    data.error &&
    [-216, -211, -124].includes(data.error) &&
    !_retried &&
    cfg.refreshToken
  ) {
    const newTok = await refreshAccessToken(cfg);
    return callOA(path, dataObj, { ...cfg, token: newTok }, true);
  }
  if (data.error && data.error !== 0)
    throw new Error("Zalo OA lỗi " + data.error + ": " + (data.message || ""));
  return data;
}

// Danh sach nguoi vua nhan tin voi OA: [{userId, name, lastMessage}]
async function listRecentChat(offset = 0, count = 20, cfg) {
  const data = await callOA("/v2.0/oa/listrecentchat", { offset, count }, cfg);
  const arr = data.data || [];
  return arr.map((u) => ({
    userId: u.src_id || u.from_id || u.user_id || u.fromid,
    name: u.from_display_name || u.display_name || "",
    lastMessage: u.message || "",
    time: u.time,
  }));
}

// Lay tin nhan voi 1 user: tra { texts:[...], images:[url...], names:[...] }
async function getConversation(userId, offset = 0, count = 30, cfg) {
  const data = await callOA(
    "/v2.0/oa/conversation",
    { user_id: userId, offset, count },
    cfg,
  );
  const msgs = data.data || [];
  const texts = [];
  const images = [];
  let name = "";
  for (const m of msgs) {
    // src=1: user -> OA (cai minh can doc). src=0: OA -> user (bo qua)
    const fromUser = m.src === 1 || m.src === "1";
    if (!fromUser) continue;
    name = name || m.from_display_name || "";
    const type = (m.type || "").toLowerCase();
    if (type === "photo" || type === "image" || m.url) {
      if (m.url) images.push(m.url);
    } else if (m.message) {
      texts.push(m.message);
    }
  }
  return { userId, name, texts, images };
}

// Tai 1 anh tu URL (Zalo CDN) -> Buffer (de OCR). KHONG luu/hien thi.
async function downloadImage(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Tải ảnh Zalo lỗi HTTP " + res.status);
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}

// Kiem tra so co Zalo (chi kha dung neu OA + quyen). Mac dinh: thu cong.
async function checkHasZalo(phoneNumber, cfg) {
  cfg = cfg || settings.load().apiKeys.zalo;
  if (!cfg.token)
    return {
      phone: phoneNumber,
      hasZalo: null,
      manual: true,
      message: "Kiểm tra thủ công (Zalo không có API kết bạn cá nhân)",
    };
  try {
    const data = await callOA(
      "/v3.0/oa/user/detail",
      { user_id: phoneNumber },
      cfg,
    );
    return {
      phone: phoneNumber,
      hasZalo: !data.error,
      message: data.message || "OK",
    };
  } catch (e) {
    return {
      phone: phoneNumber,
      hasZalo: null,
      manual: true,
      message: "Giới hạn: " + e.message,
    };
  }
}

async function sendOAMessage(userId, text, cfg) {
  cfg = cfg || settings.load().apiKeys.zalo;
  if (!cfg.token) throw new Error("Chưa có Zalo OA token");
  const res = await fetch(`${base(cfg)}/v3.0/oa/message/cs`, {
    method: "POST",
    headers: { "Content-Type": "application/json", access_token: cfg.token },
    body: JSON.stringify({ recipient: { user_id: userId }, message: { text } }),
  });
  if (!res.ok) throw new Error("Zalo OA gửi lỗi HTTP " + res.status);
  return res.json();
}

async function testConnection(cfg) {
  cfg = cfg || settings.load().apiKeys.zalo;
  if (!cfg.token && !cfg.refreshToken)
    return {
      ok: false,
      message: "Chưa có OA token — chế độ thủ công vẫn dùng được",
    };
  try {
    const data = await callOA("/v2.0/oa/getoa", {}, cfg);
    return {
      ok: true,
      message: "OK — OA: " + (data.data?.name || cfg.oaId || "đã kết nối"),
    };
  } catch (e) {
    return { ok: false, message: "Lỗi: " + e.message };
  }
}

module.exports = {
  listRecentChat,
  getConversation,
  downloadImage,
  refreshAccessToken,
  checkHasZalo,
  sendOAMessage,
  testConnection,
};
