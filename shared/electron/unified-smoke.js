"use strict";

const path = require("path");
const electron = require("electron");

const shellDir = path.resolve(process.argv[2] || path.join(__dirname, "..", "..", "HoTroTuyenDungVincons"));
const errors = [];
let finished = false;

function finish() {
  if (finished) return;
  finished = true;
  if (errors.length) {
    console.log("UNIFIED SMOKE FAIL:");
    for (const error of errors) console.log("  - " + error);
    electron.app.exit(1);
    return;
  }
  console.log("UNIFIED SMOKE OK - main runtime khoi dong khong loi");
  electron.app.exit(0);
}

process.on("uncaughtException", (error) => {
  errors.push("main: " + error.message);
  finish();
});
process.on("unhandledRejection", (error) => {
  errors.push("promise: " + (error && error.message ? error.message : String(error)));
  finish();
});

electron.app.on("browser-window-created", (_event, win) => {
  win.webContents.on("console-message", (_e, level, message) => {
    if (level >= 3) errors.push("renderer: " + message);
  });
  win.webContents.on("render-process-gone", (_e, details) => {
    errors.push("renderer gone: " + details.reason);
    finish();
  });
});

require(path.join(shellDir, "main-runtime")).start(electron, { shellDir });
setTimeout(finish, 8000);
