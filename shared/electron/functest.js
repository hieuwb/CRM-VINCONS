"use strict";
// Functional test qua IPC that: nap app nhap-lieu, goi window.api lam 1 luong
// (tao -> luu -> liet ke -> validate -> tra luong) roi don dep. Chay:
//   npx electron ../shared/electron/functest.js "D:\WIBU\2-nhap-lieu"
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const { registerCommonIpc } = require("./common");

const appDir = process.argv[2];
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
    show: false,
    webPreferences: {
      preload: path.join(appDir, "preload.js"),
      contextIsolation: true,
      sandbox: false,
    },
  });
  win.webContents.on("did-finish-load", async () => {
    try {
      const res = await win.webContents.executeJavaScript(`(async () => {
        const a = window.api;
        const before = (await a.listWorkers()).length;
        let w = await a.emptyWorker();
        w.hoTen = "TEST FUNC"; w.cccd = "012345678901"; w.soDienThoai="0912345678";
        w.tayNghe="Xây"; w.bacLuong="Bậc 1"; w.chucDanh="Công nhân cơ hữu";
        w = await a.saveWorker(w);
        const luong = await a.salary("Công nhân cơ hữu","Xây","Bậc 1");
        const after = (await a.listWorkers()).length;
        const v = await a.validateWorker(w);
        const prov = (await a.provinces()).length;
        const wards = (await a.wards("12")).length;
        const ocrTest = await a.testProvider("ocr", null);
        const addr = await a.addressConvert("Thôn A, Xã Mường Kim, Huyện Than Uyên, Tỉnh Lai Châu");
        const parsed = await a.parseText("Thợ hàn bậc 3, Agribank 999988887777666, đt 0912345678");
        const intake = await a.intakeProcess({ text: "Nguyễn Văn A Agribank 999988887777666, dt 0912345678, Thợ hàn bậc 3", images: [] });
        await a.removeWorker(w.id);
        const final = (await a.listWorkers()).length;
        return { hasId: !!w.id, before, after, final, luong, warnCount: v.warnings.length, prov, wards, ocrOk: typeof ocrTest.ok==='boolean', addrTinh: addr && addr.tinh, parsedAcc: parsed.soTaiKhoan, intakeBank: intake.draft.tenNganHang, intakeSkill: intake.draft.tayNghe, intakeProj: intake.draft.duAn };
      })()`);
      const checks = [
        ["worker:save trả id", res.hasId],
        ["danh sách tăng sau khi lưu", res.after === res.before + 1],
        ["xóa được (về số cũ)", res.final === res.before],
        ["tra lương qua IPC = 27tr", res.luong === 27000000],
        ["validate trả cảnh báo", res.warnCount >= 0],
        ["34 tỉnh qua IPC", res.prov === 34],
        ["có xã tỉnh 12 qua IPC", res.wards > 0],
        ["provider:test trả {ok}", res.ocrOk === true],
        [
          "address:convert qua IPC -> tỉnh đúng",
          res.addrTinh === "12 - Tỉnh Lai Châu",
        ],
        [
          "parse:text qua IPC -> số tài khoản",
          res.parsedAcc === "999988887777666",
        ],
        [
          "intake:process -> ngân hàng Agribank",
          /Agribank/.test(res.intakeBank || ""),
        ],
        ["intake:process -> tay nghề Thợ hàn", res.intakeSkill === "Thợ hàn"],
        [
          "intake:process -> dự án Vũng Áng",
          /Vũng Áng/.test(res.intakeProj || ""),
        ],
      ];
      let fail = 0;
      for (const [label, ok] of checks) {
        console.log((ok ? "  OK   " : "  FAIL ") + label);
        if (!ok) fail++;
      }
      console.log(
        fail
          ? `FUNCTEST FAIL (${fail})`
          : "FUNCTEST OK — IPC end-to-end hoạt động",
      );
      app.exit(fail ? 1 : 0);
    } catch (e) {
      console.log("FUNCTEST FAIL: " + e.message);
      app.exit(2);
    }
  });
  win.loadFile(path.join(appDir, "renderer", "index.html"));
  setTimeout(() => {
    console.log("FUNCTEST FAIL: timeout");
    app.exit(3);
  }, 20000);
});
