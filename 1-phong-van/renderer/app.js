"use strict";
// Renderer app Phong van. window.api + window.UI.
(function () {
  const E = (t, a, c) => UI.el(t, a, c);
  const api = window.api;

  const state = {
    phones: [],
    filter: "all",
    search: "",
    selectedIds: new Set(),
    dirtyIds: new Set(),
  };

  const ZALO = {
    chua_kiem_tra: ["Chưa KT", "muted"],
    co: ["Có Zalo", "ok"],
    khong: ["Không có", "err"],
  };
  const KETBAN = {
    chua: ["Chưa", "muted"],
    da_gui: ["Đã gửi", "info"],
    da_ket_ban: ["Đã kết bạn", "ok"],
  };
  const GOI = {
    chua_goi: ["Chưa gọi", "muted"],
    khong_nghe: ["Không nghe", "warn"],
    hen_lai: ["Hẹn lại", "info"],
    quan_tam: ["Quan tâm", "ok"],
    tu_choi: ["Từ chối", "err"],
  };

  async function init() {
    state.phones = await api.listPhones();
    render();
    wire();
  }
  async function reload() {
    state.phones = await api.listPhones();
    const ids = new Set(state.phones.map((p) => p.id));
    state.selectedIds = new Set([...state.selectedIds].filter((id) => ids.has(id)));
    state.dirtyIds = new Set([...state.dirtyIds].filter((id) => ids.has(id)));
    render();
  }

  function isPriority(p) {
    return p.goi === "chua_goi" && p.zalo === "co";
  }

  function matchFilter(p) {
    switch (state.filter) {
      case "uu_tien":
        return isPriority(p);
      case "chua_goi":
        return p.goi === "chua_goi";
      case "quan_tam":
        return p.goi === "quan_tam";
      case "cho_cccd":
        return p.goi === "quan_tam" && !p.daNhanCccd;
      case "chua_chuyen":
        return p.daNhanCccd && !p.daChuyenNhom;
      default:
        return true;
    }
  }

  function filtered() {
    const s = state.search.replace(/\D/g, "");
    let rows = state.phones.filter((p) => {
      if (!matchFilter(p)) return false;
      if (!s) return true;
      return (p.phone || "").includes(s);
    });
    rows.sort((a, b) => (isPriority(b) ? 1 : 0) - (isPriority(a) ? 1 : 0));
    return rows;
  }

  function selectCell(p, field, map) {
    const sel = E("select", { style: "padding:5px 7px" });
    for (const [val, [label, kind]] of Object.entries(map)) {
      const o = E("option", { value: val, class: "tone-" + kind }, label);
      if (p[field] === val) o.selected = true;
      sel.appendChild(o);
    }
    UI.applySelectTone(sel, map);
    sel.addEventListener("change", async () => {
      p[field] = sel.value;
      await api.savePhone(p);
      reload();
    });
    return sel;
  }

  function checkCell(p, field) {
    const chk = E("input", { type: "checkbox" });
    chk.checked = !!p[field];
    chk.addEventListener("change", async () => {
      p[field] = chk.checked;
      await api.savePhone(p);
      reload();
    });
    return E("td", { class: "center" }, chk);
  }

  function render() {
    const tbody = document.getElementById("tbody");
    tbody.innerHTML = "";
    const rows = filtered();
    const all = document.getElementById("select-all");
    if (all) {
      all.checked = !!rows.length && rows.every((p) => state.selectedIds.has(p.id));
      all.indeterminate = rows.some((p) => state.selectedIds.has(p.id)) && !all.checked;
    }
    document.getElementById("empty").style.display = state.phones.length
      ? "none"
      : "block";
    for (const p of rows) {
      const pick = E("input", { type: "checkbox", title: "Chọn số này" });
      pick.checked = state.selectedIds.has(p.id);
      pick.addEventListener("change", () => {
        if (pick.checked) state.selectedIds.add(p.id);
        else state.selectedIds.delete(p.id);
        render();
      });
      const note = E("input", {
        value: p.note || "",
        placeholder: "Ghi chú...",
        style: "width:140px",
      });
      note.addEventListener("input", () => {
        p.note = note.value;
        state.dirtyIds.add(p.id);
        updateSelectionSummary();
      });
      note.addEventListener("change", async () => {
        p.note = note.value;
        await api.savePhone(p);
        state.dirtyIds.delete(p.id);
        updateSelectionSummary();
      });
      const del = E("button", { class: "chip", title: "Xóa" }, "🗑️");
      del.addEventListener("click", async () => {
        if (!confirm("Xóa số " + p.phone + "?")) return;
        await api.removePhone(p.id);
        reload();
      });
      const tr = E("tr", isPriority(p) || state.selectedIds.has(p.id) ? { class: "selected" } : {}, [
        E("td", { class: "center" }, pick),
        E("td", {}, [
          E("b", {}, p.phone),
          isPriority(p)
            ? E(
                "span",
                { class: "badge ok", style: "margin-left:6px" },
                "ưu tiên",
              )
            : null,
        ]),
        E("td", { class: "small muted" }, p.source || "—"),
        E("td", {}, selectCell(p, "zalo", ZALO)),
        E("td", {}, selectCell(p, "ketBan", KETBAN)),
        E("td", {}, selectCell(p, "goi", GOI)),
        checkCell(p, "daNhanCccd"),
        checkCell(p, "daChuyenNhom"),
        E("td", {}, note),
        E("td", {}, del),
      ]);
      tbody.appendChild(tr);
    }
    summary();
    updateSelectionSummary();
  }

  function updateSelectionSummary() {
    const el = document.getElementById("selection-summary");
    if (el) el.textContent = `Đã chọn ${state.selectedIds.size} · Chưa lưu ${state.dirtyIds.size}`;
  }

  function summary() {
    const total = state.phones.length;
    const chuaGoi = state.phones.filter((p) => p.goi === "chua_goi").length;
    const quanTam = state.phones.filter((p) => p.goi === "quan_tam").length;
    const chuaChuyen = state.phones.filter(
      (p) => p.daNhanCccd && !p.daChuyenNhom,
    ).length;
    document.getElementById("stat-summary").textContent =
      `Tổng ${total} · Chưa gọi ${chuaGoi} · Quan tâm ${quanTam} · Chờ chuyển nhóm ${chuaChuyen}`;
  }

  function logResult(host, r) {
    host.innerHTML = "";
    host.appendChild(UI.badge(`+${r.added} số mới`, "ok"));
    host.appendChild(document.createTextNode(" "));
    host.appendChild(UI.badge(`${r.valid} hợp lệ`, "info"));
    host.appendChild(document.createTextNode(" "));
    host.appendChild(UI.badge(`${(r.invalid || []).length} sai/rác`, "warn"));
    host.appendChild(document.createTextNode(" "));
    host.appendChild(UI.badge(`${(r.duplicates || []).length} trùng`, "muted"));
  }

  // ----- Lay SDT -----
  async function fbLoad() {
    const st = document.getElementById("fb-status");
    st.textContent = "Đang tải...";
    try {
      const posts = await api.fbPosts();
      st.textContent = `${posts.length} bài viết`;
      const host = document.getElementById("fb-posts");
      const pageCount = new Set(posts.map((p) => p.pageId).filter(Boolean))
        .size;
      if (pageCount > 1) st.textContent += ` / ${pageCount} Page`;
      host.innerHTML = "";
      for (const post of posts) {
        const b = E(
          "button",
          { class: "btn secondary", style: "margin:2px" },
          "Lấy SĐT",
        );
        b.addEventListener("click", async () => {
          b.textContent = "...";
          try {
            const phones = await api.fbComments(post);
            const r = await api.importPhones(phones);
            logResult(document.getElementById("get-log"), r);
            await reload();
          } catch (e) {
            UI.toast("Lỗi FB: " + e.message, "err");
          }
          b.textContent = "Lấy SĐT";
        });
        host.appendChild(
          E("div", { class: "list-item" }, [
            post.pageName
              ? E(
                  "span",
                  { class: "badge info", style: "margin-right:6px" },
                  post.pageName,
                )
              : null,
            E(
              "span",
              { class: "small" },
              (post.message || "(không có nội dung)") + "  ",
            ),
            b,
          ]),
        );
      }
    } catch (e) {
      st.textContent =
        "Lỗi: " + e.message + " — kiểm tra API key trong Cài đặt";
    }
  }

  async function fbMessenger() {
    const st = document.getElementById("fb-status");
    st.textContent = "Đang đọc tin nhắn Messenger...";
    try {
      const phones = await api.fbConversations();
      const r = await api.importPhones(phones);
      st.textContent = `Tin nhắn: tìm thấy ${phones.length} số`;
      logResult(document.getElementById("get-log"), r);
      await reload();
    } catch (e) {
      st.textContent = "Lỗi Messenger: " + e.message;
      UI.toast("Messenger cần quyền pages_messaging — " + e.message, "err");
    }
  }

  async function tiktokExtract() {
    const text = document.getElementById("tiktok-text").value;
    const arr = await api.extractPhones(text);
    const r = await api.importPhones(arr);
    logResult(document.getElementById("get-log"), r);
    await reload();
  }

  async function manualImport() {
    const text = document.getElementById("manual-text").value;
    const list = text
      .split(/[\n,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const r = await api.importPhones(list);
    logResult(document.getElementById("get-log"), r);
    await reload();
  }

  async function syncFromSummary() {
    try {
      const r = await api.syncPhonesFromSummary();
      await reload();
      UI.toast(
        `Đồng bộ từ Tổng hợp: thêm ${r.added}, cập nhật ${r.updated}`,
        "ok",
      );
    } catch (e) {
      UI.toast("Lỗi đồng bộ Tổng hợp: " + e.message, "err");
    }
  }

  function selectedPhones() {
    return filtered().filter((p) => state.selectedIds.has(p.id));
  }

  async function writeClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = E("textarea", { style: "position:fixed;left:-9999px;top:0" }, text);
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }

  async function copySelected() {
    const rows = selectedPhones();
    if (!rows.length) return UI.toast("Chưa chọn số nào để copy", "err");
    const lines = rows.map((p) => p.phone).filter(Boolean);
    await writeClipboard(lines.join("\n"));
    UI.toast(`Đã copy ${lines.length} số`, "ok");
  }

  async function saveChanges() {
    const rows = state.phones.filter((p) => state.dirtyIds.has(p.id));
    if (!rows.length) return UI.toast("Không có thay đổi cần lưu", "info");
    for (const p of rows) await api.savePhone(p);
    state.dirtyIds.clear();
    await reload();
    UI.toast(`Đã lưu ${rows.length} dòng`, "ok");
  }

  function wire() {
    document.getElementById("search").addEventListener("input", (e) => {
      state.search = e.target.value;
      render();
    });
    document.querySelectorAll(".chip[data-filter]").forEach((c) =>
      c.addEventListener("click", () => {
        document
          .querySelectorAll(".chip[data-filter]")
          .forEach((x) => x.classList.remove("active"));
        c.classList.add("active");
        state.filter = c.dataset.filter;
        render();
      }),
    );
    document.getElementById("select-all").addEventListener("change", (e) => {
      for (const p of filtered()) {
        if (e.target.checked) state.selectedIds.add(p.id);
        else state.selectedIds.delete(p.id);
      }
      render();
    });
    document.getElementById("btn-copy-selected").addEventListener("click", copySelected);
    document.getElementById("btn-save-changes").addEventListener("click", saveChanges);
    document
      .getElementById("btn-settings")
      .addEventListener("click", () => SettingsUI.open());
    document
      .getElementById("btn-sync-summary")
      .addEventListener("click", syncFromSummary);
    document.getElementById("btn-get").addEventListener("click", () => {
      document.getElementById("get-log").innerHTML = "";
      UI.modal.open("get-modal");
    });
    document
      .getElementById("get-close")
      .addEventListener("click", () => UI.modal.close("get-modal"));
    document.getElementById("fb-load").addEventListener("click", fbLoad);
    document
      .getElementById("fb-messenger")
      .addEventListener("click", fbMessenger);
    document
      .getElementById("tiktok-extract")
      .addEventListener("click", tiktokExtract);
    document
      .getElementById("manual-import")
      .addEventListener("click", manualImport);
  }

  init().catch((e) => {
    document.body.innerHTML =
      '<pre style="padding:20px;color:#c62828">Lỗi khởi động: ' +
      UI.esc(e.stack || e.message) +
      "</pre>";
  });
})();
