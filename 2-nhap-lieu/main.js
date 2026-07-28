"use strict";
// App Nhap lieu — tien trinh chinh Electron.
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const {
  createWindow,
  registerCommonIpc,
} = require("../shared/electron/common");

let win = null;

app.whenReady().then(() => {
  registerCommonIpc({
    app: "nhap-lieu",
    ipcMain,
    dialog,
    shell,
    getWin: () => win,
  });
  win = createWindow(BrowserWindow, {
    title: "VINCONS — Nhập liệu",
    preload: path.join(__dirname, "preload.js"),
    indexHtml: path.join(__dirname, "renderer", "index.html"),
    dev: process.argv.includes("--dev"),
  });
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0)
      win = createWindow(BrowserWindow, {
        title: "VINCONS — Nhập liệu",
        preload: path.join(__dirname, "preload.js"),
        indexHtml: path.join(__dirname, "renderer", "index.html"),
      });
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
