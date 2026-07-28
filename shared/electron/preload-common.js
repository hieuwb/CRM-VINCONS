"use strict";
// Preload dung chung — phoi bay API an toan cho renderer qua contextBridge.
// Moi app preload.js chi can: require("../../shared/electron/preload-common")
const { contextBridge, ipcRenderer } = require("electron");

const prefix = global.__VINCONS_IPC_PREFIX || "";
const inv =
  (ch) =>
  (...a) =>
    ipcRenderer.invoke(prefix ? `${prefix}:${ch}` : ch, ...a);

contextBridge.exposeInMainWorld("api", {
  // Cai dat
  loadSettings: inv("settings:load"),
  saveSettings: inv("settings:save"),
  chooseExcelTemplate: inv("settings:chooseExcelTemplate"),
  testProvider: inv("provider:test"),
  // Danh muc
  provinces: inv("dir:provinces"),
  wards: inv("dir:wards"),
  banks: inv("dir:banks"),
  skills: inv("dir:skills"),
  enums: inv("dir:enums"),
  salary: inv("dir:salary"),
  grades: inv("dir:grades"),
  // Ho so
  listWorkers: inv("worker:list"),
  getWorker: inv("worker:get"),
  saveWorker: inv("worker:save"),
  upsertWorkerByKey: inv("worker:upsertByKey"),
  syncWorkersFromNhapLieu: inv("worker:syncFromNhapLieu"),
  removeWorker: inv("worker:remove"),
  validateWorker: inv("worker:validate"),
  emptyWorker: inv("worker:empty"),
  // Theo doi ung vien
  listCandidates: inv("candidate:list"),
  saveCandidate: inv("candidate:save"),
  removeCandidate: inv("candidate:remove"),
  importCandidatesExcel: inv("candidate:importExcel"),
  // SDT
  listPhones: inv("phone:list"),
  savePhone: inv("phone:save"),
  removePhone: inv("phone:remove"),
  filterPhones: inv("phone:filter"),
  extractPhones: inv("phone:extract"),
  importPhones: inv("phone:import"),
  syncPhonesFromSummary: inv("phone:syncFromSummary"),
  // CCCD/OCR/AI
  storeCccd: inv("cccd:store"),
  ocrCccd: inv("cccd:ocr"),
  aiExtract: inv("ai:extract"),
  parseText: inv("parse:text"),
  intakeProcess: inv("intake:process"), // text + nhieu anh -> ho so
  // Doi dia chi cu -> moi
  addressConvert: inv("address:convert"),
  // Social
  fbPosts: inv("fb:posts"),
  fbComments: inv("fb:comments"),
  fbConversations: inv("fb:conversations"), // SDT tu tin nhan Messenger
  tiktokComments: inv("tiktok:comments"),
  tiktokPaste: inv("tiktok:paste"),
  // Zalo OA
  zaloCheck: inv("zalo:check"),
  zaloRefresh: inv("zalo:refresh"),
  zaloRecent: inv("zalo:recent"),
  zaloIngest: inv("zalo:ingest"),
  // Excel
  exportExcel: inv("excel:export"),
  importExcel: inv("excel:import"),
  syncSummaryStores: inv("summary:syncStores"),
  exportSummaryExcel: inv("summary:exportExcel"),
  // Tien ich
  openExport: inv("shell:open"),
  openExportDir: inv("shell:openExportDir"),
});
