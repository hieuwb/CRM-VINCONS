"use strict";
// Self-test thu vien dung chung — chay: node shared/selftest.js
const path = require("path");
const fs = require("fs");
const JSZip = require("jszip");
const ExcelJS = require("exceljs");
const S = require("./index");
const common = require("./electron/common");

(async () => {
  let pass = 0,
    fail = 0;
  const ok = (cond, label) => {
    if (cond) {
      pass++;
      console.log("  OK  ", label);
    } else {
      fail++;
      console.log("  FAIL", label);
    }
  };

  console.log("== Danh muc ==");
  ok(S.directories.provinces().length === 34, "34 tỉnh");
  ok(S.directories.wardsOf("12").length > 0, "có xã/phường tỉnh Lai Châu (12)");
  ok(S.directories.banks().length === 52, "52 ngân hàng");
  ok(S.directories.skills().length === 16, "16 tay nghề");

  console.log("== Tra lương ==");
  ok(
    S.salary.lookup("Công nhân cơ hữu", "Xây", "Bậc 1") === 27000000,
    "Xây/Bậc 1 = 27.000.000",
  );
  ok(
    S.salary.lookup("Công nhân cơ hữu", "Phụ trợ", "") === 14000000,
    "Phụ trợ = 14.000.000",
  );
  ok(S.normalize.normalizeMoney("19") === 19000000, "lương net 19 = 19.000.000");
  ok(
    S.normalize.normalizeMoney("19 triệu") === 19000000,
    "lương net 19 triệu = 19.000.000",
  );
  const manualProject = S.normalize.worker(
    {
      hoTen: "Nguyen Van C",
      duAn: "DA Star City Thanh Hoa - TD 09.2",
    },
    {
      lists: {
        duAn: ["DA Star City Thanh Hoa - TD 09.1"],
      },
    },
  );
  ok(
    /09\.2/.test(manualProject.duAn || ""),
    "Nhap lieu giu Du an nguoi dung sua tay, khong doi ve list cu",
  );
  ok(
    S.normalize.formatProject("DA Điện mặt trời Điện Biên - TĐ 05.1.1") ===
      "DA Điện mặt trời Điện Biên - TĐ 05.1.1" &&
      S.settings.__test.normalizeProjectEntry(
        "DA Vinfast Hải Phòng - TĐ 01.1.3",
      ) === "DA Vinfast Hải Phòng - TĐ 01.1.3",
    "Ma TD nhieu cap 05.1.1 duoc giu nguyen",
  );
  ok(
    common.__test.rememberProject({
      ngay: "01.07.2026",
      duAn: "DA Dự án lịch sử - TĐ 99.9",
    }) === false,
    "Luu ho so khong tu chen du an lich su vao danh muc hien hanh",
  );
  const preserveOldProject = S.normalize.worker(
    {
      ngay: "01.07.2026",
      hoTen: "Nguyen Van Cu",
      duAn: "DA Du An Cu - TD 01.1",
    },
    {
      preserveProject: true,
      lists: {
        duAn: ["DA Du An Moi Tinh Moi - TD 01.1"],
      },
    },
  );
  ok(
    preserveOldProject.duAn === "DA Du An Cu - TD 01.1",
    "Danh muc du an moi khong doi du an ho so cu",
  );
  ok(
    S.normalize.normalizeNoiCap(
      "Cục cảnh sát quản lý hành chính về trật tự xã hội",
    ) === "Cục CS QLHC về TTXH",
    "nơi cấp CCCD đầy đủ -> viết tắt theo mẫu",
  );

  const helperSalary = S.normalize.worker({
    chucDanh: "Công nhân cơ hữu",
    tayNghe: "",
    bacLuong: "Bậc 2",
  });
  ok(helperSalary.tayNghe === "Phụ trợ", "Cong nhan co huu trong nghe -> Phu tro");
  ok(!helperSalary.bacLuong, "Phu tro khong co bac luong");
  ok(helperSalary.luongNet === 14000000, "Phu tro tu tinh luong net 14.000.000");
  const helperText = S.normalize.worker({
    chucDanh: "Công nhân cơ hữu",
    tayNghe: "phụ trợ",
    bacLuong: "Bậc 3",
  });
  ok(helperText.tayNghe === "Phụ trợ", "ghi phu tro -> tay nghe Phu tro");
  ok(!helperText.bacLuong, "ghi phu tro -> xoa bac luong");
  const bankAccountKept = S.normalize.worker({
    hoTen: "HOANG ANH",
    soDienThoai: "0912345678",
    soTaiKhoan: "190291234567800",
    tenNganHang: "Techcombank",
  });
  ok(bankAccountKept.soTaiKhoan === "190291234567800", "normalize keeps bank account containing phone digits");
  ok(/Techcombank/.test(bankAccountKept.tenNganHang || ""), "normalize keeps bank name");
  const collaboratorKept = S.normalize.worker({
    congTacVien: "NGUYỄN THỊ LAN",
  });
  ok(
    collaboratorKept.congTacVien === "Nguyễn Thị Lan",
    "Nhập liệu chuẩn hóa và giữ tên cộng tác viên",
  );
  ok(
    !Object.prototype.hasOwnProperty.call(S.worker.COLS, "congTacVien"),
    "Cộng tác viên không có cột trong file Excel trình tuyển dụng",
  );

  console.log("== SDT ==");
  ok(S.phone.classify("0912345678").valid === true, "SĐT hợp lệ");
  ok(S.phone.classify("0123456789").valid === false, "SĐT rác bị loại");
  ok(
    S.phone.extractFromText("Liên hệ 0977.257.423 nhé").length === 1,
    "trích SĐT từ text",
  );

  console.log("== Mã hóa CCCD ==");
  const buf = Buffer.from("anh-cccd-gia-lap");
  const enc = S.secure.encryptBuffer(buf);
  ok(!enc.equals(buf), "ảnh được mã hóa (khác bản gốc)");
  ok(S.secure.decryptBuffer(enc).equals(buf), "giải mã khớp bản gốc");
  ok(S.secure.mask("012345678901") === "012******901", "che số CCCD");

  console.log("== Excel xuất/nhập (round-trip) ==");
  const w = S.worker.empty();
  Object.assign(w, {
    hoTen: "Hoàng Thị Pèn",
    ngaySinh: "26.03.1984",
    gioiTinh: "Nữ",
    soDienThoai: "0912345678",
    cccd: "012345678901",
    ngayCap: "27.01.2026",
    duAn: "DA NMĐ Lai Châu-Tiểu đoàn 07.1",
    coSo: "PTLLTC MB2",
    tayNghe: "Phụ trợ",
    bacLuong: "Bậc 1",
    luongNet: 14000000,
    soTaiKhoan: "0123456789",
    tenNganHang: "NH TMCP Quân Đội (MB Bank)-All branches-01311001",
    canBoDanhGia: "Nhân viên A",
  });
  w.ttru = {
    country: "Việt Nam",
    tinh: "12 - Tỉnh Lai Châu",
    huyen: "",
    xa: "03637 - Xã Mường Kim",
    chiTiet: "",
  };
  const out = path.join(S.paths.exportDir(), "_selftest_export.xlsx");
  const r = await S.excel.exportWorkers([w], out);
  ok(fs.existsSync(out), "file Excel được tạo");

  const templateZip = await JSZip.loadAsync(fs.readFileSync(S.paths.TEMPLATE));
  const outZip = await JSZip.loadAsync(fs.readFileSync(out));
  const templateWb = await templateZip.file("xl/workbook.xml").async("string");
  const outWb = await outZip.file("xl/workbook.xml").async("string");
  const countDefinedNames = (xml) => (xml.match(/<definedName\b/g) || []).length;
  ok(
    countDefinedNames(outWb) === countDefinedNames(templateWb),
    "Excel export giữ nguyên named range của mẫu",
  );
  let hasEmptyConditionalFormatting = false;
  for (const name of Object.keys(outZip.files)) {
    if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) continue;
    const xml = await outZip.file(name).async("string");
    if (/<conditionalFormatting\b[^>]*\/>/.test(xml)) {
      hasEmptyConditionalFormatting = true;
      break;
    }
  }
  ok(
    !hasEmptyConditionalFormatting,
    "Excel export không sinh conditionalFormatting rỗng",
  );
  ok(!outZip.file("xl/calcChain.xml"), "Excel export bỏ calcChain cũ");
  const outSheet = await outZip.file("xl/worksheets/sheet1.xml").async("string");
  const outStyles = await outZip.file("xl/styles.xml").async("string");
  const cellXfs = outStyles.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)[1];
  const xfList = [];
  let xfPos = 0;
  while (xfPos < cellXfs.length) {
    const start = cellXfs.indexOf("<xf", xfPos);
    if (start < 0) break;
    const openEnd = cellXfs.indexOf(">", start);
    const openTag = cellXfs.slice(start, openEnd + 1);
    if (/\/\s*>$/.test(openTag)) {
      xfList.push(openTag);
      xfPos = openEnd + 1;
    } else {
      const closeEnd = cellXfs.indexOf("</xf>", openEnd);
      xfList.push(cellXfs.slice(start, closeEnd + 5));
      xfPos = closeEnd + 5;
    }
  }
  const cellStyle = (ref) =>
    Number(outSheet.match(new RegExp(`<c\\b[^>]*r="${ref}"[^>]*`))[0].match(/s="(\d+)"/)[1]);
  const hasQuotePrefix = (ref) => /quotePrefix="1"/.test(xfList[cellStyle(ref)] || "");
  ok(hasQuotePrefix("K4"), "Excel export: SĐT có dấu nháy đầu");
  ok(hasQuotePrefix("Q4"), "Excel export: CCCD có dấu nháy đầu");
  ok(hasQuotePrefix("AI4"), "Excel export: số tài khoản có dấu nháy đầu");
  ok(
    !hasQuotePrefix("AQ4") && /<c\b[^>]*r="AQ4"[^>]*><v>14000000<\/v><\/c>/.test(outSheet),
    "Excel export: lương net vẫn là số",
  );

  const summaryOut = path.join(S.paths.exportDir(), "_selftest_summary_export.xlsx");
  const summaryWorker = {
    ...w,
    tongHopTinhTrang: "Dang lam",
    maCongNhan: "CN001",
    ngayCoMa: "12.07.2026",
  };
  await S.excel.exportWorkers([summaryWorker], summaryOut, {
    extraColumns: [
      { header: "Tinh trang tong hop", key: "tongHopTinhTrang" },
      { header: "Ma cong nhan", key: "maCongNhan" },
      { header: "Ngay co ma", key: "ngayCoMa" },
    ],
  });
  const summaryWb = new ExcelJS.Workbook();
  await summaryWb.xlsx.readFile(summaryOut);
  const summaryWs = summaryWb.worksheets[0];
  ok(summaryWs.getCell("AV3").value === "Tinh trang tong hop", "Tong hop export: them cot tinh trang sau mau");
  ok(summaryWs.getCell("AV4").value === "Dang lam", "Tong hop export: giu tinh trang tong hop");
  ok(summaryWs.getCell("AW4").value === "CN001", "Tong hop export: giu ma cong nhan");

  const summaryTemplateOut = path.join(
    S.paths.exportDir(),
    "_selftest_summary_template_export.xlsx",
  );
  await S.excel.exportWorkers([summaryWorker], summaryTemplateOut, {
    template: S.paths.SUMMARY_TEMPLATE,
    extraColumns: [
      { key: "tongHopTinhTrang" },
      { key: "maCongNhan" },
      { key: "ngayCoMa" },
      { key: "ngayDoiLai" },
      { key: "ghiChuCapMa" },
      { key: "tinhTrangGioiThieu" },
      { key: "thongBaoNhanViec" },
    ],
  });
  const summaryTemplateZip = await JSZip.loadAsync(
    fs.readFileSync(summaryTemplateOut),
  );
  const summaryTemplateSheet = await summaryTemplateZip
    .file("xl/worksheets/sheet1.xml")
    .async("string");
  ok(
    /<conditionalFormatting\b[^>]*sqref="A4:BB168"[^>]*>[\s\S]*?MOD\(ROW\(\),2\)=0/.test(
      summaryTemplateSheet,
    ),
    "Tong hop export: mau sac xen ke phu toan bo A:BB",
  );
  const actualSummaryWb = new ExcelJS.Workbook();
  await actualSummaryWb.xlsx.readFile(summaryTemplateOut);
  const actualSummaryWs = actualSummaryWb.worksheets[0];
  ok(
    actualSummaryWs.getCell("AV4").value === "Dang lam" &&
      actualSummaryWs.getCell("AW4").value === "CN001" &&
      actualSummaryWs.getCell("AX4").value === "12.07.2026",
    "Tong hop export: file mau that mo duoc va dung cot chi tiet",
  );

  const back = await S.excel.importWorkers(out);
  ok(back.length === 1, "đọc lại 1 dòng");
  ok(back[0].hoTen === "Hoàng Thị Pèn", "họ tên khớp sau round-trip");
  ok(back[0].cccd === "012345678901", "CCCD khớp");
  ok(back[0].ttru.tinh === "12 - Tỉnh Lai Châu", "tỉnh thường trú khớp");
  ok(back[0].ttru.xa === "03637 - Xã Mường Kim", "xã thường trú khớp");
  ok(String(back[0].soDienThoai) === "0912345678", "SĐT khớp");

  console.log("== Excel theo doi ung vien ==");
  const trackFile = path.join(__dirname, "..", "data", "_selftest_candidates.xlsx");
  const trackWb = new ExcelJS.Workbook();
  const trackWs = trackWb.addWorksheet("Theo doi");
  trackWs.addRow([
    "Stt",
    "Dự án",
    "Mã nhân viên",
    "Họ và tên",
    "Chức danh",
    "Số CMND/Hộ chiếu",
    "Ngày trình tuyển dụng",
    "Ngày đến dự án",
    "Ngày vào làm việc",
    "Điện thoại di động",
    "Tình trạng",
    "Cán bộ PT LLTC",
  ]);
  trackWs.addRow([
    1,
    "DA Vũng Áng Hà Tĩnh",
    "NV001",
    "HOÀNG ANH",
    "Công nhân",
    "012345678901",
    "01/07/2026",
    "02/07/2026",
    "03/07/2026",
    "0912345678",
    "Đã ký hợp đồng",
    "NGUYỄN VĂN A",
  ]);
  await trackWb.xlsx.writeFile(trackFile);
  const candidates = await S.candidate.importExcel(trackFile);
  ok(candidates.length === 1, "candidate import: đọc 1 dòng");
  ok(candidates[0].hoTen === "Hoàng Anh", "candidate import: tên đúng mẫu");
  ok(candidates[0].cccd === "012345678901", "candidate import: CCCD");
  ok(
    candidates[0].ngayDenDuAn === "02.07.2026",
    "candidate import: ngày đến dự án",
  );
  const cw = S.candidate.toWorker(candidates[0]);
  ok(cw.trangThaiCapMa === "da_ky", "candidate -> cấp mã: trạng thái đã ký");
  ok(cw.maNV === "NV001", "candidate -> worker: mã nhân viên");
  try {
    fs.unlinkSync(trackFile);
  } catch (_) {}

  console.log("== Validation ==");
  const v = S.worker.validate(w);
  ok(Array.isArray(v.warnings), "validate trả cảnh báo");
  const bad = S.worker.empty();
  bad.cccd = "123";
  ok(
    S.worker.validate(bad).errors.some((e) => e.includes("CCCD")),
    "bắt lỗi CCCD < 12 số",
  );

  console.log("== Đổi địa chỉ (offline match) ==");
  const m = S.providers.address.matchToDirectory(
    "Tỉnh Lai Châu",
    "Xã Mường Kim",
  );
  ok(m.tinh === "12 - Tỉnh Lai Châu", "map tên tỉnh -> chuỗi danh mục");
  ok(/Mường Kim/.test(m.xa), "map tên xã -> chuỗi danh mục");
  const conv = await S.providers.address.convert(
    "Thôn A, Xã Mường Kim, Huyện Than Uyên, Tỉnh Lai Châu",
    { config: { provider: "ai" } },
  );
  ok(
    conv && conv.tinh === "12 - Tỉnh Lai Châu",
    "convert (fallback offline) ra tỉnh đúng",
  );

  console.log("== Fuzzy match (ngân hàng / tay nghề / dự án) ==");
  ok(/Agribank/.test(S.match.bank("agribank") || ""), "agribank -> Agribank");
  ok(/Vietcombank/.test(S.match.bank("vcb") || ""), "vcb -> Vietcombank");
  ok(/MB Bank/.test(S.match.bank("mb") || ""), "mb -> MB Bank");
  ok(/Techcombank/.test(S.match.bank("Techcombank") || ""), "Techcombank -> Techcombank");
  ok(
    /Techcombank/.test(S.match.bank("ngân hàng viết tắt Techcombank") || ""),
    "câu có brand Techcombank -> Techcombank",
  );
  ok(
    S.match.bank("Điện thoại") === null,
    "không nhầm 'Điện thoại' thành ngân hàng",
  );
  ok(S.match.skill("tho han") === "Thợ hàn", "tho han -> Thợ hàn");
  ok(S.match.grade("bậc 3") === "Bậc 3", "bậc 3 -> Bậc 3");
  const projs = [
    "DA Vũng Áng (Cụm nhà máy xe điện) TĐ092",
    "DA Vinhomes Ocean Park 1 TĐ101",
  ];
  ok(
    /Vũng Áng/.test(S.match.project("Vũng áng Hà Tĩnh", projs) || ""),
    "Vũng áng -> dự án Vũng Áng",
  );

  console.log("== Bộ đọc tin nhắn lộn xộn (parse) ==");
  const messy = `Số tài khoản:\n999988887777666.\nNguyễn Văn An. agribank\nĐiện thoại. 0912345678\nThợ hàn bậc 3 ! Dự án Vũng Áng Hà Tĩnh`;
  const pr = S.parse.parseText(messy, {
    skills: S.directories.skills(),
    projects: projs,
  });
  ok(pr.soDienThoai === "0912345678", "parse: SĐT");
  ok(pr.soTaiKhoan === "999988887777666", "parse: số tài khoản");
  ok(/Agribank/.test(pr.tenNganHang || ""), "parse: ngân hàng Agribank");
  ok(pr.hoTen === "Nguyễn Văn An", "parse: họ tên");
  ok(
    pr.tayNghe === "Thợ hàn" && pr.bacLuong === "Bậc 3",
    "parse: tay nghề + bậc",
  );
  ok(/Vũng Áng/.test(pr.duAn || ""), "parse: dự án");
  const batchText =
    "CCCD 012345678901, NGUYỄN VĂN A, SĐT 0912345678 // NGUYỄN VĂN B 123456789012 0987654321";
  const parts = S.parse.splitProfiles(batchText);
  ok(parts.length === 2, "parse: tách nhiều hồ sơ bằng //");
  const p1 = S.normalize.worker(S.parse.parseText(parts[0], {
    skills: S.directories.skills(),
    projects: projs,
  }));
  ok(p1.cccd === "012345678901", "parse batch: CCCD hồ sơ 1");
  ok(p1.soDienThoai === "0912345678", "parse batch: SĐT hồ sơ 1");
  ok(p1.hoTen === "Nguyễn Văn A", "parse batch: tên viết hoa -> đúng mẫu");

  console.log("== AI đa nhà cung cấp (cấu hình) ==");
  ok(
    S.providers.ai.modelFor({ provider: "claude" }) === "claude-haiku-4-5",
    "model mặc định claude",
  );
  ok(
    S.providers.ai.keyFor({ provider: "openai", openaiKey: "X" }) === "X",
    "lấy đúng key theo provider",
  );

  console.log("== Facebook nhiều Page ==");
  const fbPages = S.providers.facebook.configuredPages({
    token: "OLD",
    pageId: "OLD_PAGE",
    pages: [
      { name: "Page A", pageId: "A", token: "TA" },
      { name: "Page B", pageId: "B", token: "TB" },
    ],
  });
  ok(fbPages.length === 2, "Facebook dùng danh sách nhiều Page");
  ok(
    fbPages.map((p) => p.pageId).join(",") === "A,B",
    "Facebook không trộn Page cũ khi pages[] đã có dữ liệu",
  );

  console.log("== OCR CCCD mặt sau ==");
  const backText =
    "Ngày, tháng, năm 01/01/2024\nNơi cấp: Cục cảnh sát quản lý hành chính về trật tự xã hội";
  const backFields = S.providers.ocr.parseCccdText(backText);
  ok(backFields.ngayCap === "01.01.2024", "OCR mặt sau: ngày cấp");
  ok(
    backFields.noiCap === "Cục CS QLHC về TTXH",
    "OCR mặt sau: nơi cấp viết tắt đúng mẫu",
  );

  console.log("== Dong bo ho so ==");
  const syncBase = {
    hoTen: "Nguyen Van A",
    duAn: "DA cu",
    trangThaiCapMa: "dang_lam",
    daCoMa: true,
    maCongNhan: "CN-001",
    ghiChuCapMa: "Da xu ly",
  };
  const syncIncoming = {
    hoTen: "Nguyễn Văn A",
    duAn: "DA moi",
    trangThaiCapMa: "doi_ngay",
    daCoMa: false,
    maCongNhan: "",
    ghiChuCapMa: "Tu Nhap lieu",
  };
  const syncMerged = common.__test.mergeSyncedWorker(syncBase, syncIncoming);
  ok(syncMerged.hoTen === "Nguyễn Văn A", "đồng bộ cập nhật họ tên có dấu");
  ok(syncMerged.duAn === "DA moi", "đồng bộ cập nhật dữ liệu hồ sơ mới");
  const collaboratorSynced = common.__test.mergeSummaryWorker(
    { hoTen: "Nguyễn Văn A", congTacVien: "" },
    { hoTen: "Nguyễn Văn A", congTacVien: "Trần Thị Mai" },
  );
  ok(
    collaboratorSynced.congTacVien === "Trần Thị Mai",
    "Tổng hợp nhận cộng tác viên từ Nhập liệu",
  );
  ok(
    syncMerged.trangThaiCapMa === "dang_lam" &&
      syncMerged.daCoMa === true &&
      syncMerged.maCongNhan === "CN-001" &&
      syncMerged.ghiChuCapMa === "Da xu ly",
    "đồng bộ không ghi đè trạng thái Cấp mã",
  );
  const newestIntake = common.__test.latestWorkersByKey([
    {
      cccd: "001234567890",
      hoTen: "Tên cũ",
      ngay: "20.07.2026",
      ngayDuKienDen: "30.07.2026",
      updatedAt: "2026-07-23T12:00:00.000Z",
    },
    {
      cccd: "001234567890",
      hoTen: "Tên mới",
      ngay: "22.07.2026",
      ngayDuKienDen: "24.07.2026",
      updatedAt: "2026-07-22T12:00:00.000Z",
    },
  ]);
  ok(
    newestIntake.length === 1 && newestIntake[0].hoTen === "Tên Mới",
    "đồng bộ ưu tiên ngày nhập liệu mới nhất, không nhầm ngày hẹn",
  );
  const capMaExportPrepared = common.__test.prepareExportWorker(
    {
      hoTen: "Nguyen Van B",
      ngay: "02.07.2026",
      ngayThucTeDen: "05.07.2026",
      trangThaiCapMa: "da_ky",
      daKyHopDong: true,
    },
    { kind: "capma" },
  );
  ok(
    capMaExportPrepared.ngay === "02.07.2026",
    "Cap ma export giu ngay trinh TD tu Nhap lieu",
  );
  const sourceMerged = common.__test.mergeSummarySources(
    { hoTen: "Nguyễn Văn A", ngayThucTeDen: "10.07.2026" },
    { hoTen: "Nguyen Van A", ngayThucTeDen: "11.07.2026", trangThaiCapMa: "dang_lam" },
  );
  ok(sourceMerged.hoTen === "Nguyễn Văn A", "Tổng hợp ưu tiên tên từ Nhập liệu");
  ok(sourceMerged.ngayThucTeDen === "11.07.2026", "Tổng hợp nhận NTTĐDA từ Cấp mã");
  const sourceCodeDate = common.__test.mergeSummarySources(
    { hoTen: "Nguyễn Văn A", ngayCoMa: "" },
    { hoTen: "Nguyen Van A", ngayCoMa: "12.07.2026" },
  );
  ok(sourceCodeDate.ngayCoMa === "12.07.2026", "Tổng hợp nhận Ngày có mã từ Cấp mã khi còn trống");
  const summaryMerged = common.__test.mergeSummaryWorker(
    {
      hoTen: "Nguyễn Văn A",
      tongHopTinhTrang: "Đang làm",
      ghiChu: "Da goi xac nhan",
      trangThaiCapMa: "dang_lam",
      daCoMa: true,
    },
    {
      hoTen: "Nguyễn Văn A Mới",
      tongHopTinhTrang: "Chờ cấp mã",
      ghiChu: "Tu Nhap lieu",
      trangThaiCapMa: "doi_ngay",
      daCoMa: false,
    },
  );
  ok(summaryMerged.hoTen === "Nguyễn Văn A Mới", "Tổng hợp vẫn nhận dữ liệu hồ sơ mới");
  ok(
    summaryMerged.tongHopTinhTrang === "Đang làm" &&
      summaryMerged.ghiChu === "Da goi xac nhan" &&
      summaryMerged.trangThaiCapMa === "dang_lam" &&
      summaryMerged.daCoMa === true,
    "đồng bộ không ghi đè tình trạng đã lưu ở Tổng hợp",
  );
  const summaryLockedProject = common.__test.mergeSummaryWorker(
    {
      hoTen: "Nguyen Van A",
      duAn: "DA Da Sua Tay - TD 01.1",
      _tongHopLockedFields: ["duAn"],
    },
    {
      hoTen: "Nguyen Van A",
      duAn: "DA Tu Nhap Lieu - TD 02.1",
    },
  );
  ok(
    summaryLockedProject.duAn === "DA Da Sua Tay - TD 01.1",
    "Tong hop khong bi dong bo/import ghi de Du an da sua tay",
  );
  const summaryCodeDate = common.__test.mergeSummaryWorker(
    { hoTen: "Nguyễn Văn A", ngayCoMa: "10.07.2026" },
    { hoTen: "Nguyễn Văn A", ngayCoMa: "12.07.2026" },
  );
  ok(
    summaryCodeDate.ngayCoMa === "10.07.2026",
    "Ngày có mã ở Tổng hợp không bị Cấp mã ghi đè",
  );

  console.log(`\n== KET QUA: ${pass} OK, ${fail} FAIL ==`);
  try {
    fs.unlinkSync(out);
  } catch (_) {}
  try {
    fs.unlinkSync(summaryOut);
  } catch (_) {}
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("LOI SELFTEST:", e);
  process.exit(2);
});
