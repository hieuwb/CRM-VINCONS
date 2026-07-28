"use strict";

const tabs = Array.from(document.querySelectorAll(".tab"));
const tabBar = document.getElementById("app-tabs");
const loginScreen = document.getElementById("login-screen");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const loginButton = document.getElementById("btn-login");
const serverInput = document.getElementById("server-url");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const licenseKeyInput = document.getElementById("license-key");
const rememberPasswordInput = document.getElementById("remember-password");
const userPill = document.getElementById("user-pill");
const licensePill = document.getElementById("license-pill");
const releaseMemoryButton = document.getElementById("btn-release-memory");
const usersButton = document.getElementById("btn-users");
const logoutButton = document.getElementById("btn-logout");
const changePasswordButton = document.getElementById("btn-change-password");
const passwordModal = document.getElementById("password-modal");
const passwordForm = document.getElementById("password-form");
const passwordError = document.getElementById("password-error");
const currentPasswordInput = document.getElementById("current-password");
const newPasswordInput = document.getElementById("new-password");
const confirmPasswordInput = document.getElementById("confirm-password");
const cancelPasswordButton = document.getElementById("btn-cancel-password");
const usersModal = document.getElementById("users-modal");
const closeUsersButton = document.getElementById("btn-close-users");
const userForm = document.getElementById("user-form");
const userFullNameInput = document.getElementById("user-full-name");
const userEmailInput = document.getElementById("user-email");
const userPasswordInput = document.getElementById("user-password");
const userRoleInput = document.getElementById("user-role");
const usersError = document.getElementById("users-error");
const usersTable = document.getElementById("users-table");
const dashboardScreen = document.getElementById("dashboard-screen");
const dashboardPeriodInput = document.getElementById("dashboard-period");
const dashboardDateInput = document.getElementById("dashboard-date");
const dashboardRefreshButton = document.getElementById("btn-dashboard-refresh");
const dashboardError = document.getElementById("dashboard-error");
const dashboardProjects = document.getElementById("dashboard-projects");
const dashboardStatuses = document.getElementById("dashboard-statuses");
const dashboardRange = document.getElementById("dashboard-range");
const dashboardTotalLabel = document.getElementById("dashboard-total-label");
const cskhScreen = document.getElementById("cskh-screen");
const cskhList = document.getElementById("cskh-list");
const cskhMessages = document.getElementById("cskh-messages");
const cskhError = document.getElementById("cskh-error");
const cskhCount = document.getElementById("cskh-count");
const cskhChatName = document.getElementById("cskh-chat-name");
const cskhChatMeta = document.getElementById("cskh-chat-meta");
const syncFacebookTokenButton = document.getElementById("btn-cskh-sync-token");
const syncAiButton = document.getElementById("btn-cskh-sync-ai");
const pullFacebookButton = document.getElementById("btn-cskh-pull");
const markHardButton = document.getElementById("btn-cskh-mark-hard");
const doneButton = document.getElementById("btn-cskh-done");
const cskhReplyForm = document.getElementById("cskh-reply-form");
const cskhReplyText = document.getElementById("cskh-reply-text");
const marketingScreen = document.getElementById("marketing-screen");
const marketingReloadButton = document.getElementById("btn-marketing-reload");
const marketingSummary = document.getElementById("marketing-summary");
const marketingPostForm = document.getElementById("marketing-post-form");
const marketingPageInput = document.getElementById("marketing-page");
const marketingScheduledAtInput = document.getElementById("marketing-scheduled-at");
const marketingMediaUrlInput = document.getElementById("marketing-media-url");
const marketingContentInput = document.getElementById("marketing-content");
const marketingError = document.getElementById("marketing-error");
const marketingPosts = document.getElementById("marketing-posts");
const marketingCampaignForm = document.getElementById("marketing-campaign-form");
const adsNameInput = document.getElementById("ads-name");
const adsPostInput = document.getElementById("ads-post");
const adsObjectiveInput = document.getElementById("ads-objective");
const adsDailyBudgetInput = document.getElementById("ads-daily-budget");
const adsAccountInput = document.getElementById("ads-account");
const adsTargetNoteInput = document.getElementById("ads-target-note");
const marketingCampaigns = document.getElementById("marketing-campaigns");
const marketingPerformance = document.getElementById("marketing-performance");
const marketingMetricForm = document.getElementById("marketing-metric-form");
const metricCampaignInput = document.getElementById("metric-campaign");
const metricDateInput = document.getElementById("metric-date");
const metricSpendInput = document.getElementById("metric-spend");
const metricMessagesInput = document.getElementById("metric-messages");
const metricPhoneLeadsInput = document.getElementById("metric-phone-leads");
const metricAppointedInput = document.getElementById("metric-appointed");
const metricArrivedInput = document.getElementById("metric-arrived");
const metricSignedInput = document.getElementById("metric-signed");
const metricWorkingInput = document.getElementById("metric-working");
const metricNoteInput = document.getElementById("metric-note");

