"use strict";
// Doc/ghi Excel theo DUNG mau VINCONS.
// Chien luoc: mo ban sao mau that (giu nguyen danh muc + dropdown + dinh dang),
// xoa cac dong du lieu cu (tu dong 4), ghi du lieu cong nhan moi, luu file xuat.
const ExcelJS = require("exceljs");
const fs = require("fs");
const path = require("path");
const JSZip = require("jszip");
const { COLS, DATA_START_ROW, empty } = require("./worker");
const { TEMPLATE } = require("./paths");
const normalize = require("./normalize");

const SHEET = "ZA - Dữ liệu nhập";

// Lam phang ho so -> { colIndex: value }
function flatten(w) {
  const a = w.ttru || {};
  const b = w.htai && (w.htai.tinh || w.htai.xa) ? w.htai : w.ttru || {};
  const c = w.lamViec && (w.lamViec.tinh || w.lamViec.xa) ? w.lamViec : {};
  const map = {};
  const set = (field, val) => {
    if (COLS[field]) map[COLS[field]] = val == null ? "" : val;
  };
  for (const k of Object.keys(COLS)) {
    if (k.startsWith("ttru_") || k.startsWith("htai_") || k.startsWith("lv_"))
      continue;
    if (k === "stt") continue;
    set(k, w[k]);
  }
  // Dia chi thuong tru
  map[COLS.ttru_country] = a.country || "Việt Nam";
  map[COLS.ttru_tinh] = a.tinh || "";
  map[COLS.ttru_huyen] = a.huyen || ""; // bo trong theo mau
  map[COLS.ttru_xa] = a.xa || "";
  map[COLS.ttru_chiTiet] = a.chiTiet || "";
  // Dia chi hien tai (mac dinh = thuong tru neu trong)
  map[COLS.htai_country] = b.country || "Việt Nam";
  map[COLS.htai_tinh] = b.tinh || "";
  map[COLS.htai_huyen] = b.huyen || "";
  map[COLS.htai_xa] = b.xa || "";
  map[COLS.htai_chiTiet] = b.chiTiet || "";
  // Noi lam viec (chi dien neu co)
  if (c.tinh || c.xa) {
    map[COLS.lv_country] = c.country || "Việt Nam";
    map[COLS.lv_tinh] = c.tinh || "";
    map[COLS.lv_huyen] = c.huyen || "";
    map[COLS.lv_xa] = c.xa || "";
    map[COLS.lv_chiTiet] = c.chiTiet || "";
  }
  return map;
}

// Doc nguoc tu file Excel -> danh sach ho so (cho app Cap ma import)
async function importWorkers(filePath) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const ws =
    wb.getWorksheet(SHEET) || wb.worksheets.find((sheet) => looksLikeWorkerSheet(sheet));
  if (!ws) return [];
  const inv = {}; // colIndex -> field
  for (const [field, col] of Object.entries(COLS)) inv[col] = field;
  const out = [];
  const last = ws.rowCount;
  for (let r = DATA_START_ROW; r <= last; r++) {
    const row = ws.getRow(r);
    const hoTen = cellText(row.getCell(COLS.hoTen));
    if (!hoTen) continue; // dong trong
    const w = empty();
    w.ttru = { country: "Việt Nam", tinh: "", huyen: "", xa: "", chiTiet: "" };
    w.htai = { country: "Việt Nam", tinh: "", huyen: "", xa: "", chiTiet: "" };
    w.lamViec = {
      country: "Việt Nam",
      tinh: "",
      huyen: "",
      xa: "",
      chiTiet: "",
    };
    for (let c = 1; c <= 47; c++) {
      const field = inv[c];
      if (!field || field === "stt") continue;
      const val = cellText(row.getCell(c));
      assignField(w, field, val);
    }
    out.push(normalize.worker(w));
  }
  return out;
}

