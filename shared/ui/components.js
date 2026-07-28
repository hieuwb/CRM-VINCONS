"use strict";
// Cac ham UI dung chung cho renderer (thuan trinh duyet, khong build step).
// Nap qua <script src="../shared/ui/components.js"></script> -> window.UI

(function () {
  const UI = {};

  // Tao the DOM nhanh: el('div', {class:'x'}, [child...])
  UI.el = function (tag, attrs, children) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k === "class") e.className = attrs[k];
      else if (k === "html") e.innerHTML = attrs[k];
      else if (k.startsWith("on") && typeof attrs[k] === "function")
        e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    }
    for (const c of [].concat(children || [])) {
      if (c == null) continue;
      e.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return e;
  };

  // Thong bao nhanh (toast)
  UI.toast = function (msg, type) {
    let t = document.getElementById("toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "toast";
      document.body.appendChild(t);
    }
    t.className = "show " + (type || "");
    t.textContent = msg;
    clearTimeout(UI._toastTimer);
    UI._toastTimer = setTimeout(
      () => (t.className = t.className.replace("show", "").trim()),
      3200,
    );
  };

  // Badge trang thai theo bang mau
  UI.badge = function (text, kind) {
    return UI.el("span", { class: "badge " + (kind || "muted") }, text);
  };

  UI.TONE_BY_VALUE = {
    chua_kiem_tra: "muted",
    chua: "muted",
    chua_goi: "muted",
    cho_nhap: "muted",
    khong: "err",
    khong_nghe: "warn",
    hen_lai: "info",
    doi_ngay: "warn",
    da_gui: "info",
    dang_nhap: "info",
    dang_di: "info",
    da_toi: "purple",
    co: "ok",
    da_ket_ban: "ok",
    quan_tam: "ok",
    da_ky: "ok",
    dang_lam: "ok",
    san_sang: "ok",
    luu_tam: "warn",
    can_bo_sung: "err",
    tu_choi: "err",
    missing: "err",
    received: "info",
    ocr_ok: "ok",
    ocr_err: "warn",
  };

  UI.selectTone = function (sel, kind) {
    sel.classList.add("choice-select");
    for (const k of [
      "ok",
      "info",
      "warn",
      "err",
      "muted",
      "purple",
      "pink",
      "gold",
    ]) {
      sel.classList.remove("tone-" + k);
    }
    sel.classList.add("tone-" + (kind || "muted"));
    return sel;
  };

  UI.applySelectTone = function (sel, map) {
    const pick = () => {
      const item = map && map[sel.value];
      if (Array.isArray(item)) return item[1];
      if (item && typeof item === "object") return item.kind;
      return UI.TONE_BY_VALUE[sel.value] || "muted";
    };
    UI.selectTone(sel, pick());
    sel.addEventListener("change", () => UI.selectTone(sel, pick()));
    return sel;
  };

  // Escape HTML
  UI.esc = function (s) {
    return String(s == null ? "" : s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  };

  // Dropdown tu mang gia tri
  UI.fillSelect = function (sel, values, current, placeholder) {
    sel.innerHTML = "";
    if (placeholder != null)
      sel.appendChild(UI.el("option", { value: "" }, placeholder));
    for (const v of values || []) {
      const val = typeof v === "object" ? v.value : v;
      const label = typeof v === "object" ? v.label : v;
      const kind =
        (typeof v === "object" && v.kind) || UI.TONE_BY_VALUE[val] || "";
      const attrs = kind ? { value: val, class: "tone-" + kind } : { value: val };
      const o = UI.el("option", attrs, label);
      if (val === current) o.selected = true;
      sel.appendChild(o);
    }
    return sel;
  };

  // Mo/dong modal don gian
  UI.modal = {
    open(id) {
      document.getElementById(id).classList.add("show");
    },
    close(id) {
      document.getElementById(id).classList.remove("show");
    },
  };

  // Map trang thai cap ma -> nhan + mau
  UI.CAPMA_STATUS = {
    chua_goi: ["Chưa gọi", "muted"],
    khong_nghe: ["Không nghe máy", "warn"],
    dang_di: ["Đang trên đường", "info"],
    da_toi: ["Đã tới", "ok"],
    doi_ngay: ["Dời ngày", "warn"],
    tu_choi: ["Từ chối", "err"],
    da_ky: ["Đã ký hợp đồng", "ok"],
    dang_lam: ["Đang làm", "ok"],
  };
  UI.NHAPLIEU_STATUS = {
    cho_nhap: ["Chờ nhập", "muted"],
    dang_nhap: ["Đang nhập", "info"],
    luu_tam: ["Lưu tạm", "warn"],
    can_bo_sung: ["Cần bổ sung", "err"],
    san_sang: ["Sẵn sàng xuất", "ok"],
  };
  UI.CCCD_STATUS = {
    missing: ["Thiếu", "err"],
    received: ["Đã có", "info"],
    ocr_ok: ["Đã OCR", "ok"],
    ocr_err: ["Lỗi OCR", "warn"],
  };

  window.UI = UI;
})();