let cskhFilter = "";
let cskhActiveId = "";
let cskhConversations = [];
let marketingPages = [];
let marketingPostItems = [];
let marketingCampaignItems = [];
let dashboardRows = { nhapLieu: [], capMa: [], tongHop: [] };

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function setActive(id) {
  for (const tab of tabs) {
    tab.classList.toggle("active", tab.dataset.tab === id);
  }
  dashboardScreen.classList.toggle("hidden", id !== "dashboard");
  cskhScreen.classList.toggle("hidden", id !== "cskh");
  marketingScreen.classList.toggle("hidden", id !== "marketing");
  if (id === "dashboard") loadDashboard();
  if (id === "cskh") loadCskhConversations();
  if (id === "marketing") loadMarketing();
}

function applyAuthState(state) {
  const loggedIn = Boolean(state?.loggedIn);
  tabBar.classList.toggle("hidden", !loggedIn);
  loginScreen.classList.toggle("hidden", loggedIn);
  if (!loggedIn) dashboardScreen.classList.add("hidden");
  if (!loggedIn) cskhScreen.classList.add("hidden");
  if (!loggedIn) marketingScreen.classList.add("hidden");
  if (state?.serverUrl) serverInput.value = state.serverUrl;
  if (state?.rememberedEmail) emailInput.value = state.rememberedEmail;
  if (state?.rememberedPassword) passwordInput.value = state.rememberedPassword;
  if (state?.rememberedLicenseKey) licenseKeyInput.value = state.rememberedLicenseKey;
  rememberPasswordInput.checked = Boolean(state?.rememberPassword);
  if (loggedIn) {
    const user = state.user || {};
    userPill.textContent = [user.fullName, user.companyName].filter(Boolean).join(" - ");
    usersButton.classList.toggle("hidden", user.role !== "COMPANY_OWNER");
    const license = state.license || {};
    licensePill.textContent = license.prefix
      ? `License ${license.prefix}${license.expiresAt ? " - HSD " + new Date(license.expiresAt).toLocaleDateString("vi-VN") : ""}`
      : "Ban quyen noi bo";
  } else {
    userPill.textContent = "";
    licensePill.textContent = "";
    usersButton.classList.add("hidden");
    setTimeout(() => passwordInput.focus(), 50);
  }
}

function cskhStatusText(item) {
  if (item.needsHuman) return "Tin kho";
  if (item.status === "REPLIED") return "Da tra loi";
  if (item.status === "DONE") return "Da xu ly";
  return "Moi";
}

function renderCskhList(items) {
  cskhConversations = items || [];
  cskhCount.textContent = String(cskhConversations.length);
  if (!cskhConversations.length) {
    cskhList.innerHTML = `<div class="empty-state compact">Chua co hoi thoai. Bam Lay tin moi de dong bo Facebook.</div>`;
    return;
  }
  cskhList.innerHTML = cskhConversations
    .map((item) => {
      const active = item.id === cskhActiveId ? " active" : "";
      const hard = item.needsHuman ? " hard" : "";
      const when = item.lastMessageAt ? new Date(item.lastMessageAt).toLocaleString("vi-VN") : "";
      return `
        <button class="cskh-item${active}${hard}" data-cskh-id="${item.id}">
          <strong>${escapeHtml(item.senderName || item.psid || "Ung vien Facebook")}</strong>
          <span>${escapeHtml(item.lastMessage || "")}</span>
          <small>${escapeHtml(cskhStatusText(item))}${when ? " - " + escapeHtml(when) : ""}</small>
        </button>
      `;
    })
    .join("");
}

async function loadCskhConversations() {
  cskhError.textContent = "";
  cskhList.innerHTML = "Dang tai hoi thoai...";
  const result = await window.cskhApi.listConversations(cskhFilter);
  if (!result.ok) {
    cskhError.textContent = result.message || "Khong tai duoc hoi thoai CSKH.";
    cskhList.innerHTML = "";
    return;
  }
  renderCskhList(result.data || []);
}

function renderCskhMessages(data) {
  const conversation = data?.conversation || {};
  const messages = data?.messages || [];
  cskhChatName.textContent = conversation.senderName || conversation.psid || "Ung vien Facebook";
  cskhChatMeta.textContent = [conversation.pageName, cskhStatusText(conversation)].filter(Boolean).join(" - ");
  if (!messages.length) {
    cskhMessages.innerHTML = `<div class="empty-state">Chua co noi dung tin nhan.</div>`;
    return;
  }
  cskhMessages.innerHTML = messages
    .map((msg) => {
      const outgoing = msg.direction === "OUTBOUND";
      return `
        <div class="message ${outgoing ? "out" : "in"}">
          <div>${escapeHtml(msg.text || "[Dinh kem/hinh anh]")}</div>
          <small>${msg.createdAt ? new Date(msg.createdAt).toLocaleString("vi-VN") : ""}</small>
        </div>
      `;
    })
    .join("");
  cskhMessages.scrollTop = cskhMessages.scrollHeight;
}