function normHeader(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

function looksLikeWorkerSheet(ws) {
  const text = [];
  for (const r of [1, 2, 3]) {
    const row = ws.getRow(r);
    for (const c of [
      COLS.duAn,
      COLS.hoTen,
      COLS.soDienThoai,
      COLS.cccd,
      COLS.soTaiKhoan,
      COLS.luongNet,
    ]) {
      text.push(cellText(row.getCell(c)));
    }
  }
  const n = normHeader(text.join(" "));
  return (
    /ho va ten/.test(n) &&
    /cccd|cmnd/.test(n) &&
    /so dien thoai|dien thoai/.test(n)
  );
}

function assignField(w, field, val) {
  if (field.startsWith("ttru_")) w.ttru[field.slice(5)] = val;
  else if (field.startsWith("htai_")) w.htai[field.slice(5)] = val;
  else if (field.startsWith("lv_")) w.lamViec[field.slice(3)] = val;
  else w[field] = val;
}

function cellText(cell) {
  const v = cell && cell.value;
  if (v == null) return "";
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const p = (n) => String(n).padStart(2, "0");
    return `${p(v.getDate())}.${p(v.getMonth() + 1)}.${v.getFullYear()}`;
  }
  if (typeof v === "object") {
    if (v.result instanceof Date && !Number.isNaN(v.result.getTime())) {
      const p = (n) => String(n).padStart(2, "0");
      return `${p(v.result.getDate())}.${p(v.result.getMonth() + 1)}.${v.result.getFullYear()}`;
    }
    if (v.text) return String(v.text).trim();
    if (v.result != null) return String(v.result).trim();
    if (v.richText)
      return v.richText
        .map((t) => t.text)
        .join("")
        .trim();
    return "";
  }
  return String(v).trim();
}

function attrs(tag) {
  const out = {};
  for (const m of String(tag || "").matchAll(/([\w:]+)="([^"]*)"/g)) {
    out[m[1]] = m[2];
  }
  return out;
}

