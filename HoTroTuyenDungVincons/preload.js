"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("shellTabs", {
  switchTab: (id) => ipcRenderer.invoke("shell-tabs:switch", id),
  releaseInactive: () => ipcRenderer.invoke("shell-tabs:releaseInactive"),
  setOverlayOpen: (open) => ipcRenderer.invoke("shell-tabs:setOverlayOpen", open),
  activeTab: (cb) => {
    ipcRenderer.on("shell-tabs:active", (_e, id) => cb(id));
  },
});

contextBridge.exposeInMainWorld("auth", {
  status: () => ipcRenderer.invoke("auth:status"),
  login: (payload) => ipcRenderer.invoke("auth:login", payload),
  changePassword: (payload) => ipcRenderer.invoke("auth:changePassword", payload),
  logout: () => ipcRenderer.invoke("auth:logout"),
  onChanged: (cb) => ipcRenderer.on("auth:changed", (_e, state) => cb(state)),
});

contextBridge.exposeInMainWorld("usersApi", {
  list: () => ipcRenderer.invoke("users:list"),
  create: (payload) => ipcRenderer.invoke("users:create", payload),
  update: (payload) => ipcRenderer.invoke("users:update", payload),
});

contextBridge.exposeInMainWorld("dashboardApi", {
  load: async () => ({
    nhapLieu: await ipcRenderer.invoke("nhap-lieu:worker:list"),
    capMa: await ipcRenderer.invoke("cap-ma:worker:list"),
    tongHop: await ipcRenderer.invoke("tong-hop:worker:list"),
  }),
  importExcel: () => ipcRenderer.invoke("nhap-lieu:excel:import"),
});

contextBridge.exposeInMainWorld("cskhApi", {
  syncFacebookConfig: () => ipcRenderer.invoke("cskh:syncFacebookConfig"),
  syncAiConfig: () => ipcRenderer.invoke("cskh:syncAiConfig"),
  aiStatus: () => ipcRenderer.invoke("cskh:aiStatus"),
  pullFacebook: () => ipcRenderer.invoke("cskh:pullFacebook"),
  listConversations: (status) => ipcRenderer.invoke("cskh:listConversations", status),
  messages: (id) => ipcRenderer.invoke("cskh:messages", id),
  updateConversation: (payload) => ipcRenderer.invoke("cskh:updateConversation", payload),
  reply: (payload) => ipcRenderer.invoke("cskh:reply", payload),
});

contextBridge.exposeInMainWorld("marketingApi", {
  pages: () => ipcRenderer.invoke("marketing:pages"),
  summary: () => ipcRenderer.invoke("marketing:summary"),
  listPosts: (status) => ipcRenderer.invoke("marketing:listPosts", status),
  listSourcePages: () => ipcRenderer.invoke("marketing:listSourcePages"),
  createSourcePage: (payload) => ipcRenderer.invoke("marketing:createSourcePage", payload),
  pullSourcePage: (id) => ipcRenderer.invoke("marketing:pullSourcePage", id),
  pullOldSourcePage: (id) => ipcRenderer.invoke("marketing:pullOldSourcePage", id),
  listSourcePosts: (sourcePageId) => ipcRenderer.invoke("marketing:listSourcePosts", sourcePageId),
  remixSourcePost: (payload) => ipcRenderer.invoke("marketing:remixSourcePost", payload),
  createPost: (payload) => ipcRenderer.invoke("marketing:createPost", payload),
  updatePost: (payload) => ipcRenderer.invoke("marketing:updatePost", payload),
  publishPost: (id) => ipcRenderer.invoke("marketing:publishPost", id),
  listCampaigns: (status) => ipcRenderer.invoke("marketing:listCampaigns", status),
  createCampaign: (payload) => ipcRenderer.invoke("marketing:createCampaign", payload),
  prepareCampaign: (id) => ipcRenderer.invoke("marketing:prepareCampaign", id),
  listMetrics: (campaignId) => ipcRenderer.invoke("marketing:listMetrics", campaignId),
  createMetric: (payload) => ipcRenderer.invoke("marketing:createMetric", payload),
  performance: () => ipcRenderer.invoke("marketing:performance"),
});