async function openCskhConversation(id) {
  cskhActiveId = id;
  renderCskhList(cskhConversations);
  cskhMessages.innerHTML = "Dang tai tin nhan...";
  const result = await window.cskhApi.messages(id);
  if (!result.ok) {
    cskhError.textContent = result.message || "Khong tai duoc tin nhan.";
    return;
  }
  renderCskhMessages(result.data);
}

function formatDateTime(value) {
  return value ? new Date(value).toLocaleString("vi-VN") : "";
}

function money(value) {
  const number = Number(value || 0);
  return number ? number.toLocaleString("vi-VN") + "d" : "-";
}

function isoToday() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function ddmmyyyyToDate(value) {
  const m = String(value || "").trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m) return null;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
}

function dateToDdmmyyyy(date) {
  const p = (n) => String(n).padStart(2, "0");
  return `${p(date.getDate())}.${p(date.getMonth() + 1)}.${date.getFullYear()}`;
}

function isoToDate(value) {
  const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return new Date();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function dashboardRangeForPeriod() {
  const mode = dashboardPeriodInput.value || "day";
  if (mode === "all") return null;
  const d = isoToDate(dashboardDateInput.value || isoToday());
  if (mode === "day") return { start: d, end: d };
  if (mode === "month") {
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

function dashboardRowDate(row, kind) {
  if (kind === "capMa") {
    return row.ngayThucTeDen || row.ngayDuKienDen || row.ngay || "";
  }
  return row.ngay || row.ngayDuKienDen || row.ngayThucTeDen || "";
}

function inDashboardPeriod(row, kind) {
  const range = dashboardRangeForPeriod();
  if (!range) return true;
  const d = ddmmyyyyToDate(dashboardRowDate(row, kind));
  if (!d) return false;
  return d >= range.start && d <= range.end;
}

function workerKey(row) {
  const cccd = String(row?.cccd || "").replace(/\D/g, "");
  if (cccd) return "cccd:" + cccd;
  const phone = String(row?.soDienThoai || "").replace(/\D/g, "");
  if (phone) return "phone:" + phone;
  const code = String(row?.maNV || row?.maCongNhan || "").trim().toLowerCase();
  if (code) return "code:" + code;
  return "id:" + (row?.id || Math.random());
}

function uniqueRows(rows) {
  const map = new Map();
  for (const row of rows || []) map.set(workerKey(row), row);
  return [...map.values()];
}

function textNorm(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

function finalStatus(row) {
  const manual = row.tongHopTinhTrang || row.tinhTrang || "";
  if (manual) return manual;
  if (row.trangThaiCapMa === "dang_lam") return "Đang làm";
  if (row.daCoMa || row.maCongNhan || row.maNV) return "Có mã";
  if (row.daKyHopDong || row.trangThaiCapMa === "da_ky") return "Chờ cấp mã";
  if (row.trangThaiCapMa === "tu_choi") return "Từ chối";
  if (row.trangThaiCapMa === "doi_ngay") return "Hẹn ngày khác";
  if (row.trangThaiCapMa === "dang_di") return "Đang lên";
  return "Chưa cập nhật";
}

function isSigned(row) {
  const t = textNorm([finalStatus(row), row.ghiChu, row.ghiChuCapMa].filter(Boolean).join(" "));
  if (/khong ky|chua ky|khong lam|bo ve|tu choi/.test(t)) return false;
  return row.daKyHopDong || row.trangThaiCapMa === "da_ky" || row.trangThaiCapMa === "dang_lam" || /da ky|ky hd|ky hop dong|cho cap ma|dang lam/.test(t);
}

function hasCode(row) {
  return !!(row?.daCoMa || String(row?.maCongNhan || row?.maNV || "").trim());
}

function isOnboard(row) {
  const t = textNorm([finalStatus(row), row.ghiChu, row.ghiChuCapMa].filter(Boolean).join(" "));
  return row.trangThaiCapMa === "dang_lam" || /dang lam|nhan viec/.test(t);
}

function isRejected(row) {
  const t = textNorm([finalStatus(row), row.ghiChu, row.ghiChuCapMa].filter(Boolean).join(" "));
  return /tu choi|khong ky|khong lam|bo ve|quet mat/.test(t);
}

function setDashboardCard(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = String(value || 0);
}

function renderDashboardTable(host, rows, columns) {
  if (!rows.length) {
    host.innerHTML = `<div class="empty-state compact">Chưa có dữ liệu trong kỳ này.</div>`;
    return;
  }
  host.innerHTML = [
    `<div class="dashboard-row header">${columns.map((c) => `<div>${escapeHtml(c.label)}</div>`).join("")}</div>`,
    ...rows.map((row) => `
      <div class="dashboard-row">
        ${columns.map((c) => `<div>${escapeHtml(row[c.key] ?? "")}</div>`).join("")}
      </div>
    `),
  ].join("");
}

function renderDashboard() {
  const nhapRows = uniqueRows((dashboardRows.nhapLieu || []).filter((row) => inDashboardPeriod(row, "nhapLieu")));
  const capRows = uniqueRows((dashboardRows.capMa || []).filter((row) => inDashboardPeriod(row, "capMa")));
  const tongRows = uniqueRows((dashboardRows.tongHop || []).filter((row) => inDashboardPeriod(row, "tongHop")));
  const allRows = tongRows.length ? tongRows : uniqueRows([...nhapRows, ...capRows]);
  const codeSubmit = capRows.filter((row) => isSigned(row) && !hasCode(row));
  const hasCodeRows = allRows.filter(hasCode);
  const onboardRows = allRows.filter(isOnboard);
  const rejectRows = allRows.filter(isRejected);

  setDashboardCard("dash-total", allRows.length);
  setDashboardCard("dash-recruit", nhapRows.length);
  setDashboardCard("dash-code-submit", codeSubmit.length);
  setDashboardCard("dash-has-code", hasCodeRows.length);
  setDashboardCard("dash-onboard", onboardRows.length);
  setDashboardCard("dash-reject", rejectRows.length);

  const range = dashboardRangeForPeriod();
  dashboardRange.textContent = range ? `${dateToDdmmyyyy(range.start)} - ${dateToDdmmyyyy(range.end)}` : "Tất cả thời gian";
  dashboardTotalLabel.textContent = `${allRows.length} hồ sơ`;

  const byProject = new Map();
  for (const row of allRows) {
    const name = row.duAn || "Chưa có dự án";
    const item = byProject.get(name) || { project: name, total: 0, code: 0, hasCode: 0, onboard: 0, reject: 0 };
    item.total += 1;
    if (isSigned(row) && !hasCode(row)) item.code += 1;
    if (hasCode(row)) item.hasCode += 1;
    if (isOnboard(row)) item.onboard += 1;
    if (isRejected(row)) item.reject += 1;
    byProject.set(name, item);
  }
  renderDashboardTable(
    dashboardProjects,
    [...byProject.values()].sort((a, b) => b.total - a.total).slice(0, 20),
    [
      { key: "project", label: "Dự án" },
      { key: "total", label: "Tổng" },
      { key: "code", label: "Trình mã" },
      { key: "hasCode", label: "Có mã" },
      { key: "onboard", label: "Nhận việc" },
      { key: "reject", label: "Từ chối" },
    ],
  );

  const byStatus = new Map();
  for (const row of allRows) {
    const status = finalStatus(row);
    byStatus.set(status, (byStatus.get(status) || 0) + 1);
  }
  renderDashboardTable(
    dashboardStatuses,
    [...byStatus.entries()]
      .map(([status, count]) => ({ status, count }))
      .sort((a, b) => b.count - a.count),
    [
      { key: "status", label: "Tình trạng" },
      { key: "count", label: "Số lượng" },
    ],
  );
}

async function loadDashboard() {
  dashboardError.textContent = "";
  try {
    dashboardRows = await window.dashboardApi.load();
    renderDashboard();
  } catch (error) {
    dashboardError.textContent = "Không tải được dashboard: " + (error.message || error);
  }
}

function renderMarketingPages() {
  if (!marketingPages.length) {
    marketingPageInput.innerHTML = `<option value="">Chua co Page - qua CSKH bam Dong bo token</option>`;
  } else {
    marketingPageInput.innerHTML = marketingPages
      .map((page) => `<option value="${escapeHtml(page.pageId)}">${escapeHtml(page.name || page.pageId)}</option>`)
      .join("");
  }
}

function renderAdsPostOptions() {
  const options = [`<option value="">Khong gan bai</option>`].concat(
    marketingPostItems.map((post) => {
      const label = `${post.status} - ${(post.content || "").slice(0, 55)}`;
      return `<option value="${escapeHtml(post.id)}">${escapeHtml(label)}</option>`;
    }),
  );
  adsPostInput.innerHTML = options.join("");
}

function renderMarketingPosts(items) {
  marketingPostItems = items || [];
  renderAdsPostOptions();
  if (!marketingPostItems.length) {
    marketingPosts.innerHTML = `<div class="empty-state compact">Chua co bai dang nao. Hay luu link/caption bai dang da co tren Page de gan voi chien dich ADS.</div>`;
    return;
  }
  marketingPosts.innerHTML = [
    `<div class="marketing-row header"><div>Bai dang</div><div>Page</div><div>Trang thai</div><div>ADS</div></div>`,
    ...marketingPostItems.map((post) => `
      <div class="marketing-row">
        <div>
          <strong>${escapeHtml((post.content || "").slice(0, 90))}${(post.content || "").length > 90 ? "..." : ""}</strong>
          <small>${post.mediaUrl ? escapeHtml(post.mediaUrl) : ""}</small>
        </div>
        <div>${escapeHtml(post.pageName || post.pageId || "")}</div>
        <div>
          <span class="status-pill ${post.status === "PUBLISHED" ? "ok" : ""}">${escapeHtml(post.status || "DRAFT")}</span>
          <small>${escapeHtml(formatDateTime(post.scheduledAt || post.publishedAt || post.createdAt))}</small>
        </div>
        <div class="row-actions">
          <span class="tiny-muted">${post.campaigns?.length || 0} chien dich</span>
        </div>
      </div>
    `),
  ].join("");
}

function renderMarketingCampaigns(items) {
  marketingCampaignItems = items || [];
  renderMetricCampaignOptions();
  if (!marketingCampaignItems.length) {
    marketingCampaigns.innerHTML = `<div class="empty-state compact">Chua co chien dich ADS.</div>`;
    return;
  }
  marketingCampaigns.innerHTML = [
    `<div class="marketing-row campaign header"><div>Chien dich</div><div>Ngan sach</div><div>Trang thai</div><div></div></div>`,
    ...marketingCampaignItems.map((campaign) => `
      <div class="marketing-row campaign">
        <div>
          <strong>${escapeHtml(campaign.name || "")}</strong>
          <small>${escapeHtml(campaign.targetNote || campaign.note || "")}</small>
        </div>
        <div>${money(campaign.dailyBudget)}${campaign.objective ? " / " + escapeHtml(campaign.objective) : ""}</div>
        <div>
          <span class="status-pill ${campaign.status === "READY_API" || campaign.status === "READY_MANUAL" ? "ok" : ""}">
            ${escapeHtml(campaign.status || "DRAFT")}
          </span>
          <small>Employment</small>
        </div>
        <div class="row-actions">
          <button class="mini-button primary" data-prepare-campaign="${campaign.id}">Chuan bi chay</button>
        </div>
      </div>
    `),
  ].join("");
}

function renderMetricCampaignOptions() {
  if (!metricCampaignInput) return;
  if (!marketingCampaignItems.length) {
    metricCampaignInput.innerHTML = `<option value="">Chua co chien dich ADS</option>`;
    return;
  }
  metricCampaignInput.innerHTML = marketingCampaignItems
    .map((campaign) => `<option value="${escapeHtml(campaign.id)}">${escapeHtml(campaign.name || campaign.id)}</option>`)
    .join("");
}

function adviceClass(code) {
  if (code === "SCALE") return "ok";
  if (code === "TURN_OFF") return "danger";
  if (code === "REVIEW") return "warn";
  return "";
}

function renderMarketingPerformance(items) {
  if (!items?.length) {
    marketingPerformance.innerHTML = `<div class="empty-state compact">Chua co du lieu toi uu. Tao chien dich va nhap so lieu moi ngay de xem goi y.</div>`;
    return;
  }
  marketingPerformance.innerHTML = [
    `<div class="performance-row header"><div>Chien dich</div><div>Chi phi</div><div>Ket qua</div><div>Khuyen nghi</div></div>`,
    ...items.map((item) => {
      const totals = item.totals || {};
      const advice = item.advice || {};
      return `
        <div class="performance-row">
          <div>
            <strong>${escapeHtml(item.name || "")}</strong>
            <small>${item.lastMetricAt ? "Cap nhat: " + escapeHtml(formatDateTime(item.lastMetricAt)) : "Chua nhap so lieu"}</small>
          </div>
          <div>
            <strong>${money(totals.spend)}</strong>
            <small>SDT: ${money(advice.costPerPhone)} / Ky HD: ${money(advice.costPerSigned)}</small>
          </div>
          <div>
            <strong>${Number(totals.phoneLeads || 0)} SDT - ${Number(totals.signedContracts || 0)} ky HD</strong>
            <small>${Number(totals.messages || 0)} tin nhan - ${Number(totals.workingCount || 0)} dang lam</small>
          </div>
          <div>
            <span class="status-pill ${adviceClass(advice.code)}">${escapeHtml(advice.label || "")}</span>
            <small>${escapeHtml(advice.reason || "")}</small>
          </div>
        </div>
      `;
    }),
  ].join("");
}

async function loadMarketing() {
  marketingError.textContent = "";
  marketingPosts.innerHTML = "Dang tai bai dang...";
  marketingCampaigns.innerHTML = "Dang tai ADS...";
  marketingPerformance.innerHTML = "Dang tinh hieu qua...";
  const [pages, summary, posts, campaigns, performance] = await Promise.all([
    window.marketingApi.pages(),
    window.marketingApi.summary(),
    window.marketingApi.listPosts(),
    window.marketingApi.listCampaigns(),
    window.marketingApi.performance(),
  ]);
  if (!pages.ok) {
    marketingError.textContent = pages.message || "Khong tai duoc Page Facebook.";
  } else {
    marketingPages = pages.data || [];
    renderMarketingPages();
  }
  if (summary.ok) {
    const s = summary.data || {};
    marketingSummary.innerHTML = `
      <span>Bai: <b>${s.posts || 0}</b></span>
      <span>ADS: <b>${s.campaigns || 0}</b></span>
      <span>Da tieu: <b>${money(s.spend)}</b></span>
      <span>SDT: <b>${s.phoneLeads || 0}</b></span>
      <span>Ky HD: <b>${s.signedContracts || 0}</b></span>
      <span>Dang lam: <b>${s.workingCount || 0}</b></span>
    `;
  }
  if (!posts.ok) marketingPosts.innerHTML = `<div class="empty-state compact">${escapeHtml(posts.message || "Khong tai duoc bai dang.")}</div>`;
  else renderMarketingPosts(posts.data || []);
  if (!campaigns.ok) marketingCampaigns.innerHTML = `<div class="empty-state compact">${escapeHtml(campaigns.message || "Khong tai duoc ADS.")}</div>`;
  else renderMarketingCampaigns(campaigns.data || []);
  if (!performance.ok) marketingPerformance.innerHTML = `<div class="empty-state compact">${escapeHtml(performance.message || "Khong tinh duoc hieu qua ADS.")}</div>`;
  else renderMarketingPerformance(performance.data || []);
}

function renderUsers(users) {
  const rows = [
    `<div class="user-row header"><div>Ho ten</div><div>Email</div><div>Vai tro</div><div>Trang thai</div><div></div></div>`,
  ];
  for (const user of users) {
    const activeText = user.isActive ? "Dang mo" : "Da khoa";
    const roleSelect = user.role === "COMPANY_OWNER"
      ? `<strong>Owner</strong>`
      : `<select data-user-role="${user.id}">
          <option value="LEADER"${user.role === "LEADER" ? " selected" : ""}>Leader</option>
          <option value="RECRUITER"${user.role === "RECRUITER" ? " selected" : ""}>Recruiter</option>
        </select>`;
    const actions = user.role === "COMPANY_OWNER"
      ? ""
      : `<button class="mini-button primary" data-save-user="${user.id}">Luu vai tro</button>
         <button class="mini-button" data-toggle-user="${user.id}" data-active="${user.isActive ? "0" : "1"}">${user.isActive ? "Khoa" : "Mo lai"}</button>`;
    rows.push(`
      <div class="user-row">
        <div>${user.fullName || ""}</div>
        <div>${user.email || ""}</div>
        <div>${roleSelect}</div>
        <div>${activeText}</div>
        <div class="user-actions">${actions}</div>
      </div>
    `);
  }
  usersTable.innerHTML = rows.join("");
}

async function loadUsers() {
  usersError.textContent = "";
  usersTable.innerHTML = "Dang tai danh sach...";
  const result = await window.usersApi.list();
  if (!result.ok) {
    usersError.textContent = result.message || "Khong tai duoc danh sach user.";
    usersTable.innerHTML = "";
    return;
  }
  renderUsers(result.data || []);
}

for (const tab of tabs) {
  tab.addEventListener("click", async () => {
    const ok = await window.shellTabs.switchTab(tab.dataset.tab);
    if (ok) setActive(tab.dataset.tab);
  });
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";
  loginButton.disabled = true;
  loginButton.textContent = "Dang dang nhap...";
  try {
    const result = await window.auth.login({
      serverUrl: serverInput.value.trim(),
      email: emailInput.value.trim(),
      password: passwordInput.value,
      licenseKey: licenseKeyInput.value.trim(),
      rememberPassword: rememberPasswordInput.checked,
    });
    if (!result.ok) {
      loginError.textContent = result.message || "Dang nhap khong thanh cong.";
      passwordInput.select();
    }
  } catch (error) {
    loginError.textContent = "Khong ket noi duoc server. Kiem tra mang hoac dia chi server.";
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = "Dang nhap";
  }
});

logoutButton.addEventListener("click", async () => {
  await window.auth.logout();
});

releaseMemoryButton.addEventListener("click", async () => {
  const originalText = releaseMemoryButton.textContent;
  releaseMemoryButton.disabled = true;
  const result = await window.shellTabs.releaseInactive();
  releaseMemoryButton.textContent = result?.released ? `Da dong ${result.released} tab nen` : "RAM dang gon";
  setTimeout(() => {
    releaseMemoryButton.textContent = originalText;
    releaseMemoryButton.disabled = false;
  }, 1400);
});

changePasswordButton.addEventListener("click", async () => {
  passwordError.textContent = "";
  currentPasswordInput.value = rememberPasswordInput.checked ? passwordInput.value : "";
  newPasswordInput.value = "";
  confirmPasswordInput.value = "";
  await window.shellTabs.setOverlayOpen(true);
  passwordModal.classList.remove("hidden");
  setTimeout(() => (currentPasswordInput.value ? newPasswordInput : currentPasswordInput).focus(), 50);
});

cancelPasswordButton.addEventListener("click", async () => {
  passwordModal.classList.add("hidden");
  await window.shellTabs.setOverlayOpen(false);
});

usersButton.addEventListener("click", async () => {
  await window.shellTabs.setOverlayOpen(true);
  usersModal.classList.remove("hidden");
  await loadUsers();
});

closeUsersButton.addEventListener("click", async () => {
  usersModal.classList.add("hidden");
  await window.shellTabs.setOverlayOpen(false);
});

userForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  usersError.textContent = "";
  const result = await window.usersApi.create({
    fullName: userFullNameInput.value.trim(),
    email: userEmailInput.value.trim(),
    password: userPasswordInput.value,
    role: userRoleInput.value,
  });
  if (!result.ok) {
    usersError.textContent = result.message || "Khong tao duoc tai khoan.";
    return;
  }
  userFullNameInput.value = "";
  userEmailInput.value = "";
  userPasswordInput.value = "";
  await loadUsers();
});

usersTable.addEventListener("click", async (event) => {
  const saveId = event.target?.dataset?.saveUser;
  const toggleId = event.target?.dataset?.toggleUser;
  if (!saveId && !toggleId) return;
  usersError.textContent = "";
  let result;
  if (saveId) {
    const role = usersTable.querySelector(`[data-user-role="${saveId}"]`)?.value;
    result = await window.usersApi.update({ id: saveId, role });
  } else {
    result = await window.usersApi.update({ id: toggleId, isActive: event.target.dataset.active === "1" });
  }
  if (!result.ok) {
    usersError.textContent = result.message || "Khong cap nhat duoc tai khoan.";
    return;
  }
  await loadUsers();
});

cskhList.addEventListener("click", async (event) => {
  const item = event.target.closest("[data-cskh-id]");
  if (!item) return;
  await openCskhConversation(item.dataset.cskhId);
});

document.querySelectorAll("[data-cskh-filter]").forEach((button) => {
  button.addEventListener("click", async () => {
    cskhFilter = button.dataset.cskhFilter || "";
    document.querySelectorAll("[data-cskh-filter]").forEach((item) =>
      item.classList.toggle("primary", item === button),
    );
    await loadCskhConversations();
  });
});

syncFacebookTokenButton.addEventListener("click", async () => {
  cskhError.textContent = "";
  syncFacebookTokenButton.disabled = true;
  const result = await window.cskhApi.syncFacebookConfig();
  syncFacebookTokenButton.disabled = false;
  if (!result.ok) {
    cskhError.textContent = result.message || "Khong dong bo duoc token Facebook.";
    return;
  }
  cskhError.textContent = `Da dong bo ${result.data?.pages?.length || 0} Page Facebook.`;
});

syncAiButton.addEventListener("click", async () => {
  cskhError.textContent = "Bot CSKH dang dung cau tra loi co dinh, khong goi AI.";
});

pullFacebookButton.addEventListener("click", async () => {
  cskhError.textContent = "";
  pullFacebookButton.disabled = true;
  pullFacebookButton.textContent = "Dang lay...";
  const result = await window.cskhApi.pullFacebook();
  pullFacebookButton.disabled = false;
  pullFacebookButton.textContent = "Lay tin moi";
  if (!result.ok) {
    cskhError.textContent = result.message || "Khong lay duoc tin Facebook.";
    return;
  }
  const data = result.data || {};
  cskhError.textContent = data.errors?.length
    ? `Da luu ${data.saved || 0} tin, co loi: ${data.errors.join(" | ")}`
    : `Da luu ${data.saved || 0} tin nhan.`;
  await loadCskhConversations();
});

markHardButton.addEventListener("click", async () => {
  if (!cskhActiveId) return;
  const result = await window.cskhApi.updateConversation({
    id: cskhActiveId,
    status: "NEEDS_HUMAN",
    needsHuman: true,
    difficultReason: "Nhan vien danh dau can xu ly ky.",
    assignToMe: true,
  });
  if (!result.ok) cskhError.textContent = result.message || "Khong cap nhat duoc hoi thoai.";
  await loadCskhConversations();
  await openCskhConversation(cskhActiveId);
});

doneButton.addEventListener("click", async () => {
  if (!cskhActiveId) return;
  const result = await window.cskhApi.updateConversation({
    id: cskhActiveId,
    status: "DONE",
    needsHuman: false,
    assignToMe: true,
  });
  if (!result.ok) cskhError.textContent = result.message || "Khong cap nhat duoc hoi thoai.";
  await loadCskhConversations();
  await openCskhConversation(cskhActiveId);
});

cskhReplyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!cskhActiveId) {
    cskhError.textContent = "Hay chon hoi thoai can tra loi.";
    return;
  }
  const text = cskhReplyText.value.trim();
  if (!text) return;
  const result = await window.cskhApi.reply({ id: cskhActiveId, text });
  if (!result.ok) {
    cskhError.textContent = result.message || "Khong gui duoc tin nhan.";
    return;
  }
  cskhReplyText.value = "";
  await loadCskhConversations();
  await openCskhConversation(cskhActiveId);
});

