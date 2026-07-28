"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const os = require("os");
const { registerCommonIpc } = require("../shared/electron/common");
const settings = require("../shared/settings");

const TOOLBAR_HEIGHT = 54;
const DEFAULT_SERVER_URL = "http://localhost:18080";

const tabs = [
  {
    id: "dashboard",
    title: "Dashboard",
    shell: true,
  },
  {
    id: "phong-van",
    title: "Phong van",
    app: "phong-van",
    dir: "1-phong-van",
    preload: "preload-phong-van.js",
  },
  {
    id: "nhap-lieu",
    title: "Nhap lieu",
    app: "nhap-lieu",
    dir: "2-nhap-lieu",
    preload: "preload-nhap-lieu.js",
  },
  {
    id: "cap-ma",
    title: "Cap ma",
    app: "cap-ma",
    dir: "3-cap-ma",
    preload: "preload-cap-ma.js",
  },
  {
    id: "tong-hop",
    title: "Tong hop",
    app: "tong-hop",
    dir: "4-tong-hop",
    preload: "preload-tong-hop.js",
  },
  {
    id: "cskh",
    title: "CSKH",
    shell: true,
  },
  {
    id: "marketing",
    title: "ADS",
    shell: true,
  },
];

function start(electron, opts = {}) {
  const { app, BrowserWindow, BrowserView, ipcMain, dialog, shell, safeStorage } = electron;
  const shellDir = opts.shellDir || __dirname;
  const isDev = process.argv.includes("--dev");
  let win = null;
  let activeId = "nhap-lieu";
  let authSession = null;
  const views = new Map();

  function sessionFile() {
    return path.join(app.getPath("userData"), "auth-session.json");
  }

  function deviceFile() {
    return path.join(app.getPath("userData"), "device-license.json");
  }

  function getDeviceId() {
    try {
      const existing = JSON.parse(fs.readFileSync(deviceFile(), "utf8"));
      if (existing?.deviceId) return existing.deviceId;
    } catch {}
    const data = {
      deviceId: crypto.randomUUID(),
      deviceName: os.hostname(),
      createdAt: new Date().toISOString(),
    };
    fs.mkdirSync(path.dirname(deviceFile()), { recursive: true });
    fs.writeFileSync(deviceFile(), JSON.stringify(data, null, 2));
    return data.deviceId;
  }

  function loadSession() {
    try {
      authSession = JSON.parse(fs.readFileSync(sessionFile(), "utf8"));
    } catch {
      authSession = null;
    }
    return authSession;
  }

  function protect(value) {
    const text = String(value || "");
    if (!text) return "";
    try {
      if (safeStorage && safeStorage.isEncryptionAvailable()) {
        return "safe:" + safeStorage.encryptString(text).toString("base64");
      }
    } catch {}
    return "plain:" + Buffer.from(text, "utf8").toString("base64");
  }

  function unprotect(value) {
    const text = String(value || "");
    if (!text) return "";
    try {
      if (text.startsWith("safe:") && safeStorage) {
        return safeStorage.decryptString(Buffer.from(text.slice(5), "base64"));
      }
      if (text.startsWith("plain:")) {
        return Buffer.from(text.slice(6), "base64").toString("utf8");
      }
    } catch {}
    return "";
  }

  function saveSession(session) {
    authSession = session;
    fs.mkdirSync(path.dirname(sessionFile()), { recursive: true });
    fs.writeFileSync(sessionFile(), JSON.stringify(session, null, 2));
  }

  function clearSession() {
    authSession = null;
    try {
      fs.unlinkSync(sessionFile());
    } catch {}
  }

  function appRoot() {
    return app.isPackaged ? process.resourcesPath : path.resolve(shellDir, "..");
  }

  function appIndex(tab) {
    return path.join(appRoot(), tab.dir, "renderer", "index.html");
  }

  function logoPath() {
    return path.join(shellDir, "assets", "logo.jpg");
  }

  function createView(tab) {
    const view = new BrowserView({
      webPreferences: {
        preload: path.join(shellDir, tab.preload),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        spellcheck: false,
        devTools: isDev,
        backgroundThrottling: true,
      },
    });
    view.webContents.loadFile(appIndex(tab));
    return view;
  }

  function getView(id) {
    const tab = tabs.find((item) => item.id === id);
    if (!tab) return null;
    if (!views.has(id)) views.set(id, createView(tab));
    return views.get(id);
  }

  function destroyViews() {
    for (const view of views.values()) {
      try {
        if (!view.webContents.isDestroyed()) view.webContents.destroy();
      } catch {}
    }
    views.clear();
  }

  function releaseInactiveViews() {
    let released = 0;
    for (const [id, view] of Array.from(views.entries())) {
      if (id === activeId) continue;
      try {
        if (!view.webContents.isDestroyed()) view.webContents.destroy();
        views.delete(id);
        released += 1;
      } catch {}
    }
    return { ok: true, released };
  }

  function setShellOverlayOpen(open) {
    if (!authSession) return { ok: false };
    if (open) {
      win.setBrowserView(null);
      return { ok: true };
    }
    switchTab(activeId);
    return { ok: true };
  }

  function viewBounds() {
    const [width, height] = win.getContentSize();
    return {
      x: 0,
      y: TOOLBAR_HEIGHT,
      width,
      height: Math.max(80, height - TOOLBAR_HEIGHT),
    };
  }

  function resizeActiveView() {
    const view = views.get(activeId);
    if (!view) return;
    view.setBounds(viewBounds());
    view.setAutoResize({ width: true, height: true });
  }

  function switchTab(id) {
    if (!authSession) return false;
    const tab = tabs.find((item) => item.id === id);
    if (!tab) return false;
    if (tab.shell) {
      activeId = id;
      win.setBrowserView(null);
      win.webContents.send("shell-tabs:active", id);
      return true;
    }
    const view = getView(id);
    if (!view) return false;
    activeId = id;
    win.setBrowserView(view);
    resizeActiveView();
    win.webContents.send("shell-tabs:active", id);
    return true;
  }

  function showApp() {
    win.webContents.send("auth:changed", {
      loggedIn: true,
      user: authSession.user,
      serverUrl: authSession.serverUrl,
      license: authSession.license,
    });
    switchTab(activeId);
  }

  function hideApp() {
    win.setBrowserView(null);
    destroyViews();
    win.webContents.send("auth:changed", { loggedIn: false, serverUrl: DEFAULT_SERVER_URL });
  }

  async function login({ serverUrl, email, password, licenseKey, rememberPassword }) {
    const baseUrl = String(serverUrl || DEFAULT_SERVER_URL).replace(/\/+$/, "");
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        licenseKey,
        deviceId: getDeviceId(),
        deviceName: os.hostname(),
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.accessToken) {
      return {
        ok: false,
        message: data.message || "Dang nhap khong thanh cong. Kiem tra email, mat khau hoac ket noi server.",
      };
    }

    saveSession({
      serverUrl: baseUrl,
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: data.user,
      license: data.license || null,
      rememberedEmail: rememberPassword ? email : "",
      rememberedPassword: rememberPassword ? protect(password) : "",
      rememberedLicenseKey: rememberPassword ? protect(licenseKey) : "",
      rememberPassword: Boolean(rememberPassword),
      savedAt: new Date().toISOString(),
    });
    showApp();
    return { ok: true, user: data.user, license: data.license || null };
  }

  function serverMessage(data, fallback) {
    if (Array.isArray(data?.message)) return data.message.join("; ");
    return data?.message || fallback;
  }

  async function reloginWithPassword(password) {
    if (!authSession?.user?.email || !authSession?.serverUrl) {
      return { ok: false, message: "Phien dang nhap da het han. Vui long dang nhap lai." };
    }
    return login({
      serverUrl: authSession.serverUrl,
      email: authSession.user.email,
      password,
      licenseKey: authSession.rememberedLicenseKey ? unprotect(authSession.rememberedLicenseKey) : "",
      rememberPassword: Boolean(authSession.rememberPassword),
    });
  }

  async function requestPasswordChange(currentPassword, newPassword) {
    const res = await fetch(`${authSession.serverUrl}/api/auth/change-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authSession.accessToken}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  }

  async function apiRequest(pathname, options = {}) {
    if (!authSession?.accessToken || !authSession?.serverUrl) {
      return { ok: false, message: "Chua dang nhap." };
    }
    const makeRequest = () => fetch(`${authSession.serverUrl}${pathname}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authSession.accessToken}`,
        ...(options.headers || {}),
      },
    });
    let res = await makeRequest();
    if (res.status === 401 && authSession.refreshToken) {
      const refreshed = await fetch(`${authSession.serverUrl}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: authSession.refreshToken }),
      });
      const refreshData = await refreshed.json().catch(() => ({}));
      if (refreshed.ok && refreshData.accessToken) {
        authSession.accessToken = refreshData.accessToken;
        authSession.refreshToken = refreshData.refreshToken || authSession.refreshToken;
        saveSession(authSession);
        res = await makeRequest();
      } else {
        return { ok: false, message: "Phien dang nhap da het han. Vui long dang xuat va dang nhap lai." };
      }
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, message: serverMessage(data, "Thao tac khong thanh cong.") };
    return { ok: true, data };
  }

  async function changePassword({ currentPassword, newPassword }) {
    if (!authSession?.accessToken) {
      return { ok: false, message: "Chua dang nhap." };
    }
    let { res, data } = await requestPasswordChange(currentPassword, newPassword);
    if (res.status === 401) {
      const relogin = await reloginWithPassword(currentPassword);
      if (!relogin.ok) {
        return { ok: false, message: relogin.message || "Phien dang nhap het han. Vui long dang nhap lai." };
      }
      ({ res, data } = await requestPasswordChange(currentPassword, newPassword));
    }
    if (!res.ok || !data.ok) {
      return { ok: false, message: serverMessage(data, "Khong doi duoc mat khau.") };
    }
    const relogin = await reloginWithPassword(newPassword);
    if (!relogin.ok) {
      authSession.rememberedPassword = authSession.rememberPassword ? protect(newPassword) : "";
      saveSession(authSession);
    }
    return { ok: true };
  }

  function createWindow() {
    loadSession();
    win = new BrowserWindow({
      width: 1540,
      height: 920,
      title: "HoTroTuyenDungVincons by Phan Minh Hieu",
      icon: logoPath(),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(shellDir, "preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        spellcheck: false,
        devTools: isDev,
        backgroundThrottling: true,
      },
    });

    win.loadFile(path.join(shellDir, "renderer", "index.html"));
    win.webContents.once("did-finish-load", () => {
      if (authSession?.accessToken) showApp();
      else hideApp();
    });
    win.on("resize", resizeActiveView);
    if (isDev) {
      win.webContents.openDevTools({ mode: "detach" });
    }
  }

  app.whenReady().then(() => {
    for (const tab of tabs) {
      registerCommonIpc({
        app: tab.app,
        channelPrefix: tab.id,
        ipcMain,
        dialog,
        shell,
        getWin: () => win,
      });
    }
    ipcMain.handle("shell-tabs:switch", (_e, id) => switchTab(id));
    ipcMain.handle("shell-tabs:releaseInactive", () => releaseInactiveViews());
    ipcMain.handle("shell-tabs:setOverlayOpen", (_e, open) => setShellOverlayOpen(Boolean(open)));
    ipcMain.handle("auth:status", () => ({
      loggedIn: Boolean(authSession?.accessToken),
      user: authSession?.user || null,
      license: authSession?.license || null,
      serverUrl: authSession?.serverUrl || DEFAULT_SERVER_URL,
      rememberedEmail: authSession?.rememberedEmail || authSession?.user?.email || "",
      rememberedPassword: authSession?.rememberPassword ? unprotect(authSession.rememberedPassword) : "",
      rememberedLicenseKey: authSession?.rememberPassword ? unprotect(authSession.rememberedLicenseKey) : "",
      rememberPassword: Boolean(authSession?.rememberPassword),
    }));
    ipcMain.handle("auth:login", (_e, payload) => login(payload || {}));
    ipcMain.handle("auth:changePassword", (_e, payload) => changePassword(payload || {}));
    ipcMain.handle("users:list", () => apiRequest("/api/users"));
    ipcMain.handle("users:create", (_e, payload) =>
      apiRequest("/api/users", { method: "POST", body: JSON.stringify(payload || {}) }),
    );
    ipcMain.handle("users:update", (_e, payload) => {
      const { id, ...body } = payload || {};
      if (!id) return { ok: false, message: "Thieu tai khoan can sua." };
      return apiRequest(`/api/users/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    });
    ipcMain.handle("cskh:syncFacebookConfig", async () => {
      const facebook = settings.load().apiKeys.facebook || {};
      const pages = Array.isArray(facebook.pages) ? facebook.pages : [];
      const payload = pages.length
        ? { pages }
        : {
            pageId: facebook.pageId || "",
            token: facebook.token || "",
            name: facebook.name || facebook.pageName || "",
          };
      return apiRequest("/api/cskh/facebook/config", { method: "POST", body: JSON.stringify(payload) });
    });
    ipcMain.handle("cskh:syncAiConfig", async () => {
      const ai = settings.load().apiKeys.ai || {};
      const results = [];
      if (ai.openaiKey) {
        results.push(
          await apiRequest("/api/cskh/ai/config", {
            method: "POST",
            body: JSON.stringify({ provider: "OPENAI", apiKey: ai.openaiKey, model: ai.openaiModel || ai.model || "gpt-4o-mini" }),
          }),
        );
      }
      if (ai.geminiKey) {
        results.push(
          await apiRequest("/api/cskh/ai/config", {
            method: "POST",
            body: JSON.stringify({ provider: "GEMINI", apiKey: ai.geminiKey, model: ai.geminiModel || "gemini-2.5-flash" }),
          }),
        );
      }
      if (!results.length) return { ok: false, message: "Chua co OpenAI/Gemini API key trong Cai dat > AI." };
      const failed = results.find((item) => !item.ok);
      if (failed) return failed;
      return { ok: true, data: { count: results.length } };
    });
    ipcMain.handle("cskh:aiStatus", () => apiRequest("/api/cskh/ai/status"));
    ipcMain.handle("cskh:pullFacebook", () => apiRequest("/api/cskh/facebook/pull", { method: "POST" }));
    ipcMain.handle("cskh:listConversations", (_e, status) =>
      apiRequest(`/api/cskh/conversations${status ? "?status=" + encodeURIComponent(status) : ""}`),
    );
    ipcMain.handle("cskh:messages", (_e, id) => apiRequest(`/api/cskh/conversations/${id}/messages`));
    ipcMain.handle("cskh:updateConversation", (_e, payload) => {
      const { id, ...body } = payload || {};
      if (!id) return { ok: false, message: "Thieu hoi thoai can sua." };
      return apiRequest(`/api/cskh/conversations/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    });
    ipcMain.handle("cskh:reply", (_e, payload) => {
      const { id, text } = payload || {};
      if (!id) return { ok: false, message: "Thieu hoi thoai can tra loi." };
      return apiRequest(`/api/cskh/conversations/${id}/reply`, { method: "POST", body: JSON.stringify({ text }) });
    });
    ipcMain.handle("marketing:pages", () => apiRequest("/api/marketing/pages"));
    ipcMain.handle("marketing:summary", () => apiRequest("/api/marketing/summary"));
    ipcMain.handle("marketing:listPosts", (_e, status) =>
      apiRequest(`/api/marketing/posts${status ? "?status=" + encodeURIComponent(status) : ""}`),
    );
    ipcMain.handle("marketing:listSourcePages", () => apiRequest("/api/marketing/source-pages"));
    ipcMain.handle("marketing:createSourcePage", (_e, payload) =>
      apiRequest("/api/marketing/source-pages", { method: "POST", body: JSON.stringify(payload || {}) }),
    );
    ipcMain.handle("marketing:pullSourcePage", (_e, id) =>
      apiRequest(`/api/marketing/source-pages/${id}/pull`, { method: "POST" }),
    );
    ipcMain.handle("marketing:pullOldSourcePage", (_e, id) =>
      apiRequest(`/api/marketing/source-pages/${id}/pull-old`, { method: "POST" }),
    );
    ipcMain.handle("marketing:listSourcePosts", (_e, sourcePageId) =>
      apiRequest(`/api/marketing/source-posts${sourcePageId ? "?sourcePageId=" + encodeURIComponent(sourcePageId) : ""}`),
    );
    ipcMain.handle("marketing:remixSourcePost", (_e, payload) => {
      const { id, ...body } = payload || {};
      if (!id) return { ok: false, message: "Thieu bai tham khao can xao lai." };
      return apiRequest(`/api/marketing/source-posts/${id}/remix`, { method: "POST", body: JSON.stringify(body) });
    });
    ipcMain.handle("marketing:createPost", (_e, payload) =>
      apiRequest("/api/marketing/posts", { method: "POST", body: JSON.stringify(payload || {}) }),
    );
    ipcMain.handle("marketing:updatePost", (_e, payload) => {
      const { id, ...body } = payload || {};
      if (!id) return { ok: false, message: "Thieu bai dang can sua." };
      return apiRequest(`/api/marketing/posts/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    });
    ipcMain.handle("marketing:publishPost", (_e, id) =>
      apiRequest(`/api/marketing/posts/${id}/publish`, { method: "POST" }),
    );
    ipcMain.handle("marketing:listCampaigns", (_e, status) =>
      apiRequest(`/api/marketing/campaigns${status ? "?status=" + encodeURIComponent(status) : ""}`),
    );
    ipcMain.handle("marketing:createCampaign", (_e, payload) =>
      apiRequest("/api/marketing/campaigns", { method: "POST", body: JSON.stringify(payload || {}) }),
    );
    ipcMain.handle("marketing:prepareCampaign", (_e, id) =>
      apiRequest(`/api/marketing/campaigns/${id}/prepare`, { method: "POST" }),
    );
    ipcMain.handle("marketing:listMetrics", (_e, campaignId) =>
      apiRequest(`/api/marketing/metrics${campaignId ? "?campaignId=" + encodeURIComponent(campaignId) : ""}`),
    );
    ipcMain.handle("marketing:createMetric", (_e, payload) =>
      apiRequest("/api/marketing/metrics", { method: "POST", body: JSON.stringify(payload || {}) }),
    );
    ipcMain.handle("marketing:performance", () => apiRequest("/api/marketing/performance"));
    ipcMain.handle("auth:logout", () => {
      const remembered = authSession?.rememberPassword
        ? {
            serverUrl: authSession.serverUrl,
            rememberedEmail: authSession.rememberedEmail,
            rememberedPassword: authSession.rememberedPassword,
            rememberedLicenseKey: authSession.rememberedLicenseKey,
            rememberPassword: true,
          }
        : null;
      clearSession();
      if (remembered) saveSession(remembered);
      hideApp();
      return { ok: true };
    });
    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}

module.exports = { start };
