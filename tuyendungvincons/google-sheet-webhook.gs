const SPREADSHEET_ID = "YOUR_SHEET_ID";
const SHEET_NAME = "HoSoUngVien";

const HEADERS = [
  "ID",
  "Ngay gui",
  "Ho ten",
  "Nam sinh",
  "Que quan",
  "So dien thoai",
  "Du an",
  "Ngay du kien den",
  "Tay nghe",
  "Cap bac tay nghe",
  "Khac"
];

function getTargetSheet() {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = spreadsheet.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const body = e && e.postData && e.postData.contents
      ? JSON.parse(e.postData.contents)
      : {};

    const sheet = getTargetSheet();
    sheet.appendRow([
      body.id || "",
      body.createdAt || new Date().toISOString(),
      body.hoTen || "",
      body.namSinh || "",
      body.queQuan || "",
      body.soDienThoai || "",
      body.duAn || "",
      body.ngayDuKienDen || "",
      body.tayNghe || "",
      body.bacNghe || "",
      body.khac || ""
    ]);

    return jsonResponse({ ok: true, id: body.id || "" });
  } catch (error) {
    return jsonResponse({ ok: false, error: String(error) });
  }
}

function doGet() {
  return jsonResponse({
    ok: true,
    message: "Google Sheet webhook san sang nhan ho so ung vien."
  });
}