dashboardPeriodInput.addEventListener("change", renderDashboard);
dashboardDateInput.addEventListener("change", renderDashboard);
dashboardRefreshButton.addEventListener("click", loadDashboard);

marketingReloadButton.addEventListener("click", loadMarketing);

marketingPostForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  marketingError.textContent = "";
  const selectedPage = marketingPages.find((page) => page.pageId === marketingPageInput.value);
  const result = await window.marketingApi.createPost({
    pageId: marketingPageInput.value,
    pageName: selectedPage?.name || "",
    content: marketingContentInput.value.trim(),
    mediaUrl: marketingMediaUrlInput.value.trim(),
    scheduledAt: marketingScheduledAtInput.value ? new Date(marketingScheduledAtInput.value).toISOString() : "",
  });
  if (!result.ok) {
    marketingError.textContent = result.message || "Khong luu duoc bai dang.";
    return;
  }
  marketingContentInput.value = "";
  marketingMediaUrlInput.value = "";
  marketingScheduledAtInput.value = "";
  await loadMarketing();
});

marketingCampaignForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  marketingError.textContent = "";
  const result = await window.marketingApi.createCampaign({
    name: adsNameInput.value.trim(),
    postId: adsPostInput.value,
    objective: adsObjectiveInput.value,
    dailyBudget: Number(adsDailyBudgetInput.value || 0),
    adAccountId: adsAccountInput.value.trim(),
    targetNote: adsTargetNoteInput.value.trim(),
  });
  if (!result.ok) {
    marketingError.textContent = result.message || "Khong luu duoc ADS.";
    return;
  }
  adsNameInput.value = "";
  adsDailyBudgetInput.value = "";
  adsTargetNoteInput.value = "";
  await loadMarketing();
});

marketingMetricForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  marketingError.textContent = "";
  const result = await window.marketingApi.createMetric({
    campaignId: metricCampaignInput.value,
    metricDate: metricDateInput.value ? new Date(metricDateInput.value).toISOString() : "",
    spend: Number(metricSpendInput.value || 0),
    messages: Number(metricMessagesInput.value || 0),
    phoneLeads: Number(metricPhoneLeadsInput.value || 0),
    appointed: Number(metricAppointedInput.value || 0),
    arrived: Number(metricArrivedInput.value || 0),
    signedContracts: Number(metricSignedInput.value || 0),
    workingCount: Number(metricWorkingInput.value || 0),
    note: metricNoteInput.value.trim(),
  });
  if (!result.ok) {
    marketingError.textContent = result.message || "Khong luu duoc so lieu ADS.";
    return;
  }
  [
    metricSpendInput,
    metricMessagesInput,
    metricPhoneLeadsInput,
    metricAppointedInput,
    metricArrivedInput,
    metricSignedInput,
    metricWorkingInput,
    metricNoteInput,
  ].forEach((input) => (input.value = ""));
  metricDateInput.valueAsDate = new Date();
  await loadMarketing();
});

marketingCampaigns.addEventListener("click", async (event) => {
  const id = event.target?.dataset?.prepareCampaign;
  if (!id) return;
  marketingError.textContent = "";
  const result = await window.marketingApi.prepareCampaign(id);
  if (!result.ok) {
    marketingError.textContent = result.message || "Khong chuan bi duoc ADS.";
    return;
  }
  await loadMarketing();
});

passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  passwordError.textContent = "";
  const currentPassword = currentPasswordInput.value;
  const newPassword = newPasswordInput.value;
  const confirmPassword = confirmPasswordInput.value;
  if (newPassword.length < 8) {
    passwordError.textContent = "Mat khau moi toi thieu 8 ky tu.";
    return;
  }
  if (newPassword !== confirmPassword) {
    passwordError.textContent = "Mat khau moi nhap lai khong khop.";
    return;
  }
  const result = await window.auth.changePassword({ currentPassword, newPassword });
  if (!result.ok) {
    passwordError.textContent = result.message || "Khong doi duoc mat khau.";
    return;
  }
  if (rememberPasswordInput.checked) passwordInput.value = newPassword;
  passwordModal.classList.add("hidden");
  await window.shellTabs.setOverlayOpen(false);
  alert("Da doi mat khau thanh cong.");
});

window.shellTabs.activeTab(setActive);
window.auth.onChanged(applyAuthState);
window.auth.status().then(applyAuthState);
if (metricDateInput) metricDateInput.valueAsDate = new Date();
if (dashboardDateInput) dashboardDateInput.value = isoToday();