function decodeXmlAttr(s) {
  return String(s || "")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function escapeXml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function colName(n) {
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function colIndex(name) {
  let n = 0;
  for (const ch of String(name || "")) {
    if (ch < "A" || ch > "Z") continue;
    n = n * 26 + ch.charCodeAt(0) - 64;
  }
  return n;
}

function sheetTargetPath(target) {
  let t = String(target || "").replace(/\\/g, "/");
  if (!t) return "";
  if (t.startsWith("/")) t = t.slice(1);
  if (t.startsWith("xl/")) return t;
  return `xl/${t}`;
}

async function worksheetPath(zip, sheetName) {
  const workbookXml = await zip.file("xl/workbook.xml").async("string");
  const relsXml = await zip.file("xl/_rels/workbook.xml.rels").async("string");
  const rels = {};
  for (const m of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const a = attrs(m[0]);
    rels[a.Id] = a.Target;
  }
  for (const m of workbookXml.matchAll(/<sheet\b[^>]*>/g)) {
    const a = attrs(m[0]);
    if (decodeXmlAttr(a.name) === sheetName) {
      return sheetTargetPath(rels[a["r:id"]]);
    }
  }
  return "xl/worksheets/sheet1.xml";
}

async function removeCalcChain(zip) {
  zip.remove("xl/calcChain.xml");
  const relPath = "xl/_rels/workbook.xml.rels";
  const contentTypesPath = "[Content_Types].xml";
  const relFile = zip.file(relPath);
  if (relFile) {
    const rels = await relFile.async("string");
    zip.file(
      relPath,
      rels.replace(/<Relationship\b[^>]*calcChain[^>]*\/>/g, ""),
    );
  }
  const contentFile = zip.file(contentTypesPath);
  if (contentFile) {
    const contentTypes = await contentFile.async("string");
    zip.file(
      contentTypesPath,
      contentTypes.replace(
        /<Override\b[^>]*\/xl\/calcChain\.xml[^>]*\/>/g,
        "",
      ),
    );
  }
}

function collectTemplateStyle(sheetXml) {
  const rowMatch = sheetXml.match(
    new RegExp(`<row\\b[^>]*r="${DATA_START_ROW}"[\\s\\S]*?<\\/row>`),
  );
  const rowXml = rowMatch ? rowMatch[0] : "";
  const rowOpen = rowXml.match(/<row\b[^>]*>/)?.[0] || '<row r="4">';
  const rowAttrs = rowOpen
    .replace(/^<row\b/, "")
    .replace(/\/?>$/, "")
    .replace(/\s+r="[^"]*"/, "");
  const rowStyle = attrs(rowOpen).s || "";
  const styles = {};
  const scan = new RegExp(
    `<row\\b[^>]*r="(\\d+)"[\\s\\S]*?<\\/row>`,
    "g",
  );
  for (const rm of sheetXml.matchAll(scan)) {
    const r = Number(rm[1]);
    if (r < DATA_START_ROW || r > 14) continue;
    for (const cm of rm[0].matchAll(/<c\b[^>]*>/g)) {
      const a = attrs(cm[0]);
      const ref = String(a.r || "").match(/^([A-Z]+)/);
      if (ref && a.s && !styles[ref[1]]) styles[ref[1]] = a.s;
    }
  }
  return { rowAttrs, rowStyle, styles };
}

function parseXfs(body) {
  const out = [];
  let pos = 0;
  while (pos < body.length) {
    const start = body.indexOf("<xf", pos);
    if (start < 0) break;
    const openEnd = body.indexOf(">", start);
    if (openEnd < 0) break;
    const openTag = body.slice(start, openEnd + 1);
    if (/\/\s*>$/.test(openTag)) {
      out.push(openTag);
      pos = openEnd + 1;
      continue;
    }
    const closeEnd = body.indexOf("</xf>", openEnd);
    if (closeEnd < 0) break;
    out.push(body.slice(start, closeEnd + 5));
    pos = closeEnd + 5;
  }
  return out;
}

function addQuotePrefixToXf(xf) {
  if (/quotePrefix="1"/.test(xf)) return xf;
  if (/quotePrefix="0"/.test(xf)) return xf.replace(/quotePrefix="0"/, 'quotePrefix="1"');
  if (/\/\s*>$/.test(xf)) return xf.replace(/\/\s*>$/, ' quotePrefix="1"/>');
  return xf.replace(/^<xf\b([^>]*)>/, '<xf$1 quotePrefix="1">');
}

function addFillToXf(xf, fillId) {
  let out = xf;
  if (/fillId="\d+"/.test(out)) out = out.replace(/fillId="\d+"/, `fillId="${fillId}"`);
  else out = out.replace(/^<xf\b/, `<xf fillId="${fillId}"`);
  if (/applyFill="\d+"/.test(out)) out = out.replace(/applyFill="\d+"/, 'applyFill="1"');
  else if (/\/\s*>$/.test(out)) out = out.replace(/\/\s*>$/, ' applyFill="1"/>');
  else out = out.replace(/^<xf\b([^>]*)>/, '<xf$1 applyFill="1">');
  return out;
}

async function ensureAlternateFillStyles(zip, baseStyleIds, rgb) {
  const file = zip.file("xl/styles.xml");
  if (!file) return {};
  const original = await file.async("string");
  const fillsMatch = original.match(/<fills\b([^>]*)>([\s\S]*?)<\/fills>/);
  const xfsMatch = original.match(/<cellXfs\b([^>]*)>([\s\S]*?)<\/cellXfs>/);
  if (!fillsMatch || !xfsMatch) return {};
  const xfs = parseXfs(xfsMatch[2]);
  const fillRgb = String(rgb || "FFFFE699").replace(/^#/, "").toUpperCase();
  const fillXml = `<fill><patternFill patternType="solid"><fgColor rgb="${fillRgb}"/><bgColor rgb="${fillRgb}"/></patternFill></fill>`;
  const fillId = (fillsMatch[2].match(/<fill>/g) || []).length;
  const fillsOpen = fillsMatch[0]
    .match(/^<fills\b[^>]*>/)[0]
    .replace(/count="\d+"/, `count="${fillId + 1}"`);
  let updated = original.replace(
    /<fills\b[^>]*>[\s\S]*?<\/fills>/,
    `${fillsOpen}${fillsMatch[2]}${fillXml}</fills>`,
  );

  const map = {};
  for (const id of [...new Set(baseStyleIds.map(String).filter(Boolean))]) {
    if (!/^\d+$/.test(id)) continue;
    const idx = Number(id);
    const xf = xfs[idx];
    if (!xf) continue;
    map[id] = String(xfs.length);
    xfs.push(addFillToXf(xf, fillId));
  }
  const xfsOpen = xfsMatch[0]
    .match(/^<cellXfs\b[^>]*>/)[0]
    .replace(/count="\d+"/, `count="${xfs.length}"`);
  updated = updated.replace(
    /<cellXfs\b[^>]*>[\s\S]*?<\/cellXfs>/,
    `${xfsOpen}${xfs.join("")}</cellXfs>`,
  );
  zip.file("xl/styles.xml", updated);
  return map;
}

async function ensureQuotePrefixStyles(zip, baseStyleIds) {
  const file = zip.file("xl/styles.xml");
  if (!file) return {};
  const original = await file.async("string");
  const match = original.match(/<cellXfs\b([^>]*)>([\s\S]*?)<\/cellXfs>/);
  if (!match) return {};
  const xfs = parseXfs(match[2]);
  const map = {};
  for (const id of [...new Set(baseStyleIds.map(String).filter(Boolean))]) {
    if (!/^\d+$/.test(id)) continue;
    const idx = Number(id);
    const xf = xfs[idx];
    if (!xf) continue;
    if (/quotePrefix="1"/.test(xf)) {
      map[id] = id;
      continue;
    }
    map[id] = String(xfs.length);
    xfs.push(addQuotePrefixToXf(xf));
  }
  const openTag = match[0]
    .match(/^<cellXfs\b[^>]*>/)[0]
    .replace(/count="\d+"/, `count="${xfs.length}"`);
  const updated = original.replace(
    /<cellXfs\b[^>]*>[\s\S]*?<\/cellXfs>/,
    `${openTag}${xfs.join("")}</cellXfs>`,
  );
  zip.file("xl/styles.xml", updated);
  return map;
}

function isNumberCell(col, value) {
  if (col === COLS.stt || col === COLS.luongNet) return true;
  return false;
}

const QUOTE_PREFIX_COLS = new Set([
  COLS.maNV,
  COLS.soDienThoai,
  COLS.cccd,
  COLS.soTaiKhoan,
  COLS.maNVGioiThieu,
]);

function needsQuotePrefix(col, value) {
  if (isNumberCell(col, value)) return false;
  if (value == null || value === "") return false;
  const s = String(value).trim();
  if (!s) return false;
  return QUOTE_PREFIX_COLS.has(col) || /^\d+$/.test(s);
}

function cellXml(col, rowNumber, value, style, quoteStyles) {
  const ref = `${colName(col)}${rowNumber}`;
  const outStyle =
    needsQuotePrefix(col, value) && quoteStyles[String(style)]
      ? quoteStyles[String(style)]
      : style;
  const styleAttr = outStyle ? ` s="${outStyle}"` : "";
  if (value == null || value === "") return `<c r="${ref}"${styleAttr}/>`;
  if (isNumberCell(col, value)) {
    const n = Number(String(value).replace(/[,\s]/g, ""));
    if (Number.isFinite(n)) return `<c r="${ref}"${styleAttr}><v>${n}</v></c>`;
  }
  const text = escapeXml(value);
  const preserve = /^\s|\s$|\n/.test(String(value)) ? ' xml:space="preserve"' : "";
  return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t${preserve}>${text}</t></is></c>`;
}

function extraValue(worker, column) {
  if (!column) return "";
  if (typeof column.value === "function") return column.value(worker);
  return worker && column.key ? worker[column.key] : "";
}

function rowXml(rowNumber, values, templateStyle, quoteStyles, extraCells = [], opts = {}) {
  const cells = [];
  const useAlternate = !!opts.alternateRows && (rowNumber - DATA_START_ROW) % 2 === 1;
  const bandStyles = opts.bandStyles || {};
  const pickStyle = (style) =>
    useAlternate && bandStyles[String(style)] ? bandStyles[String(style)] : style;
  for (let c = 1; c <= 47; c++) {
    const letter = colName(c);
    const style = pickStyle(templateStyle.styles[letter] || templateStyle.rowStyle || "");
    cells.push(cellXml(c, rowNumber, values[c], style, quoteStyles));
  }
  for (const cell of extraCells) {
    const col = cell.col;
    const letter = colName(col);
    const style = pickStyle(
      cell.style ||
      templateStyle.styles[letter] ||
      templateStyle.styles.AU ||
      templateStyle.rowStyle ||
      "",
    );
    cells.push(cellXml(col, rowNumber, cell.value, style, quoteStyles));
  }
  return `<row r="${rowNumber}"${templateStyle.rowAttrs}>${cells.join("")}</row>`;
}

function appendExtraHeaderCells(row, rowNumber, extraColumns, templateStyle, quoteStyles) {
  if (!extraColumns.length) return row;
  const headerRow = DATA_START_ROW - 1;
  const cells = extraColumns.map((column, index) => {
    const col = 48 + index;
    const style =
      templateStyle.styles.AU ||
      templateStyle.styles[colName(47)] ||
      templateStyle.rowStyle ||
      "";
    return cellXml(col, rowNumber, rowNumber === headerRow ? column.header : "", style, quoteStyles);
  });
  return row.replace(/<\/row>$/, `${cells.join("")}</row>`);
}

function rowHasExtraTemplateCells(row) {
  for (const m of String(row || "").matchAll(/<c\b[^>]*r="([A-Z]+)\d+"/g)) {
    if (colIndex(m[1]) > 47) return true;
  }
  return false;
}

function templateDimensionLastCol(sheetXml) {
  const ref = String(sheetXml.match(/<dimension\b[^>]*ref="([^"]+)"/)?.[1] || "");
  const end = ref.includes(":") ? ref.split(":").pop() : ref;
  const col = String(end || "").match(/^[A-Z]+/)?.[0] || "AU";
  return Math.max(47, colIndex(col));
}

function templateDimensionLastRow(sheetXml) {
  const ref = String(sheetXml.match(/<dimension\b[^>]*ref="([^"]+)"/)?.[1] || "");
  const end = ref.includes(":") ? ref.split(":").pop() : ref;
  const row = Number(String(end || "").match(/\d+$/)?.[0] || "14");
  return Math.max(14, row || 14);
}

function expandSqref(sqref, lastRow) {
  return String(sqref || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) =>
      part.replace(
        /^(\$?[A-Z]{1,3})(\$?)(\d+):(\$?[A-Z]{1,3})(\$?)(\d+)$/,
        (m, c1, d1, r1, c2, d2, r2) => {
          if (Number(r1) >= DATA_START_ROW && Number(r2) === 14) {
            return `${c1}${d1}${r1}:${c2}${d2}${lastRow}`;
          }
          return m;
        },
      ),
    )
    .join(" ");
}

function expandDataValidationRanges(sheetXml, lastRow) {
  if (lastRow <= 14) return sheetXml;
  return sheetXml.replace(/sqref="([^"]+)"/g, (m, sqref) => {
    return `sqref="${expandSqref(sqref, lastRow)}"`;
  });
}

function fixAlternatingRowConditionalFormatting(sheetXml, lastCol, lastRow) {
  const sqref = `A${DATA_START_ROW}:${lastCol}${lastRow}`;
  return sheetXml.replace(
    /<conditionalFormatting\b[^>]*>[\s\S]*?MOD\(ROW\(\),2\)=0[\s\S]*?<\/conditionalFormatting>/g,
    (block) => block.replace(/sqref="[^"]*"/, `sqref="${sqref}"`),
  );
}

function patchWorksheetXml(sheetXml, workers, templateStyle, quoteStyles, opts = {}) {
  const extraColumns = Array.isArray(opts.extraColumns) ? opts.extraColumns : [];
  const fixed = workers.map((w) => flatten(normalize.worker(w)));
  const lastRow = Math.max(14, DATA_START_ROW + fixed.length - 1);
  const cfLastRow = Math.max(lastRow, templateDimensionLastRow(sheetXml));
  const lastCol = colName(Math.max(templateDimensionLastCol(sheetXml), 47 + extraColumns.length));

  const headerMatches = [];
  const sheetData = sheetXml.match(/<sheetData>([\s\S]*?)<\/sheetData>/);
  const body = sheetData ? sheetData[1] : "";
  for (const m of body.matchAll(/<row\b[^>]*r="(\d+)"[\s\S]*?<\/row>/g)) {
    const rowNumber = Number(m[1]);
    if (rowNumber < DATA_START_ROW) headerMatches.push({ rowNumber, xml: m[0] });
  }
  const hasTemplateExtraHeaders = headerMatches.some((row) =>
    rowHasExtraTemplateCells(row.xml),
  );
  const headerRows = headerMatches.map((row) =>
    hasTemplateExtraHeaders
      ? row.xml
      : appendExtraHeaderCells(row.xml, row.rowNumber, extraColumns, templateStyle, quoteStyles),
  );

  const dataRows = [];
  for (let r = DATA_START_ROW; r <= lastRow; r++) {
    const i = r - DATA_START_ROW;
    const values = fixed[i] ? { ...fixed[i], [COLS.stt]: i + 1 } : {};
    const extraCells = extraColumns.map((column, index) => ({
      col: 48 + index,
      value: fixed[i] ? extraValue(workers[i], column) : "",
    }));
    dataRows.push(rowXml(r, values, templateStyle, quoteStyles, extraCells, opts));
  }

  let out = sheetXml.replace(
    /<sheetData>[\s\S]*?<\/sheetData>/,
    `<sheetData>${headerRows.join("")}${dataRows.join("")}</sheetData>`,
  );
  out = out.replace(/<dimension ref="[^"]*"/, `<dimension ref="A1:${lastCol}${lastRow}"`);
  out = fixAlternatingRowConditionalFormatting(out, lastCol, cfLastRow);
  out = expandDataValidationRanges(out, lastRow);
  return out;
}

// Ghi danh sach ho so vao mau -> file xuat
async function exportWorkers(workers, outPath, opts = {}) {
  const templatePath =
    opts.template && fs.existsSync(opts.template) ? opts.template : TEMPLATE;
  const zip = await JSZip.loadAsync(fs.readFileSync(templatePath));
  const sheetPath = await worksheetPath(zip, SHEET);
  const sheetFile = zip.file(sheetPath);
  if (!sheetFile) throw new Error(`Khong tim thay sheet mau: ${SHEET}`);
  const sheetXml = await sheetFile.async("string");
  const templateStyle = collectTemplateStyle(sheetXml);
  const baseStyleIds = [
    templateStyle.rowStyle,
    ...Object.values(templateStyle.styles),
  ];
  const bandStyles = opts.alternateRows
    ? await ensureAlternateFillStyles(zip, baseStyleIds, opts.alternateFill || "FFFFE699")
    : {};
  const quoteStyles = await ensureQuotePrefixStyles(zip, [
    ...baseStyleIds,
    ...Object.values(bandStyles),
  ]);
  zip.file(
    sheetPath,
    patchWorksheetXml(sheetXml, workers, templateStyle, quoteStyles, {
      ...opts,
      bandStyles,
    }),
  );
  await removeCalcChain(zip);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const data = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
  });
  fs.writeFileSync(outPath, data);
  return { outPath, count: workers.length };
}

module.exports = { exportWorkers, importWorkers, SHEET };
