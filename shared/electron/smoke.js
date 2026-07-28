"use strict";
// Smoke-test khong hien cua so: nap renderer cua 1 app, kiem tra khong loi JS.
// Chay: npx electron ../shared/electron/smoke.js <duong-dan-app>
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const { registerCommonIpc } = require("./common");

const appDir = process.argv[2] || process.cwd();
const appName = path.basename(appDir).replace(/^\d+-/, "");

const errors = [];
let win = null;

app.whenReady().then(() => {
  registerCommonIpc({
    app: appName,
    ipcMain,
    dialog,
    shell,
    getWin: () => win,
  });
  win = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: path.join(appDir, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  win.webContents.on("console-message", (_e, level, message) => {
    if (level >= 3) errors.push("console.error: " + message); // 3 = error
  });
  win.webContents.on("render-process-gone", (_e, d) => {
    errors.push("render-process-gone: " + d.reason);
    finish();
  });
  win.webContents.on("did-finish-load", async () => {
    try {
      // Cho init() + IPC xong roi kiem tra DOM bao loi
      await new Promise((r) => setTimeout(r, 2000));
      const hasErr = await win.webContents.executeJavaScript(
        "document.body.innerText.includes('Lỗi khởi động')",
      );
      if (hasErr) {
        const txt = await win.webContents.executeJavaScript(
          "document.body.innerText.slice(0,500)",
        );
        errors.push("DOM báo lỗi khởi động: " + txt);
      }
    } catch (e) {
      errors.push("executeJavaScript lỗi: " + e.message);
    }
    finish();
  });
  win.loadFile(path.join(appDir, "renderer", "index.html"));
  setTimeout(() => {
    errors.push("Timeout 15s — không load xong");
    finish();
  }, 15000);
});

let done = false;
function finish() {
  if (done) return;
  done = true;
  if (errors.length) {
    console.log("SMOKE FAIL [" + appName + "]:");
    errors.forEach((e) => console.log("  - " + e));
    app.exit(1);
  } else {
    console.log("SMOKE OK [" + appName + "] — renderer nap khong loi");
    app.exit(0);
  }
}
