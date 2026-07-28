"use strict";
// Renderer app Nhap lieu. Dung window.api (preload) + window.UI.
// Boc IIFE de bien cuc bo khong dung global `api` (preload phoi bay window.api
// la thuoc tinh non-configurable -> khong duoc khai bao lai bang const).
(function () {
  const E = (t, a, c) => UI.el(t, a, c);
  const api = window.api;
  const REPORT_DATES_KEY = "vincons.nhapLieu.reportDates";
  const WORKER_CLIPBOARD_KEY = "vincons.nhapLieu.workerClipboard";

  const state = {
    workers: [],
    current: null,
    filter: "all",
    search: "",
    reportDate: todayStr(),
    customReportDates: loadCustomReportDates(),
    dirty: false,
    candidateSearch: "",
    candidates: [],
    dir: { provinces: [], banks: [], skills: [], enums: {} },
    intake: { images: [] }, // [{base64, name}] — ho tro dan nhieu anh
  };

  function todayStr() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
  }

  function normKey(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isPhuTro(value) {
    return normKey(value).includes("phu tro");
  }

  function statusTone(value) {
    const n = normKey(value);
    if (!n) return "muted";
    if (n.includes("san sang") || n.includes("da ky") || n.includes("dang lam"))
      return "ok";
    if (n.includes("can") || n.includes("loi") || n.includes("khong"))
      return "err";
    if (n.includes("cho") || n.includes("hen") || n.includes("luu"))
      return "warn";
    return "info";
  }

  function rowDate(w) {
    return (w.ngay || "").trim() || todayStr();
  }

  function loadCustomReportDates() {
    try {
      const raw = JSON.parse(localStorage.getItem(REPORT_DATES_KEY) || "[]");
      return Array.isArray(raw) ? raw.filter(Boolean) : [];
    } catch (_) {
      return [];
    }
  }

  function saveCustomReportDates() {
    localStorage.setItem(
      REPORT_DATES_KEY,
      JSON.stringify([...new Set(state.customReportDates)].filter(Boolean)),
    );
  }

  function dateKey(d) {
    return String(d || "").split(".").reverse().join("");
  }

  async function init() {
    const [prov, banks, skills, enums, settings] = await Promise.all([
      api.provinces(),
      api.banks(),
      api.skills(),
      api.enums(),
      api.loadSettings(),
    ]);
    state.dir.provinces = prov;
    state.dir.banks = banks;
    state.dir.skills = skills;
    state.dir.enums = enums;
    state.lists = settings.lists || {};
    await reload();
    wire();
  }

  // Input co goi y (datalist): chon nhanh tu danh sach hoac go tay
  function listInput(field, options, placeholder) {
    const w = state.current;
    const val = w[field] == null ? "" : w[field];
    const id = "dl-" + field + "-" + Math.random().toString(36).slice(2, 7);
    const dl = E("datalist", { id });
    for (const o of options || []) dl.appendChild(E("option", { value: o }));
    const inp = E("input", {
      value: val,
      list: id,
      placeholder: placeholder || "",
    });
    if (field === "duAn") {
      inp.addEventListener("focus", async () => {
        try {
          const latest = await api.loadSettings();
          state.lists = latest.lists || state.lists || {};
          dl.innerHTML = "";
          for (const project of projectOptions(state.lists.duAn || [])) {
            dl.appendChild(E("option", { value: project }));
          }
        } catch (_) {}
      });
    }
    inp.addEventListener("input", () => setField(field, inp.value));
    inp.addEventListener("blur", async () => {
      const next = normalizeInputValue(field, inp.value);
      if (next !== inp.value) {
        inp.value = next;
        setField(field, next);
      }
      await saveDirtyCurrent();
    });
    const wrap = E("div", {}, [inp, dl]);
    return wrap;
  }

  function fieldValue(field) {
    return field.includes(".")
      ? field.split(".").reduce((o, k) => (o ? o[k] : ""), state.current)
      : state.current[field];
  }

  // O nhap co goi y theo chu cai. aliases dung de tim ngan hang bang ten
  // viet tat trong ngoac, nhung gia tri luu van la ten day du trong danh muc.
  function searchableDirectoryInput(
    field,
    options,
    placeholder,
    aliases,
    saveOnCommit = true,
  ) {
    const id = "dl-dir-" + field.replace(/\./g, "-") + "-" + Math.random().toString(36).slice(2, 7);
    const dl = E("datalist", { id });
    const inp = E("input", {
      value: fieldValue(field) || "",
      list: id,
      placeholder: placeholder || "Gõ để tìm...",
      autocomplete: "off",
    });
    const aliasMap = new Map();

    function fill(nextOptions, nextAliases) {
      dl.innerHTML = "";
      aliasMap.clear();
      for (const alias of nextAliases || []) {
        if (!alias || !alias.value || !alias.target) continue;
        const key = normKey(alias.value);
        if (!aliasMap.has(key)) aliasMap.set(key, alias.target);
        dl.appendChild(
          E("option", { value: alias.value, label: alias.label || alias.target }),
        );
      }
      for (const option of nextOptions || []) {
        const value = typeof option === "object" ? option.value : option;
        const label = typeof option === "object" ? option.label : option;
        if (!value) continue;
        aliasMap.set(normKey(value), value);
        dl.appendChild(E("option", { value, label: label || value }));
      }
    }

    async function commit() {
      const raw = cleanText(inp.value);
      const exact = aliasMap.get(normKey(raw));
      const value = exact || raw;
      if (value !== inp.value) inp.value = value;
      setField(field, value);
      if (saveOnCommit) await saveDirtyCurrent();
    }

    inp.addEventListener("input", () => setField(field, inp.value));
    inp.addEventListener("change", commit);
    inp.addEventListener("blur", commit);
    fill(options, aliases);
    return { wrap: E("div", {}, [inp, dl]), input: inp, fill };
  }

  function bankAliases(banks) {
    const aliases = [];
    const seen = new Set();
    for (const bank of banks || []) {
      const display = bank.display || "";
      const matches = [...String(bank.name || display).matchAll(/\(([^)]+)\)/g)];
      for (const match of matches) {
        const names = String(match[1] || "")
          .split(/\s*[-/]\s*/)
          .map((x) => cleanText(x))
          .filter((x) => x && /[a-z]/i.test(x));
        for (const name of names) {
          const key = normKey(name);
          if (!key || seen.has(key)) continue;
          seen.add(key);
          aliases.push({ value: name, target: display, label: display });
        }
      }
    }
    return aliases.sort((a, b) => a.value.localeCompare(b.value, "vi"));
  }

  async function reload() {
    state.workers = await api.listWorkers();
    renderDatePages();
    renderList();
    renderSummary();
  }

  function reportRows() {
    if (state.reportDate === "all") return state.workers;
    return state.workers.filter((w) => rowDate(w) === state.reportDate);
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

  async function readClipboard() {
    if (navigator.clipboard && navigator.clipboard.readText) {
      return navigator.clipboard.readText();
    }
    return "";
  }

  function cleanCell(value) {
    return String(value == null ? "" : value).replace(/\r?\n/g, " ").trim();
  }

  function copyPlainWorker(w) {
    return JSON.parse(JSON.stringify(w || {}));
  }

  function clipboardTargetDate() {
    return state.reportDate === "all" ? todayStr() : state.reportDate;
  }

  async function copyWorkerRows(rows, label) {
    if (!rows.length) return UI.toast("Chua co ho so de copy", "err");
    const copiedRows = rows.map(copyPlainWorker);
    localStorage.setItem(
      WORKER_CLIPBOARD_KEY,
      JSON.stringify({
        copiedAt: new Date().toISOString(),
        rows: copiedRows,
      }),
    );
    const headers = [
      "Ngay nhap",
      "Ho ten",
      "SDT",
      "CCCD",
      "Du an",
      "NDKDDA",
      "NTTDDA",
      "Tay nghe",
      "Bac",
      "Luong net",
      "Tinh trang nhap lieu",
      "Ghi chu",
    ];
    const lines = [
      headers.join("\t"),
      ...rows.map((w) =>
        [
          w.ngay || "",
          w.hoTen || "",
          w.soDienThoai ? "'" + w.soDienThoai : "",
          w.cccd ? "'" + w.cccd : "",
          w.duAn || "",
          w.ngayDuKienDen || "",
          w.ngayThucTeDen || "",
          w.tayNghe || "",
          w.bacLuong || "",
          w.luongNet || "",
          w.trangThaiNhapLieu || "",
          w.ghiChu || "",
        ]
          .map(cleanCell)
          .join("\t"),
      ),
    ];
    await writeClipboard(lines.join("\n"));
    UI.toast(`Da copy ${rows.length} ho so${label ? " " + label : ""}`, "ok");
  }

  function copyCurrent() {
    if (!state.current) return UI.toast("Chua chon ho so de copy", "err");
    return copyWorkerRows([state.current], "dang chon");
  }

  function copyReport() {
    return copyWorkerRows(filtered(), "ngay dang xem");
  }

  function workerFromClipboardTableRow(headers, cells) {
    const map = {};
    headers.forEach((header, index) => {
      map[normKey(header)] = cleanCell(cells[index] || "").replace(/^'/, "");
    });
    return {
      ngay: map["ngay nhap"] || "",
      hoTen: map["ho ten"] || "",
      soDienThoai: map["sdt"] || "",
      cccd: map["cccd"] || "",
      duAn: map["du an"] || "",
      ngayDuKienDen: map["ndkdda"] || "",
      ngayThucTeDen: map["nttdda"] || "",
      tayNghe: map["tay nghe"] || "",
      bacLuong: map["bac"] || "",
      luongNet: map["luong net"] || "",
      trangThaiNhapLieu: map["tinh trang nhap lieu"] || "luu_tam",
      ghiChu: map["ghi chu"] || "",
    };
  }

  function parseClipboardWorkerTable(text) {
    const lines = String(text || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length < 2 || !lines[0].includes("\t")) return [];
    const headers = lines[0].split("\t");
    if (!headers.some((h) => normKey(h) === "ho ten")) return [];
    return lines
      .slice(1)
      .map((line) => workerFromClipboardTableRow(headers, line.split("\t")))
      .filter((w) => w.hoTen || w.soDienThoai || w.cccd);
  }

  async function pastedWorkerRows() {
    try {
      const stored = JSON.parse(localStorage.getItem(WORKER_CLIPBOARD_KEY) || "{}");
      if (Array.isArray(stored.rows) && stored.rows.length) {
        return stored.rows.map(copyPlainWorker);
      }
    } catch (_) {}
    const text = await readClipboard();
    return parseClipboardWorkerTable(text);
  }

  function preparePastedWorker(w, targetDate) {
    const next = copyPlainWorker(w);
    delete next.id;
    delete next.createdAt;
    delete next.updatedAt;
    next.ngay = targetDate;
    next.trangThaiNhapLieu = next.trangThaiNhapLieu || "luu_tam";
    return next;
  }

  async function pasteWorkersToCurrentDate() {
    const rows = await pastedWorkerRows();
    if (!rows.length) {
      return UI.toast("Chua co ho so da copy de dan", "err");
    }
    const targetDate = clipboardTargetDate();
    if (!state.customReportDates.includes(targetDate) && targetDate !== todayStr()) {
      state.customReportDates.push(targetDate);
      saveCustomReportDates();
    }
    const saved = [];
    for (const row of rows) {
      saved.push(await api.saveWorker(preparePastedWorker(row, targetDate)));
    }
    state.reportDate = targetDate;
    await reload();
    if (saved[0]?.id) selectWorker(saved[0].id);
    UI.toast(`Da dan ${saved.length} ho so sang ngay ${targetDate}`, "ok");
  }

  function renderDatePages() {
    const sel = document.getElementById("report-date");
    if (!sel) return;
    const dates = [
      ...new Set([
        ...state.workers.map(rowDate).filter(Boolean),
        ...state.customReportDates,
      ]),
    ].sort((a, b) => dateKey(b).localeCompare(dateKey(a)));
    if (!dates.includes(todayStr())) dates.unshift(todayStr());
    if (state.reportDate !== "all" && !dates.includes(state.reportDate)) {
      state.reportDate = todayStr();
    }
    sel.innerHTML = "";
    sel.appendChild(E("option", { value: todayStr() }, "Hôm nay"));
    for (const d of dates.filter((d) => d !== todayStr())) {
      sel.appendChild(E("option", { value: d }, d));
    }
    sel.appendChild(E("option", { value: "all" }, "Tất cả ngày"));
    sel.value = state.reportDate;
  }

  function clearCurrentForm() {
    state.current = null;
    const form = document.getElementById("form-wrap");
    const empty = document.getElementById("form-empty");
    if (form) form.style.display = "none";
    if (empty) empty.style.display = "block";
  }

  function createReportDate(raw) {
    const date = normalizeDateInput(raw);
    if (!/^\d{2}\.\d{2}\.\d{4}$/.test(date)) {
      UI.toast("Ngày không đúng định dạng dd.mm.yyyy", "err");
      return;
    }
    if (!state.customReportDates.includes(date)) {
      state.customReportDates.push(date);
      saveCustomReportDates();
    }
    state.reportDate = date;
    clearCurrentForm();
    renderDatePages();
    renderList();
    renderSummary();
    UI.toast("Đã tạo bảng nhập liệu ngày " + date, "ok");
  }

  function addReportDate() {
    const input = document.getElementById("new-report-date");
    const raw = input && input.value.trim() ? input.value.trim() : todayStr();
    createReportDate(raw);
    if (input) input.value = "";
  }

  function renderSummary() {
    const c = { cho_nhap: 0, luu_tam: 0, can_bo_sung: 0, san_sang: 0 };
    const rows = reportRows();
    for (const w of rows)
      c[w.trangThaiNhapLieu] = (c[w.trangThaiNhapLieu] || 0) + 1;
    document.getElementById("stat-summary").textContent =
      `Ngày ${state.reportDate === "all" ? "tất cả" : state.reportDate} · Tổng ${rows.length} · Sẵn sàng ${c.san_sang || 0} · Cần bổ sung ${c.can_bo_sung || 0}`;
  }

  async function loadCandidates() {
    state.candidates = await api.listCandidates();
    renderCandidates();
  }

  function filteredCandidates() {
    const s = state.candidateSearch.toLowerCase().trim();
    if (!s) return state.candidates;
    return state.candidates.filter((c) =>
      [
        c.stt,
        c.duAn,
        c.maNV,
        c.hoTen,
        c.chucDanh,
        c.cccd,
        c.soDienThoai,
        c.tinhTrang,
        c.canBoPTLLTC,
      ].some((x) =>
        String(x || "")
          .toLowerCase()
          .includes(s),
      ),
    );
  }

  function renderCandidates() {
    const tbody = document.getElementById("candidate-tbody");
    const summary = document.getElementById("candidate-summary");
    if (!tbody || !summary) return;
    tbody.innerHTML = "";
    const rows = filteredCandidates();
    summary.textContent = `Tổng ${state.candidates.length} · Đang xem ${rows.length}`;
    if (!rows.length) {
      tbody.appendChild(
        E("tr", {}, [
          E(
            "td",
            { colspan: "13", class: "center muted" },
            "Chưa có dữ liệu theo dõi ứng viên.",
          ),
        ]),
      );
      return;
    }
    for (const c of rows) {
      const del = E("button", { class: "btn danger" }, "Xóa");
      del.addEventListener("click", async () => {
        if (!confirm("Xóa dòng theo dõi này?")) return;
        await api.removeCandidate(c.id);
        await loadCandidates();
      });
      tbody.appendChild(
        E("tr", {}, [
          E("td", {}, c.stt || ""),
          E("td", {}, c.duAn || ""),
          E("td", {}, c.maNV || ""),
          E("td", {}, c.hoTen || ""),
          E("td", {}, c.chucDanh || ""),
          E("td", {}, c.cccd || ""),
          E("td", {}, c.ngayTrinhTuyenDung || ""),
          E("td", {}, c.ngayDenDuAn || ""),
          E("td", {}, c.ngayVaoLamViec || ""),
          E("td", {}, c.soDienThoai || ""),
          E("td", {}, c.tinhTrang ? UI.badge(c.tinhTrang, statusTone(c.tinhTrang)) : ""),
          E("td", {}, c.canBoPTLLTC || ""),
          E("td", {}, del),
        ]),
      );
    }
  }

  function filtered() {
    const s = state.search.toLowerCase().trim();
    return reportRows().filter((w) => {
      if (state.filter !== "all" && w.trangThaiNhapLieu !== state.filter)
        return false;
      if (!s) return true;
      return [w.hoTen, w.soDienThoai, w.cccd].some((x) =>
        String(x || "")
          .toLowerCase()
          .includes(s),
      );
    });
  }

  function renderList() {
    const host = document.getElementById("worker-list");
    host.innerHTML = "";
    const rows = filtered();
    if (!rows.length) {
      host.appendChild(
        E(
          "div",
          { class: "muted small center", style: "margin-top:20px" },
          "Chưa có hồ sơ.",
        ),
      );
      return;
    }
    for (const w of rows) {
      const [label, kind] = UI.NHAPLIEU_STATUS[w.trangThaiNhapLieu] || [
        "",
        "muted",
      ];
      const item = E(
        "div",
        {
          class:
            "list-item" +
            (state.current && state.current.id === w.id ? " active" : ""),
        },
        [
          E("div", { class: "name" }, w.hoTen || "(chưa có tên)"),
          E(
            "div",
            { class: "small muted" },
            (w.soDienThoai || "—") +
              " · " +
              (w.cccd ? UI.esc(maskCccd(w.cccd)) : "chưa có CCCD"),
          ),
          E("div", { style: "margin-top:4px" }, UI.badge(label, kind)),
        ],
      );
      item.addEventListener("click", () => selectWorker(w.id));
      host.appendChild(item);
    }
  }

  function maskCccd(s) {
    s = String(s || "");
    return s.length >= 6 ? s.slice(0, 3) + "***" + s.slice(-3) : s;
  }

  async function selectWorker(id) {
    if (state.current && state.current.id !== id) {
      await saveDirtyCurrent();
    }
    state.current = state.workers.find((w) => w.id === id) || null;
    state.dirty = false;
    renderList();
    buildForm();
    refreshSide();
  }

  // ---------------- FORM ----------------
  function bind(field, type) {
    const w = state.current;
    const val = field.includes(".")
      ? field.split(".").reduce((o, k) => (o ? o[k] : ""), w)
      : w[field];
    const inp = E(type === "textarea" ? "textarea" : "input", {
      value: type === "textarea" ? "" : val == null ? "" : val,
    });
    if (type === "textarea") inp.value = val || "";
    inp.addEventListener("input", () => {
      setField(field, inp.value);
      if (field === "cccd" || field === "soDienThoai" || field === "soTaiKhoan")
        refreshSide();
    });
    inp.addEventListener("blur", async () => {
      const next = normalizeInputValue(field, inp.value);
      if (next !== inp.value) {
        inp.value = next;
        setField(field, next);
        if (
          field === "cccd" ||
          field === "soDienThoai" ||
          field === "soTaiKhoan"
        )
          refreshSide();
      }
      await saveDirtyCurrent();
    });
    return inp;
  }

  function setField(field, value) {
    const w = state.current;
    if (field.includes(".")) {
      const [a, b] = field.split(".");
      w[a] = w[a] || {};
      w[a][b] = value;
    } else w[field] = value;
    state.dirty = true;
  }

  function cleanText(value) {
    return String(value || "")
      .replace(/[\t\r\n]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function titlePart(part) {
    const lower = part.toLocaleLowerCase("vi-VN");
    const chars = [...lower];
    if (!chars.length) return "";
    return chars[0].toLocaleUpperCase("vi-VN") + chars.slice(1).join("");
  }

  function titleCaseName(value) {
    const s = cleanText(value);
    if (!s) return "";
    return s
      .split(" ")
      .map((word) =>
        word
          .split(/([-'])/)
          .map((part) => (/^[-']$/.test(part) ? part : titlePart(part)))
          .join(""),
      )
      .join(" ");
  }

  function pad2(value) {
    return String(value).padStart(2, "0");
  }

  function normalizeDateInput(value) {
    const s = cleanText(value).replace(/[\/-]/g, ".");
    if (!s) return "";
    const m = s.match(/^(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?$/);
    if (!m) return s;
    let y = m[3] || String(new Date().getFullYear());
    if (y.length === 2) y = "20" + y;
    return `${pad2(m[1])}.${pad2(m[2])}.${y}`;
  }

  function normalizeWorkDateInput(value) {
    const s = cleanText(value).replace(/[\/-]/g, ".");
    if (!s) return "";
    const m = s.match(/^(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?$/);
    if (!m) return s;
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
    return `${pad2(day)}.${pad2(month)}.${year}`;
  }

  function normalizeMoneyInput(value) {
    if (value == null || value === "") return "";
    const raw = cleanText(value).toLocaleLowerCase("vi-VN");
    const unitMatch = raw.match(
      /(\d+(?:[,.]\d+)?)\s*(tr|triệu|trieu)(?=$|[^a-z0-9à-ỹ])/i,
    );
    if (unitMatch)
      return String(Math.round(Number(unitMatch[1].replace(",", ".")) * 1000000));
    const compact = raw.replace(/\s+/g, "");
    if (/^\d{1,3}(?:[,.]\d)?$/.test(compact))
      return String(Math.round(Number(compact.replace(",", ".")) * 1000000));
    const d = String(value || "").replace(/\D/g, "");
    return d || cleanText(value);
  }

  function formatProject(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    const source = raw.split(/\t+/).map(cleanText).filter(Boolean).join(" ");
    const battalion = normalizeBattalion(source);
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
    return battalion ? `${project} - ${battalion}` : project;
  }

  function extractBattalion(value) {
    const plain = cleanText(value)
      .toLocaleLowerCase("vi-VN")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
    const m = plain.match(
      /\b(?:tieu\s*doan|td)\s*([0-9]{1,4}(?:\.\d+)*[a-z]?)/i,
    );
    return m ? m[1] : "";
  }

  function normalizeBattalion(value) {
    const code = extractBattalion(value);
    if (!code) return "";
    const compact = String(code).replace(/\s+/g, "");
    let normalized = compact;
    const letter = ((compact.match(/[a-z]$/i) || [""])[0] || "").toUpperCase();
    const numeric = letter ? compact.slice(0, -1) : compact;
    if (numeric.includes(".")) {
      normalized = numeric + letter;
    } else if (/^\d{3,4}$/.test(numeric)) {
      normalized = numeric.slice(0, -1) + "." + numeric.slice(-1) + letter;
    }
    return "TĐ " + normalized;
  }

  function projectOptions(values) {
    return (values || []).map(formatProject).filter(Boolean);
  }

  function normalizeInputValue(field, value) {
    if (
      field === "hoTen" ||
      field === "toTruong" ||
      field === "nguoiGioiThieu" ||
      field === "congTacVien" ||
      field === "canBoDanhGia"
    )
      return titleCaseName(value);
    if (field === "ngaySinh" || field === "ngayCap") return normalizeDateInput(value);
    if (
      field === "ngay" ||
      field === "ngayDuKienDen" ||
      field === "ngayThucTeDen" ||
      field === "ngayVaoCongTy"
    )
      return normalizeWorkDateInput(value);
    if (field === "duAn") return formatProject(value);
    if (field === "luongNet") return normalizeMoneyInput(value);
    if (field === "cccd" || field === "soDienThoai" || field === "soTaiKhoan")
      return String(value || "").replace(/\D/g, "");
    return cleanText(value);
  }

  function selectField(field, options, placeholder) {
    const w = state.current;
    const val = field.includes(".")
      ? field.split(".").reduce((o, k) => (o ? o[k] : ""), w)
      : w[field];
    const sel = E("select", {});
    UI.fillSelect(sel, options, val, placeholder);
    sel.addEventListener("change", async () => {
      setField(field, sel.value);
      await saveDirtyCurrent();
    });
    return sel;
  }

  function labeled(text, el, req) {
    return E("label", { class: "field" }, [
      req ? E("span", { class: "req" }, text) : text,
      el,
    ]);
  }

  function buildForm() {
    const wrap = document.getElementById("form-wrap");
    document.getElementById("form-empty").style.display = "none";
    wrap.style.display = "block";
    wrap.innerHTML = "";
    const w = state.current;
    const en = state.dir.enums;
    const chucDanhSel = selectField("chucDanh", en.chuc_danh);

    // --- Ho so & du an ---
    const L = state.lists || {};
    wrap.appendChild(E("h2", { class: "section" }, "Hồ sơ & dự án"));
    wrap.appendChild(
      E("div", { class: "grid3" }, [
        labeled("Tuyển mới / Tái tuyển", selectField("tuyenMoi", en.tuyen_moi)),
        labeled(
          "Dự án",
          listInput("duAn", projectOptions(L.duAn || []), "Chọn hoặc gõ dự án"),
          true,
        ),
        labeled("Cơ sở", listInput("coSo", L.coSo || [])),
        labeled("Mã NV (nếu tái tuyển)", bind("maNV")),
        labeled("Ngày", bind("ngay")),
        labeled("Cán bộ đánh giá", bind("canBoDanhGia")),
      ]),
    );

    // --- Ca nhan ---
    wrap.appendChild(E("h2", { class: "section" }, "Thông tin cá nhân"));
    wrap.appendChild(
      E("div", { class: "grid3" }, [
        labeled("Họ và tên", bind("hoTen"), true),
        labeled("Ngày sinh (dd.mm.yyyy)", bind("ngaySinh"), true),
        labeled("Giới tính", selectField("gioiTinh", en.gioi_tinh, "—"), true),
        labeled("Số điện thoại", bind("soDienThoai"), true),
        labeled("Dân tộc", bind("danToc")),
        labeled("Chức danh", chucDanhSel),
      ]),
    );

    // --- CCCD ---
    wrap.appendChild(E("h2", { class: "section" }, "CCCD"));
    wrap.appendChild(
      E("div", { class: "grid3" }, [
        labeled("Số CCCD (12 số)", bind("cccd"), true),
        labeled("Ngày cấp", bind("ngayCap"), true),
        labeled("Nơi cấp", selectField("noiCap", en.noi_cap)),
      ]),
    );

    // --- Dia chi thuong tru ---
    const ttruHead = E(
      "h2",
      {
        class: "section row",
        style: "justify-content:space-between;align-items:center",
      },
      [
        E("span", {}, "Địa chỉ thường trú (theo CCCD)"),
        (function () {
          const b = E(
            "button",
            {
              class: "chip",
              title: "Đổi địa chỉ cũ trên CCCD sang tỉnh/xã mới (sau sáp nhập)",
            },
            "🔄 Đổi địa chỉ CCCD → mới",
          );
          b.addEventListener("click", () => convertAddress());
          return b;
        })(),
      ],
    );
    wrap.appendChild(ttruHead);
    if (w._diaChiRaw)
      wrap.appendChild(
        E(
          "div",
          { class: "small muted", style: "margin:-4px 0 8px" },
          "Địa chỉ gốc đọc được: " + UI.esc(w._diaChiRaw),
        ),
      );
    wrap.appendChild(addressBlock("ttru", true));
    // --- Dia chi hien tai ---
    wrap.appendChild(
      E(
        "h2",
        { class: "section" },
        "Địa chỉ hiện tại (để trống = giống thường trú)",
      ),
    );
    wrap.appendChild(addressBlock("htai", false));

    // --- Ngan hang ---
    wrap.appendChild(E("h2", { class: "section" }, "Tài khoản ngân hàng"));
    const bankOpts = state.dir.banks.map((b) => ({
      value: b.display,
      label: b.display,
    }));
    const bankPicker = searchableDirectoryInput(
      "tenNganHang",
      bankOpts,
      "Gõ MB Bank, Vietcombank, Techcombank...",
      bankAliases(state.dir.banks),
    );
    wrap.appendChild(
      E("div", { class: "grid2" }, [
        labeled("Số tài khoản (≤18 ký tự)", bind("soTaiKhoan"), true),
        labeled("Ngân hàng", bankPicker.wrap, true),
      ]),
    );

    // --- Cong viec & luong ---
    wrap.appendChild(E("h2", { class: "section" }, "Công việc & lương"));
    const skillOpts = state.dir.skills.map((s) => ({ value: s, label: s }));
    const tnSel = selectField("tayNghe", skillOpts, "— chọn tay nghề —");
    const bacSel = selectField("bacLuong", en.bac_luong, "—");
    const luongInp = bind("luongNet");
    const autoLuong = async () => {
      if (isPhuTro(w.tayNghe)) {
        if (w.bacLuong) setField("bacLuong", "");
        bacSel.value = "";
        bacSel.disabled = true;
      } else {
        bacSel.disabled = false;
      }
      const v = await api.salary(w.chucDanh, w.tayNghe, w.bacLuong);
      if (v != null) {
        if (String(w.luongNet || "") !== String(v)) setField("luongNet", v);
        luongInp.value = v;
      }
      await saveDirtyCurrent();
    };
    autoLuong();
    chucDanhSel.addEventListener("change", autoLuong);
    tnSel.addEventListener("change", autoLuong);
    bacSel.addEventListener("change", autoLuong);
    wrap.appendChild(
      E("div", { class: "grid3" }, [
        labeled("Trình độ học vấn", selectField("trinhDo", en.trinh_do, "—")),
        labeled("Tay nghề", tnSel, true),
        labeled("Bậc lương", bacSel, true),
        labeled("Lương net", luongInp, true),
        labeled("Tay nghề phụ", selectField("tayNghePhu", skillOpts, "—")),
        labeled("Bậc lương phụ", selectField("bacLuongPhu", en.bac_luong, "—")),
      ]),
    );

    // --- Khac ---
    wrap.appendChild(
      E("h2", { class: "section" }, "Giới thiệu & ngày nhận việc"),
    );
    const refNames = (L.nguoiGioiThieu || [])
      .map((x) => (typeof x === "object" ? x.hoTen : x))
      .filter(Boolean);
    wrap.appendChild(
      E("div", { class: "grid3" }, [
        labeled("Tổ trưởng", listInput("toTruong", L.toTruong || [])),
        labeled("Người giới thiệu", listInput("nguoiGioiThieu", refNames)),
        labeled("Mã NV người giới thiệu", bind("maNVGioiThieu")),
        labeled("Cộng tác viên", bind("congTacVien")),
        labeled("Ngày dự kiến đến DA", bind("ngayDuKienDen")),
        labeled("Tình trạng", selectField("ghiChu", en.tinh_trang)),
      ]),
    );
  }

  // Doi dia chi cu (CCCD) -> tinh/xa moi qua provider (diachi.io / AI)
  async function convertAddress() {
    const w = state.current;
    if (!w) return;
    let src = w._diaChiRaw || "";
    if (!src) {
      // dung gia tri dang co tren form lam nguon
      src = [w.ttru.chiTiet, w.ttru.xa, w.ttru.tinh].filter(Boolean).join(", ");
    }
    if (!src.trim()) {
      src =
        prompt(
          "Dán địa chỉ thường trú (cũ) trên CCCD để chuyển sang tỉnh/xã mới:",
        ) || "";
      if (!src.trim()) return;
      w._diaChiRaw = src;
    }
    UI.toast("Đang đổi địa chỉ...");
    try {
      const a = await api.addressConvert(src);
      if (a && (a.tinh || a.xa)) {
        w.ttru = {
          country: "Việt Nam",
          tinh: a.tinh || w.ttru.tinh,
          huyen: "",
          xa: a.xa || "",
          chiTiet: a.chiTiet || w.ttru.chiTiet || "",
        };
        state.dirty = true;
        await saveDirtyCurrent();
        buildForm();
        refreshSide();
        UI.toast(
          a.note
            ? "Đã đổi (lưu ý: " + a.note + ")"
            : "✓ Đã đổi sang địa chỉ mới",
          a.xa ? "ok" : "warn",
        );
      } else {
        UI.toast("Chưa khớp được — chọn tỉnh/xã thủ công", "warn");
      }
    } catch (e) {
      UI.toast(
        "Lỗi đổi địa chỉ: " +
          e.message +
          " (kiểm tra Cài đặt > Đổi địa chỉ / AI)",
        "err",
      );
    }
  }

  function addressBlock(key, isResidence) {
    const w = state.current;
    const provOpts = state.dir.provinces.map((p) => ({
      value: p.display,
      label: p.display,
    }));
    const provPicker = searchableDirectoryInput(
      key + ".tinh",
      provOpts,
      "Gõ tên tỉnh/thành...",
      [],
      false,
    );
    const wardPicker = searchableDirectoryInput(
      key + ".xa",
      [],
      "Chọn tỉnh rồi gõ tên xã/phường...",
    );
    const provSel = provPicker.input;
    const wardSel = wardPicker.input;
    const fillWards = async () => {
      const code = (w[key].tinh || "").match(/^\s*(\d{2})/);
      const wards = code ? await api.wards(code[1]) : [];
      wardPicker.fill(
        wards.map((x) => ({ value: x.display, label: x.display })),
      );
    };
    provSel.addEventListener("change", async () => {
      const selected = fieldValue(key + ".tinh");
      setField(key + ".tinh", selected);
      setField(key + ".xa", "");
      wardSel.value = "";
      await fillWards();
      await saveDirtyCurrent();
    });
    fillWards();
    return E("div", { class: "grid3" }, [
      labeled("Tỉnh/Thành", provPicker.wrap, isResidence),
      labeled("Xã/Phường", wardPicker.wrap, isResidence),
      labeled("Địa chỉ chi tiết", bind(key + ".chiTiet")),
    ]);
  }

  // ---------------- SIDE (canh bao + CCCD) ----------------
  async function refreshSide() {
    const w = state.current;
    if (!w) return;
    // CCCD status
    const cs = document.getElementById("cccd-status");
    cs.innerHTML = "";
    for (const [slot, label] of [
      ["cccdFront", "Mặt trước"],
      ["cccdBack", "Mặt sau"],
    ]) {
      const st = (w[slot] && w[slot].status) || "missing";
      const [txt, kind] = UI.CCCD_STATUS[st] || ["?", "muted"];
      cs.appendChild(
        E(
          "div",
          {
            class: "row",
            style: "justify-content:space-between;margin-bottom:6px",
          },
          [E("span", {}, label), UI.badge(txt, kind)],
        ),
      );
    }
    cs.appendChild(
      E(
        "div",
        { class: "small muted" },
        "Ảnh CCCD không hiển thị (chỉ lưu mã hóa).",
      ),
    );

    // Warnings
    const v = await api.validateWorker(w);
    const host = document.getElementById("warnings");
    host.innerHTML = "";
    if (!v.errors.length && !v.warnings.length) {
      host.appendChild(UI.badge("✓ Đầy đủ thông tin", "ok"));
    } else {
      for (const e of v.errors)
        host.appendChild(
          E("div", { style: "margin-bottom:4px" }, UI.badge("✗ " + e, "err")),
        );
      for (const wn of v.warnings)
        host.appendChild(
          E("div", { style: "margin-bottom:4px" }, UI.badge("! " + wn, "warn")),
        );
    }
  }

  // ---------------- ACTIONS ----------------
  async function saveDirtyCurrent() {
    if (!state.current || !state.dirty) return null;
    return saveCurrent(null, { silent: true });
  }

  async function saveCurrent(status, opts) {
    if (!state.current) return;
    if (status) state.current.trangThaiNhapLieu = status;
    const saved = await api.saveWorker(state.current);
    state.current = saved;
    state.dirty = false;
    await reload();
    // giu lua chon
    state.current = state.workers.find((x) => x.id === saved.id);
    renderList();
    refreshSide();
  }

  function newWorker() {
    api.emptyWorker().then((w) => {
      w.ngay = state.reportDate === "all" ? todayStr() : state.reportDate;
      state.current = w;
      buildForm();
      refreshSide();
      UI.toast("Đã tạo hồ sơ mới — nhập thông tin rồi Lưu tạm");
    });
  }

  // ---------------- INTAKE (nhieu anh + text) ----------------
  function readFile(file) {
    return new Promise((res) => {
      const r = new FileReader();
      r.onload = () =>
        res({ base64: r.result.split(",")[1], name: file.name || "anh" });
      r.readAsDataURL(file);
    });
  }

  function renderImgList() {
    const host = document.getElementById("img-list");
    host.innerHTML = "";
    state.intake.images.forEach((img, i) => {
      // KHONG hien thi anh (co the la CCCD) — chi so thu tu + nut xoa
      const chip = E("span", { class: "badge info", style: "gap:8px" }, [
        "🖼️ Ảnh " + (i + 1),
        (function () {
          const x = E("span", { style: "cursor:pointer;font-weight:700" }, "✕");
          x.addEventListener("click", () => {
            state.intake.images.splice(i, 1);
            renderImgList();
          });
          return x;
        })(),
      ]);
      host.appendChild(chip);
    });
    if (state.intake.images.length)
      host.appendChild(
        E(
          "span",
          { class: "small muted", style: "align-self:center" },
          `(${state.intake.images.length} ảnh — không hiển thị)`,
        ),
      );
  }

  async function addFiles(fileList) {
    for (const f of fileList) {
      if (f && f.type && f.type.startsWith("image/"))
        state.intake.images.push(await readFile(f));
    }
    renderImgList();
  }

  async function processIntake() {
    const log = document.getElementById("intake-log");
    const text = document.getElementById("intake-text").value.trim();
    if (!text && !state.intake.images.length)
      return UI.toast("Chưa có dữ liệu — dán tin nhắn hoặc ảnh", "err");
    log.textContent = "Đang đọc (AI + quy tắc)...";
    try {
      const r = await api.intakeProcess({
        text,
        images: state.intake.images.map((i) => i.base64),
      });
      log.textContent = (r.log || []).join("\n");
      const drafts =
        Array.isArray(r.drafts) && r.drafts.length
          ? r.drafts
          : r.draft
            ? [r.draft]
            : [];
      if (!drafts.length) throw new Error("Khong tao duoc ho so");
      const saved = [];
      for (const draft of drafts) {
        if (state.reportDate !== "all") draft.ngay = state.reportDate;
        saved.push(await api.saveWorker(draft));
      }
      state.intake = { images: [] };
      renderImgList();
      await reload();
      selectWorker(saved[0].id);
      UI.modal.close("intake-modal");
      UI.toast(
        saved.length > 1
          ? `Đã tạo ${saved.length} hồ sơ — kiểm tra lại danh sách`
          : "Đã tạo hồ sơ — kiểm tra lại form",
        "ok",
      );
    } catch (e) {
      log.textContent = "Lỗi: " + e.message;
      UI.toast("Lỗi xử lý: " + e.message, "err");
    }
  }

  function workerKey(w) {
    return (w.cccd || "") + "|" + (w.soDienThoai || "") + "|" + (w.hoTen || "");
  }

  async function importOldExcel() {
    try {
      const r = await api.importExcel();
      if (r.canceled) return;
      let addedWorkers = 0;
      const existing = new Set(state.workers.map(workerKey));
      for (const w of r.workers || []) {
        const key = workerKey(w);
        if (existing.has(key)) continue;
        await api.saveWorker(w);
        existing.add(key);
        addedWorkers++;
      }
      let addedCandidates = 0;
      for (const c of r.candidates || []) {
        await api.saveCandidate(c);
        addedCandidates++;
      }
      await reload();
      if (addedCandidates) await loadCandidates();
      UI.toast(
        `Đã import ${addedWorkers} hồ sơ, ${addedCandidates} dòng theo dõi`,
        "ok",
      );
    } catch (e) {
      UI.toast("Lỗi import Excel: " + e.message, "err");
    }
  }

  async function importCandidateExcel() {
    try {
      const r = await api.importCandidatesExcel();
      if (r.canceled) return;
      await loadCandidates();
      UI.toast(
        `Đã import ${r.added || 0} dòng mới, cập nhật ${r.updated || 0} dòng`,
        "ok",
      );
    } catch (e) {
      UI.toast("Lỗi import theo dõi: " + e.message, "err");
    }
  }

  // ---------------- EXPORT ----------------
  function dateFilePart(date) {
    const m = String(date || "").match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (!m) return todayStr().split(".").reverse().join("-");
    return `${m[3]}-${pad2(m[2])}-${pad2(m[1])}`;
  }

  function exportNameForDate(date) {
    return `Bao_cao_tuyen_dung_${dateFilePart(date)}.xlsx`;
  }

  function rowsForExport(rows) {
    const ready = rows.filter((w) => w.trangThaiNhapLieu === "san_sang");
    return ready.length ? { rows: ready, readyOnly: true } : { rows, readyOnly: false };
  }

  function groupRowsByDate(rows) {
    const groups = new Map();
    for (const w of rows || []) {
      const d = rowDate(w);
      if (!groups.has(d)) groups.set(d, []);
      groups.get(d).push(w);
    }
    return [...groups.entries()].sort((a, b) =>
      dateFilePart(a[0]).localeCompare(dateFilePart(b[0])),
    );
  }

  async function doExport() {
    const pageRows = reportRows();
    if (!pageRows.length) return UI.toast("Chưa có hồ sơ để xuất", "err");
    try {
      if (state.reportDate === "all") {
        const groups = groupRowsByDate(pageRows);
        if (!confirm(`Xuất ${groups.length} file, mỗi ngày 1 báo cáo?`)) return;
        const files = [];
        let total = 0;
        for (const [date, rows] of groups) {
          const pack = rowsForExport(rows);
          const r = await api.exportExcel(pack.rows, {
            kind: "baocao",
            suggestedName: exportNameForDate(date),
            autoSave: true,
          });
          files.push(r.outPath);
          total += r.count || 0;
        }
        UI.toast(`Đã xuất ${groups.length} file / ${total} hồ sơ`, "ok");
        api.openExport(files[0]);
        return;
      }

      const pack = rowsForExport(pageRows);
      const msg = pack.readyOnly
        ? `Xuất ${pack.rows.length} hồ sơ "Sẵn sàng" ngày ${state.reportDate}.`
        : `Chưa có hồ sơ "Sẵn sàng" ngày ${state.reportDate} — xuất ${pack.rows.length} hồ sơ?`;
      if (!confirm(msg)) return;
      const r = await api.exportExcel(pack.rows, {
        kind: "baocao",
        suggestedName: exportNameForDate(state.reportDate),
      });
      if (r.canceled) return;
      UI.toast(`Đã xuất ${r.count} hồ sơ → ${r.outPath}`, "ok");
      api.openExport(r.outPath);
    } catch (e) {
      UI.toast("Lỗi xuất Excel: " + e.message, "err");
    }
  }

  // ---------------- ZALO OA ----------------
  async function zaloReload() {
    const st = document.getElementById("zalo-status");
    const host = document.getElementById("zalo-list");
    st.textContent = "Đang tải...";
    host.innerHTML = "";
    try {
      const chats = await api.zaloRecent(0, 30);
      st.textContent = chats.length + " người vừa nhắn vào OA";
      if (!chats.length) {
        host.appendChild(
          E(
            "div",
            { class: "muted small" },
            "Chưa có ai nhắn vào OA (hoặc chưa cấu hình token trong Cài đặt > Zalo).",
          ),
        );
        return;
      }
      for (const c of chats) {
        const b = E("button", { class: "btn secondary" }, "Tạo hồ sơ");
        b.addEventListener("click", () => zaloIngestUser(c, b));
        host.appendChild(
          E(
            "div",
            {
              class: "list-item row",
              style: "justify-content:space-between;align-items:center",
            },
            [
              E("div", {}, [
                E("div", { class: "name" }, c.name || c.userId),
                E(
                  "div",
                  { class: "small muted" },
                  (c.lastMessage || "").slice(0, 70),
                ),
              ]),
              b,
            ],
          ),
        );
      }
    } catch (e) {
      st.textContent = "Lỗi: " + e.message;
      host.appendChild(
        E(
          "div",
          { style: "margin-top:6px" },
          UI.badge("Kiểm tra token OA trong Cài đặt > Zalo", "warn"),
        ),
      );
    }
  }

  async function zaloIngestUser(c, btn) {
    btn.textContent = "Đang đọc...";
    btn.disabled = true;
    try {
      const r = await api.zaloIngest(c.userId);
      const saved = await api.saveWorker(r.draft);
      await reload();
      selectWorker(saved.id);
      UI.modal.close("zalo-modal");
      UI.toast(
        `Đã tạo hồ sơ từ Zalo (${r.images} ảnh, ${r.texts} tin nhắn) — kiểm tra lại form`,
        "ok",
      );
    } catch (e) {
      UI.toast("Lỗi lấy từ Zalo: " + e.message, "err");
      btn.textContent = "Tạo hồ sơ";
      btn.disabled = false;
    }
  }

  // ---------------- WIRE ----------------
  function wire() {
    window.addEventListener("vincons:settings-saved", (event) => {
      const saved = event.detail || {};
      state.lists = saved.lists || state.lists || {};
      if (state.current) buildForm();
    });
    document.getElementById("search").addEventListener("input", (e) => {
      state.search = e.target.value;
      renderList();
    });
    document.querySelectorAll(".chip[data-filter]").forEach((c) =>
      c.addEventListener("click", () => {
        document
          .querySelectorAll(".chip[data-filter]")
          .forEach((x) => x.classList.remove("active"));
        c.classList.add("active");
        state.filter = c.dataset.filter;
        renderList();
      }),
    );
    document.getElementById("btn-new").addEventListener("click", newWorker);
    document.getElementById("btn-copy-current").addEventListener("click", copyCurrent);
    document.getElementById("btn-copy-report").addEventListener("click", copyReport);
    document
      .getElementById("btn-paste-workers")
      .addEventListener("click", pasteWorkersToCurrentDate);
    document
      .getElementById("btn-add-report-date")
      .addEventListener("click", addReportDate);
    document.getElementById("new-report-date").addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      addReportDate();
    });
    document.getElementById("report-date").addEventListener("change", (e) => {
      state.reportDate = e.target.value;
      clearCurrentForm();
      renderList();
      renderSummary();
    });
    document
      .getElementById("btn-settings")
      .addEventListener("click", () => SettingsUI.open());
    document.getElementById("btn-export").addEventListener("click", doExport);
    document
      .getElementById("btn-import-excel")
      .addEventListener("click", importOldExcel);
    document.getElementById("btn-candidates").addEventListener("click", () => {
      UI.modal.open("candidate-modal");
      loadCandidates();
    });
    document
      .getElementById("candidate-close")
      .addEventListener("click", () => UI.modal.close("candidate-modal"));
    document
      .getElementById("candidate-import")
      .addEventListener("click", importCandidateExcel);
    document
      .getElementById("candidate-search")
      .addEventListener("input", (e) => {
        state.candidateSearch = e.target.value;
        renderCandidates();
      });
    // Zalo OA
    document.getElementById("btn-zalo").addEventListener("click", () => {
      UI.modal.open("zalo-modal");
      zaloReload();
    });
    document
      .getElementById("zalo-close")
      .addEventListener("click", () => UI.modal.close("zalo-modal"));
    document
      .getElementById("zalo-reload")
      .addEventListener("click", zaloReload);
    document
      .getElementById("btn-save-temp")
      .addEventListener("click", () =>
        saveCurrent("luu_tam").then(() => UI.toast("Đã lưu tạm")),
      );
    document
      .getElementById("btn-need-more")
      .addEventListener("click", () =>
        saveCurrent("can_bo_sung").then(() =>
          UI.toast("Đánh dấu cần bổ sung", "warn"),
        ),
      );
    document.getElementById("btn-ready").addEventListener("click", async () => {
      const v = await api.validateWorker(state.current);
      if (v.errors.length)
        return UI.toast("Còn lỗi, chưa thể sẵn sàng: " + v.errors[0], "err");
      await saveCurrent("san_sang");
      UI.toast("✅ Sẵn sàng xuất Excel", "ok");
    });
    document
      .getElementById("btn-delete")
      .addEventListener("click", async () => {
        if (!state.current || !state.current.id) return;
        if (!confirm("Xóa hồ sơ này?")) return;
        await api.removeWorker(state.current.id);
        state.current = null;
        document.getElementById("form-wrap").style.display = "none";
        document.getElementById("form-empty").style.display = "block";
        await reload();
      });

    // Intake modal
    document.getElementById("btn-intake").addEventListener("click", () => {
      document.getElementById("intake-text").value = "";
      document.getElementById("intake-log").textContent = "";
      state.intake = { images: [] };
      renderImgList();
      UI.modal.open("intake-modal");
    });
    document
      .getElementById("intake-close")
      .addEventListener("click", () => UI.modal.close("intake-modal"));
    document
      .getElementById("intake-process")
      .addEventListener("click", processIntake);

    // Nhieu anh: bam chon / keo-tha / dan Ctrl+V
    const drop = document.getElementById("drop-zone");
    const fileMulti = document.getElementById("file-multi");
    drop.addEventListener("click", () => fileMulti.click());
    fileMulti.addEventListener("change", (e) => addFiles(e.target.files));
    drop.addEventListener("dragover", (e) => {
      e.preventDefault();
      drop.style.borderColor = "var(--brand)";
    });
    drop.addEventListener(
      "dragleave",
      () => (drop.style.borderColor = "var(--border)"),
    );
    drop.addEventListener("drop", (e) => {
      e.preventDefault();
      drop.style.borderColor = "var(--border)";
      if (e.dataTransfer && e.dataTransfer.files)
        addFiles(e.dataTransfer.files);
    });
    // Dan anh tu clipboard khi modal Nhap nhanh dang mo
    document.addEventListener("paste", (e) => {
      if (!document.getElementById("intake-modal").classList.contains("show"))
        return;
      const items = (e.clipboardData && e.clipboardData.items) || [];
      const files = [];
      for (const it of items)
        if (it.type && it.type.startsWith("image/")) files.push(it.getAsFile());
      if (files.length) {
        e.preventDefault();
        addFiles(files);
        UI.toast(`Đã dán ${files.length} ảnh`);
      }
    });
  }

  init().catch((e) => {
    document.body.innerHTML =
      '<pre style="padding:20px;color:#c62828">Lỗi khởi động: ' +
      UI.esc(e.stack || e.message) +
      "</pre>";
  });
})();
