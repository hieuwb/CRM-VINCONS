"use strict";
(function () {
  const E = (t, a, c) => UI.el(t, a, c);
  const api = window.api;

  const STATUS_OPTIONS = [
    "Gọi k đc",
    "Hẹn ngày khác",
    "Đang lên",
    "Đã lên nhưng không ký HĐ",
    "Ký HĐ nhưng quét mặt k đc nên bỏ về",
    "Chờ cấp mã",
    "Đã có mã nhưng không làm",
    "Đang làm",
  ];
  const INTRO_OPTIONS = [
    "Chưa trả",
    "Đã trả hoa hồng",
    "CN có mã nhưng không làm",
    "Không tính hoa hồng",
  ];
  // Public source intentionally contains no employee names or phone numbers.
  // Add reception contacts through a private deployment configuration.
  const RECEPTION_ENTRIES = [];

  const state = {
    rows: [],
    current: null,
    search: "",
    period: "week",
    periodDate: isoToday(),
    statusFilter: "",
    settings: null,
    selectedIds: new Set(),
    dirty: false,
    dirtyId: null,
    saving: false,
  };

  function isoToday() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function ddmmyyyyToDate(value) {
    const m = String(value || "").match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    if (!m) return null;
    return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  }

  function dateToDdmmyyyy(d) {
    const p = (n) => String(n).padStart(2, "0");
    return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
  }

  function isoToDate(value) {
    const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return new Date();
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function rowDate(w) {
    return (
      w.ngay ||
      w.ngayDuKienDen ||
      w.ngayThucTeDen ||
      (w.createdAt ? dateToDdmmyyyy(new Date(w.createdAt)) : "")
    );
  }

  function rangeForPeriod() {
    const d = isoToDate(state.periodDate);
    if (state.period === "all") return null;
    if (state.period === "month") {
      return {
        start: new Date(d.getFullYear(), d.getMonth(), 1),
        end: new Date(d.getFullYear(), d.getMonth() + 1, 0),
      };
    }
    const day = d.getDay() || 7;
    const start = new Date(d);
    start.setDate(d.getDate() - day + 1);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { start, end };
  }

  function inPeriod(w) {
    const range = rangeForPeriod();
    if (!range) return true;
    const d = ddmmyyyyToDate(rowDate(w));
    if (!d) return false;
    return d >= range.start && d <= range.end;
  }

  function norm(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function statusText(w) {
    return w.tongHopTinhTrang || inferStatus(w);
  }

  function inferStatus(w) {
    if (w.daCoMa && (w.trangThaiCapMa === "da_ky" || w.daKyHopDong)) return "Đang làm";
    if (w.daCoMa) return "Chờ cấp mã";
    if (w.trangThaiCapMa === "khong_nghe") return "Gọi k đc";
    if (w.trangThaiCapMa === "doi_ngay") return "Hẹn ngày khác";
    if (w.trangThaiCapMa === "dang_di") return "Đang lên";
    if (w.trangThaiCapMa === "da_toi") return "Chờ cấp mã";
    if (w.trangThaiCapMa === "tu_choi") return "Đã lên nhưng không ký HĐ";
    if (w.trangThaiCapMa === "da_ky" || w.daKyHopDong) return "Chờ cấp mã";
    return "";
  }

  function statusClass(text) {
    const n = norm(text);
    if (n.includes("goi-k-dc") || n.includes("khong-nghe")) return "st-goi-k-dc";
    if (n.includes("hen-ngay") || n.includes("doi-ngay")) return "st-hen-ngay-khac";
    if (n.includes("dang-len")) return "st-dang-len";
    if (n.includes("khong-ky")) return "st-da-len-khong-ky";
    if (n.includes("quet-mat")) return "st-quet-mat-loi";
    if (n.includes("cho-cap-ma")) return "st-cho-cap-ma";
    if (n.includes("co-ma") && n.includes("khong-lam")) return "st-da-co-ma-khong-lam";
    if (n.includes("dang-lam")) return "st-dang-lam";
    return "st-khac";
  }

  function addressText(a) {
    if (!a) return "";
    return [a.chiTiet, a.xa, a.huyen, a.tinh, a.country].filter(Boolean).join(", ");
  }

  function firstPhone(text) {
    const m = String(text || "").match(/0\d{9}/);
    return m ? m[0] : "";
  }

  function receptionInfo(project) {
    const p = norm(project);
    return (
      RECEPTION_ENTRIES.find((item) => item.keys.some((key) => p.includes(key))) || {
        title: project ? "Tiếp đón công nhân nhận việc " + project : "Tiếp đón công nhân nhận việc",
        contact: "▪︎ BP Tiếp đón: ",
        location: "▪︎ Vị trí nhận việc: Định vị gửi kèm",
      }
    );
  }

  function salaryText(value) {
    if (value == null || value === "") return "";
    const n = Number(String(value).replace(/[^\d]/g, ""));
    if (!Number.isFinite(n) || !n) return String(value);
    if (n >= 1000000 && n % 1000000 === 0) return n / 1000000 + "tr";
    return n.toLocaleString("vi-VN");
  }

  function referralNoticeLine(w) {
    const name = String((w && w.nguoiGioiThieu) || "").trim();
    const code = String((w && w.maNVGioiThieu) || "").trim();
    if (!name && !code) return "";
    if (name && code)
      return `Khi ký hợp đồng Anh/Chị ghi rõ tên người giới thiệu là: ${name} có mã nhân viên là: ${code}.`;
    if (name)
      return `Khi ký hợp đồng Anh/Chị ghi rõ tên người giới thiệu là: ${name}.`;
    return `Khi ký hợp đồng Anh/Chị ghi rõ mã nhân viên người giới thiệu là: ${code}.`;
  }

  function ensureReferralNoticeLine(text, w) {
    const line = referralNoticeLine(w);
    let out = String(text || "");
    out = out
      .split("\n")
      .filter((row) => !/Khi k[yý] h[ơo]p d[oồ]ng Anh\/Ch[iị] ghi r[oõ] tên người giới thiệu/i.test(row))
      .join("\n");
    if (!line) return out;
    if (/Trân trọng!/i.test(out)) return out.replace(/Trân trọng!/i, line + "\nTrân trọng!");
    return out ? out + "\n" + line : line;
  }

  function defaultWorkNotice(w) {
    const reception = receptionInfo(w.duAn || "");
    const phone = firstPhone(reception.contact);
    const locationLine =
      reception.location == null ? "▪︎ Vị trí nhận việc: Định vị gửi kèm" : reception.location;
    const lines = [
      "THÔNG BÁO NHẬN VIỆC",
      "Phòng Tuyển Dụng Công Nhân Miền Bắc 02 – Công ty Vincons thuộc tập đoàn Vingroup xin thông báo:",
      `Anh/Chị : ${w.hoTen || ""}         có lịch nhận việc ngày: ${w.ngayDuKienDen || ""}`,
      `Tại dự án: ${w.duAn || ""}`,
      `Tay nghề: ${w.tayNghe || ""}`,
      `Tay nghề phụ: ${w.tayNghePhu || ""}`,
      `Bậc lương: ${w.bacLuong || ""}`,
      `Mức lương chính thức (NET): ${salaryText(w.luongNet)}`,
      "(Thử việc 01 tháng hưởng 85% lương chính thức)",
      "Hồ sơ cần chuẩn bị:",
      "-\t03 bản CCCD photo không cần công chứng",
      "-\tGiấy khám sức khỏe",
      "Anh/Chị xác nhận thông tin và phản hồi lại sau tin nhắn này",
      `Trường hợp thay đổi ngày nhận việc, Anh/Chị vui lòng liên hệ trước tối thiểu 01 ngày qua SĐT: ${phone}`,
      reception.title,
      reception.contact,
      locationLine,
      referralNoticeLine(w),
      "Trân trọng!",
    ];
    return lines
      .filter((line) => line !== "")
      .join("\n");
  }

  function filteredRows() {
    const s = state.search.trim().toLowerCase();
    return state.rows
      .filter(inPeriod)
      .filter((w) => !state.statusFilter || statusText(w) === state.statusFilter)
      .filter((w) => {
        if (!s) return true;
        return [
          w.hoTen,
          w.soDienThoai,
          w.cccd,
          w.maNV,
          w.maCongNhan,
          w.duAn,
          statusText(w),
        ].some((x) => String(x || "").toLowerCase().includes(s));
      })
      .sort((a, b) => String(rowDate(b)).split(".").reverse().join("").localeCompare(String(rowDate(a)).split(".").reverse().join("")));
  }

  async function init() {
    state.settings = await api.loadSettings();
    document.getElementById("period-date").value = state.periodDate;
    fillStatusFilter();
    await reload();
    wire();
  }

  async function reload() {
    state.rows = await api.listWorkers();
    if (state.current) {
      state.current = state.rows.find((w) => w.id === state.current.id) || state.current;
    }
    const existing = new Set(state.rows.map((w) => w.id));
    state.selectedIds = new Set([...state.selectedIds].filter((id) => existing.has(id)));
    render();
  }

  function fillStatusFilter() {
    const sel = document.getElementById("status-filter");
    sel.classList.add("status-choice");
    for (const s of STATUS_OPTIONS)
      sel.appendChild(E("option", { value: s, class: statusClass(s) }, s));
    colorStatusSelect(sel);
  }

  function colorStatusSelect(sel) {
    sel.className = "status-choice" + (sel.value ? " " + statusClass(sel.value) : "");
  }

  function render() {
    const rows = filteredRows();
    const tbody = document.getElementById("tbody");
    tbody.innerHTML = "";
    document.getElementById("empty").style.display = state.rows.length ? "none" : "block";
    const all = document.getElementById("select-all");
    if (all) {
      all.checked = !!rows.length && rows.every((w) => state.selectedIds.has(w.id));
      all.indeterminate = rows.some((w) => state.selectedIds.has(w.id)) && !all.checked;
    }
    for (const w of rows) {
      const st = statusText(w);
      const pick = E("input", { type: "checkbox", title: "Chọn dòng này" });
      pick.checked = state.selectedIds.has(w.id);
      pick.addEventListener("click", (e) => e.stopPropagation());
      pick.addEventListener("change", () => {
        if (pick.checked) state.selectedIds.add(w.id);
        else state.selectedIds.delete(w.id);
        renderSelectionSummary();
        render();
      });
      const isActive = state.current && state.current.id === w.id;
      const isPicked = state.selectedIds.has(w.id);
      const tr = E("tr", { class: "clickable" + (isActive || isPicked ? " selected" : "") }, [
        E("td", { class: "center" }, pick),
        E("td", {}, rowDate(w) || "-"),
        E("td", {}, E("b", {}, w.hoTen || "(chưa có tên)")),
        E("td", {}, w.ngayDuKienDen || "-"),
        E("td", {}, w.ngayDoiLai || "-"),
        E("td", { class: "small" }, w.duAn || "-"),
        E("td", {}, w.soDienThoai || "-"),
        E("td", {}, w.maNV || w.maCongNhan || "-"),
        E("td", {}, E("span", { class: "status-cell " + statusClass(st) }, st || "Chưa cập nhật")),
      ]);
      tr.addEventListener("click", async () => {
        if (state.dirty && state.current && state.current.id !== w.id) {
          await saveCurrent();
        }
        state.current = w;
        state.dirty = false;
        state.dirtyId = null;
        render();
        renderDetail();
      });
      tbody.appendChild(tr);
    }
    renderStats(rows);
    renderSelectionSummary();
    if (state.current) renderDetail();
  }

  function renderSelectionSummary() {
    const el = document.getElementById("selection-summary");
    if (el) el.textContent = `Đã chọn ${state.selectedIds.size}`;
  }

  function renderStats(rows) {
    const count = (fn) => rows.filter(fn).length;
    const st = (w) => norm(statusText(w));
    document.getElementById("st-total").textContent = rows.length;
    document.getElementById("st-going").textContent = count((w) => /dang-len|da-len/.test(st(w)));
    document.getElementById("st-code").textContent = count((w) => st(w).includes("cho-cap-ma"));
    document.getElementById("st-working").textContent = count((w) => st(w).includes("dang-lam"));
    document.getElementById("st-risk").textContent = count((w) => /khong-ky|quet-mat|khong-lam|goi-k-dc/.test(st(w)));
    const range = rangeForPeriod();
    const label = range
      ? `${dateToDdmmyyyy(range.start)} - ${dateToDdmmyyyy(range.end)}`
      : "Tất cả thời gian";
    document.getElementById("stat-summary").textContent = `${label} · ${rows.length} hồ sơ`;
  }

  function field(label, el, full) {
    return E("label", { class: "field" + (full ? " full" : "") }, [label, el]);
  }

  function input(w, key, opts = {}) {
    const el = opts.textarea
      ? E("textarea", { class: opts.class || "", rows: opts.rows || 3 }, w[key] || "")
      : E("input", { value: w[key] || "" });
    el.addEventListener("input", () => {
      w[key] = el.value.trim();
      markDirty(key);
    });
    el.addEventListener("change", async () => {
      w[key] = el.value.trim();
      markDirty(key);
      await saveCurrent();
    });
    return el;
  }

  function selectInput(w, key, values) {
    const wrap = E("div", { class: "col" });
    const sel = E("select", { class: "status-choice" });
    UI.fillSelect(sel, values, w[key] || "", "Chọn tình trạng");
    for (const o of sel.options) if (o.value) o.className = statusClass(o.value);
    colorStatusSelect(sel);
    const custom = E("input", {
      value: values.includes(w[key]) ? "" : w[key] || "",
      placeholder: "Nhập tình trạng khác...",
    });
    sel.addEventListener("change", async () => {
      w[key] = sel.value;
      custom.value = "";
      colorStatusSelect(sel);
      markDirty(key);
      await saveCurrent();
    });
    custom.addEventListener("input", () => {
      if (custom.value.trim()) {
        w[key] = custom.value.trim();
        sel.value = "";
        markDirty(key);
      }
    });
    custom.addEventListener("change", async () => {
      if (custom.value.trim()) {
        w[key] = custom.value.trim();
        sel.value = "";
        markDirty(key);
        await saveCurrent();
      }
    });
    wrap.appendChild(sel);
    wrap.appendChild(custom);
    return wrap;
  }

  function readonly(value) {
    return E("input", { value: value || "", readonly: "readonly" });
  }

  function workNoticeInput(w) {
    const text = (w.thongBaoNhanViec || defaultWorkNotice(w))
      .replace(
        "Phòng Phát triển lực lượng thi công miền Bắc 2",
        "Phòng Tuyển Dụng Công Nhân Miền Bắc 02",
      )
      .replace("CCCD photo không cần công chứng", "03 bản CCCD photo không cần công chứng");
    const normalizedText = ensureReferralNoticeLine(text, w);
    if (w.thongBaoNhanViec && w.thongBaoNhanViec !== normalizedText) {
      w.thongBaoNhanViec = normalizedText;
      markDirty("thongBaoNhanViec");
    }
    const ta = E("textarea", { class: "note", rows: 16 }, normalizedText);
    ta.addEventListener("input", () => {
      w.thongBaoNhanViec = ta.value;
      markDirty("thongBaoNhanViec");
    });
    ta.addEventListener("change", async () => {
      w.thongBaoNhanViec = ta.value;
      markDirty("thongBaoNhanViec");
      await saveCurrent();
    });
    const copy = E("button", { class: "btn secondary", type: "button" }, "Copy thông báo");
    copy.addEventListener("click", async () => {
      await writeClipboard(ta.value);
      UI.toast("Đã copy thông báo nhận việc", "ok");
    });
    const reset = E("button", { class: "btn secondary", type: "button" }, "Tạo lại theo mẫu");
    reset.addEventListener("click", () => {
      ta.value = defaultWorkNotice(w);
      w.thongBaoNhanViec = ta.value;
      markDirty("thongBaoNhanViec");
    });
    return E("div", { class: "col" }, [
      E("div", { class: "row", style: "justify-content:flex-end" }, [copy, reset]),
      ta,
    ]);
  }

  function renderDetail() {
    const w = state.current;
    const box = document.getElementById("detail");
    document.getElementById("detail-empty").style.display = w ? "none" : "block";
    box.style.display = w ? "block" : "none";
    if (!w) return;
    box.innerHTML = "";
    box.appendChild(E("div", { class: "row", style: "justify-content:space-between;margin-bottom:10px;align-items:flex-start" }, [
      E("h2", { style: "margin:0;color:var(--brand-dark)" }, w.hoTen || "Hồ sơ ứng viên"),
      E("div", { class: "row" }, [
        E("span", { class: "badge " + (state.dirty ? "warn" : "ok"), id: "detail-save-state" }, state.dirty ? "Chưa lưu" : "Đã lưu"),
        E("button", { class: "btn ok", id: "btn-save-current", onclick: () => saveCurrent(true) }, state.saving ? "Đang lưu..." : "Lưu"),
        E("button", { class: "btn danger", onclick: removeCurrent }, "Xóa"),
      ]),
    ]));
    box.appendChild(E("div", { class: "detail-grid" }, [
      field("Tên dự án", input(w, "duAn"), true),
      field("Mã nhân viên", input(w, "maNV")),
      field("Mã công nhân", input(w, "maCongNhan")),
      field("Họ và tên", input(w, "hoTen")),
      field("Ngày sinh", input(w, "ngaySinh")),
      field("Giới tính", input(w, "gioiTinh")),
      field("SĐT", input(w, "soDienThoai")),
      field("Chức danh", input(w, "chucDanh")),
      field("Ngày nhập", input(w, "ngay")),
      field("NDKĐDA", input(w, "ngayDuKienDen")),
      field("NTTĐDA", input(w, "ngayThucTeDen")),
      field("Ngày có mã", input(w, "ngayCoMa")),
      field("Ngày dời lại", input(w, "ngayDoiLai")),
      field("Tình trạng", selectInput(w, "tongHopTinhTrang", STATUS_OPTIONS), true),
      field("Dân tộc", input(w, "danToc")),
      field("CCCD", input(w, "cccd")),
      field("Ngày cấp", input(w, "ngayCap")),
      field("Nơi cấp", input(w, "noiCap")),
      field("Địa chỉ thường trú", readonly(addressText(w.ttru)), true),
      field("Số tài khoản ngân hàng", input(w, "soTaiKhoan")),
      field("Tên ngân hàng viết tắt", input(w, "tenNganHang")),
      field("Tay nghề", input(w, "tayNghe")),
      field("Bậc", input(w, "bacLuong")),
      field("Mức lương", input(w, "luongNet")),
      field("Tổ trưởng", input(w, "toTruong")),
      field("Người giới thiệu", input(w, "nguoiGioiThieu")),
      field("Mã NV giới thiệu", input(w, "maNVGioiThieu")),
      field("Cộng tác viên", input(w, "congTacVien")),
      field("Tình trạng giới thiệu", selectInput(w, "tinhTrangGioiThieu", INTRO_OPTIONS), true),
      field("Cán bộ đánh giá", input(w, "canBoDanhGia")),
      field("Ghi chú", input(w, "ghiChu", { textarea: true, class: "note", rows: 4 }), true),
      field("Thông báo nhận việc", workNoticeInput(w), true),
    ]));
  }

  function markDirty(field) {
    state.dirty = true;
    state.dirtyId = state.current ? state.current.id : null;
    if (state.current && field) {
      const locks = Array.isArray(state.current._tongHopLockedFields)
        ? state.current._tongHopLockedFields
        : [];
      if (!locks.includes(field)) state.current._tongHopLockedFields = [...locks, field];
    }
    const badge = document.getElementById("detail-save-state");
    if (badge) {
      badge.className = "badge warn";
      badge.textContent = "Chưa lưu";
    }
  }

  async function saveCurrent(showToast = false) {
    if (!state.current) return;
    state.saving = true;
    try {
      state.current.updatedFromTongHopAt = new Date().toISOString();
      const saved = await api.saveWorker(state.current);
      state.current = saved;
      const idx = state.rows.findIndex((w) => w.id === saved.id);
      if (idx >= 0) state.rows[idx] = saved;
      else state.rows.unshift(saved);
      state.dirty = false;
      state.dirtyId = null;
      render();
      if (showToast) UI.toast("Đã lưu hồ sơ", "ok");
    } catch (e) {
      UI.toast("Lỗi lưu: " + e.message, "err");
    } finally {
      state.saving = false;
      if (state.current) renderDetail();
    }
  }

  function selectedRows() {
    return filteredRows().filter((w) => state.selectedIds.has(w.id));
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
    if (!rows.length) return UI.toast("Chưa chọn dòng nào để copy", "err");
    const headers = ["Ngày nhập", "Họ tên", "NDKĐDA", "NTTĐDA", "Ngày có mã", "Ngày dời lại", "Dự án", "SĐT", "Mã NV", "Tình trạng"];
    const lines = [
      headers.join("\t"),
      ...rows.map((w) =>
        [
          rowDate(w) || "",
          w.hoTen || "",
          w.ngayDuKienDen || "",
          w.ngayThucTeDen || "",
          w.ngayCoMa || "",
          w.ngayDoiLai || "",
          w.duAn || "",
          w.soDienThoai || "",
          w.maNV || w.maCongNhan || "",
          statusText(w) || "",
        ]
          .map((v) => String(v).replace(/\r?\n/g, " ").trim())
          .join("\t"),
      ),
    ];
    await writeClipboard(lines.join("\n"));
    UI.toast(`Đã copy ${rows.length} dòng`, "ok");
  }

  async function removeCurrent() {
    if (!state.current) return;
    if (!confirm("Xóa hồ sơ này khỏi tổng hợp?")) return;
    await api.removeWorker(state.current.id);
    state.current = null;
    await reload();
    renderDetail();
  }

  async function importExcel() {
    try {
      const r = await api.importExcel();
      if (r.canceled) return;
      const rows = r.workers && r.workers.length ? r.workers : r.candidateWorkers || [];
      let n = 0;
      for (const w of rows) {
        await api.upsertWorkerByKey(w);
        n++;
      }
      await reload();
      UI.toast(`Đã import/gộp ${n} hồ sơ`, "ok");
    } catch (e) {
      UI.toast("Lỗi import: " + e.message, "err");
    }
  }

  async function syncStores() {
    try {
      const r = await api.syncSummaryStores();
      await reload();
      UI.toast(`Đồng bộ xong: thêm ${r.added}, cập nhật ${r.updated}`, "ok");
    } catch (e) {
      UI.toast("Lỗi đồng bộ: " + e.message, "err");
    }
  }

  async function syncPhones() {
    try {
      const r = await api.syncPhonesFromSummary();
      UI.toast(`Đã đồng bộ sang Phỏng vấn: thêm ${r.added}, cập nhật ${r.updated}`, "ok");
    } catch (e) {
      UI.toast("Lỗi đồng bộ Phỏng vấn: " + e.message, "err");
    }
  }

  async function newRecord() {
    const w = await api.emptyWorker();
    w.ngay = dateToDdmmyyyy(isoToDate(state.periodDate));
    w.tongHopTinhTrang = "";
    state.current = await api.saveWorker(w);
    await reload();
    renderDetail();
  }

  async function exportExcel() {
    const rows = filteredRows();
    if (!rows.length) return UI.toast("Không có dữ liệu để xuất", "err");
    const r = await api.exportSummaryExcel(rows, {
      suggestedName: "Tong_hop_" + state.periodDate + ".xlsx",
    });
    if (!r.canceled) UI.toast("Đã xuất Excel", "ok");
  }

  function wire() {
    document.getElementById("search").addEventListener("input", (e) => {
      state.search = e.target.value;
      render();
    });
    document.getElementById("period").addEventListener("change", (e) => {
      state.period = e.target.value;
      render();
    });
    document.getElementById("period-date").addEventListener("change", (e) => {
      state.periodDate = e.target.value || isoToday();
      render();
    });
    document.getElementById("status-filter").addEventListener("change", (e) => {
      state.statusFilter = e.target.value;
      colorStatusSelect(e.target);
      render();
    });
    document.getElementById("select-all").addEventListener("change", (e) => {
      for (const w of filteredRows()) {
        if (e.target.checked) state.selectedIds.add(w.id);
        else state.selectedIds.delete(w.id);
      }
      render();
    });
    document.getElementById("btn-copy-selected").addEventListener("click", copySelected);
    document.getElementById("btn-import").addEventListener("click", importExcel);
    document.getElementById("btn-sync").addEventListener("click", syncStores);
    document.getElementById("btn-sync-phone").addEventListener("click", syncPhones);
    document.getElementById("btn-new").addEventListener("click", newRecord);
    document.getElementById("btn-export").addEventListener("click", exportExcel);
    document.getElementById("btn-settings").addEventListener("click", () => SettingsUI.open());
  }

  init().catch((e) => UI.toast("Lỗi khởi động: " + e.message, "err"));
})();
