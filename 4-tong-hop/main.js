"use strict";
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const {
  createWindow,
  registerCommonIpc,
} = require("../shared/electron/common");

let win = null;

function openWindow() {
  win = createWindow(BrowserWindow, {
    title: "VINCONS - Tong hop",
    preload: path.join(__dirname, "preload.js"),
    indexHtml: path.join(__dirname, "renderer", "index.html"),
    width: 1480,
    height: 900,
    dev: process.argv.includes("--dev"),
  });
}

app.whenReady().then(() => {
  registerCommonIpc({
    app: "tong-hop",
    ipcMain,
    dialog,
    shell,
    getWin: () => win,
  });
  openWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) openWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
