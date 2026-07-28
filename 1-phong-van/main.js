"use strict";
// App Phong van — tien trinh chinh Electron.
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const {
  createWindow,
  registerCommonIpc,
} = require("../shared/electron/common");

let win = null;
const winOpts = () => ({
  title: "VINCONS — Phỏng vấn",
  preload: path.join(__dirname, "preload.js"),
  indexHtml: path.join(__dirname, "renderer", "index.html"),
  dev: process.argv.includes("--dev"),
});

app.whenReady().then(() => {
  registerCommonIpc({
    app: "phong-van",
    ipcMain,
    dialog,
    shell,
    getWin: () => win,
  });
  win = createWindow(BrowserWindow, winOpts());
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0)
      win = createWindow(BrowserWindow, winOpts());
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
