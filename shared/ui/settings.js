"use strict";
// Man hinh Cai dat dung chung (window.SettingsUI.open()).
// Cho phep nhap API key (FB/TikTok/Zalo/AI/OCR) + danh sach (du an, tay nghe,
// bac, to truong, nguoi gioi thieu) + duong dan mau Excel. Co nut kiem tra ket noi.
(function () {
  const E = (t, a, c) => UI.el(t, a, c);
  let cur = null;

  function field(label, value, onInput, hint, type) {
    const inp = E("input", { value: value || "", type: type || "text" });
    inp.addEventListener("input", () => onInput(inp.value));
    return E("label", { class: "field" }, [
      label,
      inp,
      hint ? E("span", { class: "small muted" }, hint) : null,
    ]);
  }

  function excelTemplateField(label, value, onInput, hint) {
    const inp = E("input", { value: value || "", type: "text" });
    inp.addEventListener("input", () => onInput(inp.value));
    const btn = E("button", { class: "btn secondary", type: "button" }, "Chọn file");
    btn.addEventListener("click", async () => {
      try {
        const r = await window.api.chooseExcelTemplate();
        if (r && !r.canceled && r.filePath) {
          inp.value = r.filePath;
          onInput(r.filePath);
        }
      } catch (e) {
        UI.toast("Lỗi chọn file mẫu: " + e.message, "err");
      }
    });
    return E("label", { class: "field" }, [
      label,
      E("div", { class: "row", style: "align-items:center" }, [
        E("div", { style: "flex:1" }, inp),
        btn,
      ]),
      hint ? E("span", { class: "small muted" }, hint) : null,
    ]);
  }

  function providerBlock(title, guide, fieldsEl, which, getCfg) {
    const status = E("span", { class: "badge muted" }, "Chưa kiểm tra");
    const btn = E("button", { class: "btn secondary" }, "Kiểm tra kết nối");
    btn.addEventListener("click", async () => {
      status.className = "badge info";
      status.textContent = "Đang kiểm tra...";
      try {
        const r = await window.api.testProvider(which, getCfg());
        status.className = "badge " + (r.ok ? "ok" : "err");
        status.textContent = r.message || (r.ok ? "OK" : "Lỗi");
      } catch (e) {
        status.className = "badge err";
        status.textContent = "Lỗi: " + e.message;
      }
    });
    return E("div", { class: "panel", style: "margin-bottom:12px" }, [
      E("h2", { class: "section" }, title),
      guide
        ? E("div", { class: "small muted", style: "margin-bottom:8px" }, guide)
        : null,
      fieldsEl,
      E("div", { class: "row", style: "margin-top:10px" }, [btn, status]),
    ]);
  }

  function listEditor(label, value, onChange, hint) {
    const ta = E("textarea", { rows: 4, style: "width:100%" }, "");
    ta.value = (value || []).join("\n");
    ta.addEventListener("input", () =>
      onChange(
        ta.value
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    );
    return E("label", { class: "field" }, [
      label,
      ta,
      hint ? E("span", { class: "small muted" }, hint) : null,
    ]);
  }

  function ensureFacebookPages(fb) {
    fb.pages = Array.isArray(fb.pages) ? fb.pages : [];
    if (!fb.pages.length && (fb.token || fb.pageId)) {
      fb.pages.push({
        name: "",
        pageId: fb.pageId || "",
        token: fb.token || "",
      });
    }
    if (!fb.pages.length) fb.pages.push({ name: "", pageId: "", token: "" });
    return fb.pages;
  }

  function syncFacebookLegacy(fb) {
    fb.pages = (fb.pages || [])
      .map((p) => ({
        name: (p.name || "").trim(),
        pageId: (p.pageId || "").trim(),
        token: (p.token || "").trim(),
      }))
      .filter((p) => p.pageId || p.token || p.name);
    const first = fb.pages.find((p) => p.pageId && p.token) || fb.pages[0];
    fb.pageId = first?.pageId || "";
    fb.token = first?.token || "";
  }

  function facebookPagesEditor(fb) {
    const host = E("div", {}, "");
    const draw = () => {
      const pages = ensureFacebookPages(fb);
      host.innerHTML = "";
      pages.forEach((page, index) => {
        const remove = E("button", { class: "btn secondary" }, "Xoa");
        remove.addEventListener("click", () => {
          pages.splice(index, 1);
          draw();
        });
        host.appendChild(
          E("div", { class: "grid3", style: "align-items:end;margin-bottom:8px" }, [
            field("Ten goi nho", page.name, (v) => (page.name = v)),
            field("Page ID", page.pageId, (v) => (page.pageId = v)),
            E("div", {}, [
              field(
                "Page Access Token",
                page.token,
                (v) => (page.token = v),
                "",
                "password",
              ),
              E("div", { style: "margin-top:6px" }, remove),
            ]),
          ]),
        );
      });
      const add = E("button", { class: "btn secondary" }, "Them Page");
      add.addEventListener("click", () => {
        pages.push({ name: "", pageId: "", token: "" });
        draw();
      });
      host.appendChild(add);
    };
    draw();
    return host;
  }

  async function render(host) {
    cur = await window.api.loadSettings();
    const a = cur.apiKeys;
    const L = cur.lists;
    host.innerHTML = "";

    // FACEBOOK
    let fb = E("div", { class: "grid2" }, [
      field(
        "Page Access Token",
        a.facebook.token,
        (v) => (a.facebook.token = v),
        "Lấy từ Facebook Developer (quyền đọc comment trang bạn quản lý)",
      ),
      field("Page ID", a.facebook.pageId, (v) => (a.facebook.pageId = v)),
    ]);
    fb = facebookPagesEditor(a.facebook);
    host.appendChild(
      providerBlock(
        "Facebook",
        "Dùng Graph API đọc comment các bài viết của Trang bạn quản lý để lấy SĐT.",
        fb,
        "facebook",
        () => a.facebook,
      ),
    );

    // TIKTOK
    const tk = E("div", { class: "grid2" }, [
      field(
        "API Token",
        a.tiktok.token,
        (v) => (a.tiktok.token = v),
        "Cần app TikTok đã duyệt. Chưa có thì dùng nhập thủ công/dán comment.",
      ),
      field(
        "Base URL (tuỳ chọn)",
        a.tiktok.baseUrl,
        (v) => (a.tiktok.baseUrl = v),
      ),
    ]);
    host.appendChild(
      providerBlock(
        "TikTok",
        "Lấy SĐT từ comment TikTok khi có API. Mặc định: dán comment thủ công.",
        tk,
        "tiktok",
        () => a.tiktok,
      ),
    );

    // ZALO OA
    const zRefreshBtn = E(
      "button",
      { class: "btn secondary" },
      "🔄 Làm mới Access Token",
    );
    const zRefreshSt = E("span", { class: "badge muted" }, "");
    zRefreshBtn.addEventListener("click", async () => {
      zRefreshSt.className = "badge info";
      zRefreshSt.textContent = "Đang làm mới...";
      try {
        await window.api.saveSettings(cur); // luu appId/secret/refreshToken truoc
        await window.api.zaloRefresh();
        cur = await window.api.loadSettings();
        zRefreshSt.className = "badge ok";
        zRefreshSt.textContent = "Đã có token mới";
        await render(host); // ve lai voi token moi
      } catch (e) {
        zRefreshSt.className = "badge err";
        zRefreshSt.textContent = "Lỗi: " + e.message;
      }
    });
    const zl = E("div", {}, [
      E("div", { class: "grid3" }, [
        field(
          "OA Access Token (hết hạn 1h)",
          a.zalo.token,
          (v) => (a.zalo.token = v),
          "Dán token mới, hoặc dùng nút Làm mới bên dưới",
          "password",
        ),
        field("OA ID", a.zalo.oaId, (v) => (a.zalo.oaId = v)),
        field(
          "Base URL",
          a.zalo.baseUrl,
          (v) => (a.zalo.baseUrl = v),
          "Mặc định: https://openapi.zalo.me",
        ),
      ]),
      E("div", { class: "grid3" }, [
        field(
          "App ID",
          a.zalo.appId,
          (v) => (a.zalo.appId = v),
          "Để tự làm mới token",
        ),
        field(
          "App Secret",
          a.zalo.appSecret,
          (v) => (a.zalo.appSecret = v),
          "",
          "password",
        ),
        field(
          "Refresh Token (hết hạn 3 tháng)",
          a.zalo.refreshToken,
          (v) => (a.zalo.refreshToken = v),
          "Tự xoay sau mỗi lần làm mới",
          "password",
        ),
      ]),
      E("div", { class: "row", style: "margin-top:8px" }, [
        zRefreshBtn,
        zRefreshSt,
      ]),
    ]);
    host.appendChild(
      providerBlock(
        "Zalo OA (nhận tin nhắn / ảnh CCCD công nhân gửi)",
        "Tạo OA, công nhân QUAN TÂM OA rồi nhắn tin/gửi ảnh vào OA. App kéo về qua API. (Zalo KHÔNG có API kết bạn cá nhân — phần đó theo dõi thủ công ở app Phỏng vấn.)",
        zl,
        "zalo",
        () => a.zalo,
      ),
    );

    // AI — 3 nha cung cap (Gemini / OpenAI / Claude) + model moi nhat
    const AI_PROVIDERS = [
      { value: "gemini", label: "Google Gemini (có gói FREE)" },
      { value: "openai", label: "OpenAI (ChatGPT API)" },
      { value: "claude", label: "Claude (Anthropic)" },
    ];
    const AI_MODELS = {
      gemini: [
        "gemini-3.5",
        "gemini-3.1",
        "gemini-2.5-pro",
        "gemini-2.5-flash",
      ],
      openai: ["gpt-5.5", "gpt-5.4", "gpt-4o", "gpt-4o-mini"],
      claude: [
        "claude-opus-4-8",
        "claude-opus-4-7",
        "claude-sonnet-4-6",
        "claude-haiku-4-5",
      ],
    };
    const aiProv = E("select", {});
    UI.fillSelect(aiProv, AI_PROVIDERS, a.ai.provider);
    const dl = E("datalist", { id: "ai-models" });
    const fillModels = () => {
      dl.innerHTML = "";
      (AI_MODELS[a.ai.provider] || []).forEach((m) =>
        dl.appendChild(E("option", { value: m })),
      );
    };
    fillModels();
    const modelInp = E("input", {
      value: a.ai.model || "",
      list: "ai-models",
      placeholder: "Chọn hoặc gõ model",
    });
    modelInp.addEventListener("input", () => (a.ai.model = modelInp.value));
    aiProv.addEventListener("change", () => {
      a.ai.provider = aiProv.value;
      fillModels();
      if (!(AI_MODELS[a.ai.provider] || []).includes(a.ai.model)) {
        a.ai.model = (AI_MODELS[a.ai.provider] || [])[0] || "";
        modelInp.value = a.ai.model;
      }
    });
    const ai = E("div", {}, [
      dl,
      E("div", { class: "grid2" }, [
        E("label", { class: "field" }, ["Nhà cung cấp AI", aiProv]),
        E("label", { class: "field" }, ["Model (mới nhất)", modelInp]),
      ]),
      E("div", { class: "grid3" }, [
        field(
          "Gemini API Key",
          a.ai.geminiKey,
          (v) => (a.ai.geminiKey = v),
          "Lấy FREE tại aistudio.google.com",
          "password",
        ),
        field(
          "OpenAI API Key",
          a.ai.openaiKey,
          (v) => (a.ai.openaiKey = v),
          "platform.openai.com",
          "password",
        ),
        field(
          "Claude API Key",
          a.ai.claudeKey,
          (v) => (a.ai.claudeKey = v),
          "console.anthropic.com",
          "password",
        ),
      ]),
      field(
        "Base URL (tuỳ chọn — OpenAI tương thích/proxy)",
        a.ai.baseUrl,
        (v) => (a.ai.baseUrl = v),
      ),
    ]);
    host.appendChild(
      providerBlock(
        "AI — đăng nhập ChatGPT / Gemini / Claude (đọc ảnh + tin nhắn)",
        "Mỗi nhà cung cấp dùng API key riêng — lấy từ trang API của chính tài khoản đó (đăng nhập tài khoản ChatGPT/Gemini/Claude → tạo API key). Gemini có gói FREE (khuyến nghị). AI này dùng cho CẢ đọc ảnh CCCD lẫn đọc tin nhắn.",
        ai,
        "ai",
        () => a.ai,
      ),
    );

    // OCR — mac dinh AI Vision (vizone hay loi)
    const ocrProv = E("select", {});
    UI.fillSelect(
      ocrProv,
      [
        { value: "ai", label: "AI Vision (theo Cài đặt AI) — khuyến nghị" },
        { value: "auto", label: "Auto (AI → vizone dự phòng)" },
        { value: "vizone", label: "VINCONS OCR (vizone)" },
        { value: "google", label: "Google Vision" },
      ],
      a.ocr.provider,
    );
    ocrProv.addEventListener("change", () => (a.ocr.provider = ocrProv.value));
    const ocr = E("div", {}, [
      E("div", { class: "grid2" }, [
        E("label", { class: "field" }, ["Cách đọc CCCD", ocrProv]),
        field(
          "API Key (Google Vision)",
          a.ocr.key,
          (v) => (a.ocr.key = v),
          "",
          "password",
        ),
      ]),
      field(
        "VINCONS OCR Base URL",
        a.ocr.baseUrl,
        (v) => (a.ocr.baseUrl = v),
        "vizone hay lỗi → nên dùng AI Vision",
      ),
    ]);
    host.appendChild(
      providerBlock(
        "OCR — đọc ảnh CCCD",
        "vizone hay lỗi → mặc định dùng AI Vision (ổn định hơn, dùng key AI ở trên). Ảnh chỉ đọc rồi mã hóa — KHÔNG hiển thị.",
        ocr,
        "ocr",
        () => a.ocr,
      ),
    );

    // DOI DIA CHI (cu -> moi)
    const addr =
      a.address || (a.address = { provider: "ai", baseUrl: "", key: "" });
    const adProv = E("select", {}, "");
    UI.fillSelect(
      adProv,
      [
        { value: "ai", label: "AI (dùng key AI ở trên) — khuyến nghị" },
        { value: "diachi", label: "diachi.io (cần nâng cấp/API key)" },
      ],
      addr.provider,
    );
    adProv.addEventListener("change", () => (addr.provider = adProv.value));
    const ad = E("div", {}, [
      E("label", { class: "field" }, ["Cách đổi địa chỉ", adProv]),
      E("div", { class: "grid2" }, [
        field(
          "Endpoint diachi.io (nếu dùng diachi)",
          addr.baseUrl,
          (v) => (addr.baseUrl = v),
          "URL API chuyển đổi, vd https://.../api/convert",
        ),
        field(
          "API Key diachi.io",
          addr.key,
          (v) => (addr.key = v),
          "",
          "password",
        ),
      ]),
    ]);
    host.appendChild(
      providerBlock(
        "Đổi địa chỉ CCCD → mới (sau sáp nhập 2025)",
        "CCCD ghi địa chỉ CŨ; form cần Tỉnh + Xã MỚI. Mặc định dùng AI (chính xác, ràng buộc theo danh mục). Nếu có tài khoản diachi.io thì chọn diachi và điền endpoint/key.",
        ad,
        "address",
        () => addr,
      ),
    );

    // DANH SACH
    const lists = E("div", { class: "panel" }, [
      E("h2", { class: "section" }, "Danh sách dùng chung"),
      E("div", { class: "grid2" }, [
        field(
          "Ngày áp dụng danh mục dự án mới",
          L.duAnEffectiveDate,
          (v) => (L.duAnEffectiveDate = v),
          "Khi danh sách dự án/TĐ thay đổi và bấm Lưu, phần mềm tự đặt ngày này. Hồ sơ trước ngày này giữ nguyên dự án cũ.",
        ),
        listEditor(
          "Dự án / TĐ (mỗi dòng 1 dự án)",
          L.duAn,
          (v) => (L.duAn = v),
          "VD: DA Hậu Nghĩa Tây Ninh - TĐ 08.1. Nếu tên dự án chưa có tỉnh/thành sau sáp nhập thì ghi thêm tỉnh/thành trước phần - TĐ.",
        ),
        listEditor("Cơ sở", L.coSo, (v) => (L.coSo = v)),
        listEditor(
          "Tay nghề (để trống = dùng mặc định VINCONS)",
          L.tayNghe,
          (v) => (L.tayNghe = v),
        ),
        listEditor("Bậc lương", L.bac, (v) => (L.bac = v)),
        listEditor("Tổ trưởng", L.toTruong, (v) => (L.toTruong = v)),
        listEditor(
          "Người giới thiệu (Họ tên | Mã NV)",
          (L.nguoiGioiThieu || []).map((x) =>
            typeof x === "object" ? `${x.hoTen} | ${x.maNV || ""}` : x,
          ),
          (v) =>
            (L.nguoiGioiThieu = v.map((line) => {
              const [hoTen, maNV] = line.split("|").map((s) => s.trim());
              return { hoTen, maNV: maNV || "" };
            })),
          "VD: Nguyễn Văn A | NV001",
        ),
      ]),
    ]);
    host.appendChild(lists);

    // EXCEL
    const ex = E("div", { class: "panel" }, [
      E("h2", { class: "section" }, "Mẫu Excel"),
      excelTemplateField(
        "Mẫu trình tuyển dụng (.xlsx)",
        cur.excel.templateBaoCao,
        (v) => (cur.excel.templateBaoCao = v),
        "Đường dẫn file mẫu. Mặc định dùng mẫu VINCONS kèm theo.",
      ),
      excelTemplateField(
        "Mẫu trình cấp mã (.xlsx)",
        cur.excel.templateCapMa,
        (v) => (cur.excel.templateCapMa = v),
      ),
      excelTemplateField(
        "Mau xuat tong hop (.xlsx)",
        cur.excel.templateTongHop,
        (v) => (cur.excel.templateTongHop = v),
        "Mac dinh dung file mau_tong_hop_vincons.xlsx trong thu muc shared/templates.",
      ),
      field(
        "Cán bộ đánh giá mặc định",
        cur.meta.canBoMacDinh,
        (v) => (cur.meta.canBoMacDinh = v),
      ),
    ]);
    host.appendChild(ex);
  }

  function buildModal() {
    if (document.getElementById("settings-modal")) return;
    const host = E("div", { id: "settings-host" }, "");
    const save = E("button", { class: "btn ok" }, "Lưu cài đặt");
    save.addEventListener("click", async () => {
      try {
        syncFacebookLegacy(cur.apiKeys.facebook);
        await window.api.saveSettings(cur);
        cur = await window.api.loadSettings();
        window.dispatchEvent(
          new CustomEvent("vincons:settings-saved", { detail: cur }),
        );
        const projectCount = cur?.lists?.duAn?.length || 0;
        UI.toast(`Đã lưu cài đặt (${projectCount} dự án/TĐ)`, "ok");
        UI.modal.close("settings-modal");
      } catch (e) {
        UI.toast("Không lưu được cài đặt: " + e.message, "err");
      }
    });
    const close = E("button", { class: "btn secondary" }, "Đóng");
    close.addEventListener("click", () => UI.modal.close("settings-modal"));
    const modal = E("div", { class: "modal-bg", id: "settings-modal" }, [
      E("div", { class: "modal", style: "width:min(900px,94vw)" }, [
        E(
          "div",
          {
            class: "row",
            style: "justify-content:space-between;align-items:center",
          },
          [
            E(
              "h2",
              { style: "margin:0;color:var(--brand-dark)" },
              "⚙️ Cài đặt hệ thống",
            ),
            close,
          ],
        ),
        host,
        E(
          "div",
          {
            class: "row",
            style: "justify-content:flex-end;margin-top:14px;gap:10px",
          },
          [save],
        ),
      ]),
    ]);
    document.body.appendChild(modal);
  }

  window.SettingsUI = {
    async open() {
      buildModal();
      await render(document.getElementById("settings-host"));
      UI.modal.open("settings-modal");
    },
  };
})();
