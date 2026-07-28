const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const JSON_FILE = path.join(DATA_DIR, "applications.json");
const CSV_FILE = path.join(DATA_DIR, "applications.csv");
const DEFAULT_PORT = Number(process.env.PORT || 8090);
const MAX_BODY_BYTES = 96 * 1024;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml; charset=utf-8",
  ".ico": "image/x-icon"
};

function ensureDataFiles() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(JSON_FILE)) {
    fs.writeFileSync(JSON_FILE, "[]\n", "utf8");
  }
  if (!fs.existsSync(CSV_FILE)) {
    const header = [
      "Thoi gian gui",
      "Ho ten",
      "Nam sinh",
      "Que quan",
      "So dien thoai",
      "Du an muon ung tuyen",
      "Ngay du kien den ky hop dong",
      "Tay nghe",
      "Cap bac tay nghe",
      "Khac"
    ];
    fs.writeFileSync(CSV_FILE, "\uFEFF" + header.join(",") + "\n", "utf8");
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function validateApplication(input) {
  const record = {
    hoTen: normalizeText(input.hoTen),
    namSinh: normalizeText(input.namSinh),
    queQuan: normalizeText(input.queQuan),
    soDienThoai: normalizeText(input.soDienThoai),
    duAn: normalizeText(input.duAn),
    ngayDuKienDen: normalizeText(input.ngayDuKienDen),
    tayNghe: normalizeText(input.tayNghe),
    bacNghe: normalizeText(input.bacNghe),
    khac: normalizeText(input.khac)
  };

  const missing = [];
  for (const key of ["hoTen", "namSinh", "queQuan", "soDienThoai", "duAn", "ngayDuKienDen", "tayNghe", "bacNghe"]) {
    if (!record[key]) missing.push(key);
  }
  if (missing.length) return { error: "Vui long dien day du cac muc bat buoc.", record };

  const year = Number(record.namSinh);
  if (!Number.isInteger(year) || year < 1950 || year > 2010) {
    return { error: "Nam sinh chua hop le.", record };
  }

  if (!/^0\d{9}$/.test(record.soDienThoai)) {
    return { error: "So dien thoai can du 10 so va bat dau bang 0.", record };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(record.ngayDuKienDen)) {
    return { error: "Ngay du kien den chua hop le.", record };
  }

  return { record };
}

function csvCell(value) {
  return `"${String(value || "").replace(/"/g, '""')}"`;
}

function saveApplication(record) {
  ensureDataFiles();
  const saved = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    ...record
  };

  let list = [];
  try {
    list = JSON.parse(fs.readFileSync(JSON_FILE, "utf8"));
    if (!Array.isArray(list)) list = [];
  } catch {
    list = [];
  }
  list.push(saved);
  fs.writeFileSync(JSON_FILE, JSON.stringify(list, null, 2) + "\n", "utf8");

  const row = [
    saved.createdAt,
    saved.hoTen,
    saved.namSinh,
    saved.queQuan,
    saved.soDienThoai,
    saved.duAn,
    saved.ngayDuKienDen,
    saved.tayNghe,
    saved.bacNghe,
    saved.khac
  ].map(csvCell).join(",");
  fs.appendFileSync(CSV_FILE, row + "\n", "utf8");
  return saved;
}

function parseBody(req, res, callback) {
  let raw = "";
  req.on("data", (chunk) => {
    raw += chunk;
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) {
      sendJson(res, 413, { ok: false, error: "Du lieu gui qua lon." });
      req.destroy();
    }
  });
  req.on("end", () => {
    try {
      callback(JSON.parse(raw || "{}"));
    } catch {
      sendJson(res, 400, { ok: false, error: "Du lieu gui len khong hop le." });
    }
  });
}

function serveStatic(req, res) {
  const cleanUrl = decodeURIComponent(req.url.split("?")[0]);
  const relativePath = cleanUrl === "/" ? "/index.html" : cleanUrl;
  const target = path.normalize(path.join(PUBLIC_DIR, relativePath));
  if (!target.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(target, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Khong tim thay trang.");
      return;
    }
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[path.extname(target).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    res.end(data);
  });
}

function createServer() {
  return http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/api/health") {
      sendJson(res, 200, { ok: true, app: "tuyendungvincons" });
      return;
    }

    if (req.method === "POST" && req.url === "/api/apply") {
      parseBody(req, res, (body) => {
        const result = validateApplication(body);
        if (result.error) {
          sendJson(res, 400, { ok: false, error: result.error });
          return;
        }
        const saved = saveApplication(result.record);
        sendJson(res, 200, { ok: true, id: saved.id });
      });
      return;
    }

    if (req.method !== "GET") {
      sendJson(res, 405, { ok: false, error: "Phuong thuc khong ho tro." });
      return;
    }

    serveStatic(req, res);
  });
}

function listenWithFallback(port, attemptsLeft) {
  const server = createServer();
  server.on("error", (error) => {
    if (error.code === "EADDRINUSE" && attemptsLeft > 0) {
      listenWithFallback(port + 1, attemptsLeft - 1);
      return;
    }
    console.error(error.message);
    process.exit(1);
  });
  server.listen(port, "0.0.0.0", () => {
    ensureDataFiles();
    console.log(`TuyenDungVincons dang chay tai http://localhost:${port}`);
    console.log(`Ho so ung vien duoc luu trong: ${DATA_DIR}`);
  });
}

listenWithFallback(DEFAULT_PORT, 10);
