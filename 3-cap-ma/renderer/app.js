"use strict";
// Renderer app Cap ma. window.api + window.UI.
(function () {
  const E = (t, a, c) => UI.el(t, a, c);
  const api = window.api;
  const REPORT_DATES_KEY = "vincons.capMa.reportDates";

  const state = {
    workers: [],
    filter: "today",
    search: "",
    reportDate: todayStr(),
    customReportDates: loadCustomReportDates(),
    selectedIds: new Set(),
    dirtyIds: new Set(),
  };

  function todayStr() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
  }

  function loadCustomReportDates() {
    try {
      const rows = JSON.parse(localStorage.getItem(REPORT_DATES_KEY) || "[]");
      return Array.isArray(rows) ? rows.filter(Boolean) : [];
    } catch (_) {
      return [];
    }
  }

  function saveCustomReportDates() {
    localStorage.setItem(REPORT_DATES_KEY, JSON.stringify(state.customReportDates));
  }

  function normalizeDateInput(value) {
    const raw = String(value || "").trim();
    const m = raw.match(/^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?$/);
    if (!m) return raw;
    let day = Number(m[1]);
    let month = Number(m[2]);
    if (month > 12 && day <= 12) {
      const tmp = day;
      day = month;
      month = tmp;
    }
    const cy = new Date().getFullYear();
    let y = m[3] || String(cy);
    if (y.length === 2) y = "20" + y;
    let year = Number(y) || cy;
    if (year < cy && year >= cy - 1) year = cy;
    return `${String(day).padStart(2, "0")}.${String(month).padStart(2, "0")}.${year}`;
  }

  function dateKey(d) {
    return String(d || "").split(".").reverse().join("");
  }

  async function init() {
    state.workers = await api.listWorkers();
    renderDatePages();
    render();
    wire();
    // Cap nhat dem 24h moi 30s
    setInterval(() => render(), 30000);
  }

  async function reload() {
    state.workers = await api.listWorkers();
    const ids = new Set(state.workers.map((w) => w.id));
    state.selectedIds = new Set([...state.selectedIds].filter((id) => ids.has(id)));
    state.dirtyIds = new Set([...state.dirtyIds].filter((id) => ids.has(id)));
    renderDatePages();
    render();
  }

  function rowDate(w) {
    return (w.ngayThucTeDen || "").trim();
  }

  function isSelectedDate(w) {
    return rowDate(w) === todayStr();
  }

  function pageRows() {
    if (state.reportDate === "all") return state.workers;
    return state.workers.filter((w) => rowDate(w) === state.reportDate);
  }

  function renderDatePages() {
    const sel = document.getElementById("report-date");
    if (!sel) return;
    const dates = [...new Set([
      ...state.workers.map(rowDate).filter(Boolean),
      ...state.customReportDates,
    ])].sort(
      (a, b) => dateKey(b).localeCompare(dateKey(a)),
    );
    if (!dates.includes(todayStr())) dates.unshift(todayStr());
    if (state.reportDate !== "all" && !dates.includes(state.reportDate)) {
      state.reportDate = todayStr();
    }
    sel.innerHTML = "";
    sel.appendChild(E("option", { value: todayStr() }, "HÃ´m nay"));
    for (const d of dates.filter((d) => d !== todayStr())) {
      sel.appendChild(E("option", { value: d }, d));
    }
    sel.appendChild(E("option", { value: "all" }, "Táº¥t cáº£ ngÃ y"));
    sel.value = state.reportDate;
  }

  function createReportDate(raw) {
    const date = normalizeDateInput(raw);
    if (!/^\d{2}\.\d{2}\.\d{4}$/.test(date)) {
      UI.toast("NgÃ y khÃ´ng Ä‘Ãºng Ä‘á»‹nh dáº¡ng dd.mm.yyyy", "err");
      return;
    }
    if (!state.customReportDates.includes(date)) {
      state.customReportDates.push(date);
      saveCustomReportDates();
    }
    state.reportDate = date;
    renderDatePages();
    render();
    UI.toast("ÄÃ£ táº¡o báº£ng cáº¥p mÃ£ ngÃ y " + date, "ok");
  }

  function addReportDate() {
    const input = document.getElementById("new-report-date");
    const raw = input && input.value.trim() ? input.value.trim() : todayStr();
    createReportDate(raw);
    if (input) input.value = "";
  }

  function matchFilter(w) {
    switch (state.filter) {
      case "today":
        return state.reportDate === "all" ? rowDate(w) === todayStr() : true;
      case "doi_ngay":
        return w.trangThaiCapMa === "doi_ngay";
      case "da_ky":
        return isSignedContract(w);
      case "signed_no_code":
        return isSignedContract(w) && !hasCode(w);
      case "has_code":
        return hasCode(w);
      case "dang_lam":
        return isWorking(w);
      case "thieu":
        return w._thieu && w._thieu.length;
      default:
        return true;
    }
  }

  function norm(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/Ä‘/g, "d");
  }

  function isSignedContract(w) {
    if (!w) return false;
    if (w.daKyHopDong || w.trangThaiCapMa === "da_ky" || w.trangThaiCapMa === "dang_lam") return true;
    const text = norm([w.tongHopTinhTrang, w.tinhTrang, w.ghiChu].filter(Boolean).join(" "));
    if (/khong ky|chua ky|khong lam|bo ve/.test(text)) return false;
    return /da ky|ky hd|ky hop dong|da ky hop dong/.test(text);
  }

  function hasCode(w) {
    return !!(w && (w.daCoMa || String(w.maCongNhan || w.maNV || "").trim()));
  }

  function isWorking(w) {
    if (!w) return false;
    if (w.trangThaiCapMa === "dang_lam") return true;
    const text = norm([w.tongHopTinhTrang, w.tinhTrang, w.ghiChu, w.ghiChuCapMa].filter(Boolean).join(" "));
    return hasCode(w) && /dang lam/.test(text);
  }

  function filtered() {
    const s = state.search.toLowerCase().trim();
    let rows = pageRows().filter((w) => {
      if (!matchFilter(w)) return false;
      if (!s) return true;
      return [w.hoTen, w.soDienThoai, w.cccd].some((x) =>
        String(x || "")
          .toLowerCase()
          .includes(s),
      );
    });
    // Bao den hom nay len dau
    rows.sort((a, b) => (isSelectedDate(b) ? 1 : 0) - (isSelectedDate(a) ? 1 : 0));
    return rows;
  }

  // Dem 24h tu thoi gian ky
  function counter24h(w) {
    if (!w.thoiGianKy) return UI.badge("â€”", "muted");
    const signed = new Date(w.thoiGianKy).getTime();
    const remain = signed + 24 * 3600 * 1000 - Date.now();
    if (remain <= 0) return UI.badge("âœ“ ÄÃ£ quÃ¡ 24h", "ok");
    const h = Math.floor(remain / 3600000);
    const m = Math.floor((remain % 3600000) / 60000);
    return UI.badge(`CÃ²n ${h}h ${m}p`, h < 6 ? "warn" : "info");
  }

  function statusSelect(w) {
    const sel = E("select", { style: "padding:5px 8px" });
    for (const [val, [label, kind]] of Object.entries(UI.CAPMA_STATUS)) {
      const o = E("option", { value: val, class: "tone-" + kind }, label);
      if (w.trangThaiCapMa === val) o.selected = true;
      sel.appendChild(o);
    }
    UI.applySelectTone(sel, UI.CAPMA_STATUS);
    sel.addEventListener("change", async () => {
      w.trangThaiCapMa = sel.value;
      if (sel.value === "da_ky" || sel.value === "dang_lam") {
        w.daKyHopDong = true;
        if (!w.thoiGianKy) w.thoiGianKy = new Date().toISOString();
      }
      if (sel.value === "dang_lam") {
        w.daCoMa = true;
        if (!w.ngayCoMa) w.ngayCoMa = todayStr();
      }
      await api.saveWorker(w);
      reload();
    });
    return sel;
  }

  function render() {
    const tbody = document.getElementById("tbody");
    tbody.innerHTML = "";
    const rows = filtered();
    const all = document.getElementById("select-all");
    if (all) {
      all.checked = !!rows.length && rows.every((w) => state.selectedIds.has(w.id));
      all.indeterminate = rows.some((w) => state.selectedIds.has(w.id)) && !all.checked;
    }
    const empty = document.getElementById("empty");
    empty.style.display = rows.length ? "none" : "block";
    empty.innerHTML = state.workers.length
      ? `ChÆ°a cÃ³ há»“ sÆ¡ cho ngÃ y <b>${state.reportDate === "all" ? "táº¥t cáº£" : state.reportDate}</b>. Báº¥m <b>Äá»“ng bá»™ tá»« Nháº­p liá»‡u</b> hoáº·c <b>Import Excel</b> Ä‘á»ƒ thÃªm dá»¯ liá»‡u.`
      : "ChÆ°a cÃ³ dá»¯ liá»‡u. Báº¥m <b>Import Excel</b> Ä‘á»ƒ náº¡p file trÃ¬nh tuyá»ƒn dá»¥ng hoáº·c file theo dÃµi tÃ¬nh tráº¡ng á»©ng viÃªn.";

    for (const w of rows) {
      const pick = E("input", { type: "checkbox", title: "Chá»n dÃ²ng nÃ y" });
      pick.checked = state.selectedIds.has(w.id);
      pick.addEventListener("change", () => {
        if (pick.checked) state.selectedIds.add(w.id);
        else state.selectedIds.delete(w.id);
        render();
      });
      const maInp = E("input", {
        value: w.maCongNhan || "",
        placeholder: "Nháº­p mÃ£",
        style: "width:120px",
      });
      maInp.addEventListener("input", () => {
        w.maCongNhan = maInp.value.trim();
        if (w.maCongNhan) {
          w.daCoMa = true;
          if (!w.ngayCoMa) w.ngayCoMa = todayStr();
        }
        state.dirtyIds.add(w.id);
        updateSaveSummary();
      });
      maInp.addEventListener("change", async () => {
        w.maCongNhan = maInp.value.trim();
        if (w.maCongNhan) {
          w.daCoMa = true;
          if (!w.ngayCoMa) w.ngayCoMa = todayStr();
        }
        await api.saveWorker(w);
        state.dirtyIds.delete(w.id);
        reload();
      });
      const chk = E("input", { type: "checkbox" });
      chk.checked = !!w.daCoMa;
      chk.addEventListener("change", async () => {
        w.daCoMa = chk.checked;
        if (chk.checked && !w.ngayCoMa) w.ngayCoMa = todayStr();
        state.dirtyIds.add(w.id);
        await api.saveWorker(w);
        state.dirtyIds.delete(w.id);
        updateSaveSummary();
      });
      const ngayCoMaInp = E("input", {
        value: w.ngayCoMa || "",
        placeholder: "dd.mm.yyyy",
        title: "Ngày có mã (tự điền khi nhập/tích có mã, có thể sửa)",
        style: "width:112px",
      });
      ngayCoMaInp.addEventListener("input", () => {
        w.ngayCoMa = ngayCoMaInp.value.trim();
        state.dirtyIds.add(w.id);
        updateSaveSummary();
      });
      ngayCoMaInp.addEventListener("change", async () => {
        const next = normalizeDateInput(ngayCoMaInp.value);
        if (next && !/^\d{2}\.\d{2}\.\d{4}$/.test(next)) {
          UI.toast("Ngày có mã không đúng định dạng dd.mm.yyyy", "err");
          ngayCoMaInp.value = w.ngayCoMa || "";
          return;
        }
        ngayCoMaInp.value = next;
        w.ngayCoMa = next;
        await api.saveWorker(w);
        state.dirtyIds.delete(w.id);
        updateSaveSummary();
      });
      const noteInp = E("input", {
        value: w.ghiChuCapMa || "",
        placeholder: "Ghi chu cap ma",
        style: "width:180px",
      });
      noteInp.addEventListener("input", () => {
        w.ghiChuCapMa = noteInp.value.trim();
        state.dirtyIds.add(w.id);
        updateSaveSummary();
      });
      noteInp.addEventListener("change", async () => {
        w.ghiChuCapMa = noteInp.value.trim();
        await api.saveWorker(w);
        state.dirtyIds.delete(w.id);
        updateSaveSummary();
      });
      const thucTeInp = E("input", {
        value: w.ngayThucTeDen || "",
        placeholder: "dd.mm.yyyy",
        title: "Sá»­a ngÃ y thá»±c táº¿ Ä‘áº¿n dá»± Ã¡n",
        style: "width:112px",
      });
      thucTeInp.addEventListener("input", () => {
        w.ngayThucTeDen = thucTeInp.value.trim();
        state.dirtyIds.add(w.id);
        updateSaveSummary();
      });
      thucTeInp.addEventListener("change", async () => {
        const next = normalizeDateInput(thucTeInp.value);
        if (next && !/^\d{2}\.\d{2}\.\d{4}$/.test(next)) {
          UI.toast("NgÃ y thá»±c táº¿ Ä‘áº¿n khÃ´ng Ä‘Ãºng Ä‘á»‹nh dáº¡ng dd.mm.yyyy", "err");
          thucTeInp.value = w.ngayThucTeDen || "";
          return;
        }
        thucTeInp.value = next;
        w.ngayThucTeDen = next;
        await api.saveWorker(w);
        state.dirtyIds.delete(w.id);
        await reload();
      });

      const tr = E("tr", isSelectedDate(w) || state.selectedIds.has(w.id) ? { class: "selected" } : {}, [
        E("td", { class: "center" }, pick),
        E("td", {}, w.ngay || "—"),
        E("td", {}, E("b", {}, w.hoTen || "(chÆ°a cÃ³ tÃªn)")),
        E("td", {}, w.soDienThoai || "â€”"),
        E("td", { class: "small" }, w.duAn || "â€”"),
        E("td", {}, w.ngayDuKienDen || "â€”"),
        E("td", {}, thucTeInp),
        E("td", {}, statusSelect(w)),
        E("td", {}, counter24h(w)),
        E("td", { class: "center" }, chk),
        E("td", {}, maInp),
        E("td", {}, ngayCoMaInp),
        E("td", {}, noteInp),
        E(
          "td",
          { class: "center" },
          E("button", { class: "btn danger", "data-delete-worker": w.id }, "XÃ³a"),
        ),
      ]);
      tbody.appendChild(tr);
    }
    summary();
    updateSaveSummary();
  }

  function updateSaveSummary() {
    const el = document.getElementById("selection-summary");
    if (el) el.textContent = `ÄÃ£ chá»n ${state.selectedIds.size} Â· ChÆ°a lÆ°u ${state.dirtyIds.size}`;
  }

  function summary() {
    const rows = pageRows();
    const total = rows.length;
    const ky = rows.filter(isSignedContract).length;
    const coMa = rows.filter(hasCode).length;
    const choCap = rows.filter((w) => isSignedContract(w) && !hasCode(w)).length;
    const dangLam = rows.filter(isWorking).length;
    document.getElementById("stat-summary").textContent =
      `NgÃ y ${state.reportDate === "all" ? "táº¥t cáº£" : state.reportDate} Â· Tá»•ng ${total} Â· ÄÃ£ kÃ½ ${ky} Â· Chá» cáº¥p mÃ£ ${choCap} Â· ÄÃ£ cÃ³ mÃ£ ${coMa} Â· Äang lÃ m ${dangLam}`;
  }

  async function doImport() {
    try {
      const r = await api.importExcel();
      if (r.canceled) return;
      const rows =
        r.workers && r.workers.length ? r.workers : r.candidateWorkers || [];
      let added = 0;
      const existing = new Set(
        state.workers.map((w) => (w.cccd || "") + "|" + (w.soDienThoai || "")),
      );
      for (const w of rows) {
        const key = (w.cccd || "") + "|" + (w.soDienThoai || "");
        if (existing.has(key)) continue;
        w.trangThaiCapMa = w.trangThaiCapMa || "chua_goi";
        await api.saveWorker(w);
        existing.add(key);
        added++;
      }
      await reload();
      UI.toast(
        `ÄÃ£ import ${added} há»“ sÆ¡ má»›i (tá»•ng ${rows.length} dÃ²ng)`,
        "ok",
      );
    } catch (e) {
      UI.toast("Lá»—i import: " + e.message, "err");
    }
  }

  async function syncFromNhapLieu() {
    try {
      // Dong bo luon toan bo ho so de ban sua moi nhat o Nhap lieu (ten,
      // du an, tay nghe...) khong bi bo qua chi vi NTTDDA dang khac ngay
      // dang xem. O chon ngay chi dung de loc hien thi va xuat Excel.
      const r = await api.syncWorkersFromNhapLieu("all");
      await reload();
      UI.toast(
        `Da dong bo toan bo: them ${r.added}, cap nhat ${r.updated}. Bang dang loc NTTDDA ${state.reportDate === "all" ? "tat ca ngay" : state.reportDate}.`,
        "ok",
      );
    } catch (e) {
      UI.toast("Lá»—i Ä‘á»“ng bá»™ Nháº­p liá»‡u: " + e.message, "err");
    }
  }

  async function doExport() {
    const selectedInDate = pageRows().filter((w) => state.selectedIds.has(w.id));
    if (!selectedInDate.length) {
      return UI.toast("Chon/tich ung vien can xuat trinh cap ma truoc", "err");
    }
    const rows = selectedInDate.filter((w) => isSignedContract(w) && !hasCode(w));
    if (!rows.length)
      return UI.toast("ChÆ°a cÃ³ ngÆ°á»i kÃ½ há»£p Ä‘á»“ng nhÆ°ng chÆ°a cÃ³ mÃ£ Ä‘á»ƒ xuáº¥t trÃ¬nh cáº¥p mÃ£", "err");
    // Kiem tra thieu du lieu
    const missing = [];
    for (const w of rows) {
      const v = await api.validateWorker(w);
      w._thieu = v.warnings;
      if (v.errors.length) missing.push(w.hoTen + ": " + v.errors[0]);
    }
    if (
      missing.length &&
      !confirm(
        `CÃ³ ${missing.length} há»“ sÆ¡ lá»—i dá»¯ liá»‡u (vd: ${missing[0]}).\nVáº«n xuáº¥t?`,
      )
    ) {
      render();
      return;
    }
    try {
      const r = await api.exportExcel(rows, { kind: "capma" });
      if (r.canceled) return;
      UI.toast(`ÄÃ£ xuáº¥t ${r.count} há»“ sÆ¡ trÃ¬nh cáº¥p mÃ£`, "ok");
      api.openExport(r.outPath);
    } catch (e) {
      UI.toast("Lá»—i xuáº¥t Excel: " + e.message, "err");
    }
  }

  function selectedRows() {
    return filtered().filter((w) => state.selectedIds.has(w.id));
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
    const rows = selectedRows();
    if (!rows.length) return UI.toast("ChÆ°a chá»n dÃ²ng nÃ o Ä‘á»ƒ copy", "err");
    const headers = ["Ngay trinh TD", "Há» vÃ  tÃªn", "SÄT", "Dá»± Ã¡n", "NgÃ y dá»± kiáº¿n Ä‘áº¿n", "NgÃ y thá»±c táº¿ Ä‘áº¿n", "Tráº¡ng thÃ¡i", "ÄÃ£ cÃ³ mÃ£", "MÃ£ cÃ´ng nhÃ¢n", "NgÃ y cÃ³ mÃ£", "Ghi chÃº"];
    const lines = [
      headers.join("\t"),
      ...rows.map((w) =>
        [
          w.ngay || "",
          w.hoTen || "",
          w.soDienThoai || "",
          w.duAn || "",
          w.ngayDuKienDen || "",
          w.ngayThucTeDen || "",
          UI.CAPMA_STATUS[w.trangThaiCapMa]?.[0] || w.trangThaiCapMa || "",
          hasCode(w) ? "CÃ³" : "",
          w.maCongNhan || "",
          w.ngayCoMa || "",
          w.ghiChuCapMa || "",
        ]
          .map((v) => String(v).replace(/\r?\n/g, " ").trim())
          .join("\t"),
      ),
    ];
    await writeClipboard(lines.join("\n"));
    UI.toast(`ÄÃ£ copy ${rows.length} dÃ²ng`, "ok");
  }

  async function saveChanges() {
    const rows = state.workers.filter((w) => state.dirtyIds.has(w.id));
    if (!rows.length) return UI.toast("KhÃ´ng cÃ³ thay Ä‘á»•i cáº§n lÆ°u", "info");
    for (const w of rows) await api.saveWorker(w);
    state.dirtyIds.clear();
    await reload();
    UI.toast(`ÄÃ£ lÆ°u ${rows.length} dÃ²ng`, "ok");
  }

  async function deleteWorkers(ids) {
    const uniqueIds = [...new Set(ids)].filter((id) =>
      state.workers.some((w) => w.id === id),
    );
    if (!uniqueIds.length) return;
    for (const id of uniqueIds) {
      await api.removeWorker(id);
      state.selectedIds.delete(id);
      state.dirtyIds.delete(id);
    }
    state.workers = state.workers.filter((w) => !uniqueIds.includes(w.id));
    renderDatePages();
    render();
    UI.toast(`ÄÃ£ xÃ³a ${uniqueIds.length} dÃ²ng khá»i Cáº¥p mÃ£`, "ok");
  }

  async function deleteSelected() {
    const ids = selectedRows().map((w) => w.id);
    if (!ids.length) return UI.toast("ChÆ°a chá»n dÃ²ng nÃ o Ä‘á»ƒ xÃ³a", "err");
    if (!confirm(`XÃ³a ${ids.length} dÃ²ng Ä‘Ã£ chá»n khá»i Cáº¥p mÃ£?`)) return;
    await deleteWorkers(ids);
  }

  function wire() {
    document.getElementById("tbody").addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-delete-worker]");
      if (!btn) return;
      const id = btn.dataset.deleteWorker;
      const worker = state.workers.find((w) => w.id === id);
      const name = worker && worker.hoTen ? worker.hoTen : "dÃ²ng nÃ y";
      if (!confirm(`XÃ³a ${name} khá»i Cáº¥p mÃ£?`)) return;
      await deleteWorkers([id]);
    });
    document.getElementById("search").addEventListener("input", (e) => {
      state.search = e.target.value;
      render();
    });
    document.getElementById("report-date").addEventListener("change", (e) => {
      state.reportDate = e.target.value;
      render();
    });
    document.getElementById("select-all").addEventListener("change", (e) => {
      for (const w of filtered()) {
        if (e.target.checked) state.selectedIds.add(w.id);
        else state.selectedIds.delete(w.id);
      }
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
    document.getElementById("btn-import").addEventListener("click", doImport);
    document.getElementById("btn-export").addEventListener("click", doExport);
    document.getElementById("btn-add-report-date").addEventListener("click", addReportDate);
    document.getElementById("new-report-date").addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      addReportDate();
    });
    document.getElementById("btn-sync-nhap-lieu").addEventListener("click", syncFromNhapLieu);
    document.getElementById("btn-copy-selected").addEventListener("click", copySelected);
    document.getElementById("btn-delete-selected").addEventListener("click", deleteSelected);
    document.getElementById("btn-save-changes").addEventListener("click", saveChanges);
    document
      .getElementById("btn-settings")
      .addEventListener("click", () => SettingsUI.open());
  }

  init().catch((e) => {
    document.body.innerHTML =
      '<pre style="padding:20px;color:#c62828">Lá»—i khá»Ÿi Ä‘á»™ng: ' +
      UI.esc(e.stack || e.message) +
      "</pre>";
  });
})();
