"use strict";
// Chup anh giao dien that cua app (capturePage) -> PNG, de kiem tra layout.
// Chay: npx electron ../shared/electron/shot.js "<appDir>" "<out.png>" [action]
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const { registerCommonIpc } = require("./common");

const appDir = process.argv[2];
const outPng = process.argv[3];
const action = process.argv[4] || ""; // "new" = bam Ho so moi de hien form
const appName = path.basename(appDir).replace(/^\d+-/, "");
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
    width: 1320,
    height: 860,
    x: -4000, // ngoai man hinh, khong lam phien user
    y: 0,
    show: true,
    webPreferences: {
      preload: path.join(appDir, "preload.js"),
      contextIsolation: true,
      sandbox: false,
    },
  });
  win.webContents.on("did-finish-load", async () => {
    try {
      await new Promise((r) => setTimeout(r, 1500));
      if (action === "new") {
        await win.webContents.executeJavaScript(
          "document.getElementById('btn-new') && document.getElementById('btn-new').click()",
        );
        await new Promise((r) => setTimeout(r, 900));
      } else if (action === "settings") {
        await win.webContents.executeJavaScript(
          "document.getElementById('btn-settings').click()",
        );
        await new Promise((r) => setTimeout(r, 1300));
      } else if (action === "settings-ai") {
        await win.webContents.executeJavaScript(
          "document.getElementById('btn-settings').click()",
        );
        await new Promise((r) => setTimeout(r, 1300));
        // cuon toi muc AI (sau Facebook/TikTok/Zalo)
        await win.webContents.executeJavaScript(
          "var m=document.querySelector('#settings-modal .modal'); if(m) m.scrollTop = 1180;",
        );
        await new Promise((r) => setTimeout(r, 400));
      } else if (action === "intake") {
        await win.webContents.executeJavaScript(
          "document.getElementById('btn-intake').click()",
        );
        await new Promise((r) => setTimeout(r, 800));
      }
      const img = await win.webContents.capturePage();
      fs.writeFileSync(outPng, img.toPNG());
      console.log("SHOT OK -> " + outPng);
      app.exit(0);
    } catch (e) {
      console.log("SHOT FAIL: " + e.message);
      app.exit(1);
    }
  });
  win.loadFile(path.join(appDir, "renderer", "index.html"));
  setTimeout(() => {
    console.log("SHOT FAIL: timeout");
    app.exit(2);
  }, 20000);
});
