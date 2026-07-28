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
  if (missing.length) return { error: "Vui lòng điền đầy đủ các mục bắt buộc.", record };

  const year = Number(record.namSinh);
  if (!Number.isInteger(year) || year < 1950 || year > 2010) {
    return { error: "Năm sinh chưa hợp lệ.", record };
  }

  if (!/^0\d{9}$/.test(record.soDienThoai)) {
    return { error: "Số điện thoại cần đủ 10 số và bắt đầu bằng 0.", record };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(record.ngayDuKienDen)) {
    return { error: "Ngày dự kiến đến chưa hợp lệ.", record };
  }

  return { record };
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Phương thức không hỗ trợ." });
    return;
  }

  const result = validateApplication(req.body || {});
  if (result.error) {
    res.status(400).json({ ok: false, error: result.error });
    return;
  }

  const webhookUrl = process.env.APPLICATION_WEBHOOK_URL;
  if (!webhookUrl) {
    res.status(503).json({
      ok: false,
      error: "Website online chưa cấu hình nơi nhận hồ sơ. Vui lòng liên hệ cán bộ tuyển dụng hoặc cấu hình APPLICATION_WEBHOOK_URL trên Vercel."
    });
    return;
  }

  const saved = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    ...result.record
  };

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(saved)
    });

    if (!response.ok) {
      throw new Error(`Webhook trả lỗi ${response.status}`);
    }

    res.status(200).json({ ok: true, id: saved.id });
  } catch (error) {
    res.status(502).json({
      ok: false,
      error: "Chưa gửi được hồ sơ về hệ thống lưu trữ. Vui lòng thử lại sau."
    });
  }
};
