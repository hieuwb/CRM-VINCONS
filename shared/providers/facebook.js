"use strict";
// Lay SDT tu comment Facebook va Messenger qua Graph API.
// Ho tro nhieu Page Access Token de chia tai gioi han moi Page/ngay.
const settings = require("../settings");
const phone = require("../phone");

const GRAPH = "https://graph.facebook.com/v21.0";

function encParam(v) {
  return encodeURIComponent(String(v || ""));
}

function labelOf(page) {
  return page.name || page.pageName || page.pageId || "Facebook Page";
}

function configuredPages(cfg) {
  cfg = cfg || settings.load().apiKeys.facebook;
  const pages = [];
  const seen = new Set();
  const add = (page) => {
    const token = String(page?.token || "").trim();
    const pageId = String(page?.pageId || page?.id || "").trim();
    if (!token || !pageId) return;
    const key = `${pageId}\n${token}`;
    if (seen.has(key)) return;
    seen.add(key);
    pages.push({
      pageId,
      token,
      name: String(page?.name || page?.pageName || "").trim(),
    });
  };
  if (Array.isArray(cfg.pages)) cfg.pages.forEach(add);
  if (!pages.length) add(cfg); // tuong thich cau hinh cu: { token, pageId }
  return pages;
}

function requirePages(cfg) {
  const pages = configuredPages(cfg);
  if (!pages.length) {
    throw new Error(
      "Chua co Facebook Page. Vao Cai dat > Facebook, them Page ID va Page Access Token.",
    );
  }
  return pages;
}

function pageForPost(postRef, cfg) {
  const pages = requirePages(cfg);
  const pageId =
    typeof postRef === "object" && postRef
      ? String(postRef.pageId || "").trim()
      : "";
  if (pageId) {
    const found = pages.find((p) => p.pageId === pageId);
    if (found) return found;
  }
  if (pages.length === 1) return pages[0];
  throw new Error(
    "Khong xac dinh duoc Page cua bai viet. Hay tai lai danh sach bai viet roi bam lay SDT.",
  );
}

// Bien loi Graph thanh thong bao de hieu, nhat la token het han.
function fbError(err) {
  const msg = err?.message || String(err);
  if (
    /session is invalid|logged out|expired|Error validating access token|OAuthException|code 190/i.test(
      msg,
    )
  ) {
    return new Error(
      "Token Facebook da het han/khong hop le. Vao Cai dat > Facebook, dan Page Access Token moi. Chi tiet loi: " +
        msg,
    );
  }
  return new Error("Facebook: " + msg);
}

// Lay comment cua 1 bai viet -> trich SDT.
async function commentsToPhones(postRef, cfg) {
  const postId =
    typeof postRef === "object" && postRef ? postRef.id : String(postRef || "");
  if (!postId) throw new Error("Thieu ID bai viet Facebook");
  const page = pageForPost(postRef, cfg);
  const phones = new Map();
  let url = `${GRAPH}/${encParam(postId)}/comments?fields=message,from&limit=100&access_token=${encParam(page.token)}`;
  let guard = 0;
  while (url && guard++ < 50) {
    const res = await fetch(url);
    const data = await res.json();
    if (data.error) throw fbError(data.error);
    for (const c of data.data || []) {
      for (const p of phone.extractFromText(c.message || "")) {
        if (!phones.has(p)) {
          phones.set(p, {
            phone: p,
            from: c.from?.name || "",
            message: c.message || "",
            source: "facebook:" + labelOf(page),
          });
        }
      }
    }
    url = data.paging?.next || null;
  }
  return [...phones.values()];
}

// Lay cac bai viet gan day cua tat ca Page.
async function recentPosts(cfg) {
  const pages = requirePages(cfg);
  const posts = [];
  const errors = [];
  for (const page of pages) {
    try {
      const url = `${GRAPH}/${encParam(page.pageId)}/posts?fields=message,created_time&limit=25&access_token=${encParam(page.token)}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.error) throw fbError(data.error);
      for (const p of data.data || []) {
        posts.push({
          id: p.id,
          pageId: page.pageId,
          pageName: labelOf(page),
          message: (p.message || "").slice(0, 80),
          time: p.created_time,
        });
      }
    } catch (e) {
      errors.push(`${labelOf(page)}: ${e.message}`);
    }
  }
  if (!posts.length && errors.length) throw new Error(errors.join(" | "));
  posts.sort((a, b) => String(b.time || "").localeCompare(String(a.time || "")));
  return posts;
}

// Lay SDT tu tin nhan Messenger cua tat ca Page.
async function conversationsToPhones(cfg) {
  const pages = requirePages(cfg);
  const phones = new Map();
  const errors = [];
  for (const page of pages) {
    try {
      let url = `${GRAPH}/${encParam(page.pageId)}/conversations?platform=messenger&fields=participants,messages.limit(25){message,from}&limit=50&access_token=${encParam(page.token)}`;
      let guard = 0;
      while (url && guard++ < 40) {
        const res = await fetch(url);
        const data = await res.json();
        if (data.error) throw fbError(data.error);
        for (const conv of data.data || []) {
          const who = (conv.participants?.data || []).find(
            (p) => p.id !== page.pageId,
          );
          const name = who?.name || "";
          for (const m of conv.messages?.data || []) {
            for (const p of phone.extractFromText(m.message || "")) {
              if (!phones.has(p)) {
                phones.set(p, {
                  phone: p,
                  from: name,
                  message: m.message || "",
                  source: "messenger:" + labelOf(page),
                });
              }
            }
          }
        }
        url = data.paging?.next || null;
      }
    } catch (e) {
      errors.push(`${labelOf(page)}: ${e.message}`);
    }
  }
  if (!phones.size && errors.length) throw new Error(errors.join(" | "));
  return [...phones.values()];
}

async function testConnection(cfg) {
  try {
    const pages = requirePages(cfg);
    const ok = [];
    const bad = [];
    for (const page of pages) {
      try {
        const res = await fetch(
          `${GRAPH}/me?fields=id,name&access_token=${encParam(page.token)}`,
        );
        const data = await res.json();
        if (data.error) throw fbError(data.error);
        ok.push(data.name || labelOf(page));
      } catch (e) {
        bad.push(`${labelOf(page)}: ${e.message}`);
      }
    }
    if (!ok.length) return { ok: false, message: bad.join(" | ") };
    const suffix = bad.length ? `; loi ${bad.length} Page` : "";
    return {
      ok: !bad.length,
      message: `OK ${ok.length}/${pages.length} Page: ${ok.join(", ")}${suffix}`,
    };
  } catch (e) {
    return { ok: false, message: "Loi: " + e.message };
  }
}

module.exports = {
  commentsToPhones,
  configuredPages,
  conversationsToPhones,
  recentPosts,
  testConnection,
};
